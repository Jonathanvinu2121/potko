// Orders & floor on a desktop (board A2): the plan of one dining area with what is happening at every
// table, or the same tables as a list; the orders without a table stand beneath.
import { useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLive } from '../../store/live';
import { useAuth, useCan } from '../../store/auth';
import { minutesSince, useNow } from '../../lib/useNow';
import { elapsed, money, orderLabel, plural, tableName } from '../../lib/format';
import { itemCount, onFloor, TYPE_LABEL } from '../../lib/orders';
import { floorUnits, groupLabel, unitRows, unitTables } from '../../lib/units';
import { MANAGER_PATHS } from '../../lib/paths';
import { toast } from '../../store/toast';
import { useNoteArea } from '../../store/floorNote';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { SearchField } from '../../components/Lists';
import { ListState } from '../../components/Feedback';
import { Skeleton } from '../../components/Skeleton';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { TableGroupCard } from '../../components/TableCard';
import { TableSheet } from '../../components/TableSheet';
import { FloorPlan } from '../../components/FloorPlan';
import { NO_FILTER, TableFilterSheet, filterCount, narrows, tableShown } from '../../components/TableFilters';
import { DeskButton, DeskTable, DropButton, DropMenu, Groove, Panel, PeachTile, Pill, Two } from '../../components/Desk';

const MOUSE = Platform.OS === 'web'; // the wide layout also runs in the app, on a large tablet
const BUSY = (x) => !['free', 'ready', 'split', 'needs_payment'].includes(x.status);
const STATES = [
  { key: 'all', label: 'All', line: 'quietLine', test: () => true },
  { key: 'free', label: 'Free', line: 'amber', test: (x) => x.status === 'free' },
  { key: 'busy', label: 'Busy', line: 'primary', test: BUSY },
  { key: 'bill', label: 'Bill asked', line: 'link', test: (x) => x.status === 'needs_payment' },
  { key: 'ready', label: 'Ready', line: 'success', test: (x) => x.status === 'ready' },
];
const STATE_PILL = { free: ['Free', 'warning'], ready: ['Ready to serve', 'success'], needs_payment: ['Bill asked', 'primary'], paid: ['Paid', 'success'], split: ['Split', 'neutral'] };
const has = (words, ...list) => list.some((x) => x != null && String(x).toLowerCase().includes(words));

