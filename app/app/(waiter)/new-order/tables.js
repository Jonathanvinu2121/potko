import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { useDraft } from '../../../src/store/draft';
import { useNow } from '../../../src/lib/useNow';
import { toast } from '../../../src/store/toast';
import { plural, tableName } from '../../../src/lib/format';
import { areaAllowed, tableAllowed } from '../../../src/lib/access';
import { floorUnits, unitTables, unitRows } from '../../../src/lib/units';
import { seatAt } from '../../../src/lib/seating';
import { TABLES_PATHS } from '../../../src/lib/paths';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Small } from '../../../src/components/Txt';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { Segments } from '../../../src/components/Kit';
import { FloorPlan } from '../../../src/components/FloorPlan';
import { TableGroupCard } from '../../../src/components/TableCard';
import { TableSheet } from '../../../src/components/TableSheet';
import { AreaPicker, useAreaChoice } from '../../../src/components/AreaPicker';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Stepper } from '../../../src/components/Stepper';

const FILTERS = [
  { key: 'all', label: 'All', line: 'headMuted' },
  { key: 'free', label: 'Free', line: 'amber' },
  { key: 'occupied', label: 'Occupied', line: 'primary' },
  { key: 'ready', label: 'Ready', line: 'success' },
];
const occupied = (table) => table.status !== 'free';

