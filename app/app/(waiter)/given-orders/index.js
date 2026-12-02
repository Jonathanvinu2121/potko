import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLive } from '../../../src/store/live';
import { useNow } from '../../../src/lib/useNow';
import { orderLabel, plural } from '../../../src/lib/format';
import { isOpen, onFloor, itemCount, itemsWith, orderTile, readyItems, unavailableItems, TYPE_ICON } from '../../../src/lib/orders';
import { areaAllowed } from '../../../src/lib/access';
import { useAuth } from '../../../src/store/auth';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Tabs } from '../../../src/components/Lists';
import { Group } from '../../../src/components/Card';
import { Head, ListRow, Tile } from '../../../src/components/Rows';
import { ListState } from '../../../src/components/Feedback';
import { EmptyState } from '../../../src/components/EmptyState';
import { Age } from '../../../src/components/TimerChip';
import { OrderTags } from '../../../src/components/OrderTags';
import { AreaPicker, useAreaChoice } from '../../../src/components/AreaPicker';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'dine_in', label: 'Dine-in' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'takeaway', label: 'Takeaway' },
];

// Where an order stands for the waiter. Orders that need the waiter come first (something
// unavailable, something ready), then paid tables to close, then the rest.
const GROUPS = [
  { key: 'needs', title: 'Needs you', icon: 'bell-outline' },
  { key: 'paid', title: 'Paid', icon: 'cash-check' },
  { key: 'kitchen', title: 'In the kitchen', icon: 'pot-steam-outline' },
  { key: 'served', title: 'Served', icon: 'room-service-outline' },
];
const groupOf = (order) => {
  if (!isOpen(order)) return 'paid';
  if (unavailableItems(order).length || readyItems(order).length) return 'needs';
  return itemsWith(order, 'sent', 'accepted', 'preparing').length ? 'kitchen' : 'served';
};

// Every order this waiter has open, and paid tables not yet closed, each with its state. The list
// can be narrowed to a floor and a dining area. Tap one to see and change it.
export default function GivenOrders() {
  const router = useRouter();
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [filter, setFilter] = useState('all');
  const access = useAuth((s) => s.user?.access);
  const allAreas = useLive((s) => s.areas);
  const areas = allAreas.filter((a) => a.active && areaAllowed(access, a.id));
  const place = useAreaChoice(areas, { allowAll: true });
  const narrowed = !!place.floor || !!place.area;

  const urgency = (o) => (unavailableItems(o).length ? 0 : 1);
  const open = orders.filter(onFloor).sort((a, b) => urgency(a) - urgency(b) || new Date(a.created_at) - new Date(b.created_at));
  // Takeaway and delivery have no table, so they show only while every floor is in view.
  const inPlace = (o) => (o.type === 'dine_in' ? !narrowed || place.areaIds.includes(o.area_id) : !narrowed);
  const visible = open.filter((o) => (filter === 'all' || o.type === filter) && inPlace(o));

  const row = (order) => {
    const paid = !isOpen(order);
    return (
      <ListRow
        key={order.id}
        top
        left={<Tile text={order.type === 'dine_in' ? order.table_label : undefined} icon={order.type === 'dine_in' ? undefined : TYPE_ICON[order.type]} tone={orderTile(order)} />}
        title={orderLabel(order)}
        sub={`#${order.number} · ${plural(itemCount(order), 'item')}${order.type === 'dine_in' && order.area_name ? ` · ${order.area_name}` : ''}`}
        right={<Age since={order.created_at} now={now} plain={paid} />}
        label={`${orderLabel(order)}, order ${order.number}`}
        onPress={() => router.push(`/given-orders/${order.id}`)}
      >
        <OrderTags order={order} style={{ marginTop: 4 }} />
        {paid ? (
          <Txt size={13} weight={600} color="success" style={{ paddingTop: 4 }}>
            {order.type === 'dine_in' ? 'Close the table when the guests leave.' : 'Complete the order.'}
          </Txt>
        ) : null}
      </ListRow>
    );
  };

  return (
    <Screen header={<AppHeader title="Given Orders" />}>
      <View style={{ gap: 10 }}>
        <AreaPicker {...place.picker} />
        <Tabs options={FILTERS.map((f) => ({ value: f.key, label: f.label }))} value={filter} onChange={setFilter} />
      </View>

      {!synced ? (
        <View style={{ paddingTop: 20 }}>
          <ListState loading rows={3} rowHeight={84} />
        </View>
      ) : visible.length === 0 ? (
        <EmptyState
          art="slip"
          title={open.length === 0 ? 'No open orders' : 'None of this type'}
          text={open.length === 0 ? 'Orders you send to the kitchen are listed here until the table is closed.' : 'Choose another filter to see the rest.'}
        />
      ) : (
        GROUPS.map((g) => {
          const mine = visible.filter((o) => groupOf(o) === g.key);
          return mine.length === 0 ? null : (
            <View key={g.key}>
              <Head title={g.title} icon={g.icon} style={{ paddingTop: 18, paddingBottom: 8 }} />
              <Group inset={78}>{mine.map(row)}</Group>
            </View>
          );
        })
      )}
    </Screen>
  );
}
