import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useCan } from '../../../src/store/auth';
import { useNow, minutesSince } from '../../../src/lib/useNow';
import { money, orderLabel, plural, duration, elapsed, tableName } from '../../../src/lib/format';
import { onFloor, isOpen, itemCount, orderTile, unavailableItems, TABLE_STATUS, TYPE_ICON, TYPE_LABEL } from '../../../src/lib/orders';
import { floorUnits, unitTables, groupLabel } from '../../../src/lib/units';
import { MANAGER_PATHS } from '../../../src/lib/paths';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { H, Small } from '../../../src/components/Txt';
import { Chip } from '../../../src/components/Chip';
import { Button } from '../../../src/components/Button';
import { Group } from '../../../src/components/Card';
import { ListRow, Sec, Tile, WORD } from '../../../src/components/Rows';
import { ChipRow, Tabs, SearchField } from '../../../src/components/Lists';
import { ListState } from '../../../src/components/Feedback';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { TableCard, TableGroupCard } from '../../../src/components/TableCard';
import { TableSheet } from '../../../src/components/TableSheet';
import { FloorPlan } from '../../../src/components/FloorPlan';
import { AreaSelect, AreaMultiSelect, useAreaChoice, useAreasChoice, useManyFloors } from '../../../src/components/AreaPicker';
import { toast } from '../../../src/store/toast';

const VIEWS = [
  { value: 'floor', label: 'Floor View' },
  { value: 'list', label: 'List View' },
];

// The states a table can be in, as chips. A table belongs to one state; VIP is a kind of table.
const CHIPS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'free', label: 'Available', test: (x) => x.status === 'free' },
  { key: 'occupied', label: 'Occupied', test: (x) => !['free', 'needs_payment', 'split'].includes(x.status) },
  { key: 'vip', label: 'VIP', test: (x) => x.kind === 'vip' },
  { key: 'bill', label: 'Bill Requested', test: (x) => x.status === 'needs_payment' },
];

// "Preparing · 12 min", "Bill requested · ₹1,850", "Available": how a table is read out.
function statusText(table, now) {
  const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
  if (table.status === 'free') return status.label;
  if (table.status === 'needs_payment') return `${status.label} · ${money(table.order_total)}`;
  return table.order_created_at ? `${status.label} · ${duration(minutesSince(table.order_created_at, now))}` : status.label;
}

