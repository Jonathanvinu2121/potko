import { Fragment, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useLive } from '../../../../src/store/live';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { plural } from '../../../../src/lib/format';
import { areaKind } from '../../../../src/lib/floor';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt } from '../../../../src/components/Txt';
import { Glyph } from '../../../../src/components/Glyph';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { ConfirmSheet, SheetButtons } from '../../../../src/components/ConfirmSheet';
import { SearchField } from '../../../../src/components/Lists';
import { SetupRow } from '../../../../src/components/Bits';
import { IconTile } from '../../../../src/components/Kit';
import { useSwitchConfirm } from '../../../../src/components/SwitchConfirm';
import { ListState } from '../../../../src/components/Feedback';
import { Picture } from '../../../../src/components/Picture';
import { ActionSheet } from '../../../../src/components/Forms';
import { AreaSheet } from '../../../../src/components/AreaSheet';
import { useDesk } from '../../../../src/lib/desk';
import { DeskAreas } from '../../../../src/screens/desk/Areas';
import { NO_FILTER, TableFilterSheet, filterCount } from '../../../../src/components/TableFilters';

// Each kind of dining area has its drawing (board M9): a house indoors, a crown for a private room,
// a tree outside. An area that is switched off is grey.
const AREA_LOOK = {
  indoor: { glyph: 'home', tone: 'primaryTint', color: 'primary' },
  private: { glyph: 'crown', tone: 'primaryTint', color: 'orangeInk' },
  outdoor: { glyph: 'tree', tone: 'fill', color: 'text' },
  bar: { glyph: 'glass', tone: 'primaryTint', color: 'primary' },
  custom: { glyph: 'table', tone: 'primaryTint', color: 'primary' },
};

