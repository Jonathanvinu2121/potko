import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useCan } from '../store/auth';
import { useLive } from '../store/live';
import { api } from '../lib/api';
import { minutesSince } from '../lib/useNow';
import { money, orderLabel, elapsed, plural } from '../lib/format';
import { isOpen, unavailableItems } from '../lib/orders';
import { groupLabel } from '../lib/units';
import { MANAGER_PATHS } from '../lib/paths';
import { Txt, Small } from '../components/Txt';
import { Glyph } from '../components/Glyph';
import { Skeleton } from '../components/Skeleton';
import { IconTile } from '../components/Kit';

// The manager's overview on a desktop screen: everything on one page, for a manager at the counter.
//   Top     the service now and today's numbers.
//   Left    sales hour by hour, and the live floor (every table, its state, time and bill).
//   Middle  the kitchen and the orders (how many at each stage, late dishes, takeaway and delivery),
//           and today's payments by method and by way of ordering.
//   Right   what needs attention (approvals, bills, delays), and the dishes selling most today.
// The phone and tablet keep the overview they have; this one takes over from 1180 points wide.

const TILE = {
  primary: { bg: 'primaryTint', fg: 'primary' },
  error: { bg: 'errorTint', fg: 'errorText' },
  warning: { bg: 'warningTint', fg: 'warningText' },
  neutral: { bg: 'line', fg: 'textSecondary' },
};

// A table on the floor: its square, and its state in coloured words (as the Tables list shows it).
const LOOK = {
  free: { tile: 'fill', label: 'text', word: 'textSecondary', title: 'Free' },
  ready: { tile: 'success', label: 'onPrimary', word: 'successText', title: 'Ready' },
  needs_payment: { tile: 'ink', label: 'onInk', word: 'text', title: 'Bill asked' },
  paid: { tile: 'successTint', label: 'successText', word: 'successText', title: 'Paid' },
  split: { tile: 'fill', label: 'text', word: 'textSecondary', title: 'Split' },
  stuck: { tile: 'errorTint', label: 'errorText', word: 'errorText', title: 'Can\u2019t make' },
  busy: { tile: 'primaryTint', label: 'orangeInk', word: 'orangeInk', title: 'Occupied' },
};

const METHOD = { cash: ['Cash', 'success'], upi: ['UPI', 'info'], card: ['Card', 'primary'] };
const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };

// "7 PM" from a report's hour ("2026-12-17 19:00").
const hourOf = (bucket) => {
  const h = Number(bucket.slice(11, 13));
  return `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;
};

function Panel({ title, glyph, note, right, children, style }) {
  const t = useTheme();
  return (
    <View style={[{ padding: 18, gap: 14, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 }}>
        {glyph ? (
          <View style={{ width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
            <Glyph name={glyph} size={16} color="primary" />
          </View>
        ) : null}
        <Txt size={16} weight={600} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
          {title}
        </Txt>
        {note ? (
          <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
            {note}
          </Txt>
        ) : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {children}
    </View>
  );
}

function Kpi({ label, value, spoken, sub, tone = 'textSecondary' }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${spoken ?? value}${sub ? `, ${sub.spoken ?? sub.text}` : ''}`}
      style={[{ flex: 1, minWidth: 0, paddingVertical: 16, paddingHorizontal: 18, gap: 4, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline]}
    >
      <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>
        {label}
      </Txt>
      <Txt size={28} weight={600} tabular numberOfLines={1} style={{ letterSpacing: -0.6 }}>
        {value}
      </Txt>
      <Txt size={12} weight={600} color={tone} tabular numberOfLines={1}>
        {sub?.text ?? ' '}
      </Txt>
    </View>
  );
}

