import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useAuth, useCan } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { api } from '../../../src/lib/api';
import { send } from '../../../src/lib/ws';
import { toast } from '../../../src/store/toast';
import { useNow, minutesSince } from '../../../src/lib/useNow';
import { money, orderLabel, plural, tableName, ago, elapsedShort } from '../../../src/lib/format';
import { isOpen, itemCount, amountDue, allSettled, handedOver, goodPayments, methodLabel } from '../../../src/lib/orders';
import { approvalAsk, approvalBill, approvalShort } from '../../../src/lib/approvals';
import { splitParts } from '../../../src/lib/splitPlans';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Title } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { SearchField } from '../../../src/components/Lists';
import { ListState, Notice } from '../../../src/components/Feedback';
import { IconTile as Badge } from '../../../src/components/Picture';
import { ArrowDot, IconTile, PageSwitch, Segments } from '../../../src/components/Kit';
import { PinSheet } from '../../../src/components/PinSheet';
import { useDesk } from '../../../src/lib/desk';
import { DeskPayments } from '../../../src/screens/desk/Payments';
import { Approvals } from '../../../src/screens/desk/Approvals';
import { ReasonSheet } from '../../../src/components/ReasonSheet';
import { NO_FILTER, TableFilterSheet, filterCount } from '../../../src/components/TableFilters';

// The kinds of order (boards M4/M5): a coloured line under each word, a drawing on each bill.
const TYPES = [
  { key: 'all', label: 'All', line: 'text' },
  { key: 'dine_in', label: 'Dine-in', line: 'primary', glyph: 'cutlery', tone: 'primaryTint', color: 'primary' },
  { key: 'takeaway', label: 'Takeaway', line: 'amber', glyph: 'bag', tone: 'warningTint', color: 'amber' },
  { key: 'delivery', label: 'Delivery', line: 'rose', glyph: 'delivery', tone: 'roseTint', color: 'rose' },
];
const TYPE = Object.fromEntries(TYPES.map((x) => [x.key, x]));

// The kinds of request: each has its colour, for the tab's line, the square and the words of what
// it asks. Refund has a tab only while one waits (the board shows four).
const KINDS = [
  { key: 'all', label: 'All', line: 'text' },
  { key: 'discount', label: 'Discount', line: 'primary', glyph: 'tag', tone: 'primaryTint', color: 'primary', ink: 'link' },
  { key: 'cancel', label: 'Cancel', line: 'cancelLine', glyph: 'cancel-circle', stroke: 2, tone: 'cancelTint', color: 'cancelLine', ink: 'cancelInk' },
  { key: 'void', label: 'Void', line: 'voidLine', glyph: 'receipt-x', tone: 'voidTint', color: 'voidLine', ink: 'voidInk' },
  { key: 'refund', label: 'Refund', line: 'errorText', glyph: 'cash', tone: 'errorTint', color: 'errorText', ink: 'errorText' },
];
const KIND = Object.fromEntries(KINDS.map((x) => [x.key, x]));

const round2 = (n) => Math.round(n * 100) / 100;
// 6 -> "6m", 75 -> "1h 15m": the wait on a card's clock.
const waited = (m) => (m < 1 ? 'now' : elapsedShort(m));

// What a bill in the queue waits for, in the board's words. A bill the waiter asked for and nobody
// has touched yet is the one to act on: its card has an orange edge.
function billState(order) {
  if (order.paid_total > 0) {
    const parts = splitParts(order.id);
    const paid = goodPayments(order).filter((p) => p.kind !== 'refund').length;
    return { label: parts ? `Split · ${paid} of ${parts} paid` : `Split · ${money(order.paid_total)} paid`, ink: 'link' };
  }
  // A waiter without payment rights closed the table: the bill went to the counter.
  if (handedOver(order)) return { label: 'Pay at counter', ink: 'orangeInk' };
  return { label: 'Bill asked', ink: 'orangeInk', fresh: true };
}