export function DeskOrders() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const allAreas = useLive((s) => s.areas);
  const floors = useLive((s) => s.floors);
  const tables = useLive((s) => s.tables);
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const manages = useCan('orders.manage');
  const userId = useAuth((s) => s.user?.id);
  const now = useNow();
  const [view, setView] = useState('floor');
  const [state, setState] = useState('all');
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState(null); // an area's id, or 'all'; null until chosen: the first area
  const [filter, setFilter] = useState(NO_FILTER); // several areas at once, kinds of table, seats and waiters
  const [filtering, setFiltering] = useState(false);
  const [sheetId, setSheetId] = useState(null);
  const [splitId, setSplitId] = useState(null);

  const areas = allAreas.filter((a) => a.active);
  const area = place ?? areas[0]?.id;
  const areaIds = filter.areaIds ?? (area === 'all' || area == null ? null : [area]);
  const applied = { ...filter, areaIds };
  const inView = tableShown(applied);
  // After a move, a merge or a split the plan turns to the area where it happened.
  useNoteArea((id) => {
    if (!areaIds || areaIds.includes(id)) return;
    setPlace(id);
    setFilter({ ...filter, areaIds: null });
  });
  const areasInView = areas.filter((a) => !areaIds || areaIds.includes(a.id));
  // What the filter sheet was closed with. All areas, or a single one, is what the drop button beside
  // the search says; only several at once belong to the filter.
  const narrow = (chosen) => {
    const several = chosen.areaIds?.length > 1;
    if (!several) setPlace(chosen.areaIds ? chosen.areaIds[0] : 'all');
    setFilter({ ...chosen, areaIds: several ? chosen.areaIds : null });
  };
  const orderOf = (x) => (x.order_id ? orders.find((o) => o.id === x.order_id) : null);
  const words = query.trim().toLowerCase();
  // A table is found by its number, its waiter, its order's number, its guest or a dish on it.
  const matches = (x) => {
    if (!words) return true;
    const lead = (x.joined_to_id && tables.find((y) => y.id === x.joined_to_id)) || x;
    const o = orderOf(lead);
    return has(words, groupLabel(lead), tableName(lead.label), lead.order_waiter_name, o ? `#${o.number}` : null, o?.customer_name, ...(o?.items ?? []).map((i) => i.name_snapshot));
  };
  const test = STATES.find((s) => s.key === state).test;
  const passes = (x) => test(x) && matches(x);
  const units = floorUnits(tables);
  const unitOf = new Map(units.flatMap((u) => unitRows(u).map((x) => [x.id, u])));
  const counted = units.flatMap(unitTables).filter(inView);
  const count = (key) => counted.filter(STATES.find((s) => s.key === key).test).length;
  const ready = new Map(orders.map((o) => [o.id, o.items.filter((i) => i.status === 'ready').reduce((n, i) => n + i.qty, 0)]));
  const splitUnit = splitId ? units.find((u) => u.kind === 'split' && u.table.id === splitId) : null;

  const tap = (table) => {
    if (table.status === 'split') return setSplitId(table.id);
    setSplitId(null);
    const lead = (table.joined_to_id && tables.find((x) => x.id === table.joined_to_id)) || table;
    if (lead.order_id) return router.push(MANAGER_PATHS.order(lead.order_id));
    if (manages && (lead.status === 'free' || lead.locked_by === userId)) return router.push(`/orders/new?table=${lead.id}`);
    return toast(lead.locked_by_name ? `${lead.locked_by_name} is seating guests at ${tableName(groupLabel(lead))}.` : `${tableName(groupLabel(lead))} has no order.`, { icon: 'information-outline' });
  };
  const more = (table) => {
    setSplitId(null);
    setSheetId(table.joined_to_id || table.id);
  };

  const filtered = state !== 'all' || !!words || narrows(applied);
  const dim = filtered
    ? (x) => {
        const unit = unitOf.get(x.id);
        return !(unit && !x.parent_table_id ? unitTables(unit) : [x]).some((y) => inView(y) && passes(y));
      }
    : undefined;
  const lit = counted.filter(passes);
  const rows = tables.filter((x) => x.active && x.status !== 'split' && !x.joined_to_id && inView(x) && areasInView.some((a) => a.id === x.area_id) && passes(x));
  const apart = orders.filter((o) => onFloor(o) && o.type !== 'dine_in' && (!words || has(words, orderLabel(o), `#${o.number}`, o.customer_phone, o.waiter_name)));
  // With several areas in view, the ones where nothing matches are left out: what is looked for comes first.
  const plans = areasInView
    .map((a) => ({ area: a, tables: tables.filter((x) => x.active && x.area_id === a.id) }))
    .filter((p) => p.tables.length && (!filtered || !lit.length || lit.some((x) => x.area_id === p.area.id)));

  const menuOf = (x) => [
    x.order_id ? { label: 'Open order', glyph: 'receipt', onPress: () => tap(x) } : manages && x.status === 'free' ? { label: 'New order here', glyph: 'plus', onPress: () => tap(x) } : null,
    x.order_id && manages ? { label: 'Add items', glyph: 'cloche', onPress: () => router.push(`/orders/add/${x.order_id}`) } : null,
    { label: 'Split, merge or transfer', glyph: 'tables', onPress: () => more(x) },
  ];

  return (
    <Screen header={<AppHeader title="Orders & floor" crumbs={[{ label: 'Orders & floor' }]} right={manages ? <DeskButton variant="primary" glyph="plus" title="New order" onPress={() => router.push('/orders/new')} /> : undefined} />}>
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search table, order, guest or waiter" filter={{ on: filterCount(filter), onPress: () => setFiltering(true) }} />
          </View>
          {areas.length > 1 ? (
            <DropButton
              tall
              glyph="tables"
              label="Dining area"
              value={filter.areaIds ? null : area}
              placeholder={`${filter.areaIds?.length ?? 0} areas`}
              onChange={(v) => {
                setPlace(v);
                setFilter({ ...filter, areaIds: null });
              }}
              options={[...areas.map((a) => ({ value: a.id, label: a.name, note: floors.length > 1 ? a.floor_name : undefined })), { value: 'all', label: 'All areas' }]}
              style={{ width: 210 }}
            />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Groove label="Table state" value={state} onChange={setState} options={STATES.map((s) => ({ value: s.key, label: `${s.label} ${count(s.key)}`, line: s.line }))} />
          <Groove label="View" value={view} onChange={setView} options={[{ value: 'floor', label: 'Floor', glyph: 'floor-view' }, { value: 'list', label: 'List', glyph: 'list-view' }]} />
        </View>

        {!synced ? (
          <Skeleton height={560} radius={24} />
        ) : areas.length === 0 ? (
          <ListState empty art="table" title="No dining areas yet" text="Add your first dining area and its tables under Tables & floors." />
        ) : view === 'floor' ? (
          plans.length === 0 ? (
            <ListState empty art="table" title="No tables here" text="Add tables to this area under Tables & floors." />
          ) : (
            <>
              {plans.map(({ area: a, tables: list }) => (
                <View key={a.id} style={{ gap: 8 }}>
                  {areasInView.length > 1 ? (
                    <Txt size={15} weight={600} accessibilityRole="header">
                      {a.name}
                    </Txt>
                  ) : null}
                  <FloorPlan roomy={plans.length > 1 ? 480 : Math.max(520, height - 300)} brief tables={list.map((x) => (x.order_id && ready.get(x.order_id) ? { ...x, order_ready: ready.get(x.order_id) } : x))} now={now} onPress={tap} onLongPress={more} dim={dim} notes />
                </View>
              ))}
              <Txt size={12} weight={500} color="textSecondary">
                {filtered && !lit.length ? 'No table here matches. ' : ''}{MOUSE ? 'Click' : 'Tap'} a table to open its order{manages ? ', or a free one to start an order' : ''}. {MOUSE ? 'Right-click' : 'Hold it'} to split, merge or transfer it.
              </Txt>
            </>
          )
        ) : (
          <Panel pad={18} style={{ paddingVertical: 6 }}>
            <DeskTable
              label="Tables"
              rows={rows}
              empty="No table here matches."
              onRow={tap}
              rowLabel={(x) => `${tableName(groupLabel(x))}, ${(STATE_PILL[x.status] ?? ['Busy'])[0]}`}
              columns={[
                { key: 'table', title: 'Table', flex: 1.4, cell: (x) => <Two title={tableName(groupLabel(x))} sub={x.area_name} /> },
                { key: 'state', title: 'State', flex: 1, cell: (x) => { const [label, tone] = STATE_PILL[x.status] ?? ['Busy', 'primary']; return <Pill dot label={label} tone={tone} />; } },
                { key: 'guests', title: 'Guests', width: 90, cell: (x) => <Txt size={13} weight={500} tabular>{x.order_guests ? `${x.order_guests} of ${x.seats}` : plural(x.seats, 'seat')}</Txt> },
                { key: 'order', title: 'Order', width: 110, cell: (x) => { const o = orderOf(x); return o ? <Two title={`#${o.number}`} sub={plural(itemCount(o), 'item')} /> : <Txt size={13} color="hint">–</Txt>; } },
                { key: 'waiter', title: 'Waiter', flex: 1, cell: (x) => <Txt size={13} weight={500} numberOfLines={2}>{x.order_waiter_name ?? x.locked_by_name ?? '–'}</Txt> },
                { key: 'time', title: 'Time', width: 90, align: 'right', cell: (x) => <Txt size={13} weight={500} color="textSecondary" tabular>{x.order_created_at ? elapsed(minutesSince(x.order_created_at, now)) : '–'}</Txt> },
                { key: 'bill', title: 'Bill', width: 100, align: 'right', cell: (x) => <Txt size={14} weight={600} tabular>{x.order_total > 0 ? money(x.order_total) : '–'}</Txt> },
                { key: 'more', title: '', width: 40, align: 'right', cell: (x) => <DropMenu label={`More for ${tableName(groupLabel(x))}`} options={menuOf(x)} width={240} /> },
              ]}
            />
          </Panel>
        )}

        {synced && apart.length ? (
          <Panel title="Takeaway and delivery" sub="Orders without a table" right={<Pill label={plural(apart.length, 'order')} />}>
            <DeskTable
              label="Takeaway and delivery orders"
              rows={apart}
              onRow={(o) => router.push(MANAGER_PATHS.order(o.id))}
              rowLabel={(o) => `${orderLabel(o)}, ${TYPE_LABEL[o.type]}, order ${o.number}`}
              columns={[
                { key: 'who', title: 'For', flex: 1.6, cell: (o) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}><PeachTile glyph={o.type === 'delivery' ? 'delivery' : 'bag'} size={36} /><Two title={orderLabel(o)} sub={TYPE_LABEL[o.type]} /></View> },
                { key: 'no', title: 'Order', width: 110, cell: (o) => <Two title={`#${o.number}`} sub={plural(itemCount(o), 'item')} /> },
                { key: 'by', title: 'Taken by', flex: 1, cell: (o) => <Txt size={13} weight={500} numberOfLines={2}>{o.waiter_name}</Txt> },
                { key: 'ready', title: 'Kitchen', flex: 1, cell: (o) => (ready.get(o.id) ? <Pill dot label={`${ready.get(o.id)} ready`} tone="success" /> : o.items.some((i) => ['sent', 'accepted', 'preparing'].includes(i.status)) ? <Pill dot label="In the kitchen" tone="primary" /> : <Pill dot label="Served" />) },
                { key: 'time', title: 'Time', width: 90, align: 'right', cell: (o) => <Txt size={13} weight={500} color="textSecondary" tabular>{elapsed(minutesSince(o.created_at, now))}</Txt> },
                { key: 'bill', title: 'Bill', width: 100, align: 'right', cell: (o) => <Txt size={14} weight={600} tabular>{money(o.total)}</Txt> },
              ]}
            />
          </Panel>
        ) : null}
      </View>

      <TableFilterSheet visible={filtering} onClose={() => setFiltering(false)} value={applied} onApply={narrow} floors={floors.filter((f) => f.active !== false)} areas={areas} tables={tables} />
      <TableSheet table={sheetId ? tables.find((x) => x.id === sheetId) : null} onClose={() => setSheetId(null)} paths={MANAGER_PATHS} />
      <BottomSheet visible={!!splitUnit} onClose={() => setSplitId(null)} footer={<Button title="Close" variant="secondary" onPress={() => setSplitId(null)} />}>
        {splitUnit ? (
          <TableGroupCard
            unit={splitUnit}
            now={now}
            showAmount
            onPressTable={tap}
            onLongPressTable={more}
            onChange={
              manages
                ? () => {
                    setSplitId(null);
                    router.push(MANAGER_PATHS.split(splitUnit.table.id));
                  }
                : undefined
            }
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}
