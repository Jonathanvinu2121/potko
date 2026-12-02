import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../src/theme';
import { useAuth, useCan } from '../../src/store/auth';
import { useLive } from '../../src/store/live';
import { useMenu } from '../../src/store/menu';
import { api } from '../../src/lib/api';
import { useNow, minutesSince } from '../../src/lib/useNow';
import { money, count, orderLabel, duration, tableName, plural, clock } from '../../src/lib/format';
import { isOpen, APPROVAL_TYPES } from '../../src/lib/orders';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt, H, Small, Title } from '../../src/components/Txt';
import { Card, Group } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { Head, ListRow } from '../../src/components/Rows';
import { Skeleton } from '../../src/components/Skeleton';
import { IconTile } from '../../src/components/Picture';
import { Kpi } from '../../src/components/Bits';
import { Ring } from '../../src/components/Ring';
import { PlateArt, BagArt, CarArt } from '../../src/components/OrderArt';
import { GettingStarted } from '../../src/components/GettingStarted';

const greeting = (hour) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
const hours = (time) => {
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

// One number of the day, and the change against yesterday at this time (shown only when there is
// something to compare with). Two to a row, so a day's sales (₹1,23,456) always fits whole.
function Today({ label, value, now, before }) {
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null;
  return <Kpi label={label} value={value} under={change === null ? undefined : `${change >= 0 ? '↑' : '↓'} ${Math.abs(change)}%`} spoken={change === null ? undefined : `${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% on yesterday`} tone={change === null ? undefined : change >= 0 ? 'successText' : 'errorText'} style={{ flexBasis: '40%' }} />;
}

// One way to order: Dine-in, Takeaway, Delivery.
function Service({ art, label, text, sub }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: 16, paddingBottom: 14, paddingHorizontal: 4 }}>
      {art}
      <H center style={{ paddingTop: 8 }}>
        {label}
      </H>
      <Small center>{text}</Small>
      {sub ? <Small center>{sub}</Small> : null}
    </View>
  );
}

