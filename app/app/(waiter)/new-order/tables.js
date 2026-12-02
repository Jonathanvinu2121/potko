import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../../src/theme';
import { useAuth } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { useDraft } from '../../../src/store/draft';
import { useNow } from '../../../src/lib/useNow';
import { toast } from '../../../src/store/toast';
import { plural, tableName } from '../../../src/lib/format';
import { areaAllowed, tableAllowed } from '../../../src/lib/access';
import { floorUnits, unitTables } from '../../../src/lib/units';
import { seatAt } from '../../../src/lib/seating';
import { TABLES_PATHS } from '../../../src/lib/paths';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Small } from '../../../src/components/Txt';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { Tabs } from '../../../src/components/Lists';
import { TableCard, TableGroupCard } from '../../../src/components/TableCard';
import { TableSheet } from '../../../src/components/TableSheet';
import { AreaPicker, useAreaChoice } from '../../../src/components/AreaPicker';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Stepper } from '../../../src/components/Stepper';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'free', label: 'Free' },
  { key: 'occupied', label: 'Occupied' },
  { key: 'ready', label: 'Ready' },
];
const occupied = (table) => table.status !== 'free';

// The tables this waiter serves, live, one dining area at a time, each drawn as a table with its
// chairs. Only the waiter's own tables reach this screen (the server sends no others).
//   Tap a table    a free table asks how many guests, becomes yours and its order starts; one of
//                  your tables with an order opens that order.
//   Hold a table   Split Table, Merge Table, Transfer Table.
// A table that is split shows its parts side by side; each part is tapped and held like a table.
export default function Tables() {
  const t = useTheme();
  const router = useRouter();
  const userId = useAuth((s) => s.user?.id);
  const access = useAuth((s) => s.user?.access);
  const allTables = useLive((s) => s.tables);
  const allAreas = useLive((s) => s.areas);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null); // the table being taken right now
  const [shakes, setShakes] = useState({}); // table id -> counter, bumped to shake that table
  const [sheetId, setSheetId] = useState(null); // the table whose actions are open
  const [width, setWidth] = useState(0);
  const draftTable = useDraft((s) => (s.addTo ? null : s.table?.id ?? null));
  const draftGuests = useDraft((s) => s.guests);
  const [seating, setSeating] = useState(null); // { table, guests } while "How many guests?" is open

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

  // Mine: I hold the table, or its order is mine.
  const isMine = (table) => table.locked_by === userId || (!!table.order_id && table.order_waiter_id === userId);
  const isTaken = (table) => (table.order_id ? table.order_waiter_id !== userId : !!table.locked_by && table.locked_by !== userId);
  const counts = {
    all: tablesHere.length,
    free: tablesHere.filter((x) => x.status === 'free').length,
    occupied: tablesHere.filter(occupied).length,
    ready: tablesHere.filter((x) => x.status === 'ready').length,
  };
  const shows = (table) => (filter === 'free' ? table.status === 'free' : filter === 'occupied' ? occupied(table) : filter === 'ready' ? table.status === 'ready' : true);
  const visible = here.filter((u) => unitTables(u).some(shows));
  const sheetTable = sheetId ? allTables.find((x) => x.id === sheetId) : null;
  const freeIn = (list) => list.flatMap(unitTables).filter((x) => x.status === 'free').length;

  const refuse = (table, message) => {
    setShakes((s) => ({ ...s, [table.id]: (s[table.id] || 0) + 1 }));
    toast(message, { icon: 'lock-outline', tone: 'error' });
  };

  // A free table first asks how many guests sit down.
  const askGuests = (table) => setSeating({ table, guests: Math.min(2, table.seats || 2) });
  const seat = async (table, guests = null) => {
    setBusyId(table.id);
    try {
      await seatAt(table, router, guests);
    } catch (err) {
      if (err.code === 'taken') refuse(table, err.message); // someone else got there first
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
  // opens its order (where more items are added).
  const tap = (table) => {
    const why = blocked(table);
    if (why) return refuse(table, why);
    if (!table.order_id) return askGuests(table);
    return router.push(TABLES_PATHS.order(table.order_id));
  };
  // A long press opens what can be done with the table: split, merge, transfer.
  const hold = (table) => {
    const why = blocked(table);
    if (why) return refuse(table, why);
    return setSheetId(table.id);
  };

  // Columns follow the layout density on a phone and grow with the screen on tablets and desktops.
  const gapX = 8;
  const columns = width >= breakpoints.tablet - 140 ? Math.max(t.d.columns, Math.floor(width / 150)) : t.d.columns;
  const cell = width ? Math.floor((width - gapX * (columns - 1)) / columns) : 0;
  const groupWidth = width >= 560 ? Math.floor((width - 12) / 2) : width;
  const singles = visible.filter((u) => u.kind === 'single');
  const groups = visible.filter((u) => u.kind !== 'single');

  return (
    <Screen header={<AppHeader title="Tables" back subtitle={choice.picker.floors.length <= 1 && areas.length === 1 ? area?.name : undefined} />}>
      <View style={{ gap: 10 }}>
        <AreaPicker {...choice.picker} count={(a) => `${freeIn(units.filter((u) => u.table.area_id === a.id))} free`} />
        <Tabs options={FILTERS.map((f) => ({ value: f.key, label: `${f.label} ${counts[f.key]}` }))} value={filter} onChange={setFilter} />

        <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ gap: 14, paddingTop: 4 }}>
          {!synced ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gapX, rowGap: 12 }}>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <Skeleton key={n} height={104} width={cell || '30%'} radius={t.radius.card} />
              ))}
            </View>
          ) : (
            <>
              {groups.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {groups.map((unit) => (
                    <View key={unit.key} style={{ width: groupWidth || '100%' }}>
                      <TableGroupCard
                        unit={unit}
                        now={now}
                        isMine={isMine}
                        isTaken={isTaken}
                        busyId={busyId}
                        shakes={shakes}
                        onPressTable={tap}
                        onLongPressTable={hold}
                        onChange={unit.kind !== 'split' ? undefined : () => router.push(TABLES_PATHS.split(unit.table.id))}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gapX, rowGap: 6 }}>
                {cell
                  ? singles.map((unit) => (
                      <View key={unit.key} style={{ width: cell }}>
                        <TableCard
                          table={unit.table.id === draftTable && !unit.table.order_guests ? { ...unit.table, order_guests: draftGuests } : unit.table}
                          width={cell}
                          mine={isMine(unit.table)}
                          taken={isTaken(unit.table)}
                          busy={busyId === unit.table.id}
                          now={now}
                          shakeKey={shakes[unit.table.id]}
                          onPress={() => tap(unit.table)}
                          onLongPress={() => hold(unit.table)}
                        />
                      </View>
                    ))
                  : null}
              </View>
            </>
          )}
        </View>

        {synced && visible.length > 0 ? (
          <Small center style={{ paddingTop: 8 }}>
            Hold a table to split, merge or transfer it
          </Small>
        ) : null}
      </View>

      {synced && visible.length === 0 ? (
        <EmptyState
          art="table"
          title={filter !== 'all' ? `No ${FILTERS.find((f) => f.key === filter).label.toLowerCase()} tables here` : areas.length === 0 ? 'No tables assigned to you' : 'No tables in this area'}
          text={filter === 'all' ? 'Ask your manager to assign you tables.' : 'Choose another filter to see the rest.'}
        />
      ) : null}

      <TableSheet table={sheetTable} onClose={() => setSheetId(null)} paths={TABLES_PATHS} />
      <BottomSheet
        visible={!!seating}
        onClose={() => setSeating(null)}
        title={seating ? `Seat guests at ${tableName(seating.table.label)}` : ''}
        subtitle={seating ? `How many guests are sitting down? ${plural(seating.table.seats, 'seat')}.` : undefined}
        footer={
          <Button
            title={seating ? `Seat ${plural(seating.guests, 'Guest')}` : 'Seat'}
            onPress={() => {
              const { table, guests } = seating;
              setSeating(null);
              seat(table, guests);
            }}
          />
        }
      >
        {seating ? (
          <View style={{ alignItems: 'center', paddingVertical: 16 }}>
            <Stepper large name="guests" value={seating.guests} min={1} max={99} onChange={(guests) => setSeating((s) => ({ ...s, guests }))} />
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}
