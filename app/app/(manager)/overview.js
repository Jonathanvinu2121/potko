import { useCallback, useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../src/theme';
import { useAuth, useCan } from '../../src/store/auth';
import { useLive } from '../../src/store/live';
import { useMenu } from '../../src/store/menu';
import { api } from '../../src/lib/api';
import { useNow, minutesSince } from '../../src/lib/useNow';
import { money, moneyShort, count, orderLabel, duration, tableName, plural } from '../../src/lib/format';
import { isOpen, APPROVAL_TYPES } from '../../src/lib/orders';
import { ROLE_LABEL } from '../../src/lib/roles';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt, Small, Title } from '../../src/components/Txt';
import { Card } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { Head } from '../../src/components/Rows';
import { Skeleton } from '../../src/components/Skeleton';
import { IconTile, ArrowDot } from '../../src/components/Kit';
import { Ring } from '../../src/components/Ring';
import { GettingStarted } from '../../src/components/GettingStarted';
import { ManagerDesk } from '../../src/screens/ManagerDesk';

const greeting = (hour) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
const hours = (time) => {
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};
// "2 h 43 m", "35 min": how long until a service ends or begins.
const span = (minutes) => {
  const m = Math.max(0, Math.round(minutes));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} m` : ''}`;
};

// The colours of a card's square, by what it is about.
const TILE = {
  primary: { bg: 'primaryTint', fg: 'primary' },
  error: { bg: 'errorTint', fg: 'errorText' },
  warning: { bg: 'warningTint', fg: 'warningText' },
  neutral: { bg: 'line', fg: 'textSecondary' },
};
const ASKED = { discount: 'Discount asked', cancel: 'Cancel asked', void: 'Void asked', refund: 'Refund asked' };
const ASKED_GLYPH = { discount: 'tag', cancel: 'cancel-circle', void: 'receipt-x', refund: 'cash' };

// The service running now (or the next one), how long it has left, and how full the tables are.
function NowCard({ service, left, busy, all }) {
  const t = useTheme();
  const pct = all ? Math.round((busy / all) * 100) : 0;
  const when = service ? `${hours(service.from)} – ${hours(service.to)} · ${service.live ? `${span(left)} left` : `starts in ${span(left)}`}` : null;
  return (
    <View
      accessible
      accessibilityLabel={`${service ? `${service.live ? 'Now' : 'Up next'}: ${service.name}, ${when}` : 'No service right now'}. ${busy} of ${all} tables busy, ${pct}%`}
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingLeft: 18, paddingRight: 16, borderRadius: t.radius.big, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: t.c.primaryTint },
        t.outline,
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        {service ? (
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 22, paddingHorizontal: 9, marginBottom: 6, borderRadius: t.radius.pill, backgroundColor: t.c.ink }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: service.live ? t.c.primary : t.c.switchOff }} />
            <Txt size={11} weight={600} color="onInk" allowFontScaling={false}>
              {service.live ? 'Now' : 'Up next'}
            </Txt>
          </View>
        ) : null}
        <Txt size={18} weight={600} numberOfLines={2}>
          {service ? service.name : 'No service right now'}
        </Txt>
        {when ? (
          <Txt size={12} weight={500} color="textSecondary" tabular style={{ paddingTop: 2 }}>
            {when}
          </Txt>
        ) : null}
        <Txt size={13} weight={600} tabular style={{ paddingTop: 6 }}>
          {busy} of {all} tables busy
        </Txt>
      </View>
      <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
        <Ring pct={pct} size={87} width={11} color={t.c.primary} track={t.c.primarySoft}>
          <View style={{ alignItems: 'center' }}>
            <Txt size={20} weight={600} tabular allowFontScaling={false}>
              {pct}%
            </Txt>
            <Txt size={11} weight={500} color="textSecondary" allowFontScaling={false}>
              busy
            </Txt>
          </View>
        </Ring>
      </View>
    </View>
  );
}

// One number of the day in the row of four, with a short line under it.
function Stat({ label, value, sub, tone = 'textSecondary', spoken }) {
  return (
    <View accessible accessibilityLabel={`${label} ${spoken ?? value}${sub ? `, ${sub.spoken ?? sub.text}` : ''}`} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 3 }}>
      <Txt size={11} weight={500} color="textSecondary" numberOfLines={1}>
        {label}
      </Txt>
      <Txt size={17} weight={600} tabular numberOfLines={1} style={{ letterSpacing: -0.3 }}>
        {value}
      </Txt>
      <Txt size={11} weight={600} color={tone} tabular numberOfLines={1}>
        {sub?.text ?? ' '}
      </Txt>
    </View>
  );
}

