// What is happening right now, for the desktop dashboard: the live floor (every table, its state, time
// and bill), the kitchen and the orders, and today's payments.
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { useLive } from '../../store/live';
import { minutesSince } from '../../lib/useNow';
import { money, orderLabel, elapsed, plural } from '../../lib/format';
import { isOpen, unavailableItems } from '../../lib/orders';
import { groupLabel } from '../../lib/units';
import { MANAGER_PATHS } from '../../lib/paths';
import { Txt, Small } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Skeleton } from '../../components/Skeleton';
import { DeskLink, Panel } from '../../components/Desk';

// A table on the floor: its square, and its state in coloured words (as the Tables list shows it).
const LOOK = {
  free: { tile: 'fill', label: 'text', word: 'textSecondary', title: 'Free' },
  ready: { tile: 'success', label: 'onSolid', word: 'successText', title: 'Ready' },
  needs_payment: { tile: 'ink', label: 'onInk', word: 'text', title: 'Bill asked' },
  paid: { tile: 'successTint', label: 'successText', word: 'successText', title: 'Paid' },
  split: { tile: 'fill', label: 'text', word: 'textSecondary', title: 'Split' },
  stuck: { tile: 'errorTint', label: 'errorText', word: 'errorText', title: 'Can\u2019t make' },
  busy: { tile: 'primaryTint', label: 'orangeInk', word: 'orangeInk', title: 'Occupied' },
};

const METHOD = { cash: ['Cash', 'success'], upi: ['UPI', 'info'], card: ['Card', 'primary'] };
const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };

// its order; a split one the Tables page.
export function Floor({ now }) {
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
     
      sub={`${whole.length - counts.free} of ${whole.length} in use`}
      right={
        <DeskLink title="Tables" arrow onPress={() => router.push('/orders')} />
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
export function Kitchen({ now, delayAfter }) {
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
    <Panel title="Kitchen and orders" sub={`${open.length} open`}>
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
            <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>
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
export function Payments({ sales }) {
  const t = useTheme();
  if (!sales) {
    return (
      <Panel title="Payments today">
        <Skeleton height={120} radius={12} />
      </Panel>
    );
  }
  const methods = sales.by_method.filter((m) => m.amount > 0);
  const total = methods.reduce((n, m) => n + Number(m.amount), 0);
  const refunds = sales.by_method.reduce((n, m) => n + Number(m.refunds), 0);
  return (
    <Panel title="Payments today" sub={`${money(Math.round(sales.totals.collected))} collected`}>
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
