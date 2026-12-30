import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useCan } from '../../../src/store/auth';
import { useNow, minutesSince } from '../../../src/lib/useNow';
import { money, orderLabel, plural, elapsed, tableName } from '../../../src/lib/format';
import { onFloor, isOpen, itemCount, unavailableItems, TYPE_LABEL } from '../../../src/lib/orders';
import { floorUnits, unitTables, unitRows, groupLabel } from '../../../src/lib/units';
import { MANAGER_PATHS } from '../../../src/lib/paths';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Small } from '../../../src/components/Txt';
import { Button } from '../../../src/components/Button';
import { SearchField } from '../../../src/components/Lists';
import { ListState } from '../../../src/components/Feedback';
import { Skeleton } from '../../../src/components/Skeleton';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { TableGroupCard } from '../../../src/components/TableCard';
import { TableSheet } from '../../../src/components/TableSheet';
import { FloorPlan } from '../../../src/components/FloorPlan';
import { Glyph } from '../../../src/components/Glyph';
import { Segments, ViewToggle } from '../../../src/components/Kit';
import { NO_FILTER, TableFilterSheet, filterCount, narrows, tableShown } from '../../../src/components/TableFilters';
import { useManyFloors } from '../../../src/components/AreaPicker';
import { toast } from '../../../src/store/toast';
import { useNoteArea } from '../../../src/store/floorNote';
import { useDesk } from '../../../src/lib/desk';
import { DeskOrders } from '../../../src/screens/desk/Orders';

const VIEWS = [
  { value: 'floor', glyph: 'floor-view', label: 'Floor view' },
  { value: 'list', glyph: 'list-view', label: 'List view' },
];

// The states a table can be in, with the colour of the line under each. A table waiting for its
// food to be served is Ready, not Occupied, so the four add up.
const STATES = [
  { key: 'all', label: 'All', line: 'quietLine', test: () => true },
  { key: 'free', label: 'Free', line: 'amber', test: (x) => x.status === 'free' },
  { key: 'occupied', label: 'Occupied', line: 'primary', test: (x) => !['free', 'ready', 'split'].includes(x.status) },
  { key: 'ready', label: 'Ready', line: 'success', test: (x) => x.status === 'ready' },
];

// How a table's row looks in the list: its square, and its state in coloured words.
const LOOK = {
  free: { tile: 'fill', label: 'text', word: 'textSecondary', title: 'Free' },
  ready: { tile: 'success', label: 'onSolid', word: 'successText', title: 'Ready to serve' },
  needs_payment: { tile: 'primaryTint', label: 'orangeInk', word: 'orangeInk', title: 'Bill asked' },
  paid: { tile: 'successTint', label: 'successText', word: 'successText', title: 'Paid' },
  stuck: { tile: 'errorTint', label: 'errorText', word: 'errorText', title: 'Dish unavailable' },
  busy: { tile: 'primaryTint', label: 'text', word: 'orangeInk', title: 'Occupied' },
};

// What the filter narrows to, in a few words: "Main Hall", "Ground Floor", "3 areas", "All areas".
function placeWords(filter, areas, floors) {
  if (!filter.areaIds || filter.areaIds.length === areas.length) return areas.length === 1 ? areas[0].name : floors.length > 1 ? 'All floors' : 'All areas';
  const chosen = areas.filter((a) => filter.areaIds.includes(a.id));
  if (chosen.length === 1) return chosen[0].name;
  const floor = floors.find((f) => chosen.every((a) => a.floor_id === f.id) && areas.filter((a) => a.floor_id === f.id).length === chosen.length);
  return floor ? floor.name : `${chosen.length} areas`;
}