// The floor plan: the tables this waiter serves, live, where they stand in each dining area.
// Only the waiter's own tables reach this screen (the server sends no others).
//   Tap a table    a free table asks how many guests, becomes yours and its order starts; one of
//                  your tables with an order opens that order; a split table shows its parts.
//   Hold a table   Split Table, Merge Table, Transfer Table.
// The filters fade the tables they leave out, so every table stays where it is in the room.
export default function Tables() {
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const access = useAuth((s) => s.user?.access);
  const allTables = useLive((s) => s.tables);
  const allAreas = useLive((s) => s.areas);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null); // the table being taken right now
  const [sheetId, setSheetId] = useState(null); // the table whose actions are open
  const [splitId, setSplitId] = useState(null); // the split table whose parts are open
  const draftTable = useDraft((s) => (s.addTo ? null : s.table?.id ?? null));
  const draftGuests = useDraft((s) => s.guests);
  const [seating, setSeating] = useState(null); // { table, guests } while "Seat guests" is open

  // Coming back here with an empty order means the waiter changed their mind: give the table back.
  useFocusEffect(
    useCallback(() => {
      const draft = useDraft.getState();
      if (draft.type === 'dine_in' && draft.table && !draft.addTo && draft.lines.length === 0) {
        draft.releaseTable();
        draft.clear();
      }
    }, [])
  );

  // Only the areas and tables this waiter is assigned (the server refuses the others anyway).
  const areas = allAreas.filter((a) => a.active && areaAllowed(access, a.id));
  const choice = useAreaChoice(areas);
  const area = choice.area;
  const units = floorUnits(allTables).filter((u) => tableAllowed(access, u.table));
  const here = units.filter((u) => !area || u.table.area_id === area.id);
  const tablesHere = here.flatMap(unitTables);
  // Every row of a unit leads to it: a split table and its parts, a lead and the tables joined to it.
  const unitOf = new Map(here.flatMap((u) => unitRows(u).map((x) => [x.id, u])));
  // The plan gets every table of the area: a split table with its parts (drawn inside it), and both
  // tables of a joined pair (the one that follows shows its lead's state). The table this waiter is
  // seating shows its guests before the order exists.
  const onPlan = here.flatMap(unitRows).map((x) => (x.id === draftTable && !x.order_guests ? { ...x, order_guests: draftGuests } : x));
  const leadOf = (table) => (table.joined_to_id && allTables.find((x) => x.id === table.joined_to_id)) || table;

  // Mine: I hold the table, or its order is mine. A joined table is as taken as its lead.
  const isTaken = (picked) => {
    const table = leadOf(picked);
    return table.order_id ? table.order_waiter_id !== userId : !!table.locked_by && table.locked_by !== userId;
  };
  const counts = {
    all: tablesHere.length,
    free: tablesHere.filter((x) => x.status === 'free').length,
    occupied: tablesHere.filter(occupied).length,
    ready: tablesHere.filter((x) => x.status === 'ready').length,
  };
  const shows = (table) => (filter === 'free' ? table.status === 'free' : filter === 'occupied' ? occupied(table) : filter === 'ready' ? table.status === 'ready' : true);
  const dim = (table) => filter !== 'all' && !(unitOf.has(table.id) ? unitTables(unitOf.get(table.id)) : [table]).some(shows);
  const sheetTable = sheetId ? allTables.find((x) => x.id === sheetId) : null;
  const splitUnit = splitId ? units.find((u) => u.kind === 'split' && u.table.id === splitId) : null;
  const freeIn = (list) => list.flatMap(unitTables).filter((x) => x.status === 'free').length;

  const refuse = (message) => toast(message, { icon: 'lock-outline', tone: 'error' });

  // A free table first asks how many guests sit down.
  const askGuests = (table) => setSeating({ table, guests: Math.min(2, table.seats || 2) });
  const seat = async (table, guests = null) => {
    setBusyId(table.id);
    try {
      await seatAt(table, router, guests);
    } catch (err) {
      if (err.code === 'taken') refuse(err.message); // someone else got there first
      else toast(err.message, { icon: 'alert-circle-outline', tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  // Why this waiter cannot use a table, or null when they can.
  const blocked = (table) => {
    if (table.order_id) return table.order_waiter_id !== userId ? `Served by ${table.order_waiter_name ?? 'another waiter'}` : null;
    return table.locked_by && table.locked_by !== userId ? `Taken by ${table.locked_by_name}` : null;
  };

  // A tap opens what is at the table: a free table asks how many guests sit down, a busy table
  // opens its order (where more items are added), a split table shows its parts. A table joined
  // to another stands for its whole group.
  const tap = (picked) => {
    if (picked.status === 'split') return setSplitId(picked.id);
    setSplitId(null);
    const table = leadOf(picked);
    const why = blocked(table);
    if (why) return refuse(why);
    if (!table.order_id) return askGuests(table);
    return router.push(TABLES_PATHS.order(table.order_id));
  };
  // A long press opens what can be done with the table: split, merge, transfer.
  const hold = (picked) => {
    setSplitId(null);
    const table = leadOf(picked);
    const why = blocked(table);
    if (why) return refuse(why);
    return setSheetId(table.id);
  };

  return (
    <Screen header={<AppHeader />} gap={0}>
      <Txt size={24} weight={600} accessibilityRole="header" style={{ marginBottom: 8 }}>
        Floor Plan
      </Txt>
      <AreaPicker {...choice.picker} count={(a) => `${freeIn(units.filter((u) => u.table.area_id === a.id))} free`} />
      <View style={{ height: 12 }} />
      <Segments
        options={FILTERS.map((f) => ({ value: f.key, label: `${f.label} ${counts[f.key]}`, said: `${f.label}, ${counts[f.key]}`, line: f.line }))}
        value={filter}
        onChange={setFilter}
      />
      <View style={{ height: 12 }} />

      {!synced ? (
        <Skeleton height={456} radius={24} />
      ) : here.length === 0 ? (
        <EmptyState art="table" title={areas.length === 0 ? 'No tables assigned to you' : 'No tables in this area'} text="Ask your manager to assign you tables." />
      ) : (
        <>
          <FloorPlan tables={onPlan} now={now} onPress={tap} onLongPress={hold} isTaken={isTaken} busyId={busyId} dim={dim} showAmount={false} />
          <Small center style={{ paddingTop: 12 }}>
            {filter !== 'all' && tablesHere.filter(shows).length === 0
              ? `No ${FILTERS.find((f) => f.key === filter).label.toLowerCase()} tables here right now.`
              : 'Hold a table to split, merge or transfer it'}
          </Small>
        </>
      )}

      <TableSheet table={sheetTable} onClose={() => setSheetId(null)} paths={TABLES_PATHS} />
      <BottomSheet visible={!!splitUnit} onClose={() => setSplitId(null)} title={splitUnit ? tableName(splitUnit.table.label) : ''} subtitle="Split into parts. Tap a part to open it, hold it for more.">
        {splitUnit ? (
          <TableGroupCard
            unit={splitUnit}
            now={now}
            isMine={(x) => !isTaken(x)}
            isTaken={isTaken}
            busyId={busyId}
            shakes={{}}
            onPressTable={(part) => {
              setSplitId(null);
              tap(part);
            }}
            onLongPressTable={(part) => {
              setSplitId(null);
              hold(part);
            }}
            onChange={() => {
              setSplitId(null);
              router.push(TABLES_PATHS.split(splitUnit.table.id));
            }}
          />
        ) : null}
      </BottomSheet>
      <BottomSheet
        visible={!!seating}
        onClose={() => setSeating(null)}
        title={seating ? `Seat guests at ${tableName(seating.table.label)}` : ''}
        subtitle={seating ? [allAreas.find((a) => a.id === seating.table.area_id)?.name, plural(seating.table.seats, 'seat')].filter(Boolean).join(' · ') : undefined}
        footer={
          <Button
            icon="users"
            iconSize={22}
            title={seating ? `Seat ${plural(seating.guests, 'guest')}` : 'Seat'}
            onPress={() => {
              const { table, guests } = seating;
              setSeating(null);
              seat(table, guests);
            }}
          />
        }
      >
        {seating ? <Stepper large name={seating.guests === 1 ? 'guest' : 'guests'} value={seating.guests} min={1} max={99} onChange={(guests) => setSeating((s) => ({ ...s, guests }))} /> : null}
      </BottomSheet>
    </Screen>
  );
}