// What a request asks for, short enough for the grey band of its card, and the money it moves.
function requestLine(a) {
  const p = a.payload || {};
  if (a.type === 'discount') {
    const what = p.type === 'amount' ? `${money(p.value)} discount` : `${p.value ?? p.pct}% discount`;
    const change = p.total_before != null && p.total_after != null ? `${money(p.total_before)} → ${money(p.total_after)}` : p.amount ? `− ${money(p.amount)}` : '';
    return { what, change };
  }
  if (a.type === 'refund') return { what: `Refund by ${methodLabel(p.method)}`, change: money(p.amount ?? 0) };
  const qty = p.qty ?? a.item_qty;
  const off = round2((p.total_before ?? 0) - (p.total_after ?? 0)) || p.amount || a.item_amount || 0;
  return { what: `${a.type === 'void' ? 'Void' : 'Cancel'} ${qty > 1 ? `${qty} × ` : ''}${a.item_name ?? 'a dish'}`, change: money(off) };
}

const placeOf = (a) => (a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number }));

// Payments & Approvals (boards M4 and M5).
//   Bills      every bill waiting to be paid; open one to take the payment.
//   Approvals  requests only a manager may grant: discount, cancellation, void, refund. Each can be
//              declined or approved (with the manager PIN) on its card, or opened in full.
//   first  the tab it opens on: 'approvals' when it is opened from Approvals
export default function PaymentsPage({ first }) {
  const desk = useDesk();
  const collects = useCan('payments.collect');
  if (!desk) return <Payments first={first} />;
  return collects ? <DeskPayments /> : <Approvals />;
}