// One table in the list: its number, its state, guests and waiter, the bill and how long it has run.
function TableRow({ table, order, now, first, onPress, onLongPress }) {
  const t = useTheme();
  const stuck = order && isOpen(order) && unavailableItems(order).length > 0; // a dish the kitchen cannot make
  const look = LOOK[stuck ? 'stuck' : LOOK[table.status] ? table.status : 'busy'];
  const free = table.status === 'free';
  const seats = table.seats + (table.joined || []).reduce((n, j) => n + j.seats, 0);
  const waiter = table.order_waiter_name?.split(' ')[0];
  const sub = free ? plural(seats, 'seat') : [table.order_guests ? plural(table.order_guests, 'guest') : null, waiter].filter(Boolean).join(' · ') || plural(seats, 'seat');
  const minutes = !free && table.order_created_at ? elapsed(minutesSince(table.order_created_at, now)) : null;
  const amount = !free && table.order_total > 0 ? money(table.order_total) : null;
  const label = groupLabel(table);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`${tableName(label)}, ${look.title}, ${sub}${amount ? `, ${amount}` : ''}${minutes ? `, ${minutes}` : ''}`}
      accessibilityHint="Hold for split, merge and transfer"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: first ? 0 : t.hair, borderTopColor: t.c.line, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ minWidth: 44, height: 44, paddingHorizontal: label.length > 4 ? 8 : 0, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[look.tile] }}>
        <Txt size={14} weight={600} color={look.label} tabular numberOfLines={1} allowFontScaling={false}>
          {label}
        </Txt>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={14} weight={600} color={look.word} numberOfLines={1}>
          {look.title}
        </Txt>
        <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
          {sub}
        </Txt>
      </View>
      {amount || minutes ? (
        <View style={{ alignItems: 'flex-end' }}>
          {amount ? (
            <Txt size={14} weight={600} tabular>
              {amount}
            </Txt>
          ) : null}
          {minutes ? (
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {minutes}
            </Txt>
          ) : null}
        </View>
      ) : null}
      <Glyph name="chevron-right" size={18} color="textSecondary" />
    </Pressable>
  );
}

