// Taking the payment for one bill on a waiter's tablet (boards TabPayment, TabPaymentL, TabSplit, TabSplitL,
// TabSplitCustomL, TabDiscountApprovalL): the bill at the left all the time, beside it the ways to pay, the
// parts of a split bill, or a request that waits for a manager. What is due and what happens to the money
// is lib/useBill's, the same as on the phone and at the counter.
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Enter } from '../../theme/motion';
import { useLive } from '../../store/live';
import { toast } from '../../store/toast';
import { send } from '../../lib/ws';
import { useTablet } from '../../lib/tablet';
import { useSeesBills } from '../../lib/prices';
import { clock, money, orderLabel, plural, tableName } from '../../lib/format';
import { isOpen, liveItems, methodLabel, TYPE_LABEL } from '../../lib/orders';
import { num, round2, useBill } from '../../lib/useBill';
import { WAITER_PATHS } from '../../lib/paths';
import { printReceipt, shareReceipt } from '../../lib/receipt';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ListState } from '../../components/Feedback';
import { DiscountSheet } from '../../components/DiscountSheet';
import { PaymentCheck } from '../../components/PaymentCheck';
import { FootBar, TabHead } from '../../components/Tab';
import { BillCard } from './BillCard';
import { ApprovalCard, useAsk } from './ApprovalCard';
import { SplitCard } from './SplitCard';
import { Way, WayBox } from './PayWays';

const LIST = '/bills';
const NOTHING = { pill: null, typed: '' };
const NOBODY = { customerName: '', customerPhone: '' };
const ASKED = { discount: 'Discount approval', cancel: 'Cancellation approval', void: 'Cancellation approval', refund: 'Refund approval' };

const button = { height: 56, borderRadius: 18 };

// A card with one thing to say in the middle, where the ways to pay would be.
function Say({ glyph, tone = 'warning', title, text, children }) {
  const t = useTheme();
  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 }}>
        <View style={[{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[`${tone}Tint`] }, t.outline]}>
          <Glyph name={glyph} size={26} color={`${tone}Text`} />
        </View>
        <Txt size={18} weight={600} center style={{ marginTop: 8 }}>
          {title}
        </Txt>
        <Txt size={14} weight={500} color="textSecondary" center style={{ maxWidth: 340 }}>
          {text}
        </Txt>
        {children}
      </ScrollView>
    </View>
  );
}

