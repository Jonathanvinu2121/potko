import { Children, cloneElement, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { useNow, minutesSince } from '../lib/useNow';
import { money, clock, duration, tableName, plural } from '../lib/format';
import { printReceipt, shareReceipt } from '../lib/receipt';
import { isOpen, methodLabel, liveItems, TYPE_LABEL } from '../lib/orders';
import { useBill, quickCash, shares, wayName, GLYPH } from '../lib/useBill';
import { useSeesBills } from '../lib/prices';
import { usePlaceNames } from '../lib/places';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H, Small } from '../components/Txt';
import { Icon } from '../components/Icon';
import { Glyph } from '../components/Glyph';
import { Card, Dash, Group } from '../components/Card';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Line } from '../components/Lists';
import { Success, Notice, Why } from '../components/Feedback';
import { BillItems } from '../components/OrderLines';
import { BillSummary } from '../components/BillSummary';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { DiscountSheet } from '../components/DiscountSheet';
import { PaymentCheck } from '../components/PaymentCheck';
import { Pick, MoneyField } from '../components/Kit';
import { NoteField } from '../components/ItemSheet';
import { usePane } from '../lib/desk';
import { DeskBill } from './desk/DeskBill';

// Choices three to a row, all the same width (a short last row keeps their size). Where there is room
// (a desktop) they share one row, so that the cash, the change and the button below are in view together.
function Three({ label, gap = 10, children }) {
  const [width, setWidth] = useState(0);
  const across = width >= 480 ? Math.max(3, Children.toArray(children).length) : 3;
  const cell = width > 0 ? (width - gap * (across - 1)) / across : null;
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
//   paths    where "Edit order" and the trail lead for this role
//   onLeave  beside the payment queue (a desktop): called when the bill is finished with, in place of
//            going back a page
//   queue    there too, while the queue is folded away: the bill's place in it (see DeskBill)
export function BillScreen({ orderId, paths, onLeave, queue }) {
  const t = useTheme();
  const placeOf = usePlaceNames();
  const router = useRouter();
  // A closed table has no order screen to go back to: return to the list instead.
  const pane = usePane();
  const back = () => (onLeave ? onLeave() : router.back());
  const leave = () => (onLeave ? onLeave() : router.dismissTo ? router.dismissTo(paths.list) : router.navigate(paths.list));
  const toOrder = () => (router.canGoBack() ? router.back() : router.navigate(paths.order(orderId)));
  const seesBills = useSeesBills();
  const bill = useBill(orderId, { onLater: leave });
  const { restaurant, me, collects, reopens, order, step, setStep, busy, act, due } = bill;
  const now = useNow();
  const [discounting, setDiscounting] = useState(false);
  const [reopening, setReopening] = useState(false);

  const inOrder = paths.order(orderId).startsWith('/given-orders');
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

  const { name, dineIn, closed, taken, paid, takings, waitingDiscount, blocked, apps, kinds, appOf, setApp, tiles, chosen, setMethod } = bill;
  const { pill, setPill, typed, setTyped, change, shortCash, payProblem, reference, setReference, collect, payLater, last, guests, n, setWays, startSplit, toPay } = bill;
  const checkSheet = <PaymentCheck bill={bill} />;
  const half = { flex: 1, minHeight: 52, paddingHorizontal: 8 };

  // ---------- After a successful payment ----------
  if (step === 'done' || (!isOpen(order) && order.paid_at)) {
    const seated = order.status === 'paid';
    return (
      <Screen
        narrow
        header={header('Paid', [], onLeave ? undefined : back)}
        footer={
          seated ? (
            <View style={{ gap: 4 }}>
              <Button title="Close table" loading={busy === 'close'} onPress={() => act('close', async () => { await send('order.close', { orderId: order.id }); toast(`${name} closed and free again`, { tone: 'success' }); leave(); })} />
              <Button title="Guests are still seated" variant="link" quiet onPress={back} />
            </View>
          ) : (
            <Button title="Done" onPress={back} />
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
    const { plan, equal, parts, current, pm, setPartMethod, part, setPart, amount, splitProblem } = bill;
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
    const space = pane ? 6 : 16; // beside the queue on a desktop everything stands closer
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
              <Button title="Confirm pay later" amount={money(due)} loading={busy === 'later'} disabled={!!blocked} onPress={() => payLater()} />
            ) : (
              <Button title="Confirm payment" amount={money(due)} loading={busy === 'pay'} disabled={!!payProblem || !!blocked} onPress={() => collect(appOf(chosen), due, false)} />
            )}
          </View>
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={pane ? 20 : 24} weight={600} accessibilityRole="header">
              {name}
            </Txt>
            <Txt size={13} weight={500} color="textSecondary">
              {(inOrder ? [`Order #${order.number}`, TYPE_LABEL[order.type], guests ? plural(guests, 'guest') : null] : [`Bill #${order.number}`, TYPE_LABEL[order.type], order.waiter_name]).filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <SideButton title="View bill" glyph="receipt" onPress={() => setStep('review')} />
        </View>

        <View style={{ alignItems: 'center', marginTop: space }}>
          <Txt size={13} weight={500} color="textSecondary">
            {order.paid_total > 0 ? 'Still to pay' : 'Bill amount'}
          </Txt>
          <Txt size={pane ? 26 : 40} weight={600} tabular numberOfLines={1} adjustsFontSizeToFit>
            {money(due)}
          </Txt>
        </View>

        {takings.length > 0 ? (
          <>
            <Head title="Payments" note={`${takings.length} paid · ${money(due)} left`} style={{ marginTop: space }} />
            <Panel style={{ marginTop: 10, paddingVertical: 4, paddingHorizontal: 16 }}>
              {takings.map((p, i) => (
                <PartRow key={p.id} first={i === 0} label={`Payment ${i + 1}`} sub={`Paid · ${methodLabel(p.method)}`} amount={p.amount} state="paid" />
              ))}
            </Panel>
          </>
        ) : null}
        {blocked ? <Notice tone="warning" icon="lock-outline" text={blocked} style={{ marginTop: 12 }} /> : null}

        <Head title="Payment method" style={{ marginTop: space }} />
        <View style={{ marginTop: pane ? 4 : 10 }}>
          <Three label="Payment method">
            {tiles.map((m) => (
              <Pick key={m} glyph={pane ? undefined : GLYPH[m] ?? 'dots'} label={wayName(m)} selected={chosen === m} onPress={() => setMethod(m)} />
            ))}
          </Three>
        </View>

        {chosen === 'cash' ? (
          <>
            <Head title="Cash received" style={{ marginTop: space }} />
            <Panel style={{ marginTop: pane ? 6 : 10, padding: pane ? 8 : 12, gap: pane ? 8 : 12 }}>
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
          <Panel style={{ marginTop: space, padding: 16, gap: 12 }}>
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
            <Head title="Pay later" style={{ marginTop: space }} />
            <Panel style={{ marginTop: 10, padding: 16 }}>
              <Txt size={14} weight={500} color="textSecondary">
                {`${dineIn ? `${name} is closed and free for new guests.` : 'The order is closed.'} The bill of ${money(due)} ${me?.role === 'waiter' ? 'goes to Payments, and a cashier or manager takes the money when the guest pays.' : 'stays in Payments until the guest pays.'}`}
              </Txt>
            </Panel>
          </>
        ) : (
          <>
            <Head title={chosen === 'other' ? 'Payment details' : `${wayName(chosen)} payment`} style={{ marginTop: space }} />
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
  const sheets = (
    <>
      <DiscountSheet visible={!!discounting} itemId={discounting.itemId} start={discounting.value} startType={discounting.type} order={order} onClose={() => setDiscounting(false)} onApplied={collects && !pane ? toPay : undefined} next={collects && !pane ? 'Proceed to payment' : 'Apply discount'} />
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
    </>
  );
  // Beside the queue on a desktop: the bill as a table, with the way to pay chosen under it.
  if (pane) {
    return (
      <>
        <DeskBill
          order={order}
          due={due}
          now={now}
          paid={paid}
          blocked={blocked}
          closed={closed}
          taken={taken}
          waitingDiscount={waitingDiscount}
          tiles={tiles.map((m) => ({ value: m, label: m === 'split' ? 'Split payment' : wayName(m), glyph: GLYPH[m] ?? 'dots' }))}
          chosen={chosen}
          onMethod={setMethod}
          onPay={toPay}
          onDiscount={(start) => setDiscounting(start ?? true)}
          onReopen={reopens && closed ? () => setReopening(true) : null}
          onEdit={() => router.push(paths.order(order.id))}
          onPrint={() => act('print', () => printReceipt(order, restaurant))}
          printing={busy === 'print'}
          queue={queue}
        />
        {sheets}
      </>
    );
  }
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
        {[name, `${inOrder ? 'Order' : 'Bill'} #${order.number}`, order.type === 'dine_in' ? TYPE_LABEL.dine_in : null, inOrder ? placeOf(order.area_id) : order.waiter_name].filter(Boolean).join(' · ')}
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt size={12} weight={500} color="textSecondary" tabular style={{ flex: 1 }}>
              {clock(order.created_at)} · {duration(minutesSince(order.created_at, now))} · {order.waiter_name}
            </Txt>
            {collects ? (
              // The bill for the table, before it is paid. It says on it that it is not paid yet.
              <Button title="Print" label="Print bill" icon="printer" variant="link" loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={{ marginVertical: -14, marginRight: -10 }} />
            ) : null}
          </View>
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

      {sheets}
    </Screen>
  );
}