// Net sales hour by hour since the day began: one bar an hour, the hour now in full orange. Hover a
// bar (or move to it with the keyboard) for its numbers. The labels are counted back from the hour
// now, so it always has one; a label may be wider than its bar.
function HourBars({ trend }) {
  const t = useTheme();
  const [hover, setHover] = useState(null);
  if (!trend) return <Skeleton height={180} radius={12} />;
  // From the first hour with a sale (or the last six hours) to now.
  const sold = trend.findIndex((b) => b.orders > 0);
  const recent = Math.max(0, trend.length - 6);
  const bars = trend.slice(sold < 0 ? recent : Math.min(sold, recent));
  const top = Math.max(1, ...bars.map((b) => Number(b.net_sales)));
  // Not pointing at a bar: the busiest hour so far.
  const busiest = bars.reduce((best, b, i) => (Number(b.net_sales) > Number(bars[best].net_sales) ? i : best), 0);
  const pick = hover != null ? bars[hover] : sold < 0 ? null : bars[busiest];
  const every = bars.length > 14 ? 3 : bars.length > 8 ? 2 : 1;
  return (
    <View style={{ gap: 10 }}>
      <Txt size={13} weight={500} color="textSecondary" tabular>
        {pick ? `${hover == null ? 'Busiest · ' : ''}${hourOf(pick.bucket)} · ${money(Math.round(Number(pick.net_sales)))} · ${plural(pick.orders, 'bill')}` : 'No bills paid yet today'}
      </Txt>
      <View style={{ height: 160, flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderBottomWidth: 1, borderColor: t.c.cardLine }}>
        {bars.map((b, i) => {
          const h = Math.max(Number(b.net_sales) > 0 ? 4 : 2, (Number(b.net_sales) / top) * 150);
          const now = i === bars.length - 1;
          return (
            <Pressable
              key={b.bucket}
              onHoverIn={() => setHover(i)}
              onHoverOut={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onPress={() => setHover(i)}
              accessibilityLabel={`${hourOf(b.bucket)}: ${money(Math.round(Number(b.net_sales)))}, ${plural(b.orders, 'bill')}`}
              style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}
            >
              <View style={{ height: h, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: now || hover === i ? t.c.primary : t.c.primaryLine }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {bars.map((b, i) => (
          <View key={b.bucket} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
            <Txt size={11} weight={500} color="textSecondary" center numberOfLines={1} style={{ width: 44 }}>
              {(bars.length - 1 - i) % every === 0 ? hourOf(b.bucket).replace(' ', '') : ''}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

// Every table, by area: the number, its state in a word, and its time or bill. A busy table opens
// its order; a split one the Tables page.
function Floor({ now }) {
  const t = useTheme();
  const router = useRouter();
  const areas = useLive((s) => s.areas).filter((a) => a.active);
  const tables = useLive((s) => s.tables);
  const orders = useLive((s) => s.orders);
  const byOrder = new Map(orders.map((o) => [o.id, o]));
  const whole = tables.filter((x) => x.active && !x.parent_table_id && !x.joined_to_id && !x.archived);
  const lookOf = (x) => {
    const order = x.order_id ? byOrder.get(x.order_id) : null;
    if (order && isOpen(order) && unavailableItems(order).length) return 'stuck';
    return LOOK[x.status] ? x.status : 'busy';
  };
  const counts = { free: 0, busy: 0, ready: 0, needs_payment: 0 };
  whole.forEach((x) => {
    const k = lookOf(x);
    counts[k === 'stuck' || k === 'paid' || k === 'split' ? 'busy' : k] = (counts[k === 'stuck' || k === 'paid' || k === 'split' ? 'busy' : k] ?? 0) + 1;
  });
  const open = (x) => (x.status === 'split' ? router.push('/orders') : x.order_id ? router.push(MANAGER_PATHS.order(x.order_id)) : null);
  const groups = (areas.length ? areas : [{ id: null, name: 'Tables' }]).map((a) => ({ area: a, list: whole.filter((x) => a.id == null || x.area_id === a.id) })).filter((g) => g.list.length);
  return (
    <Panel
      title="Live floor"
      glyph="floor-view"
      note={`${whole.length - counts.free} of ${whole.length} in use`}
      right={
        <Pressable onPress={() => router.push('/orders')} accessibilityRole="link" hitSlop={8} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
          <Txt size={13} weight={600} color="link">
            Tables
          </Txt>
          <Glyph name="arrow-right" size={14} color="link" />
        </Pressable>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
        {[
          ['free', 'Free'],
          ['busy', 'Occupied'],
          ['ready', 'Ready'],
          ['needs_payment', 'Bill asked'],
        ].map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: t.c[LOOK[k].tile], borderWidth: k === 'free' ? 1 : 0, borderColor: t.c.cardLine }} />
            <Small>
              {label} {counts[k] ?? 0}
            </Small>
          </View>
        ))}
      </View>
      {groups.map(({ area, list }) => (
        <View key={area.id ?? 'all'} style={{ gap: 8 }}>
          {groups.length > 1 ? (
            <Txt size={13} weight={600} color="textSecondary">
              {area.name}
            </Txt>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {list.map((x) => {
              const look = LOOK[lookOf(x)];
              const free = x.status === 'free';
              const time = !free && x.order_created_at ? elapsed(minutesSince(x.order_created_at, now)) : null;
              const line = free ? plural(x.seats, 'seat') : x.status === 'needs_payment' && x.order_total > 0 ? money(x.order_total) : time;
              const label = groupLabel(x);
              return (
                <Pressable
                  key={x.id}
                  onPress={() => open(x)}
                  disabled={free}
                  accessibilityRole="button"
                  accessibilityLabel={`${label}, ${look.title}${line ? `, ${line}` : ''}`}
                  style={({ pressed, hovered }) => ({
                    width: 120,
                    padding: 10,
                    gap: 6,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: hovered && !free ? t.c.primaryLine : t.c.cardLine,
                    backgroundColor: pressed ? t.c.fill : t.c.card,
                  })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ minWidth: 34, height: 30, paddingHorizontal: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[look.tile] }}>
                      <Txt size={13} weight={600} color={look.label} tabular numberOfLines={1} allowFontScaling={false}>
                        {label}
                      </Txt>
                    </View>
                    <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
                      {line ?? ''}
                    </Txt>
                  </View>
                  <Txt size={13} weight={600} color={look.word} numberOfLines={1}>
                    {look.title}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Panel>
  );
}

// The kitchen and the orders: how many orders at each stage, the dishes running late, and the
// takeaway and delivery orders going now.
function Kitchen({ now, delayAfter }) {
  const t = useTheme();
  const router = useRouter();
  const open = useLive((s) => s.orders).filter(isOpen);
  const has = (o, ...st) => o.items.some((i) => st.includes(i.status));
  const stages = [
    { label: 'For the kitchen', n: open.filter((o) => has(o, 'sent', 'accepted')).length, tone: 'primary' },
    { label: 'Cooking', n: open.filter((o) => has(o, 'preparing')).length, tone: 'warning' },
    { label: 'Ready to serve', n: open.filter((o) => has(o, 'ready')).length, tone: 'success' },
    { label: 'Bill asked', n: open.filter((o) => o.bill_requested_at).length, tone: 'neutral' },
  ];
  const lateDishes = open.flatMap((o) => o.items.filter((i) => ['sent', 'accepted', 'preparing'].includes(i.status) && minutesSince(i.created_at, now) >= delayAfter));
  const away = open.filter((o) => o.type !== 'dine_in').sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const TONE = { primary: ['primaryTint', 'orangeInk'], warning: ['warningTint', 'warningText'], success: ['successTint', 'successText'], neutral: ['fill', 'text'] };
  return (
    <Panel title="Kitchen and orders" glyph="pot" note={`${open.length} open`}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stages.map((s) => (
          <View
            key={s.label}
            accessible
            accessibilityLabel={`${s.label}: ${s.n}`}
            style={{ flexGrow: 1, flexBasis: '45%', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, gap: 2, backgroundColor: t.c[TONE[s.tone][0]] }}
          >
            <Txt size={22} weight={600} color={TONE[s.tone][1]} tabular>
              {s.n}
            </Txt>
            <Txt size={12} weight={600} color={TONE[s.tone][1]} numberOfLines={1}>
              {s.label}
            </Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: lateDishes.length ? t.c.errorTint : t.c.fill }}>
        <Glyph name="clock" size={16} color={lateDishes.length ? 'errorText' : 'textSecondary'} />
        <Txt size={13} weight={600} color={lateDishes.length ? 'errorText' : 'textSecondary'} style={{ flex: 1 }}>
          {lateDishes.length ? `${plural(lateDishes.length, 'dish', 'dishes')} over ${delayAfter} min` : `No dish over ${delayAfter} min`}
        </Txt>
      </View>
      <View>
        <Txt size={13} weight={600} color="textSecondary" style={{ paddingBottom: 4 }}>
          Takeaway and delivery
        </Txt>
        {away.length === 0 ? <Small style={{ paddingVertical: 6 }}>None going right now.</Small> : null}
        {away.slice(0, 6).map((o, i) => (
          <Pressable
            key={o.id}
            onPress={() => router.push(MANAGER_PATHS.order(o.id))}
            accessibilityRole="button"
            accessibilityLabel={`${orderLabel(o)}, ${TYPE[o.type]}, ${money(o.total)}, ${elapsed(minutesSince(o.created_at, now))}`}
            style={({ pressed, hovered }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingVertical: 9,
              paddingHorizontal: 4,
              borderTopWidth: i ? t.hair : 0,
              borderColor: t.c.line,
              backgroundColor: pressed || hovered ? t.c.fill : 'transparent',
              borderRadius: 8,
            })}
          >
            <Glyph name={o.type === 'delivery' ? 'delivery' : 'bag'} size={18} color="textSecondary" />
            <Txt size={14} weight={600} numberOfLines={1} style={{ flex: 1 }}>
              {orderLabel(o)}
            </Txt>
            <Txt size={13} weight={600} tabular>
              {money(o.total)}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular style={{ width: 56, textAlign: 'right' }}>
              {elapsed(minutesSince(o.created_at, now))}
            </Txt>
          </Pressable>
        ))}
        {away.length > 6 ? <Small style={{ paddingTop: 6 }}>+ {away.length - 6} more under Tables</Small> : null}
      </View>
    </Panel>
  );
}

// Today's money by payment method (one bar in parts, then a line each) and by way of ordering.
function Payments({ sales }) {
  const t = useTheme();
  if (!sales) {
    return (
      <Panel title="Payments today" glyph="payments">
        <Skeleton height={120} radius={12} />
      </Panel>
    );
  }
  const methods = sales.by_method.filter((m) => m.amount > 0);
  const total = methods.reduce((n, m) => n + Number(m.amount), 0);
  const refunds = sales.by_method.reduce((n, m) => n + Number(m.refunds), 0);
  return (
    <Panel title="Payments today" glyph="payments" note={`${money(Math.round(sales.totals.collected))} collected`}>
      {total > 0 ? (
        <View style={{ flexDirection: 'row', height: 10, gap: 2, borderRadius: 5, overflow: 'hidden' }}>
          {methods.map((m) => (
            <View key={m.method} style={{ flex: Number(m.amount), backgroundColor: t.c[(METHOD[m.method] ?? ['', 'ink'])[1]] }} />
          ))}
        </View>
      ) : (
        <Small>No payments yet today.</Small>
      )}
      {methods.map((m) => {
        const [label, tone] = METHOD[m.method] ?? [m.method, 'ink'];
        return (
          <View key={m.method} accessible accessibilityLabel={`${label}: ${money(Math.round(m.amount))}, ${plural(m.payments, 'payment')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: t.c[tone] }} />
            <Txt size={14} weight={500} style={{ flex: 1 }}>
              {label}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {Math.round((Number(m.amount) / total) * 100)}% · {plural(m.payments, 'payment')}
            </Txt>
            <Txt size={14} weight={600} tabular style={{ minWidth: 76, textAlign: 'right' }}>
              {money(Math.round(m.amount))}
            </Txt>
          </View>
        );
      })}
      {refunds > 0 ? (
        <Txt size={12} weight={600} color="errorText" tabular>
          Refunds {money(Math.round(refunds))}
        </Txt>
      ) : null}
      {sales.by_type.length ? (
        <View style={{ gap: 8, paddingTop: 10, borderTopWidth: t.hair, borderColor: t.c.line }}>
          {sales.by_type.map((b) => (
            <View key={b.type} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
                {TYPE[b.type] ?? b.type} · {plural(b.orders, 'bill')}
              </Txt>
              <Txt size={13} weight={600} tabular>
                {money(Math.round(b.net_sales))}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

function Attention({ rows, onOpen }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <Panel
      title="Attention"
      glyph="attention"
      right={
        <View style={{ minWidth: 26, height: 26, paddingHorizontal: 8, borderRadius: t.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: rows.length ? t.c.errorTint : t.c.line }}>
          <Txt size={12} weight={600} color={rows.length ? 'errorText' : 'textSecondary'} tabular allowFontScaling={false}>
            {rows.length}
          </Txt>
        </View>
      }
    >
      {rows.length === 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: 12, gap: 6 }}>
          <IconTile glyph="check-circle" tone="successTint" color="successText" />
          <Txt size={15} weight={600}>
            All caught up
          </Txt>
          <Small center>No kitchen delays, no requests waiting and no bills to settle.</Small>
        </View>
      ) : null}
      {shown.map((row, i) => {
        const look = TILE[row.tone] ?? TILE.primary;
        return (
          <Pressable
            key={row.key}
            onPress={() => onOpen(row)}
            accessibilityRole="button"
            accessibilityLabel={`${row.title}. ${row.sub}. ${row.chip.label}`}
            style={({ pressed, hovered }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 10,
              paddingHorizontal: 6,
              marginHorizontal: -6,
              borderRadius: 10,
              borderTopWidth: i ? t.hair : 0,
              borderColor: t.c.line,
              backgroundColor: pressed || hovered ? t.c.fill : 'transparent',
            })}
          >
            <IconTile glyph={row.glyph} glyphSize={18} size={38} radius={10} tone={look.bg} color={look.fg} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={14} weight={600} numberOfLines={1}>
                {row.title}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
                {row.sub}
              </Txt>
              <Txt size={12} weight={600} color={look.fg === 'primary' ? 'orangeInk' : look.fg} numberOfLines={1}>
                {row.chip.label}
              </Txt>
            </View>
            <Glyph name="chevron-right" size={16} color="textSecondary" />
          </Pressable>
        );
      })}
      {rows.length > 6 ? (
        <Pressable
          onPress={() => setAll((v) => !v)}
          accessibilityRole="button"
          style={({ pressed }) => ({ alignSelf: 'center', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}
        >
          <Txt size={13} weight={600} color="link">
            {all ? 'Show less' : `Show all ${rows.length}`}
          </Txt>
        </Pressable>
      ) : null}
    </Panel>
  );
}

function TopDishes({ menu }) {
  const rows = menu?.top_by_qty?.slice(0, 6) ?? null;
  return (
    <Panel title="Selling most today" glyph="menu-card">
      {!rows ? <Skeleton height={120} radius={12} /> : null}
      {rows && rows.length === 0 ? <Small>Nothing served and paid for yet today.</Small> : null}
      {rows?.map((r, i) => (
        <View key={r.id} accessible accessibilityLabel={`${i + 1}. ${r.name}, ${r.qty} sold, ${money(Math.round(r.revenue))}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt size={13} weight={600} color="textSecondary" tabular style={{ width: 18 }}>
            {i + 1}
          </Txt>
          <Txt size={14} weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {r.name}
          </Txt>
          <Txt size={13} weight={600} color="orangeInk" tabular>
            {r.qty}×
          </Txt>
          <Txt size={13} weight={600} tabular style={{ minWidth: 70, textAlign: 'right' }}>
            {money(Math.round(r.revenue))}
          </Txt>
        </View>
      ))}
    </Panel>
  );
}

//   nowCard    the service card the overview draws
//   stats      today's four numbers: { label, value, spoken, sub, tone }
//   attention  what needs the manager, as the overview lists it; onOpen opens one
//   paidCount  how many bills are paid, to read the reports again when it changes
export function ManagerDesk({ ready, nowCard, stats, attention, onOpen, now, delayAfter, paidCount }) {
  const reports = useCan('reports.view');
  const [sales, setSales] = useState(null);
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!reports) return;
    api('/reports/sales?range=today')
      .then(setSales)
      .catch(() => {});
    api('/reports/menu?range=today')
      .then(setMenu)
      .catch(() => {});
  }, [reports, paidCount]);

  // Three columns from 1500 points wide; two on a smaller desktop or a laptop.
  const three = useWindowDimensions().width >= 1500;
  const hours = reports ? (
    <Panel title="Sales by hour" glyph="bars" note="Net sales of paid bills">
      <HourBars trend={sales?.trend ?? null} />
    </Panel>
  ) : null;
  const floor = <Floor now={now} />;
  const kitchen = <Kitchen now={now} delayAfter={delayAfter} />;
  const payments = reports ? <Payments sales={sales} /> : null;
  const needs = <Attention rows={attention} onOpen={onOpen} />;
  const top = reports ? <TopDishes menu={menu} /> : null;

  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
        <View style={{ flex: three ? 1.4 : 1.9, minWidth: 0 }}>{ready ? nowCard : <Skeleton height={112} radius={20} />}</View>
        {ready ? stats.map((s) => <Kpi key={s.label} {...s} />) : [0, 1, 2, 3].map((k) => <Skeleton key={k} height={112} radius={20} style={{ flex: 1 }} />)}
      </View>
      {three ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 20 }}>
          <View style={{ flex: 1.7, minWidth: 0, gap: 20 }}>
            {hours}
            {floor}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
            {kitchen}
            {payments}
          </View>
          <View style={{ flex: 1.15, minWidth: 0, gap: 20 }}>
            {needs}
            {top}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 20 }}>
          <View style={{ flex: 1.5, minWidth: 0, gap: 20 }}>
            {hours}
            {floor}
            {payments}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
            {needs}
            {kitchen}
            {top}
          </View>
        </View>
      )}
    </View>
  );
}
