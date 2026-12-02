import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { useLive } from '../store/live';
import { Chip } from './Chip';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Check, ChipRow, WordTabs } from './Lists';
import { ListRow } from './Rows';

// Which floor and dining area a screen is looking at. A restaurant has floors (Ground Floor,
// First Floor) and each floor has dining areas (Main Hall, Garden).
//   areas     the areas this person may see (already filtered)
//   allowAll  list screens: "All floors" and "All areas" are choices too, and the default
// Returns the choice, the areas it covers, and the props for <AreaPicker />.
export function useAreaChoice(areas, { allowAll = false } = {}) {
  const allFloors = useLive((s) => s.floors);
  const [choice, setChoice] = useState({ floorId: null, areaId: null });
  const floors = allFloors.filter((f) => f.active !== false && areas.some((a) => a.floor_id === f.id));
  const picked = floors.find((f) => f.id === choice.floorId) ?? null;
  const floor = picked ?? (allowAll ? null : floors[0] ?? null);
  const inFloor = floor ? areas.filter((a) => a.floor_id === floor.id) : areas;
  const area = inFloor.find((a) => a.id === choice.areaId) ?? (allowAll ? null : inFloor[0] ?? null);
  return {
    floor,
    area,
    // Every area the choice covers: one area, a whole floor, or everything.
    areaIds: area ? [area.id] : inFloor.map((a) => a.id),
    picker: { floors, areas: inFloor, everyArea: areas, floor, area, allowAll, onChange: setChoice },
  };
}

// List screens: any mix of dining areas, ticked in a list (AreaMultiSelect). Every area is ticked
// at first, and at least one always stays ticked.
//   areas  the areas this person may see (already filtered)
// Returns whether every area is in view, the ids in view, and the props for <AreaMultiSelect />.
export function useAreasChoice(areas) {
  const [ticked, setTicked] = useState(null); // area ids; null = every area
  const ids = areas.map((a) => a.id);
  const kept = ticked ? ticked.filter((id) => ids.includes(id)) : [];
  const areaIds = kept.length ? kept : ids;
  const all = areaIds.length === ids.length;
  return { all, areaIds, picker: { areas, areaIds, onChange: setTicked } };
}

// True when the restaurant has more than one floor. With one floor, screens name only the dining area.
export const useManyFloors = () => useLive((s) => s.floors.filter((f) => f.active !== false).length > 1);

// The dropdown row both pickers open from: what is in view, and a chevron.
export function SelectRow({ name, icon = 'layers-outline', label, onPress }) {
  const t = useTheme();
  const onCard = useSurface() === 'card';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: t.d.control, paddingHorizontal: 16, borderRadius: t.radius.control, backgroundColor: pressed ? t.c.fill2 : onCard ? t.c.fill : t.c.card },
        onCard ? null : t.lift,
        t.outline,
      ]}
    >
      {icon ? <Icon name={icon} size={20} color="textSecondary" /> : null}
      <Txt weight={600} numberOfLines={1} style={{ flex: 1 }}>
        {name}
      </Txt>
      <Icon name="chevron-down" size={20} color="textSecondary" />
    </Pressable>
  );
}

// "Ground Floor · Main Hall" when there are several floors, else "Main Hall".
const areaName = (a, floors) => (floors.length > 1 ? `${floors.find((f) => f.id === a.floor_id)?.name ?? ''} · ${a.name}` : a.name);

