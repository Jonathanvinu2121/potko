import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { useNow, minutesSince } from '../lib/useNow';
import { money, money2, orderLabel, clock, duration, tableName } from '../lib/format';
import { printReceipt, shareReceipt } from '../lib/receipt';
import { isOpen, allSettled, amountDue, goodPayments, methodLabel, pendingDiscount, liveItems, handedOver, METHODS, TYPE_ICON, TYPE_LABEL } from '../lib/orders';
import { useSeesBills } from '../lib/prices';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small, Title } from '../components/Txt';
import { Icon } from '../components/Icon';
import { Card, Dash, Group } from '../components/Card';
import { Chip } from '../components/Chip';
import { ListRow, Sec } from '../components/Rows';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/EmptyState';
import { Line, Tabs } from '../components/Lists';
import { Success, Notice, Why } from '../components/Feedback';
import { BillItems } from '../components/OrderLines';
import { BillSummary } from '../components/BillSummary';
import { ConfirmSheet, SheetButtons } from '../components/ConfirmSheet';
import { SwitchRow } from '../components/Forms';

const num = (text) => Number(String(text).replace(/[^0-9.]/g, '')) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

// Round amounts a guest is likely to hand over: the exact bill, then the next 50, 100 and 500.
function quickCash(due) {
  const up = (step) => Math.ceil(due / step) * step;
  return [...new Set([due, up(50), up(100), up(500)])].filter((v) => v >= due).slice(0, 4);
}

