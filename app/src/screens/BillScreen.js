import { Children, cloneElement, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { useNow, minutesSince } from '../lib/useNow';
import { money, orderLabel, clock, duration, tableName, plural } from '../lib/format';
import { printReceipt, shareReceipt } from '../lib/receipt';
import { isOpen, allSettled, amountDue, goodPayments, methodLabel, pendingDiscount, liveItems, handedOver, METHODS, TYPE_LABEL } from '../lib/orders';
import { useSeesBills } from '../lib/prices';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small } from '../components/Txt';
import { Icon } from '../components/Icon';
import { Glyph } from '../components/Glyph';
import { Card, Dash, Group } from '../components/Card';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/EmptyState';
import { Line } from '../components/Lists';
import { Success, Notice, Why } from '../components/Feedback';
import { BillItems } from '../components/OrderLines';
import { BillSummary } from '../components/BillSummary';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { DiscountSheet } from '../components/DiscountSheet';
import { Pick, MoneyField } from '../components/Kit';
import { NoteField } from '../components/ItemSheet';
import { plans } from '../lib/splitPlans';

const num = (text) => Number(String(text).replace(/[^0-9.]/g, '')) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

// The drawing on each way to pay. Paytm and PhonePe are UPI apps, so they share its drawing.
const GLYPH = { cash: 'cash', upi: 'upi', card: 'card', split: 'split', later: 'later', other: 'dots' };
// Paytm and PhonePe are UPI apps: they stand under the one UPI choice, and the app is picked below it.
const UPI_APPS = ['upi', 'paytm', 'phonepe'];
const kindOf = (m) => (UPI_APPS.includes(m) ? 'upi' : m);
const wayName = (m) => (m === 'later' ? 'Pay later' : METHODS[m]?.label ?? m);


// Round amounts a guest is likely to hand over: the exact bill, then the next 50, 100, 500, 1,000
// and 2,000 (₹861: ₹861, ₹900, ₹1,000, ₹2,000).
function quickCash(due) {
  const up = (step) => Math.ceil(due / step) * step;
  return [...new Set([due, up(50), up(100), up(500), up(1000), up(2000)])].filter((v) => v >= due).slice(0, 4);
}

// An equal split of what is still due among the parts not yet paid, in whole rupees; the last part
// takes what is left over (₹862 in three: ₹287, ₹287, ₹288).
function shares(due, n) {
  const base = n > 1 ? Math.floor(due / n) : due;
  if (n <= 1 || base <= 0) return [due];
  return [...Array(n - 1).fill(base), round2(due - base * (n - 1))];
}

// The parts of an equal split: the payments made so far fill the first ones, the rest share what is due.
function partsOf(n, takings, due) {
  const done = takings.map((p) => ({ amount: p.amount, payment: p }));
  return due > 0 ? [...done, ...shares(due, Math.max(1, n - done.length)).map((amount) => ({ amount }))] : done;
}

// Choices three to a row, all the same width (a short last row keeps their size).
function Three({ label, gap = 10, children }) {
  const [width, setWidth] = useState(0);
  const cell = width > 0 ? (width - gap * 2) / 3 : null;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {cell ? Children.map(children, (child) => (child ? cloneElement(child, { style: { flexGrow: 0, flexBasis: cell } }) : child)) : children}
    </View>
  );
}

// A white card of the bill pages: a fine edge, round corners.
function Panel({ style, children }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.c.card, borderRadius: t.radius.card }, t.edge, t.outline, style]}>{children}</View>;
}

// A section's name, with a quiet note at the right (Payments … 2 of 3 paid).
function Head({ title, note, style }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }, style]}>
      <Txt size={15} weight={600} accessibilityRole="header" style={{ flexShrink: 1 }}>
        {title}
      </Txt>
      {note ? (
        <Txt size={12} weight={500} color="textSecondary" tabular>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

// A small white button beside a page's title: View bill.
function SideButton({ title, glyph, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 2, bottom: 2 }}
      accessibilityRole="button"
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: 12, borderRadius: t.radius.small, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: pressed ? t.c.fill : t.c.card }, t.outline]}
    >
      <Glyph name={glyph} size={16} color="primary" />
      <Txt size={13} weight={600}>
        {title}
      </Txt>
    </Pressable>
  );
}