// The dropdown for a floor view: one dining area at a time, chosen from a list.
// Takes the same props as AreaPicker.
export function AreaSelect({ floors, areas, everyArea = areas, floor, area, onChange, count }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const name = area ? (floors.length > 1 && floor ? `${floor.name} · ${area.name}` : area.name) : 'All Dining Areas';
  return (
    <>
      <SelectRow name={name} label={`Dining area: ${name}. Change`} onPress={() => setOpen(true)} />
      <BottomSheet visible={open} title="Dining Area" onClose={() => setOpen(false)} flush>
        <View accessibilityRole="radiogroup">
          {everyArea.map((a, index) => {
            const on = area?.id === a.id;
            return (
              <View key={a.id}>
                {index > 0 ? <View style={{ height: t.hair, marginLeft: 58, marginRight: 20, backgroundColor: t.c.line }} /> : null}
                <ListRow
                  left={<Icon name="layers-outline" color="textSecondary" />}
                  title={areaName(a, floors)}
                  sub={count?.(a) ?? undefined}
                  right={on ? <Icon name="check" size={20} color="success" /> : null}
                  label={`${areaName(a, floors)}${count?.(a) ? `, ${count(a)}` : ''}${on ? ', chosen' : ''}`}
                  onPress={() => {
                    setOpen(false);
                    onChange({ floorId: a.floor_id, areaId: a.id });
                  }}
                  style={{ paddingHorizontal: 20 }}
                />
              </View>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

// The same dropdown for a list: any mix of dining areas, ticked ("All Dining Areas" ticks every
// one). Ticks apply at once; at least one area always stays ticked. Props from useAreasChoice.
export function AreaMultiSelect({ areas, areaIds, onChange }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const floors = useLive((s) => s.floors).filter((f) => f.active !== false && areas.some((a) => a.floor_id === f.id));
  const all = areaIds.length === areas.length;
  const ticked = areas.filter((a) => areaIds.includes(a.id));
  const name = all ? 'All Dining Areas' : ticked.length <= 2 ? ticked.map((a) => a.name).join(' + ') : `${ticked.length} dining areas`;
  const tick = (id, on) => onChange(on ? [...areaIds, id] : areaIds.filter((x) => x !== id));
  const hair = <View style={{ height: t.hair, marginLeft: 56, marginRight: 16, backgroundColor: t.c.line }} />;
  return (
    <>
      <SelectRow name={name} label={`Dining area: ${name}. Change`} onPress={() => setOpen(true)} />
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Dining Area" flush footer={<Button title="Done" onPress={() => setOpen(false)} />}>
        <View style={{ paddingHorizontal: 4 }}>
          <Check label="All Dining Areas" checked={all} onChange={() => onChange(areas.map((a) => a.id))} />
          {areas.map((a) => {
            const on = areaIds.includes(a.id);
            return (
              <View key={a.id}>
                {hair}
                <Check label={areaName(a, floors)} checked={on} disabled={on && areaIds.length === 1} onChange={(v) => tick(a.id, v)} />
              </View>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

// The floors as tabs, then the dining areas of the open floor as chips. A row with nothing to
// choose (one floor, one area) is left out.
//   count(area)  a short note on each area chip, e.g. "7 free"
//   floorCount(floor)  the same for a floor
export function AreaPicker({ floors, areas, floor, area, allowAll, onChange, count, floorCount }) {
  const showFloors = floors.length > 1;
  const showAreas = areas.length > 1 || (allowAll && areas.length > 0 && (floor || floors.length <= 1));
  if (!showFloors && !showAreas) return null;
  const label = (name, note) => (note === undefined || note === null ? name : `${name} · ${note}`);
  return (
    <View style={{ gap: 4 }}>
      {showFloors ? (
        <WordTabs
          options={[...(allowAll ? [{ value: 'all', label: 'All floors' }] : []), ...floors.map((f) => ({ value: f.id, label: label(f.name, floorCount?.(f)) }))]}
          value={floor?.id ?? 'all'}
          onChange={(id) => onChange({ floorId: id === 'all' ? null : id, areaId: null })}
        />
      ) : null}
      {showAreas ? (
        <ChipRow>
          {allowAll ? <Chip label="All areas" selected={!area} onPress={() => onChange({ floorId: floor?.id ?? null, areaId: null })} /> : null}
          {areas.map((a) => (
            <Chip key={a.id} label={a.name} note={count?.(a) ?? undefined} selected={area?.id === a.id} onPress={() => onChange({ floorId: floor?.id ?? a.floor_id, areaId: a.id })} />
          ))}
        </ChipRow>
      ) : null}
    </View>
  );
}
