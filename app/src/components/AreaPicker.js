import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { useLive } from '../store/live';
import { usePlaceNames } from '../lib/places';
import { useTablet } from '../lib/tablet';
import { plural } from '../lib/format';
import { Chip } from './Chip';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { ChipRow, WordTabs } from './Lists';
import { PlaceTabs } from './Tab';

// Which floor and dining area a screen is looking at. A restaurant has floors (Ground Floor,
// First Floor) and each floor has dining areas (Main Hall, Garden).
//   areas     the areas this person may see (already filtered)
//   allowAll  list screens: "All floors" and "All areas" are choices too, and the default
//   start     the area in view until another is chosen (else the first)
// Returns the choice, the areas it covers, and the props for <AreaPicker />.
export function useAreaChoice(areas, { allowAll = false, start } = {}) {
  const allFloors = useLive((s) => s.floors);
  const [made, setChoice] = useState(null);
  const first = areas.find((a) => a.id === start);
  const choice = made ?? { floorId: first?.floor_id ?? null, areaId: first?.id ?? null };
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

// True when the restaurant has more than one floor. With one floor, screens name only the dining area.
export const useManyFloors = () => useLive((s) => s.floors.filter((f) => f.active !== false).length > 1);

// A row that opens a list of choices: what is chosen, and a chevron.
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

// The floors as tabs, then the dining areas of the open floor as chips. A row with nothing to
// choose (one floor, one area) is left out.
//   count(area)  a short note on each area chip, e.g. "7 free"
//   floorCount(floor)  the same for a floor
//   free  area -> how many tables are free there
export function AreaPicker(props) {
  const held = useTablet();
  return held ? <AreaTabs {...props} /> : <AreaChips {...props} />;
}

// On a waiter's tablet every dining area is a tab of its own, with its free tables after the name.
function AreaTabs({ everyArea, area, onChange, free, style }) {
  const nameOf = usePlaceNames();
  if (everyArea.length < 2) return null;
  const tabs = everyArea.map((a) => ({ value: a.id, label: nameOf(a.id), count: free?.(a), said: free ? `${nameOf(a.id)}, ${plural(free(a), 'free table')}` : nameOf(a.id) }));
  const open = (id) => onChange({ floorId: everyArea.find((a) => a.id === id).floor_id, areaId: id });
  return <PlaceTabs label="Dining areas" tabs={tabs} value={area?.id} onChange={open} style={style} />;
}

function AreaChips({ floors, areas, floor, area, allowAll, onChange, free, floorCount }) {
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
            <Chip key={a.id} label={a.name} note={free ? `${free(a)} free` : undefined} selected={area?.id === a.id} onPress={() => onChange({ floorId: floor?.id ?? a.floor_id, areaId: a.id })} />
          ))}
        </ChipRow>
      ) : null}
    </View>
  );
}