// An amount the guest handed over: grey, black when chosen.
function CashPill({ amount, selected, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={money(amount)}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={({ pressed }) => [{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: t.radius.pill, backgroundColor: selected ? t.c.ink : pressed ? t.c.fill2 : t.c.line }, selected ? null : t.outline]}
    >
      <Txt size={14} weight={600} color={selected ? 'onInk' : 'text'} tabular numberOfLines={1} adjustsFontSizeToFit>
        {money(amount)}
      </Txt>
    </Pressable>
  );
}

// How many parts the bill is split into (2 3 4 Custom): white boxes, the chosen one black.
function Ways({ label, selected, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 2, bottom: 2 }}
      accessibilityRole="radio"
      accessibilityLabel={label === 'Custom' ? 'Custom amounts' : `${label} parts`}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={({ pressed }) => [{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: t.radius.small, borderWidth: 1, borderColor: selected ? t.c.ink : t.c.cardLine, backgroundColor: selected ? t.c.ink : pressed ? t.c.fill : t.c.card }, selected ? null : t.outline]}
    >
      <Txt size={label === 'Custom' ? 14 : 15} weight={600} color={selected ? 'onInk' : 'text'} numberOfLines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

// One part of a bill paid in parts: a green tick when paid, a dashed ring while it waits (orange
// for the one being taken now).
function PartRow({ label, sub, amount, state, first }) {
  const t = useTheme();
  const now = state === 'now';
  const tone = state === 'paid' ? 'successText' : now ? 'link' : 'textSecondary';
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${sub}, ${money(amount)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, ...(first ? null : { borderTopWidth: t.hair, borderTopColor: t.c.line }) }}
    >
      {state === 'paid' ? (
        <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
          <Glyph name="check" size={14} color="onSolid" stroke={3} />
        </View>
      ) : (
        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: now ? t.c.primary : t.c.off }} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={14} weight={600}>
          {label}
        </Txt>
        <Txt size={12} weight={500} color={tone}>
          {sub}
        </Txt>
      </View>
      <Txt size={16} weight={600} color={now ? 'link' : 'text'} tabular>
        {money(amount)}
      </Txt>
    </View>
  );
}