// More > Tables (board M9): the restaurant's dining areas (Main Hall, Garden, Rooftop), floor by
// floor: search and filter them, switch one on or off (asked first), move it up or down, and open
// one for its layout and its tables. Add an area here; its tables, and where they stand, are inside
// the area. A floor's own actions (rename, move, switch off, delete) open from its heading. With one
// floor there is nothing about floors on this screen.
export default function DiningAreas() {
  const t = useTheme();
  const router = useRouter();
  const desk = useDesk();
  const floors = useLive((s) => s.floors);
  const areas = useLive((s) => s.areas);
  const synced = useLive((s) => s.synced);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [editing, setEditing] = useState(undefined); // area form: undefined = closed, { floorId } = new, area = edit
  const [floorForm, setFloorForm] = useState(null); // { id?, name } while the floor sheet is open
  const [menu, setMenu] = useState(null); // { area, index, of } or { floor, index }
  const [removing, setRemoving] = useState(null); // { area } or { floor }
  const [busy, setBusy] = useState(false);
  const switcher = useSwitchConfirm();
  const manyFloors = floors.length > 1;

  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
  const refresh = () => useLive.getState().syncFloor();
  const words = query.trim().toLowerCase();
  const matches = (area) => (!words || area.name.toLowerCase().includes(words)) && (!filter.areaIds || filter.areaIds.includes(area.id));
  const narrowed = !!words || filterCount(filter) > 0;
  const tablesOf = useMemo(() => Object.fromEntries(areas.map((a) => [a.id, a.table_count || 0])), [areas]);

  const moveFloor = (floor, direction) => api(`/floors/${floor.id}/move`, { method: 'POST', body: { direction } }).then(refresh).catch(fail);
  const toggle = (kind, row) =>
    api(`/${kind}s/${row.id}`, { method: 'PATCH', body: { active: !row.active } })
      .then(() => { toast(`${row.name} is ${row.active ? 'switched off' : 'active again'}`, { tone: 'success' }); return refresh(); })
      .catch(fail);
  // Switching an area or a floor off or on is asked first, like every switch in a list.
  const askToggle = (kind, row) =>
    switcher.ask({
      name: row.name,
      on: !row.active,
      text: row.active ? `Waiters won’t see ${row.name} and no new orders can be taken there.` : `${row.name} shows for the waiters again.`,
      apply: () => toggle(kind, row),
    });
  const orderAreas = (rows) => api('/areas/order', { method: 'PUT', body: { ids: rows.map((a) => a.id) } }).then(refresh).catch((err) => { fail(err); refresh(); });
  // An area moved up or down its floor: the floor's new order is saved at once.
  const moveArea = (area, step) => {
    const here = areas.filter((a) => a.floor_id === area.floor_id);
    const from = here.findIndex((a) => a.id === area.id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= here.length) return;
    const rows = [...here];
    rows.splice(to, 0, rows.splice(from, 1)[0]);
    orderAreas(rows);
  };
  const saveFloor = async () => {
    setBusy(true);
    try {
      if (floorForm.id) await api(`/floors/${floorForm.id}`, { method: 'PATCH', body: { name: floorForm.name } });
      else await api('/floors', { method: 'POST', body: { name: floorForm.name } });
      toast(floorForm.id ? 'Floor renamed' : `${floorForm.name.trim()} added. Add its dining areas next.`, { tone: 'success', duration: 4000 });
      setFloorForm(null);
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    const row = removing.area ?? removing.floor;
    try {
      await api(`/${removing.area ? 'areas' : 'floors'}/${row.id}`, { method: 'DELETE' });
      toast(`${row.name} deleted`, { tone: 'success' });
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const tile = (area) => {
    if (area.image_id) return <Picture imageId={area.image_id} size={40} radius={11} />;
    const look = AREA_LOOK[area.kind] ?? AREA_LOOK.indoor;
    return <IconTile glyph={look.glyph} glyphSize={19} size={40} radius={11} tone={area.active ? look.tone : 'fill'} color={area.active ? look.color : 'textSecondary'} />;
  };
  const areaRow = (area, index, of) => {
    const kind = areaKind(area.kind);
    return (
      <SetupRow
        left={tile(area)}
        title={area.name}
        lines={[`${plural(area.table_count, 'table')} · ${kind.label}`]}
        label={`${area.name}, ${plural(area.table_count, 'table')}, ${kind.label}${area.active ? '' : ', switched off'}. Open.`}
        onPress={() => router.push(`/more/tables/${area.id}`)}
        on={area.active}
        switchLabel={area.active ? `${area.name} is on. Switch off` : `${area.name} is off. Switch on`}
        busy={switcher.busy}
        onSwitch={() => askToggle('area', area)}
        more={() => setMenu({ area, index, of })}
        moreLabel={`Actions for ${area.name}`}
      />
    );
  };

  const removingRow = removing?.area ?? removing?.floor;
  const floorMenu = menu?.floor;
  const areaMenu = menu?.area;

  const sheets = (
    <>
      <TableFilterSheet
        visible={filtering}
        onClose={() => setFiltering(false)}
        value={filter}
        onApply={setFilter}
        floors={floors}
        areas={areas}
        tables={[]}
        kinds={false}
        perArea={(id) => tablesOf[id] ?? 0}
        countOf={(choice) => areas.filter((a) => !choice.areaIds || choice.areaIds.includes(a.id)).reduce((n, a) => n + (a.table_count || 0), 0)}
      />

      <AreaSheet visible={editing !== undefined} area={editing?.id ? editing : null} floorId={editing?.floorId} onClose={() => setEditing(undefined)} onSaved={refresh} />

      <BottomSheet
        visible={!!floorForm}
        onClose={busy ? () => {} : () => setFloorForm(null)}
        title={floorForm?.id ? 'Rename Floor' : 'Add Floor'}
        footer={
          <SheetButtons onCancel={() => setFloorForm(null)} disabled={busy}>
            <Button title={floorForm?.id ? 'Save' : 'Add Floor'} disabled={!floorForm?.name?.trim()} loading={busy} onPress={saveFloor} />
          </SheetButtons>
        }
      >
        <TextField label="Floor Name" icon="layers-outline" value={floorForm?.name ?? ''} onChangeText={(name) => setFloorForm((f) => ({ ...f, name }))} placeholder="e.g. Ground Floor" autoCapitalize="words" maxLength={40} />
      </BottomSheet>

      <ActionSheet
        visible={!!areaMenu}
        title={areaMenu?.name}
        onClose={() => setMenu(null)}
        actions={areaMenu ? [
          { icon: 'pencil-outline', title: 'Edit Dining Area', subtitle: 'Name, type, and which floor it is on', onPress: () => setEditing(areaMenu) },
          { icon: 'arrow-up', title: 'Move Up', subtitle: menu.index === 0 ? 'It is the first on its floor' : undefined, disabled: menu.index <= 0, onPress: () => moveArea(areaMenu, -1) },
          { icon: 'arrow-down', title: 'Move Down', subtitle: menu.index === menu.of - 1 ? 'It is the last on its floor' : undefined, disabled: menu.index >= menu.of - 1, onPress: () => moveArea(areaMenu, 1) },
          { icon: 'trash-can-outline', title: 'Remove Dining Area', destructive: true, onPress: () => setRemoving({ area: areaMenu }) },
        ] : []}
      />
      <ActionSheet
        visible={!!floorMenu}
        title={floorMenu?.name}
        onClose={() => setMenu(null)}
        actions={floorMenu ? [
          { icon: 'plus', title: 'Add Dining Area Here', onPress: () => setEditing({ floorId: floorMenu.id }) },
          { icon: 'pencil-outline', title: 'Rename Floor', onPress: () => setFloorForm({ id: floorMenu.id, name: floorMenu.name }) },
          { icon: 'arrow-up', title: 'Move Up', subtitle: menu.index === 0 ? 'It is the first floor' : undefined, disabled: menu.index === 0, onPress: () => moveFloor(floorMenu, 'up') },
          { icon: 'arrow-down', title: 'Move Down', subtitle: menu.index === floors.length - 1 ? 'It is the last floor' : undefined, disabled: menu.index === floors.length - 1, onPress: () => moveFloor(floorMenu, 'down') },
          { icon: floorMenu.active ? 'eye-off-outline' : 'eye-outline', title: floorMenu.active ? 'Switch Off' : 'Switch On', subtitle: floorMenu.active ? 'Hides the floor from the waiters and the Tables screen' : undefined, onPress: () => askToggle('floor', floorMenu) },
          { icon: 'trash-can-outline', title: 'Delete Floor', destructive: true, onPress: () => setRemoving({ floor: floorMenu }) },
        ] : []}
      />
      <ConfirmSheet
        visible={!!removing}
        title={`Delete ${removingRow?.name ?? ''}?`}
        text={
          removing?.floor
            ? removing.floor.area_count
              ? `It still has ${plural(removing.floor.area_count, 'dining area')}. Move them to another floor or delete them first.`
              : 'The floor is removed. Old orders still show where they were served.'
            : removingRow?.table_count
              ? `It still has ${plural(removingRow.table_count, 'table')}. Move them to another area or delete them first.`
              : 'The area is removed from the floor. Old orders still show where they were served.'
        }
        confirmLabel={removing?.floor ? 'Delete Floor' : 'Delete Area'}
        destructive
        blocked={!!(removing?.floor ? removing.floor.area_count : removingRow?.table_count)}
        busy={busy}
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      />
      {switcher.sheet}
    </>
  );

  if (desk) {
    return (
      <DeskAreas
        ready={synced && floors.length > 0}
        floors={floors}
        areas={areas}
        matches={matches}
        narrowed={narrowed}
        query={query}
        onQuery={setQuery}
        filterOn={filterCount(filter)}
        onFilter={() => setFiltering(true)}
        onClear={() => { setQuery(''); setFilter(NO_FILTER); }}
        busy={switcher.busy}
        onSwitch={(area) => askToggle('area', area)}
        onAdd={(floorId) => setEditing({ floorId: floorId ?? floors[0]?.id })}
        onAddFloor={() => setFloorForm({ name: '' })}
        onEdit={setEditing}
        onRemove={(area) => setRemoving({ area })}
        onOrder={orderAreas}
        floorActions={(floor, index) => [
          { label: 'Add dining area here', glyph: 'plus', onPress: () => setEditing({ floorId: floor.id }) },
          { label: 'Rename floor', glyph: 'pencil', onPress: () => setFloorForm({ id: floor.id, name: floor.name }) },
          index > 0 ? { label: 'Move up', glyph: 'chevron-up', onPress: () => moveFloor(floor, 'up') } : null,
          index < floors.length - 1 ? { label: 'Move down', glyph: 'chevron-down', onPress: () => moveFloor(floor, 'down') } : null,
          { label: floor.active ? 'Switch off' : 'Switch on', glyph: 'ban', onPress: () => askToggle('floor', floor) },
          { label: 'Delete floor', glyph: 'trash', tone: 'danger', onPress: () => setRemoving({ floor }) },
        ]}
      >
        {sheets}
      </DeskAreas>
    );
  }

  return (
    <Screen
      narrow
      header={<AppHeader title="Tables" back />}
      footer={<Button title="Add dining area" icon="plus" disabled={floors.length === 0} onPress={() => setEditing({ floorId: floors[0]?.id })} />}
    >
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Search dining area"
        filter={areas.length > 1 ? { on: filterCount(filter), onPress: () => setFiltering(true) } : undefined}
      />

      {!synced || floors.length === 0 ? (
        <View style={{ paddingTop: 14 }}>
          <ListState loading rowHeight={66} />
        </View>
      ) : (
        <View style={{ gap: 14, paddingTop: 14 }}>
          {floors.map((floor, index) => {
            const here = areas.filter((a) => a.floor_id === floor.id);
            const shown = here.filter(matches);
            if (narrowed && shown.length === 0) return null;
            const counts = `${plural(here.length, 'area')} · ${plural(here.reduce((n, a) => n + (a.table_count || 0), 0), 'table')}${floor.active ? '' : ' · Off'}`;
            return (
              <View key={floor.id} style={{ gap: 10 }}>
                {manyFloors ? (
                  // The floor's heading opens its actions: rename, move, switch off, delete.
                  <Pressable
                    onPress={() => setMenu({ floor, index })}
                    accessibilityRole="button"
                    accessibilityLabel={`Actions for ${floor.name}: ${counts}`}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, minHeight: 30, opacity: pressed ? 0.6 : 1 })}
                  >
                    <IconTile glyph="layers" glyphSize={17} stroke={2.2} size={30} radius={9} tone={floor.active ? 'primaryTint' : 'fill'} color={floor.active ? 'primary' : 'textSecondary'} />
                    <Txt size={15} weight={600} numberOfLines={1} color={floor.active ? 'text' : 'textSecondary'} style={{ flex: 1 }}>
                      {floor.name}
                    </Txt>
                    <Txt size={12} weight={500} color="textSecondary" tabular>
                      {counts}
                    </Txt>
                  </Pressable>
                ) : null}
                {shown.length ? (
                  <View style={[{ borderRadius: t.radius.list, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
                    {shown.map((area, i) => (
                      <Fragment key={area.id}>
                        {i ? <View style={{ height: 1, backgroundColor: t.c.line }} /> : null}
                        {areaRow(area, here.indexOf(area), here.length)}
                      </Fragment>
                    ))}
                  </View>
                ) : null}
                {here.length === 0 ? (
                  <Pressable
                    onPress={() => setEditing({ floorId: floor.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`Add a dining area on ${floor.name}`}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 60, paddingHorizontal: 12, borderRadius: t.radius.list, borderWidth: 2, borderStyle: 'dashed', borderColor: t.c.chair, backgroundColor: pressed ? t.c.fill : 'transparent' })}
                  >
                    <Glyph name="plus" size={18} color="primary" stroke={2.4} />
                    <Txt weight={600} color="orangeInk">
                      {manyFloors ? `Add a dining area on ${floor.name}` : 'Add your first dining area'}
                    </Txt>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {synced && narrowed && !areas.some(matches) ? <ListState empty art="find" title="No area matches" text={words ? 'Try another name.' : 'Change the filter to see more.'} /> : null}

      {sheets}
    </Screen>
  );
}
