// The floor of a waiter, for the phone's Floor Plan and the tablet's Tables page: the tables they
// serve (the server sends no others), one dining area at a time, live; which of them a filter leaves
// out; who may use a table; and seating guests at a free one.
import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { useDraft } from '../store/draft';
import { useNoteArea } from '../store/floorNote';
import { toast } from '../store/toast';
import { useAreaChoice } from '../components/AreaPicker';
import { areaAllowed, tableAllowed } from './access';
import { seatAt } from './seating';
import { floorUnits, unitRows, unitTables } from './units';

export const FLOOR_STATES = [
  { key: 'all', label: 'All', line: 'quietLine' },
  { key: 'free', label: 'Free', line: 'amber' },
  { key: 'occupied', label: 'Occupied', line: 'primary' },
  { key: 'ready', label: 'Ready', line: 'success' },
];
const occupied = (table) => table.status !== 'free';

// How many tables this waiter could seat somebody at, in all their dining areas.
export function useFreeTables() {
  const access = useAuth((s) => s.user?.access);
  const tables = useLive((s) => s.tables);
  const areas = useLive((s) => s.areas);
  return floorUnits(tables)
    .filter((u) => tableAllowed(access, u.table) && areas.some((a) => a.id === u.table.area_id && a.active && areaAllowed(access, a.id)))
    .flatMap(unitTables)
    .filter((x) => x.status === 'free').length;
}

//   onBusy  a table with this waiter's order was tapped
export function useWaiterFloor({ onBusy }) {
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const access = useAuth((s) => s.user?.access);
  const allTables = useLive((s) => s.tables);
  const allAreas = useLive((s) => s.areas);
  const synced = useLive((s) => s.synced);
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
  // After a move, a merge or a split the plan turns to the area where it happened.
  useNoteArea((id) => choice.picker.onChange({ floorId: allAreas.find((a) => a.id === id)?.floor_id ?? null, areaId: id }));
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
  const dim = (table) => filter !== 'all' && !(!table.parent_table_id && unitOf.has(table.id) ? unitTables(unitOf.get(table.id)) : [table]).some(shows);
  const sheetTable = sheetId ? allTables.find((x) => x.id === sheetId) : null;
  const splitUnit = splitId ? units.find((u) => u.kind === 'split' && u.table.id === splitId) : null;
  const freeIn = (a) => units.filter((u) => u.table.area_id === a.id).flatMap(unitTables).filter((x) => x.status === 'free').length;

  const refuse = (message) => toast(message, { icon: 'lock-outline', tone: 'error' });

  // A free table first asks how many guests sit down.
  const askGuests = (table) => setSeating({ table, guests: Math.min(2, table.seats || 2) });
  const seat = async () => {
    const { table, guests } = seating;
    setSeating(null);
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

  // A tap opens what is at the table: a free table asks how many guests sit down, a busy one its
  // order (where more items are added), a split table shows its parts. A table joined to another
  // stands for its whole group.
  const tap = (picked) => {
    if (picked.status === 'split') return setSplitId(picked.id);
    setSplitId(null);
    const table = leadOf(picked);
    const why = blocked(table);
    if (why) return refuse(why);
    return table.order_id ? onBusy(table) : askGuests(table);
  };
  // A long press opens what can be done with the table: transfer, merge, split.
  const hold = (picked) => {
    setSplitId(null);
    const table = leadOf(picked);
    const why = blocked(table);
    if (why) return refuse(why);
    return setSheetId(table.id);
  };

  return {
    synced,
    areas,
    area,
    picker: choice.picker,
    here,
    onPlan,
    counts,
    filter,
    setFilter,
    shown: tablesHere.filter(shows).length,
    dim,
    isTaken,
    freeIn,
    busyId,
    tap,
    hold,
    sheetTable,
    closeSheet: () => setSheetId(null),
    splitUnit,
    closeSplit: () => setSplitId(null),
    seating,
    setGuests: (guests) => setSeating((s) => ({ ...s, guests })),
    closeSeating: () => setSeating(null),
    seat,
  };
}
