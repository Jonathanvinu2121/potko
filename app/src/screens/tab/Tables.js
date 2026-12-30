// The floor of a waiter on a tablet (boards TabHome, TabHomePreview, TabHomeSeat): the dining areas as
// tabs, the plan of the open one filling the page, and beside it the order of the table that was tapped.
//   Tap a busy table   its order opens beside the plan; tap it again to close it
//   Tap a free table   asks how many guests sit down, then the menu
//   Hold a table       Transfer, Merge, Split
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLive } from '../../store/live';
import { useNow } from '../../lib/useNow';
import { useTablet } from '../../lib/tablet';
import { tableName } from '../../lib/format';
import { usePlaceNames } from '../../lib/places';
import { FLOOR_STATES, useWaiterFloor } from '../../lib/useWaiterFloor';
import { groupLabel } from '../../lib/units';
import { TABLES_PATHS } from '../../lib/paths';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { Segments } from '../../components/Kit';
import { FloorPlan } from '../../components/FloorPlan';
import { TableSheet } from '../../components/TableSheet';
import { SplitParts } from '../../components/SplitParts';
import { AreaPicker } from '../../components/AreaPicker';
import { TabHead } from '../../components/Tab';
import { SeatDialog } from './SeatDialog';
import { OrderPanel } from './OrderPanel';

export function TabTables() {
  const held = useTablet();
  const now = useNow();
  const orders = useLive((s) => s.orders);
  const tables = useLive((s) => s.tables);
  const [room, setRoom] = useState(0); // how high the plan may be
  const [openId, setOpenId] = useState(null); // the table whose order stands beside the plan
  const floor = useWaiterFloor({ onBusy: (table) => setOpenId((id) => (id === table.id ? null : table.id)) });
  const { areas, area } = floor;
  // The order may be paid or moved from another screen while it is open here.
  const open = openId ? tables.find((x) => x.id === openId && x.order_id && x.area_id === area?.id) : null;
  const close = () => setOpenId(null);

  const placeOf = usePlaceNames();
  const turnTo = (place) => {
    close();
    floor.setFilter('all');
    floor.picker.onChange(place);
  };

  // How many dishes stand ready at the pass for each order, written on its table.
  const ready = new Map(orders.map((o) => [o.id, o.items.filter((i) => i.status === 'ready').reduce((n, i) => n + i.qty, 0)]));
  const onPlan = floor.onPlan.map((x) => (x.order_id && ready.get(x.order_id) ? { ...x, order_ready: ready.get(x.order_id) } : x));
  const none = floor.filter !== 'all' && floor.shown === 0;
  const sub = open
    ? [placeOf(area.id), tableName(groupLabel(open))].join(' · ')
    : none
      ? `No ${FLOOR_STATES.find((f) => f.key === floor.filter).label.toLowerCase()} tables here right now`
      : `${areas.length === 1 ? `${area.name} · ` : ''}Tap a table to see its order, hold it to split, merge or transfer it`;

  return (
    <Screen fixed header={<AppHeader crumbs={[{ label: 'New order', href: '/new-order' }, { label: 'Dine-in' }]} />}>
      <TabHead title="Tables" sub={sub} />
      <AreaPicker {...floor.picker} free={floor.freeIn} onChange={turnTo} style={{ marginTop: 12 }} />
      <View style={{ height: 12 }} />
      <Segments
        options={FLOOR_STATES.map((f) => ({ value: f.key, label: `${f.label} ${floor.counts[f.key]}`, said: `${f.label}, ${floor.counts[f.key]}`, line: f.line }))}
        value={floor.filter}
        onChange={floor.setFilter}
      />
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 14, marginTop: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.height))}>
          {!floor.synced || !room ? (
            <Skeleton height={room || 480} radius={22} />
          ) : floor.here.length === 0 ? (
            <EmptyState art="table" title={areas.length === 0 ? 'No tables assigned to you' : 'No tables in this area'} text="Ask your manager to assign you tables." />
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <FloorPlan fill={room - 2} brief tables={onPlan} now={now} selectedId={open?.id} onPress={floor.tap} onLongPress={floor.hold} isTaken={floor.isTaken} busyId={floor.busyId} dim={floor.dim} showAmount={false} notes />
            </ScrollView>
          )}
        </View>
        {open ? <OrderPanel key={open.order_id} id={open.order_id} title="Table preview" width={held === 'wide' ? 400 : 358} onClose={close} /> : null}
      </View>

      <TableSheet table={floor.sheetTable} onClose={floor.closeSheet} paths={TABLES_PATHS} />
      <SplitParts floor={floor} now={now} paths={TABLES_PATHS} />
      <SeatDialog floor={floor} />
    </Screen>
  );
}