// One bill from review to money: the dishes and totals, a discount if needed, the payment (in one
// go, in equal parts or typed amounts, or later at the counter), and what follows a payment.
//   paths  where "Edit order" and the trail lead for this role
export function BillScreen({ orderId, paths }) {
  const t = useTheme();
  const router = useRouter();
  // A closed table has no order screen to go back to: return to the list instead.
  const leave = () => (router.dismissTo ? router.dismissTo(paths.list) : router.navigate(paths.list));
  const toOrder = () => (router.canGoBack() ? router.back() : router.navigate(paths.order(orderId)));
  const restaurant = useAuth((s) => s.restaurant);
  const me = useAuth((s) => s.user);
  const collects = useCan('payments.collect');
  const closes = useCan('tables.close');
  const reopens = useCan('orders.manage'); // a manager's power: put back a table its waiter closed
  const seesBills = useSeesBills();
  const order = useLive((s) => s.orders.find((o) => o.id === orderId));
  const table = useLive((s) => s.tables.find((x) => x.id === order?.table_id));
  const now = useNow();
  const [step, setStep] = useState('review'); // review -> pay -> split -> done
  const [discounting, setDiscounting] = useState(false);
  const [method, setMethod] = useState(null); // the way to pay chosen on the payment page
  const [ways, setWays] = useState(null); // equal parts on the split card; 0 is custom amounts
  const [partMethod, setPartMethod] = useState(null); // how the next part is paid
  const [part, setPart] = useState(''); // the next typed amount
  const [pill, setPill] = useState(null); // a round amount of cash handed over
  const [typed, setTyped] = useState(''); // or one typed in
  const [reference, setReference] = useState('');
  const [app, setApp] = useState(null); // which UPI app, when the restaurant takes more than one
  const [checking, setChecking] = useState(null); // { method, amount, part }: did it go through?
  const [busy, setBusy] = useState(null);
  const [last, setLast] = useState(null); // the payment that settled the bill
  const [reopening, setReopening] = useState(false);
  const due = order ? amountDue(order) : 0;

  // The next typed amount starts at everything still due, and again after each payment.
  useEffect(() => {
    if (step === 'split') setPart(due > 0 ? String(due) : '');
  }, [step, due]);

  const inOrder = paths.order(orderId).startsWith('/given-orders');
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
  const short = order ? (order.type === 'dine_in' && order.table_label ? order.table_label : `#${order.number}`) : 'Bill';
  // Orders › T10 › Payment › Split for a waiter. At the counter the bill and its payment are both
  // Payments › T10 (boards M4b and M4d); only the split goes a step further.
  const header = (lastCrumb, between = [], onBack) =>
    inOrder ? (
      <AppHeader crumbs={[{ label: 'Orders', href: '/given-orders' }, { label: short, onPress: toOrder }, ...between, { label: lastCrumb }]} onBack={onBack} quietBack />
    ) : lastCrumb === 'Bill' || lastCrumb === 'Payment' ? (
      <AppHeader crumb={short} onBack={onBack} quietBack />
    ) : (
      <AppHeader crumb={lastCrumb} above={[{ label: short, onPress: () => setStep('review') }, ...between]} onBack={onBack} quietBack />
    );

  // A waiter who does not take payment never sees a bill: they close the table and the counter bills it.
  if (!seesBills) {
    return (
      <Screen header={header('Bill')}>
        <EmptyState art="slip" title="The bill is with the manager" text="Only staff who take payments see bills." />
      </Screen>
    );
  }

  if (!order) {
    return (
      <Screen header={header('Bill')}>
        <EmptyState art="slip" title="This bill is no longer open" text="It was settled or closed from another screen." />
      </Screen>
    );
  }

  const name = orderLabel(order);
  const dineIn = order.type === 'dine_in';
  // Its waiter closed the table: the bill is here, the table is free, and nothing more can be added
  // unless a manager reopens it, which works only while nobody new is at the table.
  const closed = handedOver(order);
  const taken = closed && dineIn && !!table && (table.status !== 'free' || !!table.locked_by);
  const paid = goodPayments(order);
  const takings = paid.filter((p) => p.kind !== 'refund');
  const waitingDiscount = pendingDiscount(order);
  const blocked = !allSettled(order)
    ? 'Serve or remove every dish before taking payment.'
    : order.pending_approvals.length > 0
      ? 'A request on this order is waiting for a manager.'
      : null;

  // The ways to pay, in the design's order: Cash, UPI, Card (and any UPI app taken), Split, Pay
  // later, Other. Pay later closes the order and leaves the bill with the counter.
  const methods = (restaurant?.settings?.payment_methods ?? ['cash', 'upi', 'card']).filter((m) => m !== 'split');
  const canLater = !closed && closes && (order.waiter_id === me?.id || reopens);
  const apps = methods.filter((m) => UPI_APPS.includes(m));
  const kinds = [...new Set(methods.map(kindOf))];
  const appOf = (kind) => (kind === 'upi' ? (app && apps.includes(app) ? app : apps[0]) : kind);
  const tiles = [...kinds.filter((m) => m !== 'other'), 'split', ...(canLater ? ['later'] : []), ...(kinds.includes('other') ? ['other'] : [])];
  const chosen = method && tiles.includes(method) ? method : tiles[0];
  const cash = chosen === 'cash' ? (pill ?? (typed !== '' ? num(typed) : null)) : null;
  const change = cash !== null ? round2(cash - due) : null;
  const shortCash = cash !== null && cash < due;
  const payProblem = shortCash ? `${money(cash)} is less than ${money(due)}.` : null;

  const act = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  // Records one payment. `part` is one part of a bill paid in parts.
  const record = (m, amount, { part: isPart, failed } = {}) =>
    act(failed ? 'failed' : 'pay', async () => {
      const after = await send('payment.add', {
        orderId: order.id,
        method: m,
        amount: amount < due ? amount : undefined,
        received: m === 'cash' && !isPart && cash !== null ? cash : undefined,
        reference: m !== 'cash' ? reference.trim() || undefined : undefined,
        status: failed ? 'failed' : 'successful',
      });
      setChecking(null);
      if (failed) return toast('Recorded as failed. The bill is still open.', { icon: 'close-circle-outline', tone: 'error', duration: 4000 });
      setPill(null);
      setTyped('');
      setReference('');
      if (isOpen(after)) {
        toast(`${money(amount)} by ${methodLabel(m)} recorded · ${money(amountDue(after))} left`, { tone: 'success', duration: 4000 });
        return;
      }
      plans.delete(order.id);
      setLast({ amount, method: m, change: m === 'cash' && !isPart && change > 0 ? change : 0, split: after.payment_method === 'split' });
      setStep('done');
    });

  // Cash is taken as it is. Any other way is asked first whether it went through; a failed try is
  // recorded too, and the bill stays open.
  const collect = (m, amount, isPart) => (m === 'cash' ? record(m, amount, { part: isPart }) : setChecking({ method: m, amount, part: isPart }));

  const payLater = () =>
    act('later', async () => {
      await send('order.handover', { orderId: order.id });
      toast(`${name} closed · ${money(due)} to pay later`, { tone: 'success', duration: 4000 });
      leave();
    });

  const guests = Number(order.guests) || 0;
  const n = ways ?? (guests >= 2 && guests <= 4 ? guests : 2);
  const startSplit = () => {
    plans.set(order.id, { n });
    setPartMethod(null);
    setStep('split');
  };
  const toPay = () => setStep(takings.length > 0 && plans.has(order.id) ? 'split' : 'pay');

  const checkSheet = (
    <BottomSheet
      visible={!!checking}
      onClose={busy ? () => {} : () => setChecking(null)}
      title={checking ? `${money(checking.amount)} by ${methodLabel(checking.method)}` : ''}
      subtitle="Confirm only when the payment has gone through. A failed try is recorded and the bill stays open."
      footer={
        <View style={{ gap: 10 }}>
          <Button title="Payment received" icon="check" loading={busy === 'pay'} disabled={busy === 'failed'} onPress={() => record(checking.method, checking.amount, { part: checking.part })} />
          <Button title="Payment failed" icon="close" variant="secondary" loading={busy === 'failed'} disabled={busy === 'pay'} onPress={() => record(checking.method, checking.amount, { part: checking.part, failed: true })} />
        </View>
      }
    >
      {checking && checking.amount < due ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <H style={{ flex: 1 }}>Left to pay after this</H>
          <Txt size={20} weight={600} tabular>
            {money(round2(due - checking.amount))}
          </Txt>
        </View>
      ) : null}
    </BottomSheet>
  );

  const half = { flex: 1, minHeight: 52, paddingHorizontal: 8 };

  // ---------- After a successful payment ----------
  if (step === 'done' || (!isOpen(order) && order.paid_at)) {
    const seated = order.status === 'paid';
    return (
      <Screen
        narrow
        header={header('Paid', [], () => router.back())}
        footer={
          seated ? (
            <View style={{ gap: 4 }}>
              <Button title="Close table" loading={busy === 'close'} onPress={() => act('close', async () => { await send('order.close', { orderId: order.id }); toast(`${name} closed and free again`, { tone: 'success' }); leave(); })} />
              <Button title="Guests are still seated" variant="link" quiet onPress={() => router.back()} />
            </View>
          ) : (
            <Button title="Done" onPress={() => router.back()} />
          )
        }
      >
        <Success compact title="Payment successful" text={`${money(order.paid_total)} received from ${name}${last?.split || order.payment_method === 'split' ? ' in parts' : ` by ${methodLabel(order.payment_method)}`}`}>
          {last?.change > 0 ? (
            <Group tone="warningTint">
              <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16 }}>
                <Icon name="cash" color="warning" />
                <H color="warning" style={{ flex: 1 }}>
                  Give {money(last.change)} change
                </H>
              </View>
            </Group>
          ) : null}
          <Card style={{ paddingVertical: 10 }}>
            <Line label={`Bill #${order.number}`} value={money(order.total)} />
            {paid.map((p) => (
              <Line key={p.id} label={`${methodLabel(p.method)}${p.reference ? ` · ${p.reference}` : ''} · ${clock(p.created_at)}`} value={`${p.kind === 'refund' ? '− ' : ''}${money(p.amount)}`} tone={p.kind === 'refund' ? 'error' : 'text'} />
            ))}
          </Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Print bill" icon="printer-outline" variant="secondary" small loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={half} />
            <Button title="Share receipt" icon="share-variant-outline" variant="secondary" small loading={busy === 'share'} onPress={() => act('share', async () => { if ((await shareReceipt(order, restaurant)) === 'copied') toast('Bill copied. Paste it into a message.', { icon: 'check' }); })} style={half} />
          </View>
          {seated ? <Small center>{tableName(order.table_label)} stays marked Paid until it is closed.</Small> : null}
        </Success>
      </Screen>
    );
  }

  // ---------- Paying in parts ----------
  if (step === 'split') {
    const plan = plans.get(order.id) ?? { n: 0 };
    const equal = plan.n > 0;
    const parts = equal ? partsOf(plan.n, takings, due) : null;
    const current = parts ? parts.findIndex((p) => !p.payment) : -1;
    const pm = partMethod && kinds.includes(partMethod) ? partMethod : kinds[0];
    const amount = equal ? (parts[current]?.amount ?? due) : num(part);
    const splitProblem = equal ? null : !(amount > 0) ? 'Type the amount of this payment.' : amount > due ? `Only ${money(due)} is left to pay.` : null;
    const share = Math.round((Math.min(order.paid_total, order.total) / (order.total || 1)) * 100);
    const rows = equal
      ? parts.map((p, i) => (
          <PartRow
            key={i}
            first={i === 0}
            label={`Part ${i + 1}`}
            sub={p.payment ? `Paid · ${methodLabel(p.payment.method)}` : 'Waiting'}
            amount={p.amount}
            state={p.payment ? 'paid' : i === current ? 'now' : 'later'}
          />
        ))
      : takings.map((p, i) => <PartRow key={p.id} first={i === 0} label={`Payment ${i + 1}`} sub={`Paid · ${methodLabel(p.method)}`} amount={p.amount} state="paid" />);
    return (
      <Screen
        narrow
        header={header('Split', [{ label: 'Payment', onPress: () => setStep('pay') }], () => setStep('pay'))}
        footer={
          <View>
            <Why>{blocked ?? splitProblem}</Why>
            <Button
              title={`Collect ${money(amount > 0 ? Math.min(amount, due) : 0)} by ${methodLabel(appOf(pm))}${equal ? ` · Part ${current + 1}` : ''}`}
              loading={busy === 'pay'}
              disabled={!!blocked || !!splitProblem || due <= 0}
              onPress={() => collect(appOf(pm), Math.min(amount, due), true)}
            />
          </View>
        }
      >
        <Txt size={24} weight={600} accessibilityRole="header">
          Split payment
        </Txt>
        <Txt size={13} weight={500} color="textSecondary">
          {equal ? `${name} · Split ${plan.n} ways · ${money(shares(order.total, plan.n)[0])} each` : `${name} · Custom amounts`}
        </Txt>

        <View style={{ marginTop: 16, flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          <Txt size={22} weight={600} tabular>
            {money(order.paid_total)}
          </Txt>
          <Txt size={13} weight={500} color="textSecondary" tabular style={{ flex: 1 }}>
            of {money(order.total)} paid
          </Txt>
          <Txt size={13} weight={600} color="link" tabular>
            {money(due)} left
          </Txt>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Paid so far"
          accessibilityValue={{ min: 0, max: 100, now: share }}
          style={{ marginTop: 8, height: 8, borderRadius: t.radius.pill, backgroundColor: t.c.cardLine, overflow: 'hidden' }}
        >
          <View style={{ width: `${share}%`, height: 8, borderRadius: t.radius.pill, backgroundColor: t.c.success }} />
        </View>

        {rows.length > 0 ? (
          <>
            <Head title="Payments" note={equal ? `${takings.length} of ${parts.length} paid` : `${takings.length} paid · ${money(due)} left`} style={{ marginTop: 16 }} />
            <Panel style={{ marginTop: 10, paddingVertical: 4, paddingHorizontal: 16 }}>{rows}</Panel>
          </>
        ) : null}

        {equal ? (
          <Head title={`Part ${current + 1} pays by`} style={{ marginTop: 16 }} />
        ) : (
          <>
            <Head title="Next payment" style={{ marginTop: 16 }} />
            <View style={{ marginTop: 10 }}>
              <MoneyField bold label="Amount" value={part} onChangeText={setPart} error={amount > due} />
            </View>
          </>
        )}
        <View style={{ marginTop: 10 }}>
          <Three label={equal ? `Part ${current + 1} pays by` : 'Paid by'} gap={8}>
            {kinds.map((m) => (
              <Pick key={m} label={wayName(m)} selected={pm === m} onPress={() => setPartMethod(m)} />
            ))}
          </Three>
        </View>
        {pm === 'upi' && apps.length > 1 ? (
          <>
            <Head title="UPI app" style={{ marginTop: 16 }} />
            <View style={{ marginTop: 10 }}>
              <Three label="UPI app" gap={8}>
                {apps.map((a) => (
                  <Pick key={a} label={wayName(a)} selected={appOf('upi') === a} onPress={() => setApp(a)} />
                ))}
              </Three>
            </View>
          </>
        ) : null}
        {checkSheet}
      </Screen>
    );
  }

  // ---------- The way to pay ----------
  if (step === 'pay') {
    const each = shares(due, n);
    return (
      <Screen
        narrow
        header={header('Payment', [], () => setStep('review'))}
        footer={
          <View>
            <Why>{chosen === 'cash' ? payProblem : null}</Why>
            {chosen === 'split' ? (
              <Button title="Continue to split" after="arrow-right" disabled={!!blocked || due <= 0} onPress={startSplit} />
            ) : chosen === 'later' ? (
              <Button title="Confirm pay later" amount={money(due)} loading={busy === 'later'} disabled={!!blocked} onPress={payLater} />
            ) : (
              <Button title="Confirm payment" amount={money(due)} loading={busy === 'pay'} disabled={!!payProblem || !!blocked} onPress={() => collect(appOf(chosen), due, false)} />
            )}
          </View>
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={24} weight={600} accessibilityRole="header">
              {name}
            </Txt>
            <Txt size={13} weight={500} color="textSecondary">
              {(inOrder ? [`Order #${order.number}`, TYPE_LABEL[order.type], guests ? plural(guests, 'guest') : null] : [`Bill #${order.number}`, TYPE_LABEL[order.type], order.waiter_name]).filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <SideButton title="View bill" glyph="receipt" onPress={() => setStep('review')} />
        </View>

        <View style={{ alignItems: 'center', marginTop: 18 }}>
          <Txt size={13} weight={500} color="textSecondary">
            {order.paid_total > 0 ? 'Still to pay' : 'Bill amount'}
          </Txt>
          <Txt size={40} weight={600} tabular numberOfLines={1} adjustsFontSizeToFit>
            {money(due)}
          </Txt>
        </View>

        {takings.length > 0 ? (
          <>
            <Head title="Payments" note={`${takings.length} paid · ${money(due)} left`} style={{ marginTop: 16 }} />
            <Panel style={{ marginTop: 10, paddingVertical: 4, paddingHorizontal: 16 }}>
              {takings.map((p, i) => (
                <PartRow key={p.id} first={i === 0} label={`Payment ${i + 1}`} sub={`Paid · ${methodLabel(p.method)}`} amount={p.amount} state="paid" />
              ))}
            </Panel>
          </>
        ) : null}
        {blocked ? <Notice tone="warning" icon="lock-outline" text={blocked} style={{ marginTop: 12 }} /> : null}

        <Head title="Payment method" style={{ marginTop: 16 }} />
        <View style={{ marginTop: 10 }}>
          <Three label="Payment method">
            {tiles.map((m) => (
              <Pick key={m} glyph={GLYPH[m] ?? 'dots'} label={wayName(m)} selected={chosen === m} onPress={() => setMethod(m)} />
            ))}
          </Three>
        </View>

        {chosen === 'cash' ? (
          <>
            <Head title="Cash received" style={{ marginTop: 14 }} />
            <Panel style={{ marginTop: 10, padding: 12, gap: 12 }}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Cash received" style={{ flexDirection: 'row', gap: 8 }}>
                {quickCash(due).map((v) => (
                  <CashPill key={v} amount={v} selected={pill === v} onPress={() => { setPill(pill === v ? null : v); setTyped(''); }} />
                ))}
              </View>
              <MoneyField label="Other amount" placeholder="Other amount" value={typed} onChangeText={(text) => { setTyped(text); setPill(null); }} error={shortCash && pill === null} />
              {change !== null && change >= 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4, minHeight: 28 }}>
                  <Txt size={14} weight={600}>
                    Change to give back
                  </Txt>
                  <Txt size={20} weight={600} color={change > 0 ? 'success' : 'text'} tabular>
                    {money(change)}
                  </Txt>
                </View>
              ) : null}
            </Panel>
          </>
        ) : chosen === 'split' ? (
          <Panel style={{ marginTop: 14, padding: 16, gap: 12 }}>
            <Head title="Split into" note={`${order.paid_total > 0 ? 'Left' : 'Total'} ${money(due)}`} />
            <View accessibilityRole="radiogroup" accessibilityLabel="Split into" style={{ flexDirection: 'row', gap: 8 }}>
              {[2, 3, 4, 0].map((k) => (
                <Ways key={k} label={k ? String(k) : 'Custom'} selected={n === k} onPress={() => setWays(k)} />
              ))}
            </View>
            <View style={{ height: t.hair, backgroundColor: t.c.cardLine }} />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={20} weight={600} tabular style={{ flexShrink: 1 }}>
                {n ? `${money(each[0])}${each[each.length - 1] !== each[0] ? `–${money(each[each.length - 1])}` : ''} per guest` : 'Any amounts'}
              </Txt>
              <Txt size={13} weight={500} color="textSecondary" tabular>
                {n ? `${plural(n, 'guest')} · ${money(due)}` : `By any way · ${money(due)}`}
              </Txt>
            </View>
          </Panel>
        ) : chosen === 'later' ? (
          <>
            <Head title="Pay later" style={{ marginTop: 14 }} />
            <Panel style={{ marginTop: 10, padding: 16 }}>
              <Txt size={14} weight={500} color="textSecondary">
                {`${dineIn ? `${name} is closed and free for new guests.` : 'The order is closed.'} The bill of ${money(due)} ${me?.role === 'waiter' ? 'goes to Payments, and a cashier or manager takes the money when the guest pays.' : 'stays in Payments until the guest pays.'}`}
              </Txt>
            </Panel>
          </>
        ) : (
          <>
            <Head title={chosen === 'other' ? 'Payment details' : `${wayName(chosen)} payment`} style={{ marginTop: 14 }} />
            <Panel style={{ marginTop: 10, padding: 12, gap: 12 }}>
              {chosen === 'upi' && apps.length > 1 ? (
                <Three label="UPI app" gap={8}>
                  {apps.map((a) => (
                    <Pick key={a} label={wayName(a)} selected={appOf('upi') === a} onPress={() => setApp(a)} />
                  ))}
                </Three>
              ) : null}
              {chosen === 'upi' && restaurant?.settings?.devices?.upi_id ? (
                <View style={{ paddingHorizontal: 4 }}>
                  <Txt size={12} weight={500} color="textSecondary">
                    Collect on UPI ID
                  </Txt>
                  <Txt size={16} weight={600} selectable>
                    {restaurant.settings.devices.upi_id}
                  </Txt>
                </View>
              ) : null}
              <NoteField icon="receipt" value={reference} onChangeText={setReference} placeholder={chosen === 'card' ? 'Slip or approval number (optional)' : 'Transaction ID (optional)'} label="Reference" maxLength={40} />
            </Panel>
          </>
        )}
        {checkSheet}
      </Screen>
    );
  }

  // ---------- Bill review ----------
  return (
    <Screen
      narrow
      header={header('Bill', [], inOrder ? toOrder : undefined)}
      footer={
        collects ? (
          <Button title={order.paid_total > 0 ? 'Collect the rest' : 'Proceed to payment'} amount={order.paid_total > 0 ? money(due) : undefined} after="arrow-right" disabled={!!blocked} onPress={toPay} />
        ) : order.bill_requested_at ? (
          <Button title="Sent to the manager" icon="send" disabled onPress={() => {}} />
        ) : (
          <Button title="Send bill to manager" icon="send" disabled={!!blocked} loading={busy === 'bill'} onPress={() => act('bill', async () => { await send('bill.request', { orderId: order.id }); toast('The bill is with the manager for payment', { tone: 'success', duration: 4000 }); })} />
        )
      }
    >
      <Txt size={24} weight={600} accessibilityRole="header">
        Bill
      </Txt>
      <Txt size={13} weight={500} color="textSecondary">
        {(inOrder ? [name, `Order #${order.number}`, TYPE_LABEL[order.type], order.area_name] : [name, `Bill #${order.number}`, TYPE_LABEL[order.type], order.waiter_name]).filter(Boolean).join(' · ')}
      </Txt>

      <View style={{ gap: 14, marginTop: 14 }}>
        {closed ? (
          <Notice
            tone={taken ? 'warning' : 'success'}
            icon={taken ? 'account-group-outline' : 'check'}
            title={`${order.waiter_name} closed ${dineIn ? name : 'this order'} at ${clock(order.handed_over_at)}`}
            text={
              taken
                ? `${name} has new guests now, so this order cannot be reopened. Put extra dishes on a new order.`
                : `${dineIn ? 'The table is free for new guests. ' : ''}Take the payment here${reopens ? ', or reopen it if the guests want more' : ''}.`
            }
          />
        ) : null}

        <View style={[{ paddingVertical: 16, paddingHorizontal: 18, borderRadius: t.radius.big, backgroundColor: t.c.card }, t.edge, t.outline, t.name === 'light' ? { boxShadow: '0px 6px 18px rgba(24, 24, 27, 0.05)' } : null]}>
          <Txt size={12} weight={500} color="textSecondary" tabular>
            {clock(order.created_at)} · {duration(minutesSince(order.created_at, now))} · {order.waiter_name}
          </Txt>
          <View style={{ paddingTop: 12 }}>
            <BillItems items={liveItems(order)} />
          </View>
          <Dash style={{ marginTop: 14, marginBottom: 10 }} />
          <BillSummary bill={order} huge={paid.length === 0} />
          {paid.length > 0 ? (
            <>
              <Dash />
              {paid.map((p) => (
                <Line soft key={p.id} label={`Paid · ${methodLabel(p.method)} · ${clock(p.created_at)}`} value={`${p.kind === 'refund' ? '− ' : ''}${money(p.amount)}`} tone="successText" />
              ))}
              <Dash />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Txt size={16} weight={600} style={{ flex: 1 }}>
                  Still to pay
                </Txt>
                <Txt size={32} weight={600} tabular numberOfLines={1} adjustsFontSizeToFit>
                  {money(due)}
                </Txt>
              </View>
            </>
          ) : null}
        </View>

        {order.discount_reason && order.discount_amount > 0 ? <Small style={{ paddingHorizontal: 8 }}>Discount reason: {order.discount_reason}</Small> : null}
        {waitingDiscount ? (
          <Notice
            tone="warning"
            icon="clock-outline"
            title="Discount waiting for approval"
            text={`${waitingDiscount.payload.type === 'amount' ? money(waitingDiscount.payload.value) : `${waitingDiscount.payload.value ?? waitingDiscount.payload.pct}%`} was asked for. It is not on the bill until a manager approves it.`}
          />
        ) : null}
        {blocked && !waitingDiscount ? <Notice tone="warning" icon="lock-outline" text={blocked} /> : null}
        {!collects && me?.role === 'waiter' ? <Notice text="You do not take payments. Send the bill to the manager, who settles it." /> : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!closed ? (
            <Button title="Edit order" icon="pencil" variant="secondary" fine onPress={() => router.push(paths.order(order.id))} style={{ flex: 1, paddingHorizontal: 8 }} />
          ) : reopens ? (
            <Button title={dineIn ? 'Reopen table' : 'Reopen order'} icon="restore" variant="secondary" fine disabled={taken} onPress={() => setReopening(true)} style={{ flex: 1, paddingHorizontal: 8 }} />
          ) : null}
          <Button
            title={order.discount_amount > 0 ? 'Edit discount' : 'Apply discount'}
            icon="tag"
            variant="tint"
            fine
            disabled={!!waitingDiscount || order.paid_total > 0}
            onPress={() => setDiscounting(true)}
            style={{ flex: 1, paddingHorizontal: 8 }}
          />
        </View>
      </View>

      <DiscountSheet visible={discounting} order={order} onClose={() => setDiscounting(false)} onApplied={collects ? toPay : undefined} next={collects ? 'Proceed to payment' : 'Apply discount'} />
      <ConfirmSheet
        visible={reopening}
        title={`Reopen ${name}?`}
        text={`Order #${order.number} goes back${dineIn ? ` on ${name}` : ''} to ${order.waiter_name}, who can add dishes again. Its bill leaves Payments until it is closed again.`}
        confirmLabel={dineIn ? 'Reopen table' : 'Reopen order'}
        busy={busy === 'reopen'}
        onConfirm={() =>
          act('reopen', async () => {
            await send('order.reopen', { orderId: order.id });
            setReopening(false);
            toast(`${name} reopened for ${order.waiter_name}`, { tone: 'success' });
            leave();
          }).then(() => setReopening(false))
        }
        onClose={() => setReopening(false)}
      />
    </Screen>
  );
}