// Tables (the manager's floor):
//   Floor View  one dining area at a time (the dropdown), its room plan with coloured tables
//   List View   the tables of any mix of dining areas (ticked in the dropdown), searchable, each
//               with its state
// Both are narrowed by the same chips. Tapping a busy table opens its order; holding a table opens
// what can be done with it (Split, Merge, Transfer), as on the waiter's Tables screen. Takeaway and
// delivery orders have no table: they are listed under the tables.
export default function TablesScreen() {
  const t = useTheme();
  const router = useRouter();
  const allAreas = useLive((s) => s.areas);
  const allTables = useLive((s) => s.tables);
  const liveOrders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const mayManage = useCan('orders.manage');
  const manyFloors = useManyFloors();
  const now = useNow();
  const across = useWindowDimensions().width >= breakpoints.desktop; // a tablet on its side: the choices stand in the header
  const [view, setView] = useState('floor');
  const [chip, setChip] = useState('all');
  const [query, setQuery] = useState('');
  const [sheetId, setSheetId] = useState(null); // the table whose actions are open
  const [splitId, setSplitId] = useState(null); // the split table whose parts are open
  const [width, setWidth] = useState(0);

  const areas = allAreas.filter((a) => a.active);
  const floorChoice = useAreaChoice(areas);
  const listChoice = useAreasChoice(areas);
  const units = floorUnits(allTables);
  const test = CHIPS.find((c) => c.key === chip)?.test ?? (() => true);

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
  const hint = (
    <Small center style={{ paddingHorizontal: 16 }}>
      Tap a busy table to open its order. Hold a table to split, merge or transfer it.
    </Small>
  );

  const views = <Tabs options={VIEWS} value={view} onChange={setView} />;
  const freeOf = (a) => {
    const tables = units.filter((u) => u.table.area_id === a.id).flatMap(unitTables);
    return `${tables.filter((x) => x.status === 'free').length} free of ${tables.length}`;
  };
  const picker = areas.length === 0 ? null : view === 'floor' ? <AreaSelect {...floorChoice.picker} count={freeOf} /> : <AreaMultiSelect {...listChoice.picker} />;
  const header = (
    <AppHeader
      title="Tables"
      right={
        across ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginRight: 12 }}>
            <View style={{ width: 300 }}>{views}</View>
            {picker ? <View style={{ width: 270 }}>{picker}</View> : null}
          </View>
        ) : null
      }
    />
  );
  const choices = across ? null : (
    <>
      {views}
      {picker}
    </>
  );
  const chips = (list) => (
    <ChipRow>
      {CHIPS.map((c) => (
        <Chip key={c.key} label={`${c.label} ${list.filter(c.test).length}`} selected={chip === c.key} onPress={() => setChip(c.key)} />
      ))}
    </ChipRow>
  );
  const sheets = (
    <>
      <TableSheet table={sheetTable} onClose={() => setSheetId(null)} paths={MANAGER_PATHS} />
      <BottomSheet visible={!!splitUnit} onClose={() => setSplitId(null)} footer={<Button title="Close" variant="secondary" onPress={() => setSplitId(null)} />}>
        {splitUnit ? (
          <TableGroupCard
            unit={splitUnit}
            now={now}
            showAmount
            onPressTable={tapTable}
            onLongPressTable={holdTable}
            onChange={mayManage ? () => { setSplitId(null); router.push(MANAGER_PATHS.split(splitUnit.table.id)); } : undefined}
          />
        ) : null}
      </BottomSheet>
    </>
  );

  // ---------- Floor View ----------
  if (view === 'floor') {
    const area = floorChoice.area;
    const inArea = area ? units.filter((u) => u.table.area_id === area.id) : [];
    const visible = inArea.filter((u) => unitTables(u).some(test));
    const areaTables = area ? allTables.filter((x) => x.active && x.area_id === area.id) : [];
    const asPlan = areaTables.some((x) => x.pos_x != null) && chip === 'all';
    const gapX = 8;
    const columns = width >= 560 ? Math.max(t.d.columns, Math.floor(width / 150)) : t.d.columns;
    const cell = width ? Math.floor((width - gapX * (columns - 1)) / columns) : 0;
    const groupWidth = width >= 560 ? Math.floor((width - 10) / 2) : width;
    const singles = visible.filter((u) => u.kind === 'single');
    const groups = visible.filter((u) => u.kind !== 'single');
    return (
      <Screen header={header}>
        <View style={{ gap: 10 }}>
          {choices}
          {inArea.length > 0 ? chips(inArea.flatMap(unitTables)) : null}

          {!synced ? (
            <ListState loading rows={2} rowHeight={150} />
          ) : asPlan ? (
            <FloorPlan tables={areaTables} now={now} onPress={tapTable} onLongPress={holdTable} />
          ) : (
            <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ gap: 14, paddingTop: 4 }}>
              {groups.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {groups.map((unit) => (
                    <View key={unit.key} style={{ width: groupWidth || '100%' }}>
                      <TableGroupCard unit={unit} now={now} showAmount onPressTable={tapTable} onLongPressTable={holdTable} onChange={mayManage && unit.kind === 'split' ? () => router.push(MANAGER_PATHS.split(unit.table.id)) : undefined} />
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gapX, rowGap: 6 }}>
                {cell
                  ? singles.map((unit) => (
                      <View key={unit.key} style={{ width: cell }}>
                        <TableCard table={unit.table} width={cell} now={now} showAmount onPress={() => tapTable(unit.table)} onLongPress={() => holdTable(unit.table)} />
                      </View>
                    ))
                  : null}
              </View>
            </View>
          )}
          {synced && visible.length > 0 ? hint : null}
        </View>
        {!synced ? null : !area ? (
          <ListState empty art="table" title="No dining areas yet" text="Add your first dining area and its tables under More, Tables." />
        ) : inArea.length === 0 ? (
          <ListState empty art="table" title={`No tables in ${area.name}`} text="Add tables to this area under More, Tables." />
        ) : visible.length === 0 ? (
          <ListState empty art="table" title="No tables in this state" text="Choose another chip to see the rest." />
        ) : null}
        {sheets}
      </Screen>
    );
  }

  // ---------- List View ----------
  const areaIds = listChoice.areaIds;
  const narrowed = !listChoice.all;
  const words = query.trim().toLowerCase();
  const listed = allTables
    .filter((x) => x.active && x.status !== 'split' && !x.joined_to_id && (!narrowed || areaIds.includes(x.area_id)))
    .filter((x) => !words || groupLabel(x).toLowerCase().includes(words));
  const rows = listed.filter(test);
  const tableless = narrowed ? [] : liveOrders.filter((o) => onFloor(o) && o.type !== 'dine_in');

  const row = (table) => {
    const order = table.order_id ? liveOrders.find((o) => o.id === table.order_id) : null;
    const stuck = order && isOpen(order) && unavailableItems(order).length > 0; // a dish the kitchen cannot make
    const status = TABLE_STATUS[table.status] ?? TABLE_STATUS.free;
    const seats = table.seats + (table.joined || []).reduce((n, j) => n + j.seats, 0);
    const vip = table.kind === 'vip';
    const first = table.order_created_at ? elapsed(minutesSince(table.order_created_at, now)) : table.status !== 'free' && table.order_guests ? plural(table.order_guests, 'guest') : vip ? 'VIP' : null;
    const second = table.order_total > 0 ? money(table.order_total) : null;
    return (
      <ListRow
        key={table.id}
        left={<Tile text={groupLabel(table)} tone={stuck ? 'error' : status.tile} />}
        title={<H color={stuck ? 'error' : table.status === 'free' ? 'text' : WORD[status.tone]}>{stuck ? 'Dish unavailable' : status.label}</H>}
        sub={[plural(seats, 'seat'), table.area_name, vip ? 'VIP' : null].filter(Boolean).join(' · ')}
        right={
          first || second ? (
            <View style={{ alignItems: 'flex-end' }}>
              {first ? <Small tabular>{first}</Small> : null}
              {second ? <Small tabular>{second}</Small> : null}
            </View>
          ) : null
        }
        chevron
        label={`${groupLabel(table)}, ${statusText(table, now)}`}
        onPress={() => tapTable(table)}
        onLongPress={() => holdTable(table)}
      />
    );
  };

  return (
    <Screen header={header}>
      <View style={{ gap: 10 }}>
        {choices}
        {chips(listed)}
        <SearchField value={query} onChangeText={setQuery} placeholder="Search table number..." />
      </View>

      {!synced ? (
        <View style={{ paddingTop: 16 }}>
          <ListState loading rowHeight={68} />
        </View>
      ) : rows.length === 0 ? (
        <ListState empty art={words ? 'find' : 'table'} title="No tables here" text={words ? 'Try another table number.' : 'Choose another chip or dining area.'} />
      ) : (
        areas.map((area) => {
          const here = rows.filter((x) => x.area_id === area.id);
          return here.length === 0 ? null : (
            <View key={area.id}>
              <Sec title={`${manyFloors && area.floor_name ? `${area.floor_name} · ` : ''}${area.name}`} style={{ paddingTop: 20, paddingBottom: 8 }} />
              <Group inset={78}>{here.map(row)}</Group>
            </View>
          );
        })
      )}

      {synced && tableless.length > 0 ? (
        <View>
          <Sec title="Takeaway and Delivery" style={{ paddingTop: 20, paddingBottom: 8 }} />
          <Group inset={78}>
            {tableless.map((order) => (
              <ListRow
                key={order.id}
                left={<Tile icon={TYPE_ICON[order.type]} tone={orderTile(order)} />}
                title={orderLabel(order)}
                sub={`${TYPE_LABEL[order.type]} · #${order.number} · ${plural(itemCount(order), 'item')}`}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <Small tabular>{elapsed(minutesSince(order.created_at, now))}</Small>
                    <Small tabular>{money(order.total)}</Small>
                  </View>
                }
                chevron
                label={`${orderLabel(order)}, order ${order.number}`}
                onPress={() => router.push(`/orders/${order.id}`)}
              />
            ))}
          </Group>
        </View>
      ) : null}
      {synced && rows.length > 0 ? <View style={{ paddingTop: 14 }}>{hint}</View> : null}
      {sheets}
    </Screen>
  );
}