// Overview: is the restaurant running normally, and what needs the manager's attention?
// A place to glance at and jump from. The orders themselves live under Tables.
export default function Overview() {
  const t = useTheme();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const settings = useAuth((s) => s.restaurant?.settings);
  const orders = useLive((s) => s.orders);
  const approvals = useLive((s) => s.approvals);
  const liveTables = useLive((s) => s.tables);
  // Whole tables only: a split table counts once, and it is in use while any part is.
  const wholeTables = liveTables.filter((x) => x.active && !x.parent_table_id);
  const tablesAll = wholeTables.length;
  const tablesBusy = wholeTables.filter((x) => (x.status === 'split' ? liveTables.some((p) => p.parent_table_id === x.id && p.status !== 'free') : x.status !== 'free')).length;
  const decides = useCan('approvals.decide');
  const collects = useCan('payments.collect');
  const menuItems = useMenu((s) => s.items);
  const loadMenu = useMenu((s) => s.load);
  const now = useNow();
  const [data, setData] = useState(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  // The day's numbers come from paid bills, so they are read again each time the screen is
  // opened and whenever a bill is settled.
  const paidCount = orders.filter((o) => o.paid_at).length;
  useFocusEffect(
    useCallback(() => {
      api('/overview')
        .then(setData)
        .catch(() => {});
    }, [paidCount]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  const open = orders.filter(isOpen);
  const delayAfter = settings?.kitchen_delay_minutes ?? 15;
  const attention = [];

  // Kitchen delays: a dish sent to the kitchen and still not ready after the set time.
  for (const order of open) {
    const waiting = order.items.filter((i) => ['sent', 'accepted', 'preparing'].includes(i.status));
    if (waiting.length === 0) continue;
    const longest = Math.max(...waiting.map((i) => minutesSince(i.created_at, now)));
    if (longest >= delayAfter) {
      attention.push({ key: `delay-${order.id}`, icon: 'clock-alert-outline', tone: 'error', title: `Kitchen delay · ${orderLabel(order)}`, text: `Order #${order.number} · ${waiting.length} dish${waiting.length === 1 ? '' : 'es'} waiting ${duration(longest)}`, to: `/orders/${order.id}`, weight: 1000 + longest });
    }
  }
  if (decides) {
    for (const a of approvals) {
      const kind = APPROVAL_TYPES[a.type] ?? APPROVAL_TYPES.discount;
      attention.push({ key: `approval-${a.id}`, icon: kind.icon, tone: kind.tone, title: `${kind.title} waiting`, text: `${a.table_label ? tableName(a.table_label) : `Order #${a.order_number}`} · asked by ${a.requested_by_name} ${duration(minutesSince(a.created_at, now))} ago`, to: `/payments/approval/${a.id}`, weight: 900 + minutesSince(a.created_at, now) });
    }
  }
  for (const order of open.filter((o) => o.bill_requested_at)) {
    attention.push({ key: `bill-${order.id}`, icon: 'receipt-text-outline', tone: 'warning', title: `Bill requested · ${orderLabel(order)}`, text: `Order #${order.number} · ${money(order.total)} · waiting ${duration(minutesSince(order.bill_requested_at, now))}`, to: collects ? `/payments/bill/${order.id}` : `/orders/${order.id}`, weight: 500 + minutesSince(order.bill_requested_at, now) });
  }
  for (const order of open) {
    const stuck = order.items.filter((i) => i.status === 'unavailable');
    if (stuck.length) attention.push({ key: `unavailable-${order.id}`, icon: 'close-circle-outline', tone: 'error', title: `Kitchen could not make ${stuck.length === 1 ? stuck[0].name_snapshot : `${stuck.length} dishes`}`, text: `${orderLabel(order)} · the waiter must replace or remove ${stuck.length === 1 ? 'it' : 'them'}`, to: `/orders/${order.id}`, weight: 400 });
  }
  for (const item of menuItems.filter((m) => !m.available)) {
    attention.push({ key: `stock-${item.id}`, icon: 'food-off-outline', tone: 'neutral', title: `Switched off: ${item.name}`, text: 'Waiters cannot order it until it is switched on again', to: `/more/menu/item?id=${item.id}`, weight: 10 });
  }
  attention.sort((a, b) => b.weight - a.weight);
  const [allShown, setAllShown] = useState(false);
  const shownAttention = allShown ? attention : attention.slice(0, 4);
  const occupancy = tablesAll ? Math.round((tablesBusy / tablesAll) * 100) : 0;
  const ofType = (type) => open.filter((o) => o.type === type);
  const dineIn = ofType('dine_in');

  const date = new Date(now);
  const service = data?.service;
  const today = data?.today;
  const before = data?.previous;
  const wide = width >= breakpoints.tablet - 20; // a tablet: what needs attention stands beside the numbers

  const numbers = (
    <View style={{ gap: 10 }}>
      {!data ? (
        <Skeleton height={176} radius={t.radius.hero} />
      ) : (
        <View
          accessible
          accessibilityLabel={`${service ? `${service.name}, ${service.live ? 'live' : 'up next'}, ${hours(service.from)} to ${hours(service.to)}` : 'No service right now'}. Table occupancy ${tablesBusy} of ${tablesAll} tables, ${occupancy}%`}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, paddingLeft: 22, paddingRight: 20, borderRadius: t.radius.hero, backgroundColor: t.c.primary }, t.outline]}
        >
          <View style={{ flex: 1, gap: 14 }}>
            <View>
              {service ? (
                <View style={{ alignSelf: 'flex-start', marginBottom: 10, minHeight: 24, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 12, backgroundColor: t.c.onPrimary }}>
                  <Txt size={13} weight={600} color="onSolid">
                    {service.live ? 'Live' : 'Up next'}
                  </Txt>
                </View>
              ) : null}
              <Title color="onPrimary">{service ? service.name : 'No service right now'}</Title>
              {service ? (
                <Txt weight={500} color="onPrimary" tabular>
                  {hours(service.from)} – {hours(service.to)}
                </Txt>
              ) : null}
            </View>
            <View>
              <Txt size={13} weight={600} color="onPrimary">
                Table Occupancy
              </Txt>
              <H color="onPrimary" tabular>
                {tablesBusy} / {tablesAll} tables
              </H>
            </View>
          </View>
          <Ring pct={occupancy} />
        </View>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Today label="Net Sales" value={today ? money(Math.round(today.net_sales)) : '—'} now={today?.net_sales} before={before?.net_sales} />
        <Today label="Orders" value={today ? count(today.orders) : '—'} now={today?.orders} before={before?.orders} />
        <Today label="Guests" value={today ? count(today.guests) : '—'} now={today?.guests} before={before?.guests} />
        <Today label="Avg Order" value={today ? money(Math.round(today.average_order)) : '—'} now={today?.average_order} before={before?.average_order} />
      </View>

      <Head title="Restaurant Service" icon="storefront-outline" style={{ paddingTop: 12 }} />
      <Group>
        <View style={{ flexDirection: 'row' }}>
          <Service art={<PlateArt />} label="Dine-in" text={plural(dineIn.length, 'table')} sub={plural(dineIn.reduce((n, o) => n + (o.guests || 0), 0), 'guest')} />
          <Service art={<CarArt size={44} />} label="Takeaway" text={plural(ofType('takeaway').length, 'order')} />
          <Service art={<BagArt size={44} />} label="Delivery" text={plural(ofType('delivery').length, 'order')} />
        </View>
      </Group>
    </View>
  );

  const needs = (
    <View style={{ gap: 4 }}>
      {/* The count is a badge, red while anything waits. */}
      <Head
        title="Attention"
        icon="bell-outline"
        badge={<Chip label={String(attention.length)} tone={attention.length ? 'error' : 'neutral'} style={{ alignSelf: 'center' }} />}
        link={attention.length > 4 ? { title: allShown ? 'Show Less' : 'View All', icon: allShown ? 'chevron-up' : undefined, label: allShown ? 'Show less of what needs attention' : 'View all that needs attention', onPress: () => setAllShown((v) => !v) } : undefined}
        style={{ paddingVertical: 6 }}
      />
      {attention.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24, paddingHorizontal: 24 }}>
          <IconTile icon="check-all" tone="success" />
          <Title center style={{ paddingTop: 12 }}>
            All caught up
          </Title>
          <Small center style={{ paddingTop: 4 }}>
            No kitchen delays, no requests waiting and no bills to settle.
          </Small>
        </Card>
      ) : (
        <Group inset={78}>
          {shownAttention.map((row) => (
            <ListRow key={row.key} left={<IconTile icon={row.icon} tone={row.tone} />} title={row.title} sub={row.text} chevron onPress={() => router.push(row.to)} />
          ))}
        </Group>
      )}
    </View>
  );

  return (
    <Screen
      header={
        <AppHeader
          title={`${greeting(date.getHours())}, ${user?.name?.split(' ')[0] ?? ''}`}
          subtitle={`${date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })} · ${clock(date)}`}
        />
      }
    >
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 12 }}>
        {/* A new restaurant's first steps; gone once they are done. */}
        <GettingStarted />
        {wide ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 24 }}>
            <View style={{ flex: 1 }}>{numbers}</View>
            <View style={{ flex: 1 }}>{needs}</View>
          </View>
        ) : (
          <>
            {numbers}
            {needs}
          </>
        )}
      </View>
    </Screen>
  );
}