// The change against yesterday at this time, or a plain word when there is nothing to compare with.
function change(now, before, otherwise) {
  if (!(before > 0)) return { sub: { text: otherwise }, tone: 'textSecondary' };
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  return { sub: { text: `${up ? '↑' : '↓'} ${Math.abs(pct)}%`, spoken: `${up ? 'up' : 'down'} ${Math.abs(pct)}% on yesterday` }, tone: up ? 'text' : 'errorText' };
}

// Something that needs the manager: a square, what and where, a state, and an arrow to open it.
function AttentionCard({ row, onPress }) {
  const t = useTheme();
  const look = TILE[row.tone] ?? TILE.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.title}. ${row.sub}. ${row.chip.label}`}
      style={({ pressed }) => [
        { flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: t.radius.card, backgroundColor: pressed ? t.c.fill : t.c.card },
        t.lift,
        t.outline,
      ]}
    >
      <IconTile glyph={row.glyph} glyphSize={20} size={44} radius={12} tone={look.bg} color={look.fg} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={15} weight={600} numberOfLines={2}>
          {row.title}
        </Txt>
        <Txt size={13} weight={500} color="textSecondary" style={{ paddingTop: 2 }}>
          {row.sub}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 11 }}>
          <Chip label={row.chip.label} tone={row.chip.tone} style={{ minHeight: 28 }} />
          <View style={{ flex: 1 }} />
          <ArrowDot size={32} />
        </View>
      </View>
    </Pressable>
  );
}

// One way to order (Dine-in, Takeaway, Delivery) and how many are going.
function Way({ glyph, label, lines }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${lines.join(', ')}`} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
      <IconTile glyph={glyph} glyphSize={24} />
      <Txt size={14} weight={600} center style={{ paddingTop: 6 }}>
        {label}
      </Txt>
      <Txt size={12} weight={500} color="textSecondary" center tabular style={{ paddingTop: 4 }}>
        {lines.join('\n')}
      </Txt>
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
  const [allShown, setAllShown] = useState(false);
  // A desktop: the dashboard with everything on one page (ManagerDesk).
  const desk = useWindowDimensions().width >= 1180;

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  // The day's numbers come from paid bills, so they are read again each time the screen is
  // opened and whenever a bill is settled.
  const paidCount = orders.filter((o) => o.paid_at).length;
  const load = useCallback(() => {
    api('/overview')
      .then((d) => setData({ ...d, fetched: new Date().toISOString() }))
      .catch(() => {});
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [paidCount, load]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  // How long the service has left (or until the next one), counted down from when it was read;
  // read again when the service ends, so the card moves on to the next one.
  const service = data?.service ?? null;
  const gone = data ? minutesSince(data.fetched, now) : 0;
  const left = service ? Math.max(0, (service.live ? service.left : service.starts_in) ?? 0) - gone : 0;
  const over = !!service && (service.live ? service.left : service.starts_in) != null && left <= 0;
  useEffect(() => {
    if (over) load();
  }, [over, load]);

  const open = orders.filter(isOpen);
  const delayAfter = settings?.kitchen_delay_minutes ?? 15;
  const attention = [];

  // Kitchen delays: a dish sent to the kitchen and still not ready after the set time.
  for (const order of open) {
    const waiting = order.items.filter((i) => ['sent', 'accepted', 'preparing'].includes(i.status));
    if (waiting.length === 0) continue;
    const oldest = waiting.reduce((a, b) => (minutesSince(a.created_at, now) >= minutesSince(b.created_at, now) ? a : b));
    const longest = minutesSince(oldest.created_at, now);
    if (longest >= delayAfter) {
      const late = longest - delayAfter;
      attention.push({
        key: `delay-${order.id}`,
        glyph: 'clock',
        tone: 'error',
        title: `Kitchen delay · ${orderLabel(order)}`,
        sub: `${oldest.name_snapshot}${waiting.length > 1 ? ` +${waiting.length - 1}` : ''} · ${duration(longest)}, usually ${delayAfter}`,
        chip: { label: late < 1 ? 'Due now' : `Late by ${duration(late)}`, tone: 'error' },
        to: `/orders/${order.id}`,
        weight: 1000 + longest,
      });
    }
  }
  if (decides) {
    for (const a of approvals) {
      const kind = APPROVAL_TYPES[a.type] ?? APPROVAL_TYPES.discount;
      const p = a.payload || {};
      const mins = minutesSince(a.created_at, now);
      const where = a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number });
      const what =
        a.type === 'discount'
          ? `${p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} off ${money(p.total_before ?? p.subtotal ?? 0)}`
          : a.type === 'refund'
            ? `${money(p.amount)} back`
            : `${p.qty ?? a.item_qty ?? 1} × ${a.item_name ?? 'a dish'}`;
      attention.push({
        key: `approval-${a.id}`,
        glyph: ASKED_GLYPH[a.type] ?? 'tag',
        tone: kind.tone,
        title: `${ASKED[a.type] ?? 'Request'} · ${where}`,
        sub: `${what} · ${`${ROLE_LABEL[a.requested_by_role] ?? ''} ${a.requested_by_name ?? ''}`.trim()} · ${mins < 1 ? 'just now' : duration(mins)}`,
        chip: { label: 'Needs approval', tone: 'primary' },
        to: `/payments/approval/${a.id}`,
        weight: 900 + mins,
      });
    }
  }
  for (const order of open.filter((o) => o.bill_requested_at)) {
    const mins = minutesSince(order.bill_requested_at, now);
    attention.push({
      key: `bill-${order.id}`,
      glyph: 'receipt',
      tone: 'primary',
      title: `Bill waiting · ${orderLabel(order)}`,
      sub: `${money(order.total)} · asked ${mins < 1 ? 'just now' : `${duration(mins)} ago`}`,
      chip: { label: 'Not settled', tone: 'primary' },
      to: collects ? `/payments/bill/${order.id}` : `/orders/${order.id}`,
      weight: 500 + mins,
    });
  }
  for (const order of open) {
    const stuck = order.items.filter((i) => i.status === 'unavailable');
    if (stuck.length) {
      attention.push({
        key: `unavailable-${order.id}`,
        glyph: 'ban',
        tone: 'error',
        title: `Can't be made · ${orderLabel(order)}`,
        sub: `${stuck.length === 1 ? stuck[0].name_snapshot : plural(stuck.length, 'dish', 'dishes')} · the waiter must replace or remove ${stuck.length === 1 ? 'it' : 'them'}`,
        chip: { label: 'Waiter to change', tone: 'error' },
        to: `/orders/${order.id}`,
        weight: 400,
      });
    }
  }
  for (const item of menuItems.filter((m) => !m.available)) {
    attention.push({
      key: `stock-${item.id}`,
      glyph: 'ban',
      tone: 'neutral',
      title: `Switched off · ${item.name}`,
      sub: 'Waiters cannot order it until it is switched on again',
      chip: { label: 'Off the menu', tone: 'neutral' },
      to: `/more/menu/item?id=${item.id}`,
      weight: 10,
    });
  }
  attention.sort((a, b) => b.weight - a.weight);
  const shownAttention = allShown ? attention : attention.slice(0, 4);

  const ofType = (type) => open.filter((o) => o.type === type);
  const dineIn = ofType('dine_in');
  const takeaway = ofType('takeaway');
  const delivery = ofType('delivery');
  const seated = dineIn.reduce((n, o) => n + (o.guests || 0), 0);

  const date = new Date(now);
  const today = data?.today;
  const before = data?.previous;
  const lastHour = data?.last_hour;
  const wide = width >= breakpoints.tablet - 20; // a tablet: what needs attention stands beside the numbers
  const sales = today ? change(today.net_sales, before?.net_sales, 'so far') : null;
  const average = today ? change(today.average_order, before?.average_order, 'per bill') : null;

  const numbers = (
    <View style={{ gap: 12 }}>
      {!data ? (
        <>
          <Skeleton height={126} radius={t.radius.big} />
          <Skeleton height={78} radius={18} />
        </>
      ) : (
        <>
          <NowCard service={service} left={left} busy={tablesBusy} all={tablesAll} />
          <View style={[{ flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 18, backgroundColor: t.c.card }, t.lift, t.outline]}>
            <Stat label="Net sales" value={moneyShort(today.net_sales)} spoken={money(Math.round(today.net_sales))} sub={sales.sub} tone={sales.tone} />
            <Stat label="Orders" value={count(today.orders)} sub={lastHour ? { text: `${count(lastHour.orders)} /hr`, spoken: `${count(lastHour.orders)} in the last hour` } : { text: 'today' }} />
            <Stat label="Guests" value={count(today.guests)} sub={{ text: `${count(seated)} now`, spoken: `${count(seated)} seated now` }} />
            <Stat label="Avg order" value={moneyShort(today.average_order)} spoken={money(Math.round(today.average_order))} sub={average.sub} tone={average.tone} />
          </View>
        </>
      )}
    </View>
  );

  const service3 = (
    <View style={{ gap: 12 }}>
      <Head title="Restaurant service" icon="store" />
      <View style={[{ flexDirection: 'row', gap: 6, paddingVertical: 16, paddingHorizontal: 10, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline]}>
        <Way glyph="cutlery" label="Dine-in" lines={[plural(dineIn.length, 'table'), plural(seated, 'guest')]} />
        <Way glyph="bag" label="Takeaway" lines={[plural(takeaway.length, 'order'), `${takeaway.filter((o) => o.status === 'ready').length} waiting`]} />
        <Way glyph="delivery" label="Delivery" lines={[plural(delivery.length, 'order'), `${delivery.filter((o) => o.status === 'delivered').length} on the way`]} />
      </View>
    </View>
  );

  const needs = (
    <View style={{ gap: 12 }}>
      <Head
        title="Attention"
        icon="attention"
        right={
          <View style={{ minWidth: 26, height: 26, paddingHorizontal: 8, borderRadius: t.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: attention.length ? t.c.errorTint : t.c.line }}>
            <Txt size={12} weight={600} color={attention.length ? 'errorText' : 'textSecondary'} tabular allowFontScaling={false}>
              {attention.length}
            </Txt>
          </View>
        }
      />
      {attention.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24, paddingHorizontal: 24 }}>
          <IconTile glyph="check-circle" tone="successTint" color="successText" />
          <Title center style={{ paddingTop: 12 }}>
            All caught up
          </Title>
          <Small center style={{ paddingTop: 4 }}>
            No kitchen delays, no requests waiting and no bills to settle.
          </Small>
        </Card>
      ) : (
        <>
          {shownAttention.map((row) => (
            <AttentionCard key={row.key} row={row} onPress={() => router.push(row.to)} />
          ))}
          {attention.length > 4 ? (
            <Pressable
              onPress={() => setAllShown((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={allShown ? 'Show less of what needs attention' : `Show all ${attention.length} that need attention`}
              style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}
            >
              <Txt size={14} weight={600} color="link">
                {allShown ? 'Show less' : `Show all ${attention.length}`}
              </Txt>
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );

  const title = `${greeting(date.getHours())}, ${user?.name?.split(' ')[0] ?? ''}`;
  if (desk) {
    const stats = today
      ? [
          { label: 'Net sales', value: moneyShort(today.net_sales), spoken: money(Math.round(today.net_sales)), sub: sales.sub, tone: sales.tone },
          { label: 'Orders', value: count(today.orders), sub: lastHour ? { text: `${count(lastHour.orders)} in the last hour` } : { text: 'today' } },
          { label: 'Guests', value: count(today.guests), sub: { text: `${count(seated)} seated now` } },
          { label: 'Average bill', value: moneyShort(today.average_order), spoken: money(Math.round(today.average_order)), sub: average.sub, tone: average.tone },
        ]
      : [];
    return (
      <Screen wide header={<AppHeader title={title} />}>
        <GettingStarted />
        <ManagerDesk
          ready={!!data}
          nowCard={<NowCard service={service} left={left} busy={tablesBusy} all={tablesAll} />}
          stats={stats}
          attention={attention}
          onOpen={(row) => router.push(row.to)}
          now={now}
          delayAfter={delayAfter}
          paidCount={paidCount}
        />
      </Screen>
    );
  }

  return (
    <Screen header={<AppHeader title={title} />}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 16 }}>
        {/* A new restaurant's first steps; gone once they are done. */}
        <GettingStarted />
        {wide ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 24 }}>
            <View style={{ flex: 1, gap: 16 }}>
              {numbers}
              {service3}
            </View>
            <View style={{ flex: 1 }}>{needs}</View>
          </View>
        ) : (
          <>
            {numbers}
            {needs}
            {service3}
          </>
        )}
      </View>
    </Screen>
  );
}