function Payments({ first }) {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const collects = useCan('payments.collect');
  const decides = useCan('approvals.decide');
  const hasPin = useAuth((s) => s.user?.has_pin);
  const orders = useLive((s) => s.orders);
  const floors = useLive((s) => s.floors);
  const areas = useLive((s) => s.areas);
  const tables = useLive((s) => s.tables);
  const pending = useLive((s) => s.approvals);
  const synced = useLive((s) => s.synced);
  const now = useNow();
  const [tab, setTab] = useState(first === 'approvals' || params.tab === 'approvals' || !collects ? 'approvals' : 'payments');
  const [type, setType] = useState('all');
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [decided, setDecided] = useState([]);
  const [approving, setApproving] = useState(null); // the request whose PIN is being asked
  const [declining, setDeclining] = useState(null);

  // Requests decided in the last day are listed under the waiting ones.
  useFocusEffect(
    useCallback(() => {
      if (!decides) return;
      api('/approvals')
        .then((r) => setDecided(r.approvals))
        .catch(() => {});
    }, [decides, pending.length])
  );

  const words = query.trim().toLowerCase();
  const has = (...texts) => !words || texts.some((x) => x != null && String(x).toLowerCase().includes(words));

  // The queue: bills that were asked for, and bills where part of the money is already in.
  const queue = orders
    .filter((o) => isOpen(o) && (o.bill_requested_at || o.paid_total > 0))
    .sort((a, b) => new Date(a.bill_requested_at ?? a.created_at) - new Date(b.bill_requested_at ?? b.created_at));
  const served = orders.filter((o) => isOpen(o) && allSettled(o) && !o.bill_requested_at && !(o.paid_total > 0)).length;
  // Ticked areas show only their tables' bills; with every area ticked, takeaway and delivery too.
  const inAreas = (choice, areaId) => !choice.areaIds || choice.areaIds.includes(areaId);
  const billsIn = (choice) => queue.filter((o) => inAreas(choice, o.type === 'dine_in' ? o.area_id : null) && has(orderLabel(o), o.table_label, o.number, `#${o.number}`, o.waiter_name, o.customer_name));
  const found = billsIn(filter);
  const bills = found.filter((o) => type === 'all' || o.type === type);
  const toCollect = bills.reduce((sum, o) => sum + amountDue(o), 0);

  // A request's dining area: from its order on the floor, or by the area's name.
  const areaOf = (a) => orders.find((o) => o.id === a.order_id)?.area_id ?? areas.find((x) => x.name === a.area_name)?.id ?? null;
  const requestsIn = (list, choice) => list.filter((a) => inAreas(choice, areaOf(a)) && has(placeOf(a), a.table_label, a.order_number, a.requested_by_name, a.item_name));
  const oldestFirst = [...pending].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const asked = requestsIn(oldestFirst, filter);
  const isKind = (a) => kind === 'all' || a.type === kind;
  const waiting = asked.filter(isKind);
  const done = requestsIn(decided, filter).filter((d) => isKind(d) && !pending.some((p) => p.id === d.id));
  const kinds = KINDS.filter((k) => k.key !== 'refund' || asked.some((a) => a.type === 'refund') || kind === 'refund');

  const tabs = [
    ...(collects ? [{ value: 'payments', label: 'Bills', glyph: 'receipt' }] : []),
    ...(decides ? [{ value: 'approvals', label: 'Approvals', glyph: 'check', badge: pending.length || undefined }] : []),
  ];

  // Approving asks for the PIN; the PIN pad shows a wrong PIN and asks again (approve throws).
  const approve = async (pin) => {
    const a = approving;
    await send('approval.decide', { approvalId: a.id, approve: true, pin });
    setApproving(null);
    toast(`${approvalShort(a)} approved · ${a.requested_by_name} notified`, { tone: 'success', duration: 4000 });
  };
  const decline = async (reason) => {
    const a = declining;
    try {
      await send('approval.decide', { approvalId: a.id, approve: false, reason });
      setDeclining(null);
      toast(`${approvalShort(a)} declined · ${a.requested_by_name} notified`, { icon: 'close-circle-outline' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
  };

  const bill = (order) => {
    const look = TYPE[order.type] ?? TYPE.dine_in;
    const state = billState(order);
    const due = amountDue(order);
    const label = orderLabel(order);
    const wait = waited(minutesSince(order.bill_requested_at ?? order.created_at, now));
    const away = order.type !== 'dine_in'; // a customer's name is long: it has its line to itself
    return (
      <Pressable
        key={order.id}
        onPress={() => router.push(`/payments/bill/${order.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${label}, bill ${order.number}, ${money(due)}, ${state.label}, waiting ${wait}`}
        style={({ pressed }) => [{ gap: 12, padding: 16, borderRadius: t.radius.card, backgroundColor: pressed ? t.c.pressed : t.c.card }, t.lift, state.fresh ? { borderWidth: 2, borderColor: t.c.primaryLine } : null]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <IconTile glyph={look.glyph} glyphSize={22} color={look.color} tone={look.tone} size={44} radius={12} />
          <View style={{ flex: 1, minWidth: 0, paddingTop: 2, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Txt size={16} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {label}
              </Txt>
              {away ? null : (
                <Txt size={13} weight={600} color="textSecondary" tabular>
                  Bill #{order.number}
                </Txt>
              )}
            </View>
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>
              {[away ? `Bill #${order.number}` : null, plural(itemCount(order), 'item'), order.waiter_name].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <Clock text={wait} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pill text={money(due)} size={14} bg="track" ink="text" />
          <Pill text={state.label} bg="primaryTint" ink={state.ink} />
          <View style={{ flex: 1 }} />
          <ArrowDot size={32} />
        </View>
      </Pressable>
    );
  };

  const request = (a) => {
    const look = KIND[a.type] ?? KIND.discount;
    const open = a.status === 'pending';
    const place = placeOf(a);
    const { what, change } = requestLine(a);
    const ref = a.type === 'discount' || a.type === 'refund' ? `Bill #${a.order_number}${a.payload?.item ? ` · ${a.payload.item}` : ''}` : `Order #${a.order_number}`;
    // The card opens the request in full; Decline and Approve sit under it, not inside it (a button
    // may not hold another button).
    return (
      <View key={a.id} style={[{ borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift]}>
        <Pressable
          onPress={() => router.push(`/payments/approval/${a.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${place}, ${what}, ${change}, asked by ${a.requested_by_name}${open ? '' : `, ${a.status === 'approved' ? 'approved' : 'declined'}`}. Opens the request`}
          style={({ pressed }) => [{ gap: 12, padding: 16, paddingBottom: open ? 12 : 16 }, pressed ? { backgroundColor: t.c.pressed } : null]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <IconTile glyph={look.glyph} glyphSize={20} stroke={look.stroke} color={look.color} tone={look.tone} size={44} radius={12} />
            <View style={{ flex: 1, minWidth: 0, paddingTop: 2, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Txt size={16} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {place}
                </Txt>
                <Txt size={13} weight={600} color="textSecondary" tabular>
                  {ref}
                </Txt>
              </View>
              <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>
                Asked by {a.requested_by_name}
              </Txt>
            </View>
            <Clock text={waited(minutesSince(a.created_at, now))} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.c.background }}>
            <Txt size={15} weight={600} color={look.ink} numberOfLines={3} style={{ flex: 1, minWidth: 0 }}>
              {what}
            </Txt>
            <Txt size={14} weight={600} tabular>
              {change}
            </Txt>
          </View>
          {open ? null : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pill text={a.status === 'approved' ? 'Approved' : 'Declined'} bg={a.status === 'approved' ? 'successTint' : 'fill'} ink={a.status === 'approved' ? 'successText' : 'textSecondary'} />
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
                by {a.decided_by_name ?? 'a manager'} · {ago(a.decided_at, now).replace(/^Just/, 'just')}
              </Txt>
            </View>
          )}
        </Pressable>
        {open ? (
          <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 16 }}>
            <Choice title="Decline" onPress={() => setDeclining(a)} said={`Decline: ${approvalShort(a)}, ${place}`} grow={4} />
            {hasPin ? (
              <Choice title="Approve" primary onPress={() => setApproving(a)} said={`Approve: ${approvalShort(a)}, ${place}`} grow={5} />
            ) : (
              <Choice title="Set PIN first" primary onPress={() => router.push('/more/settings/pin')} said="Set your Manager PIN first, approving needs it" grow={5} />
            )}
          </View>
        ) : null}
      </View>
    );
  };

  const onBills = tab === 'payments';
  const heading = (title, note) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 2 }}>
      <Txt size={15} weight={600} style={{ flex: 1 }}>
        {title}
      </Txt>
      {note ? (
        <Txt size={12} weight={500} color="textSecondary" tabular>
          {note}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <Screen narrow header={<AppHeader title="Payments" />}>
      <View style={{ gap: 12 }}>
        {tabs.length > 1 ? <PageSwitch label="Payments view" options={tabs} value={tab} onChange={setTab} /> : null}
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={onBills ? 'Search table, bill or waiter' : 'Search table or waiter'}
          short={onBills ? 'Search bills' : 'Search requests'}
          filter={areas.length > 1 ? { on: filterCount(filter), onPress: () => setFiltering(true) } : undefined}
        />

        {onBills ? (
          <>
            <Segments
              options={TYPES.map((x) => {
                const n = x.key === 'all' ? found.length : found.filter((o) => o.type === x.key).length;
                return { value: x.key, label: `${x.label} ${n}`, said: `${x.label}, ${n}`, line: x.line };
              })}
              value={type}
              onChange={setType}
            />
            {!synced ? (
              <ListState loading rowHeight={122} />
            ) : bills.length === 0 ? (
              <ListState empty art="slip" title={queue.length ? 'No bills match' : 'No bills waiting'} text={queue.length ? 'Clear the search or the filters to see every bill in the queue.' : 'A bill joins this queue when a waiter asks for it.'} />
            ) : (
              <>
                {heading('Waiting to be paid', `${money(toCollect)} to collect`)}
                {bills.map(bill)}
              </>
            )}
            {served > 0 ? <Notice text={`${plural(served, 'order')} fully served and not yet asked for the bill. Open ${served === 1 ? 'it' : 'one'} from Tables to bill it now.`} /> : null}
          </>
        ) : (
          <>
            <Segments
              options={kinds.map((k) => {
                const n = k.key === 'all' ? asked.length : asked.filter((a) => a.type === k.key).length;
                return { value: k.key, label: `${k.label} ${n}`, said: `${k.label}, ${n}`, line: k.line };
              })}
              value={kind}
              onChange={setKind}
            />
            {!synced ? (
              <ListState loading rowHeight={186} />
            ) : waiting.length + done.length === 0 ? (
              <View style={{ alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 }}>
                <Badge icon="check-all" tone="success" size={64} />
                <Title center style={{ paddingTop: 18 }}>
                  {pending.length ? 'No requests match' : 'Nothing waiting'}
                </Title>
                <Txt center color="textSecondary" style={{ paddingTop: 6 }}>
                  {pending.length ? 'Clear the search or the filters to see every request.' : 'Discount, cancellation, void and refund requests appear here the moment they are made.'}
                </Txt>
              </View>
            ) : (
              <>
                {waiting.length ? heading('Waiting for you', 'Oldest first') : null}
                {waiting.map(request)}
                {done.length ? <View style={{ paddingTop: waiting.length ? 8 : 0 }}>{heading('Decided in the last day')}</View> : null}
                {done.map(request)}
              </>
            )}
          </>
        )}
      </View>

      <TableFilterSheet
        visible={filtering}
        onClose={() => setFiltering(false)}
        value={filter}
        onApply={setFilter}
        floors={floors}
        areas={areas}
        tables={tables}
        kinds={false}
        noun={onBills ? 'bill' : 'request'}
        countOf={(choice) => (onBills ? billsIn(choice).length : requestsIn(oldestFirst, choice).length)}
        perArea={(id) => (onBills ? queue.filter((o) => o.type === 'dine_in' && o.area_id === id).length : pending.filter((a) => areaOf(a) === id).length)}
      />
      <PinSheet
        visible={!!approving}
        text={approving ? approvalAsk(approving, placeOf(approving)) : ''}
        summary={approving ? approvalBill(approving) : undefined}
        onSubmit={approve}
        onClose={() => setApproving(null)}
        onForgot={() => {
          setApproving(null);
          router.push('/more/settings/pin');
        }}
      />
      <ReasonSheet
        visible={!!declining}
        title={declining ? `Decline: ${approvalShort(declining)}?` : ''}
        text={declining ? `A reason is optional. ${declining.requested_by_name} sees it.` : ''}
        reasons={declining?.type === 'discount' ? ['Not allowed', 'Too much', 'Ask me at the counter'] : ['Already cooked', 'Already served', 'Not allowed']}
        submitLabel="Decline"
        optional
        destructive
        onSubmit={decline}
        onClose={() => setDeclining(null)}
      />
    </Screen>
  );
}

// How long it has waited, in a grey pill with a clock.
function Clock({ text }) {
  const t = useTheme();
  return (
    <View style={{ height: 28, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 14, backgroundColor: t.c.track }}>
      <Glyph name="clock" size={14} color="textMid" />
      <Txt size={12} weight={600} color="textMid" tabular allowFontScaling={false}>
        {text}
      </Txt>
    </View>
  );
}

// A word in a round pill: the amount, or the state of a bill.
function Pill({ text, bg, ink, size = 13 }) {
  const t = useTheme();
  return (
    <View style={{ height: 30, flexShrink: 1, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 15, backgroundColor: t.c[bg] }}>
      <Txt size={size} weight={600} color={ink} tabular numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}

// Decline (white, red words) and Approve (orange) on a request's card.
function Choice({ title, primary, onPress, said, grow }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={said}
      style={({ pressed }) => [
        { flex: grow, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
        primary ? { backgroundColor: pressed ? t.c.primaryPressed : t.c.primary } : { backgroundColor: pressed ? t.c.errorTint : t.c.card, borderWidth: 1, borderColor: t.c.errorLine },
      ]}
    >
      <Txt size={14} weight={600} color={primary ? 'onPrimary' : 'errorText'} numberOfLines={1}>
        {title}
      </Txt>
    </Pressable>
  );
}