// The bill is paid: what came in and how, and what to hand back to the guest.
function Paid({ bill, onStay }) {
  const t = useTheme();
  const { order, name, dineIn, last, paid, restaurant, act, busy } = bill;
  const inParts = last?.split || order.payment_method === 'split';
  const seated = order.status === 'paid';
  const share = () =>
    act('share', async () => {
      if ((await shareReceipt(order, restaurant)) === 'copied') toast('Receipt copied', { tone: 'success' });
    });
  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Enter from="below" style={{ width: '100%', maxWidth: 440, alignItems: 'center' }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.successTint }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
              <Glyph name="check" size={30} color="onSolid" stroke={2.6} />
            </View>
          </View>
          <Txt size={22} weight={600} center accessibilityRole="header" accessibilityLiveRegion="polite" style={{ marginTop: 16 }}>
            Payment complete
          </Txt>
          <Txt size={14} weight={500} color="textSecondary" center tabular style={{ marginTop: 4 }}>
            {money(order.paid_total)} from {name}
            {inParts ? ' in parts' : ` by ${methodLabel(order.payment_method ?? last?.method ?? 'other')}`}
          </Txt>
          {last?.change > 0 ? (
            <View accessibilityRole="alert" style={[{ alignSelf: 'stretch', minHeight: 64, marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, borderRadius: 18, backgroundColor: t.c.warningTint }, t.outline]}>
              <Glyph name="cash" size={22} color="warningText" />
              <Txt size={15} weight={600} color="warningText" style={{ flex: 1 }}>
                Give back
              </Txt>
              <Txt size={24} weight={600} color="warningText" tabular>
                {money(last.change)}
              </Txt>
            </View>
          ) : null}
          {paid.length ? (
            <View style={[{ alignSelf: 'stretch', marginTop: 16, paddingVertical: 6, paddingHorizontal: 18, borderRadius: 18, backgroundColor: t.c.inset }, t.edge, t.outline]}>
              {paid.map((p, i) => (
                <View key={p.id} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
                  <Txt size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {p.kind === 'refund' ? 'Refund · ' : ''}
                    {methodLabel(p.method)}
                  </Txt>
                  <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1} style={{ flex: 1 }}>
                    {[p.reference, clock(p.created_at)].filter(Boolean).join(' · ')}
                  </Txt>
                  <Txt size={14} weight={600} tabular color={p.kind === 'refund' ? 'errorText' : 'text'}>
                    {p.kind === 'refund' ? '−' : ''}
                    {money(p.amount)}
                  </Txt>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, marginTop: 14 }}>
            <Button title="Send receipt" icon="send" variant="link" loading={busy === 'share'} onPress={share} />
            {seated && dineIn ? <Button title="Guests are still seated" variant="link" quiet onPress={onStay} /> : null}
          </View>
          {seated && dineIn ? (
            <Txt size={12} weight={500} color="textSecondary" center>
              {tableName(order.table_label)} stays marked Paid until it is closed.
            </Txt>
          ) : null}
        </Enter>
      </ScrollView>
    </View>
  );
}

export function TabPayment({ orderId }) {
  const router = useRouter();
  const tall = useTablet() === 'tall';
  const synced = useLive((s) => s.synced);
  const seesBills = useSeesBills();
  const toList = () => (router.dismissTo ? router.dismissTo(LIST) : router.navigate(LIST));
  const bill = useBill(orderId, { start: 'pay', onLater: toList, shown: true });
  const { restaurant, me, collects, order, step, setStep, busy, act, due } = bill;
  const [discounting, setDiscounting] = useState(null); // { start }: the discount dialog, opened with a percentage or without
  const [got, setGot] = useState(NOTHING); // the cash handed over for one part
  const [own, setOwn] = useState(''); // digits of a typed part; none: everything that is left
  const [who, setWho] = useState(NOBODY); // who pays later
  const request = order?.pending_approvals?.[0] ?? null;
  const ask = useAsk(order, request);

  // The next part starts afresh: nothing typed, all that is left.
  useEffect(() => {
    setGot(NOTHING);
    setOwn('');
  }, [due, step]);

  const name = order ? orderLabel(order) : 'Bill';
  const page = (title, right, last, body) => (
    <Screen
      fixed
      header={
        <AppHeader
          crumbs={[seesBills ? { label: 'Bills', href: LIST } : { label: 'Orders', href: WAITER_PATHS.list }, last === 'Split' ? { label: name, onPress: () => setStep('pay') } : { label: name }, last ? { label: last } : null].filter(Boolean)}
          onBack={last === 'Split' ? () => setStep('pay') : undefined}
          quietBack
        />
      }
    >
      <TabHead
        title={title}
        right={
          right ? (
            <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1} style={{ flexShrink: 1 }}>
              {right}
            </Txt>
          ) : null
        }
      />
      {body}
    </Screen>
  );

  if (!seesBills)
    return page(
      'Bill',
      null,
      null,
      <EmptyState art="slip" title="The bill is with the manager" text="Only staff who take payments see bills.">
        <Button title="My orders" variant="secondary" small onPress={() => router.navigate(WAITER_PATHS.list)} style={{ minWidth: 160 }} />
      </EmptyState>
    );
  if (!order) {
    return page(
      'Bill',
      null,
      null,
      synced ? (
        <EmptyState art="slip" title="This bill is no longer open" text="It was settled or closed from another screen.">
          <Button title="All bills" variant="secondary" small onPress={toList} style={{ minWidth: 160 }} />
        </EmptyState>
      ) : (
        <View style={{ marginTop: 16 }}>
          <ListState loading rows={2} rowHeight={220} />
        </View>
      )
    );
  }

  const { dineIn, closed, guests, blocked, tiles, chosen, setMethod, appOf, payProblem, collect, payLater, startSplit, takings, paid } = bill;
  // "Takeaway · MH12AB1234" says already what kind of order it is.
  const facts = [name, dineIn ? TYPE_LABEL.dine_in : null, guests ? plural(guests, 'guest') : null].filter(Boolean).join(' · ');
  const billWidth = tall ? 340 : 380;
  const print = (label = 'Print bill', width = tall ? 160 : 200) => (
    <Button title={label} icon="printer" variant="secondary" loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={{ ...button, width }} />
  );
  const openOrder = () => router.push(WAITER_PATHS.order(order.id));
  const columns = (left, right, foot) => (
    <>
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 12 }}>
        {left}
        {right}
      </View>
      <FootBar>{foot}</FootBar>
    </>
  );

  // ---------- Paid ----------
  if (step === 'done' || (!isOpen(order) && order.paid_at)) {
    const seated = order.status === 'paid';
    const end = () =>
      act('close', async () => {
        await send('order.close', { orderId: order.id });
        toast(dineIn ? `${name} closed and free again` : `${name} completed`, { tone: 'success' });
        toList();
      });
    return page(
      'Payment',
      facts,
      'Paid',
      columns(
        <BillCard order={order} width={billWidth} />,
        <Paid bill={bill} onStay={toList} />,
        <>
          {print('Print receipt')}
          {seated && bill.closes ? <Button title={dineIn ? 'Close table' : 'Complete order'} icon="check" variant="success" loading={busy === 'close'} onPress={end} style={{ ...button, flex: 1 }} /> : <Button title="Done" icon="check" variant="success" onPress={toList} style={{ ...button, flex: 1 }} />}
        </>
      )
    );
  }

  // ---------- A request waits for a manager ----------
  if (request) {
    const here = ask.mine && ask.mode === 'pin' && ask.people?.length !== 0;
    const undo = () => ask.withdraw().then((done) => done && toast('Request taken back', { tone: 'success' }));
    return page(
      ASKED[request.type] ?? 'Manager approval',
      facts,
      'Approval',
      columns(
        <BillCard order={order} width={billWidth} totals={ask.discount && ask.preview ? ask.preview : order} pending={ask.discount && ask.preview ? request.payload : null} onDrop={ask.mine && ask.discount && ask.preview ? undo : null} dropping={!!ask.busy} />,
        <ApprovalCard ask={ask} order={order} request={request} tall={tall} />,
        <>
          <Button title={!ask.mine ? 'All bills' : ask.discount ? 'Cancel request' : 'Take back request'} variant="secondary" loading={ask.busy === 'withdraw'} disabled={ask.busy === 'approve'} onPress={ask.mine ? undo : toList} style={{ ...button, width: tall ? 180 : 200 }} />
          <Button
            title={here ? (ask.discount ? 'Approve & apply' : 'Approve') : 'Waiting for manager…'}
            icon={here ? 'check' : 'clock'}
            amount={here && ask.total !== null ? money(ask.total) : undefined}
            loading={ask.busy === 'approve'}
            disabled={!here || !ask.full || ask.busy === 'withdraw'}
            onPress={ask.approve}
            style={{ ...button, flex: 1 }}
          />
        </>
      )
    );
  }

  // ---------- Paying in parts ----------
  if (step === 'split' && !blocked) {
    const { equal, plan, current, pm, amount, splitProblem, setPart } = bill;
    const handed = got.pill ?? (got.typed !== '' ? num(got.typed) : null);
    const short = equal && pm === 'cash' && handed !== null && handed < amount;
    const type = (digits) => {
      setOwn(digits);
      setPart(digits === '' ? String(due) : digits);
    };
    const pay = appOf(pm);
    return page(
      'Split payment',
      `${name} · ${equal ? `${plan.n} equal parts` : 'Custom amounts'}`,
      'Split',
      <>
        {columns(
          <BillCard order={order} width={billWidth} />,
          <SplitCard bill={bill} got={got} onGot={setGot} own={own} onOwn={type} onChange={() => { setMethod('split'); setStep('pay'); }} off={!!busy || !!bill.checking} tall={tall} />,
          <>
            {tall ? null : (
              <View style={{ paddingLeft: 10, paddingRight: 6, minWidth: 78 }}>
                <Txt size={12} weight={500} color="textSecondary">
                  Left
                </Txt>
                <Txt size={18} weight={600} tabular>
                  {money(due)}
                </Txt>
              </View>
            )}
            {print('Print', tall ? 140 : 180)}
            <Button
              title={`Collect ${money(Math.min(amount, due))} · ${methodLabel(pay)}`}
              label={`Collect ${money(Math.min(amount, due))} by ${methodLabel(pay)}${equal ? `, part ${current + 1}` : ''}`}
              icon="check"
              loading={busy === 'pay'}
              disabled={!!splitProblem || short || due <= 0}
              onPress={() => collect(pay, Math.min(amount, due), true, equal && pm === 'cash' ? (handed ?? undefined) : undefined)}
              style={{ ...button, flex: 1 }}
            />
          </>
        )}
        <PaymentCheck bill={bill} reference code={!equal} />
      </>
    );
  }

  // ---------- The way to pay ----------
  const waiting = liveItems(order).filter((i) => i.status !== 'delivered');
  const unserved = blocked && waiting.length > 0;
  const presets = restaurant?.settings?.discount_presets?.length ? restaurant.settings.discount_presets : [5, 10, 15];
  const limit = me?.discount_limit ?? 0;
  const discount = !collects || closed
    ? null
    : {
        presets,
        off: order.paid_total > 0 || !!busy,
        note: order.discount_amount > 0 ? `−${money(order.discount_amount)} saved` : limit >= 100 ? null : limit > 0 ? `Above ${Number(limit)}% needs approval` : 'A manager approves it',
        onPick: (start) => setDiscounting({ start }),
        onClear: () =>
          act('discount', async () => {
            await send('discount.apply', { orderId: order.id, type: 'pct', value: 0 });
            toast('Discount removed', { tone: 'success' });
          }),
      };
  const left = <BillCard order={order} width={billWidth} due={paid.length ? due : null} onEdit={closed ? null : openOrder} discount={discount} />;
  const sheets = (
    <>
      <DiscountSheet visible={!!discounting} order={order} start={discounting?.start ?? undefined} quiet onClose={() => setDiscounting(null)} />
      <PaymentCheck bill={bill} reference />
    </>
  );

  if (!collects) {
    const sent = !!order.bill_requested_at;
    return page(
      'Bill',
      facts,
      null,
      columns(
        left,
        unserved ? (
          <NotServed waiting={waiting} onOpen={openOrder} />
        ) : (
          <Say glyph="receipt" tone={sent ? 'success' : 'warning'} title={sent ? 'Sent to the manager' : 'A manager takes this payment'} text={sent ? `${name} is settled at the counter.` : 'Send the bill when the guests ask for it. The manager settles it with them.'} />
        ),
        <Button
          title={sent ? 'Sent to the manager' : 'Send bill to manager'}
          icon="send"
          disabled={sent || !!blocked}
          loading={busy === 'bill'}
          onPress={() => act('bill', async () => { await send('bill.request', { orderId: order.id }); toast('The bill is with the manager for payment', { tone: 'success', duration: 4000 }); })}
          style={{ ...button, flex: 1 }}
        />
      )
    );
  }

  const go = {
    split: ['Continue to split', null, () => startSplit()],
    later: ['Save as unpaid', due, () => payLater({ customerName: who.customerName.trim() || undefined, customerPhone: who.customerPhone.trim() ? `+91 ${who.customerPhone.trim()}` : undefined })],
    upi: ['Mark as paid', due, () => collect(appOf('upi'), due, false)],
    card: ['Confirm card payment', due, () => collect('card', due, false)],
  }[chosen] ?? ['Complete payment', due, () => collect(chosen, due, false)];
  const ways = (
    <View accessibilityRole="radiogroup" accessibilityLabel="Payment method" style={tall ? { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } : { flexGrow: 1, gap: 8 }}>
      {tiles.map((m) => (
        <Way key={m} way={m} shape={tall ? 'tile' : 'row'} height={tall ? 76 : undefined} selected={chosen === m && !blocked} disabled={!!blocked || !!busy} onPress={() => setMethod(m)} style={tall ? { flexGrow: 1, flexBasis: '30%' } : { flexGrow: 1, minHeight: 60, maxHeight: 92 }} />
      ))}
    </View>
  );
  const box = unserved ? <NotServed waiting={waiting} onOpen={openOrder} /> : <WayBox way={chosen} bill={bill} who={who} onWho={setWho} off={!!busy || !!bill.checking || !!discounting} tall={tall} />;
  return page(
    takings.length ? 'Collect the rest' : 'Payment',
    facts,
    'Payment',
    <>
      {columns(
        left,
        tall ? (
          <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
            {ways}
            {box}
          </View>
        ) : (
          <>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flexGrow: 0, width: 156 }} contentContainerStyle={{ flexGrow: 1 }}>
              {ways}
            </ScrollView>
            {box}
          </>
        ),
        <>
          {print()}
          <Button title={go[0]} amount={go[1] === null ? undefined : money(go[1])} icon={chosen === 'split' ? undefined : 'check'} after={chosen === 'split' ? 'arrow-right' : undefined} loading={busy === 'pay' || busy === 'later'} disabled={!!blocked || due <= 0 || (chosen === 'cash' && !!payProblem)} onPress={go[2]} style={{ ...button, flex: 1 }} />
        </>
      )}
      {sheets}
    </>
  );
}

// Nothing can be paid while a dish is on its way: which ones, and the way to their order.
function NotServed({ waiting, onOpen }) {
  const count = round2(waiting.reduce((n, i) => n + i.qty, 0));
  const names = waiting.slice(0, 3).map((i) => i.name_snapshot);
  return (
    <Say glyph="cloche" title={`${plural(count, 'dish', 'dishes')} not served yet`} text={`${names.join(', ')}${waiting.length > 3 ? ` and ${waiting.length - 3} more` : ''}. Serve or remove every dish before taking the payment.`}>
      <Button title="Open the order" variant="secondary" small after="arrow-right" onPress={onOpen} style={{ marginTop: 12, minWidth: 190 }} />
    </Say>
  );
}
