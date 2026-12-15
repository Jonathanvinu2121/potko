import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useNow } from '../../../src/lib/useNow';
import { orderLabel, plural } from '../../../src/lib/format';
import { isOpen, onFloor, itemCount, itemsWith, readyItems, unavailableItems, TYPE_LABEL } from '../../../src/lib/orders';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { SearchField } from '../../../src/components/Lists';
import { ArrowDot, Segments } from '../../../src/components/Kit';
import { ListState } from '../../../src/components/Feedback';
import { EmptyState } from '../../../src/components/EmptyState';
import { Age } from '../../../src/components/TimerChip';
import { OrderTags } from '../../../src/components/OrderTags';

// Where an order is, each in one place: in the kitchen (accepted, preparing), ready to serve, its
// bill asked for, or paid and done. An order whose dishes are all served is under All only.
const STAGES = [
  { key: 'all', label: 'All', line: 'text' },
  { key: 'accepted', label: 'Accepted', line: 'textSecondary' },
  { key: 'preparing', label: 'Preparing', line: 'primary' },
  { key: 'ready', label: 'Ready', line: 'success' },
  { key: 'bill', label: 'Bill requested', line: 'orangeInk' },
  { key: 'done', label: 'Done', line: 'headSoft' },
];
const stageOf = (o) => {
  if (!isOpen(o)) return 'done';
  if (readyItems(o).length) return 'ready';
  if (o.bill_requested_at || o.paid_total > 0) return 'bill';
  if (itemsWith(o, 'preparing').length) return 'preparing';
  if (itemsWith(o, 'sent', 'accepted').length) return 'accepted';
  return null;
};

// Orders that need the waiter come first (something unavailable, something ready), then those in
// the kitchen, then served ones, then paid tables to close; the oldest first within each.
const rankOf = (o) => (!isOpen(o) ? 4 : unavailableItems(o).length ? 0 : readyItems(o).length ? 1 : itemsWith(o, 'sent', 'accepted', 'preparing').length ? 2 : 3);

// The drawing on an order's card: a dine-in table, a delivery, a takeaway.
const TILE = { dine_in: ['cutlery', 'primary', 'primaryTint'], delivery: ['scooter', 'rose', 'roseTint'], takeaway: ['bag-heart', 'amber', 'warningTint'] };

// Every order this waiter has open, and paid tables not yet closed. Search by table, dish, order
// number, area or kind of order; the bar below narrows them to one stage. Tap one to open it.
export default function GivenOrders() {
  const t = useTheme();
  const router = useRouter();
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [stage, setStage] = useState('all');
  const [query, setQuery] = useState('');

  const open = orders.filter(onFloor).sort((a, b) => rankOf(a) - rankOf(b) || new Date(a.created_at) - new Date(b.created_at));
  const q = query.trim().toLowerCase();
  const words = (o) =>
    [orderLabel(o), o.table_label, `#${o.number}`, o.area_name, o.floor_name, TYPE_LABEL[o.type], o.customer_name, o.car_number, ...o.items.map((i) => i.name_snapshot)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  const found = q ? open.filter((o) => words(o).includes(q)) : open;
  const count = (key) => (key === 'all' ? found.length : found.filter((o) => stageOf(o) === key).length);
  const visible = stage === 'all' ? found : found.filter((o) => stageOf(o) === stage);

  const card = (order) => {
    const paid = !isOpen(order);
    const ready = !paid && readyItems(order).length > 0;
    const [glyph, color, tone] = paid ? [TILE[order.type]?.[0] ?? 'cutlery', 'textSecondary', 'line'] : TILE[order.type] ?? TILE.dine_in;
    return (
      <Pressable
        key={order.id}
        onPress={() => router.push(`/given-orders/${order.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${orderLabel(order)}, order ${order.number}, ${plural(itemCount(order), 'item')}`}
        style={({ pressed }) => [
          { gap: 12, padding: 16, borderRadius: 20, backgroundColor: pressed ? t.c.fill : t.c.card },
          ready ? { borderWidth: 2, borderColor: t.c.success, padding: 15 } : t.edge,
          t.name === 'light' ? { boxShadow: ready ? '0px 6px 18px rgba(31, 157, 85, 0.12)' : '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null,
          t.outline,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tone] }}>
            <Glyph name={glyph} size={glyph === 'scooter' ? 26 : 22} color={color} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}>
              <Txt size={16} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {orderLabel(order)}
              </Txt>
              <Txt size={13} weight={600} color="textSecondary" tabular>
                Order #{order.number}
              </Txt>
            </View>
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: 2 }}>
              {[plural(itemCount(order), 'item'), order.type === 'dine_in' ? order.area_name : TYPE_LABEL[order.type]].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <Age since={order.created_at} now={now} plain={paid} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <OrderTags order={order} pills max={3} />
            {paid ? (
              <Txt size={13} weight={600} color="successText">
                {order.type === 'dine_in' ? 'Close the table when the guests leave.' : 'Complete the order.'}
              </Txt>
            ) : null}
          </View>
          <ArrowDot size={32} />
        </View>
      </Pressable>
    );
  };

  return (
    <Screen header={<AppHeader crumb="Orders" />}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={24} weight={600} accessibilityRole="header">
          Orders
        </Txt>
        {synced ? (
          <Txt size={12} weight={500} color="textSecondary" tabular>
            {open.length} active
          </Txt>
        ) : null}
      </View>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search item name or table name" short="Search table or dish" label="Search orders" style={{ marginTop: 12 }} />
      <View style={{ height: 12 }} />
      <Segments
        scroll
        ink="textMid"
        options={STAGES.map((s) => ({ value: s.key, label: `${s.label} ${count(s.key)}`, said: `${s.label}, ${count(s.key)}`, line: s.line }))}
        value={stage}
        onChange={setStage}
      />

      {!synced ? (
        <View style={{ paddingTop: 14 }}>
          <ListState loading rows={3} rowHeight={122} />
        </View>
      ) : visible.length === 0 ? (
        <EmptyState
          art="slip"
          title={open.length === 0 ? 'No open orders' : q ? 'No order matches' : 'Nothing here right now'}
          text={open.length === 0 ? 'Orders you send to the kitchen are listed here until the table is closed.' : q ? 'Try a table, a dish or an order number.' : 'Choose another stage to see the rest.'}
        />
      ) : (
        <View style={{ gap: 10, paddingTop: 14 }}>{visible.map(card)}</View>
      )}
    </Screen>
  );
}