// The discount sheet: a percentage or a fixed amount, with a reason. Within the person's own
// limit it applies at once; above it, it goes to a manager and the bill waits for the answer.
function DiscountSheet({ visible, order, onClose }) {
  const settings = useAuth((s) => s.restaurant?.settings);
  const limit = useAuth((s) => s.user?.discount_limit ?? 0);
  const [type, setType] = useState('pct');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setType(order.discount_type === 'amount' && order.discount_value > 0 ? 'amount' : 'pct');
    setValue(order.discount_value > 0 ? String(order.discount_value) : '');
    setReason(null);
    setNote('');
    setBusy(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = num(value);
  const amount = type === 'pct' ? round2((order.subtotal * v) / 100) : v;
  const pct = type === 'pct' ? v : order.subtotal > 0 ? round2((v / order.subtotal) * 100) : 0;
  const tooMuch = type === 'pct' ? v > 100 : v > order.subtotal;
  const needsApproval = pct > limit;
  const why = [reason, note.trim()].filter(Boolean).join(' — ');
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

  const apply = async () => {
    setBusy(true);
    try {
      if (needsApproval) {
        await send('approval.request', { type: 'discount', orderId: order.id, payload: { type, value: v, reason: why } });
        toast('Sent to the manager for approval', { icon: 'shield-account-outline', duration: 4000 });
      } else {
        await send('discount.apply', { orderId: order.id, type, value: v, reason: why });
        toast(v > 0 ? `Discount of ${money(amount)} applied` : 'Discount removed', { tone: 'success' });
      }
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await send('discount.apply', { orderId: order.id, type: 'pct', value: 0 });
      toast('Discount removed', { tone: 'success' });
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      title="Apply Discount"
      footer={
        <SheetButtons onCancel={onClose} disabled={busy}>
          <Button title={needsApproval ? 'Ask Manager' : 'Apply Discount'} disabled={!(v > 0) || tooMuch || !why} loading={busy} onPress={apply} />
        </SheetButtons>
      }
    >
      <Tabs options={[{ value: 'pct', label: 'Percentage' }, { value: 'amount', label: 'Fixed Amount' }]} value={type} onChange={(next) => { setType(next); setValue(''); }} choice />
      {type === 'pct' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(settings?.discount_presets ?? [5, 10, 15, 20]).map((p) => (
            <Chip key={p} label={`${p}%`} selected={v === p} onPress={() => setValue(String(p))} />
          ))}
        </View>
      ) : null}
      <TextField
        label={type === 'pct' ? 'Discount (%)' : 'Discount amount (₹)'}
        icon={type === 'pct' ? 'percent-outline' : 'tag-outline'}
        value={value}
        onChangeText={(text) => setValue(text.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        maxLength={8}
        placeholder={type === 'pct' ? 'e.g. 10' : 'e.g. 100'}
        error={tooMuch ? `The discount cannot be more than the bill (${money2(order.subtotal)}).` : undefined}
      />
      {!tooMuch && v > 0 ? (
        <View style={{ paddingHorizontal: 4, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <H style={{ flex: 1 }}>{type === 'pct' ? `Discount (${v}%)` : `Discount (${pct}% of the bill)`}</H>
            <Title color="error" tabular>{`− ${money2(amount)}`}</Title>
          </View>
          <Small>Taken off {money2(order.subtotal)} before tax. The new total shows as soon as it is applied.</Small>
        </View>
      ) : null}
      {needsApproval && !tooMuch ? <Notice tone="warning" icon="shield-check-outline" text={`You can give up to ${limit}% yourself. This goes to a manager, and the bill waits for the answer.`} /> : null}
      <View style={{ gap: 8 }}>
        <Txt size={13} weight={600} style={{ paddingHorizontal: 4 }}>
          Reason
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(settings?.discount_reasons ?? ['Regular customer', 'Other']).map((r) => (
            <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
          ))}
        </View>
        <TextField icon="note-text-outline" value={note} onChangeText={setNote} placeholder="Add a note (optional)" autoCapitalize="sentences" maxLength={120} />
      </View>
      {order.discount_amount > 0 ? <Button title="Remove Discount" icon="trash-can-outline" variant="link" danger disabled={busy} onPress={remove} style={{ alignSelf: 'center' }} /> : null}
    </BottomSheet>
  );
}

// One bill from review to money: the dishes and totals, a discount if needed, the payment
// (in one go or in parts), and what follows a successful payment.
//   paths  where "Edit Order" leads for this role
export function BillScreen({ orderId, paths }) {
  const t = useTheme();
  const router = useRouter();
  // A closed table has no order screen to go back to: return to the list instead.
  const leave = () => (router.dismissTo ? router.dismissTo(paths.list) : router.navigate(paths.list));
  const restaurant = useAuth((s) => s.restaurant);
  const role = useAuth((s) => s.user?.role);
  const collects = useCan('payments.collect');
  const order = useLive((s) => s.orders.find((o) => o.id === orderId));
  const now = useNow();
  const [step, setStep] = useState('review'); // review -> pay -> done
  const [discounting, setDiscounting] = useState(false);
  const [method, setMethod] = useState(null);
  const [split, setSplit] = useState(false);
  const [part, setPart] = useState('');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(null);
  const [last, setLast] = useState(null); // the payment that settled the bill
  const seesBills = useSeesBills();
  const reopens = useCan('orders.manage'); // a manager's power: put back a table its waiter closed
  const table = useLive((s) => s.tables.find((x) => x.id === order?.table_id));
  const [reopening, setReopening] = useState(false);

  const methods = restaurant?.settings?.payment_methods ?? ['cash', 'upi', 'card'];
  // The trail: Given Orders › Table 10 › Bill for a waiter; Payments › Table 10 at the counter.
  const inOrder = paths.order(orderId).startsWith('/given-orders');
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

  // A waiter who does not take payment never sees a bill: they close the table and the counter bills it.
  if (!seesBills) {
    return (
      <Screen header={<AppHeader title="Bill" back />}>
        <EmptyState art="slip" title="The bill is with the manager" text="Only staff who take payments see bills." />
      </Screen>
    );
  }

  if (!order) {
    return (
      <Screen header={<AppHeader title="Bill" back />}>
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
  const due = amountDue(order);
  const paid = goodPayments(order);
  const waitingDiscount = pendingDiscount(order);
  const blocked = !allSettled(order)
    ? 'Serve or remove every dish before taking payment.'
    : order.pending_approvals.length > 0
      ? 'A request on this order is waiting for a manager.'
      : null;
  const chosen = method ?? methods[0];
  const amount = split ? Math.min(num(part), due) : due;
  const cash = chosen === 'cash' && received !== '' ? num(received) : null;
  const change = cash !== null ? round2(cash - amount) : null;
  const short = cash !== null && cash < amount;
  const payProblem = split && !(amount > 0) ? 'Enter the amount paid by this method.' : short ? `${money(cash)} is less than ${money(amount)}.` : null;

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

  const pay = (status) =>
    act(status === 'failed' ? 'failed' : 'pay', async () => {
      const after = await send('payment.add', {
        orderId: order.id,
        method: chosen,
        amount: split ? amount : undefined,
        received: cash ?? undefined,
        reference: reference.trim() || undefined,
        status,
      });
      setConfirming(false);
      if (status === 'failed') return toast('Recorded as failed. The bill is still open.', { icon: 'close-circle-outline', tone: 'error', duration: 4000 });
      setReceived('');
      setReference('');
      setPart('');
      if (isOpen(after)) {
        // The usual next step is the rest in one go, by another method: split is switched off, so
        // Confirm Payment offers what is left instead of ₹0. It can be switched on again for a third part.
        setSplit(false);
        toast(`${money(amount)} by ${methodLabel(chosen)} recorded · ${money(amountDue(after))} left`, { tone: 'success', duration: 4000 });
        return;
      }
      setLast({ amount, method: chosen, change: change > 0 ? change : 0, total: after.total, split: after.payment_method === 'split' });
      setStep('done');
    });

  const half = { flex: 1, minHeight: 52, paddingHorizontal: 8 };

  // ---------- After a successful payment ----------
  if (step === 'done' || (!isOpen(order) && order.paid_at)) {
    const seated = order.status === 'paid';
    return (
      <Screen
        narrow
        header={<AppHeader title="Bill" subtitle={`${name} · Order #${order.number}`} back onBack={() => router.back()} crumb="Paid" crumbIcon="cash-check" above={[{ label: name, onPress: () => router.back() }]} />}
        footer={
          seated ? (
            <View style={{ gap: 4 }}>
              <Button title="Close Table" loading={busy === 'close'} onPress={() => act('close', async () => { await send('order.close', { orderId: order.id }); toast(`${name} closed and free again`, { tone: 'success' }); leave(); })} />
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
            <Button title="Print Bill" icon="printer-outline" variant="secondary" small loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={half} />
            <Button title="Share Receipt" icon="share-variant-outline" variant="secondary" small loading={busy === 'share'} onPress={() => act('share', async () => { if ((await shareReceipt(order, restaurant)) === 'copied') toast('Bill copied. Paste it into a message.', { icon: 'check' }); })} style={half} />
          </View>
          {seated ? <Small center>{tableName(order.table_label)} stays marked Paid until it is closed.</Small> : null}
        </Success>
      </Screen>
    );
  }

  // ---------- Payment method and confirmation ----------
  if (step === 'pay') {
    return (
      <Screen
        narrow
        header={<AppHeader title="Payment" subtitle={`${name} · Order #${order.number} · ${TYPE_LABEL[order.type]}`} back onBack={() => setStep('review')} crumbIcon="cash-multiple" above={[{ label: name, onPress: () => setStep('review') }]} />}
        footer={
          <View>
            <Why>{payProblem}</Why>
            <Button title="Confirm Payment" amount={amount > 0 ? money(amount) : undefined} disabled={!!payProblem || !!blocked} onPress={() => setConfirming(true)} />
          </View>
        }
      >
        <View style={{ alignItems: 'center', paddingBottom: 14 }}>
          <Small>{order.paid_total > 0 ? 'Still to pay' : 'Bill Amount'}</Small>
          <Txt size={46} weight={700} tabular numberOfLines={1} adjustsFontSizeToFit>
            {money(due)}
          </Txt>
        </View>
        {paid.length > 0 ? (
          <Card style={{ paddingVertical: 8, marginBottom: 12 }}>
            {paid.map((p) => (
              <Line key={p.id} label={`Paid · ${methodLabel(p.method)} · ${clock(p.created_at)}`} value={money(p.amount)} tone="success" />
            ))}
          </Card>
        ) : null}
        {blocked ? <Notice tone="warning" icon="lock-outline" text={blocked} style={{ marginBottom: 12 }} /> : null}

        <View accessibilityRole="radiogroup" accessibilityLabel="Payment method" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {methods.map((m) => {
            const selected = chosen === m;
            return (
              <Pressable
                key={m}
                onPress={() => { setMethod(m); setReceived(''); }}
                accessibilityRole="radio"
                accessibilityLabel={METHODS[m]?.label ?? m}
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  flexBasis: '29%',
                  minHeight: 84,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  paddingHorizontal: 4,
                  borderRadius: t.radius.card,
                  borderWidth: 2.5,
                  borderColor: selected ? t.c.ink : t.name === 'contrast' ? t.c.line : 'transparent',
                  backgroundColor: pressed ? t.c.fill : t.c.card,
                  ...t.lift,
                })}
              >
                <Icon name={METHODS[m]?.icon ?? 'cash'} size={24} />
                <Txt weight={600} center>
                  {METHODS[m]?.label ?? m}
                </Txt>
              </Pressable>
            );
          })}
        </View>

        {chosen === 'cash' ? (
          <>
            <Sec title="Cash received" style={{ paddingTop: 18, paddingBottom: 8 }} />
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {quickCash(amount || due).map((v) => (
                  <Chip key={v} label={money(v)} selected={cash === v} onPress={() => setReceived(String(v))} />
                ))}
              </View>
              <TextField value={received} onChangeText={(text) => setReceived(text.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" maxLength={9} placeholder="Other amount (optional)" error={short} />
              {change !== null && change >= 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 4 }}>
                  <H style={{ flex: 1 }}>Change to give back</H>
                  <Title tabular color={change > 0 ? 'warning' : 'text'}>
                    {money(change)}
                  </Title>
                </View>
              ) : null}
            </Card>
          </>
        ) : (
          <View style={{ gap: 14, paddingTop: 14 }}>
            {chosen === 'upi' && restaurant?.settings?.devices?.upi_id ? (
              <Group>
                <ListRow left={<Icon name="qrcode-scan" color="textSecondary" />} title={<Small>Collect on UPI ID</Small>} sub={<H selectable>{restaurant.settings.devices.upi_id}</H>} />
              </Group>
            ) : null}
            <TextField label="Reference" optional icon="receipt-text-outline" value={reference} onChangeText={setReference} placeholder={chosen === 'card' ? 'Slip or approval number' : 'Transaction ID'} autoCapitalize="characters" maxLength={40} />
          </View>
        )}

        <Group style={{ marginTop: 12 }}>
          <View>
            <SwitchRow title="Split payment" text="Part now, the rest by another method" value={split} onChange={(on) => { setSplit(on); setPart(''); }} />
            {split ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>
                <TextField label={`Amount by ${METHODS[chosen]?.label ?? chosen}`} optional={`up to ${money(due)}`} large value={part} onChangeText={(text) => setPart(text.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" maxLength={9} placeholder="0" />
                {amount > 0 ? <Line label="Left to pay after this" value={money(round2(due - amount))} /> : null}
              </View>
            ) : null}
          </View>
        </Group>

        <BottomSheet
          visible={confirming}
          onClose={busy ? () => {} : () => setConfirming(false)}
          title={`${money(amount)} by ${METHODS[chosen]?.label ?? chosen}`}
          subtitle={
            chosen === 'cash'
              ? `Confirm that ${money(cash ?? amount)} was handed over${change > 0 ? ` and give ${money(change)} back` : ''}.`
              : `Confirm only when the ${METHODS[chosen]?.label ?? chosen} payment has gone through. A failed or cancelled try is recorded and the bill stays open.`
          }
          footer={
            chosen === 'cash' ? (
              <SheetButtons onCancel={() => setConfirming(false)} disabled={!!busy}>
                <Button title="Cash Received" loading={busy === 'pay'} onPress={() => pay('successful')} />
              </SheetButtons>
            ) : (
              <View style={{ gap: 10 }}>
                <Button title="Payment Received" icon="check" loading={busy === 'pay'} disabled={busy === 'failed'} onPress={() => pay('successful')} />
                <Button title="Payment Failed" icon="close" variant="secondary" loading={busy === 'failed'} disabled={busy === 'pay'} onPress={() => pay('failed')} />
              </View>
            )
          }
        >
          {amount < due ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
              <H style={{ flex: 1 }}>Left to pay after this</H>
              <Title tabular>{money(round2(due - amount))}</Title>
            </View>
          ) : null}
        </BottomSheet>
      </Screen>
    );
  }

  // ---------- Bill review ----------
  return (
    <Screen
      narrow
      header={<AppHeader title="Bill" subtitle={[name, `Order #${order.number}`, TYPE_LABEL[order.type], order.area_name].filter(Boolean).join(' · ')} back crumb={inOrder ? 'Bill' : name} crumbIcon={inOrder ? 'receipt-text-outline' : TYPE_ICON[order.type]} above={inOrder ? [{ label: name, onPress: () => router.back() }] : undefined} />}
      footer={
        collects ? (
          <Button title={order.paid_total > 0 ? `Take the remaining ${money(due)}` : 'Proceed to Payment'} after="arrow-right" disabled={!!blocked} onPress={() => setStep('pay')} />
        ) : order.bill_requested_at ? (
          <Button title="Sent to the manager" icon="send-outline" disabled onPress={() => {}} />
        ) : (
          <Button title="Send Bill to Manager" icon="send-outline" disabled={!!blocked} loading={busy === 'bill'} onPress={() => act('bill', async () => { await send('bill.request', { orderId: order.id }); toast('The bill is with the manager for payment', { tone: 'success', duration: 4000 }); })} />
        )
      }
    >
      <View style={{ gap: 12 }}>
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

        <Card style={{ borderRadius: t.radius.big, padding: 18 }}>
          <Small tabular>
            {clock(order.created_at)} · {duration(minutesSince(order.created_at, now))} · {order.waiter_name}
          </Small>
          <View style={{ paddingTop: 12 }}>
            <BillItems items={liveItems(order)} />
          </View>
          <Dash style={{ marginTop: 16 }} />
          <BillSummary bill={order} huge={paid.length === 0} />
          {paid.length > 0 ? (
            <>
              <Dash />
              {paid.map((p) => (
                <Line key={p.id} label={`Paid · ${methodLabel(p.method)} · ${clock(p.created_at)}`} value={money(p.amount)} tone="success" />
              ))}
              <Line label="Still to pay" value={money(due)} huge />
            </>
          ) : null}
        </Card>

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
        {!collects && role === 'waiter' ? <Notice text="You do not take payments. Send the bill to the manager, who settles it." /> : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!closed ? (
            <Button title="Edit Order" icon="pencil-outline" variant="secondary" small onPress={() => router.push(paths.order(order.id))} style={half} />
          ) : reopens ? (
            <Button title={dineIn ? 'Reopen Table' : 'Reopen Order'} icon="restore" variant="secondary" small disabled={taken} onPress={() => setReopening(true)} style={half} />
          ) : null}
          <Button title={order.discount_amount > 0 ? 'Edit Discount' : 'Apply Discount'} icon="tag-outline" variant="secondary" small disabled={!!waitingDiscount || order.paid_total > 0} onPress={() => setDiscounting(true)} style={half} />
        </View>
      </View>

      <DiscountSheet visible={discounting} order={order} onClose={() => setDiscounting(false)} />
      <ConfirmSheet
        visible={reopening}
        title={`Reopen ${name}?`}
        text={`Order #${order.number} goes back${dineIn ? ` on ${name}` : ''} to ${order.waiter_name}, who can add dishes again. Its bill leaves Payments until it is closed again.`}
        confirmLabel={dineIn ? 'Reopen Table' : 'Reopen Order'}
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