// A white card of rows (the list view), with a heading above it when more than one is shown.
function Block({ title, note, children }) {
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingTop: 6 }}>
          <Txt size={15} weight={600} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </Txt>
          {note ? (
            <Txt size={12} weight={500} color="textSecondary">
              {note}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

// Tables (the manager's floor, boards M2, M3 and M3b):
//   Floor view  the plan of each dining area in view, the tables in a word: Free, Occupied, Bill
//               asked, Ready. Tables that do not match the tab or the search are faded.
//   List view   a row per table of the areas in view, searchable by table or waiter.
// The filter (areas, a floor at a time, kinds of table, seats and waiters) and the tabs serve both. Tapping a busy
// table opens its order; holding a table opens what can be done with it (Split, Merge, Transfer), as
// on the waiter's floor plan. Takeaway and delivery orders have no table: they are listed under it.
export default function TablesPage() {
  return useDesk() ? <DeskOrders /> : <TablesScreen />;
}

function TablesScreen() {
  const t = useTheme();
  const router = useRouter();
  const allAreas = useLive((s) => s.areas);
  const allFloors = useLive((s) => s.floors);
  const allTables = useLive((s) => s.tables);
  const liveOrders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const mayManage = useCan('orders.manage');
  const manyFloors = useManyFloors();
  const now = useNow();
  const [view, setView] = useState('floor');
  const [state, setState] = useState('all');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(null); // null until chosen: the first area
  const [filtering, setFiltering] = useState(false);
  const [sheetId, setSheetId] = useState(null); // the table whose actions are open
  const [splitId, setSplitId] = useState(null); // the split table whose parts are open

  const areas = allAreas.filter((a) => a.active);
  const floors = allFloors.filter((f) => f.active !== false);
  // At first one dining area is in view (the first), as on the design; the filter opens the rest.
  const applied = filter ?? (areas.length > 1 ? { ...NO_FILTER, areaIds: [areas[0].id] } : NO_FILTER);
  const inView = tableShown(applied);
  // After a move, a merge or a split the plan turns to the area where it happened.
  useNoteArea((id) => {
    if (applied.areaIds && !applied.areaIds.includes(id)) setFilter({ ...applied, areaIds: [id] });
  });
  const areasInView = areas.filter((a) => !applied.areaIds || applied.areaIds.includes(a.id));
  const units = floorUnits(allTables);
  const unitOf = new Map(units.flatMap((u) => unitRows(u).map((x) => [x.id, u])));
  const test = STATES.find((s) => s.key === state)?.test ?? (() => true);
  const words = query.trim().toLowerCase();
  // A table matches the search by its number (4, T4, Table 4) or its waiter's name.
  const matches = (x) => {
    if (!words) return true;
    const lead = (x.joined_to_id && allTables.find((y) => y.id === x.joined_to_id)) || x;
    return [groupLabel(lead), tableName(lead.label), lead.order_waiter_name].some((w) => String(w ?? '').toLowerCase().includes(words));
  };
  const passes = (x) => test(x) && matches(x);

  // Every unit in view, and the tables that carry a state (the counts on the tabs).
  const unitsInView = units.filter((u) => unitTables(u).some(inView));
  const counted = unitsInView.flatMap(unitTables).filter(inView);
  const count = (key) => counted.filter(STATES.find((s) => s.key === key).test).length;
  const total = unitsInView.length;

  // Dishes ready to be served at each order (the plan says "2 ready").
  const readyAt = new Map(liveOrders.map((o) => [o.id, o.items.filter((i) => i.status === 'ready').reduce((n, i) => n + (Number(i.qty) || 1), 0)]));
  const withReady = (x) => (x.order_id && readyAt.get(x.order_id) ? { ...x, order_ready: readyAt.get(x.order_id) } : x);

  const sheetTable = sheetId ? allTables.find((x) => x.id === sheetId) : null;
  const splitUnit = splitId ? units.find((u) => u.kind === 'split' && u.table.id === splitId) : null;
  // A tap opens what is at the table: a split table its parts, a busy table its order. A joined
  // table stands for its whole group.
  const tapTable = (table) => {
    if (table.status === 'split') return setSplitId(table.id);
    setSplitId(null);
    const lead = (table.joined_to_id && allTables.find((x) => x.id === table.joined_to_id)) || table;
    if (lead.order_id) return router.push(MANAGER_PATHS.order(lead.order_id));
    return toast(`${tableName(groupLabel(lead))} is free. Hold it to split or merge it.`, { icon: 'information-outline' });
  };
  // A long press opens what can be done with the table.
  const holdTable = (table) => {
    setSplitId(null);
    setSheetId(table.joined_to_id || table.id);
  };

  const header = (
    <AppHeader
      title="Tables"
      subtitle={areas.length ? `${plural(total, 'table')} · ${placeWords(applied, areas, floors)}` : undefined}
      right={<ViewToggle options={VIEWS} value={view} onChange={setView} />}
    />
  );
  const controls = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search table or waiter" short="Search tables" filter={areas.length ? { on: filterCount(filter ?? applied), onPress: () => setFiltering(true) } : undefined} />
      <Segments options={STATES.map((s) => ({ value: s.key, label: `${s.label} ${count(s.key)}`, said: `${s.label}, ${count(s.key)}`, line: s.line }))} value={state} onChange={setState} />
    </View>
  );
  const hint = (
    <Small center style={{ paddingHorizontal: 16, paddingTop: 12 }}>
      Tap a busy table to open its order. Hold a table to split, merge or transfer it.
    </Small>
  );
  const sheets = (
    <>
      <TableFilterSheet visible={filtering} onClose={() => setFiltering(false)} value={applied} onApply={setFilter} floors={floors} areas={areas} tables={allTables} />
      <TableSheet table={sheetTable} onClose={() => setSheetId(null)} paths={MANAGER_PATHS} />
      <BottomSheet visible={!!splitUnit} onClose={() => setSplitId(null)} footer={<Button title="Close" variant="secondary" onPress={() => setSplitId(null)} />}>
        {splitUnit ? (
          <TableGroupCard
            unit={splitUnit}
            now={now}
            showAmount
            onPressTable={tapTable}
            onLongPressTable={holdTable}
            onChange={
              mayManage
                ? () => {
                    setSplitId(null);
                    router.push(MANAGER_PATHS.split(splitUnit.table.id));
                  }
                : undefined
            }
          />
        ) : null}
      </BottomSheet>
    </>
  );
  const areaTitle = (area) => (manyFloors && area.floor_name ? `${area.floor_name} · ${area.name}` : area.name);
  const several = areasInView.length > 1;

  if (!synced) {
    return (
      <Screen header={header}>
        {controls}
        <Skeleton height={456} radius={24} />
      </Screen>
    );
  }
  if (areas.length === 0) {
    return (
      <Screen header={header}>
        <ListState empty art="table" title="No dining areas yet" text="Add your first dining area and its tables under More, Tables." />
      </Screen>
    );
  }

  // ---------- Floor view ----------
  if (view === 'floor') {
    const filtered = state !== 'all' || !!words || narrows(applied);
    // Faded: a table none of whose parts match the tab, the search and the filter.
    const dim = filtered
      ? (x) => {
          const unit = unitOf.get(x.id);
          return !(unit && !x.parent_table_id ? unitTables(unit) : [x]).some((y) => inView(y) && passes(y));
        }
      : undefined;
    const lit = counted.filter(passes);
    // With several areas in view, the ones where nothing matches are left out: what is looked for comes first.
    const plans = areasInView
      .map((area) => ({ area, tables: allTables.filter((x) => x.active && x.area_id === area.id) }))
      .filter((p) => p.tables.length > 0 && (!filtered || !lit.length || lit.some((x) => x.area_id === p.area.id)));
    return (
      <Screen header={header}>
        {controls}
        {plans.length === 0 ? (
          <ListState empty art="table" title={areasInView.length === 1 ? `No tables in ${areasInView[0].name}` : 'No tables here'} text="Add tables to this area under More, Tables." />
        ) : (
          <View style={{ gap: 16 }}>
            {plans.map(({ area, tables }) => {
              const here = units.filter((u) => u.table.area_id === area.id).flatMap(unitTables);
              const plan = <FloorPlan key={area.id} tables={tables.map(withReady)} now={now} onPress={tapTable} onLongPress={holdTable} dim={dim} brief notes />;
              return several ? (
                <Block key={area.id} title={areaTitle(area)} note={`${here.filter((x) => x.status === 'free').length} free of ${here.length}`}>
                  {plan}
                </Block>
              ) : (
                plan
              );
            })}
            {filtered && lit.length === 0 ? (
              <Small center style={{ paddingHorizontal: 16 }}>
                {words ? `No table matches “${query.trim()}”.` : narrows(applied) ? 'No table here matches the filter.' : `No ${STATES.find((s) => s.key === state).label.toLowerCase()} tables here right now.`}
              </Small>
            ) : null}
          </View>
        )}
        {plans.length > 0 ? hint : null}
        {sheets}
      </Screen>
    );
  }

  // ---------- List view ----------
  const rowsOf = (area) => allTables.filter((x) => x.active && x.area_id === area.id && x.status !== 'split' && !x.joined_to_id && inView(x) && passes(x));
  const blocks = areasInView.map((area) => ({ area, rows: rowsOf(area) })).filter((b) => b.rows.length > 0);
  // Orders without a table belong to no area, kind of table or seats: shown unless a tab or the filter narrows the list.
  const tableless = state !== 'all' || narrows(applied) ? [] : liveOrders.filter((o) => onFloor(o) && o.type !== 'dine_in' && (!words || orderLabel(o).toLowerCase().includes(words)));

  return (
    <Screen header={header}>
      {controls}
      {blocks.length === 0 ? (
        <ListState empty art={words ? 'find' : 'table'} title="No tables here" text={words ? 'Try another table number or waiter.' : 'Choose another tab, or change the filter.'} />
      ) : (
        <View style={{ gap: 16 }}>
          {blocks.map(({ area, rows }) => (
            <Block key={area.id} title={several ? areaTitle(area) : null} note={several ? plural(rows.length, 'table') : null}>
              <View style={[{ paddingHorizontal: 16, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline]}>
                {rows.map((table, i) => (
                  <TableRow
                    key={table.id}
                    table={table}
                    order={table.order_id ? liveOrders.find((o) => o.id === table.order_id) : null}
                    now={now}
                    first={i === 0}
                    onPress={() => tapTable(table)}
                    onLongPress={() => holdTable(table)}
                  />
                ))}
              </View>
            </Block>
          ))}
        </View>
      )}

      {tableless.length > 0 ? (
        <View style={{ paddingTop: 16 }}>
          <Block title="Takeaway and delivery" note={plural(tableless.length, 'order')}>
            <View style={[{ paddingHorizontal: 16, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline]}>
              {tableless.map((order, i) => (
                <Pressable
                  key={order.id}
                  onPress={() => router.push(MANAGER_PATHS.order(order.id))}
                  accessibilityRole="button"
                  accessibilityLabel={`${orderLabel(order)}, ${TYPE_LABEL[order.type]}, order ${order.number}, ${money(order.total)}`}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? t.hair : 0, borderTopColor: t.c.line, opacity: pressed ? 0.6 : 1 })}
                >
                  <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
                    <Glyph name={order.type === 'delivery' ? 'delivery' : 'bag'} size={20} color="primary" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt size={14} weight={600} numberOfLines={1}>
                      {orderLabel(order)}
                    </Txt>
                    <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
                      {`${TYPE_LABEL[order.type]} · #${order.number} · ${plural(itemCount(order), 'item')}`}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt size={14} weight={600} tabular>
                      {money(order.total)}
                    </Txt>
                    <Txt size={12} weight={500} color="textSecondary" tabular>
                      {elapsed(minutesSince(order.created_at, now))}
                    </Txt>
                  </View>
                  <Glyph name="chevron-right" size={18} color="textSecondary" />
                </Pressable>
              ))}
            </View>
          </Block>
        </View>
      ) : null}
      {blocks.length > 0 ? hint : null}
      {sheets}
    </Screen>
  );
}
