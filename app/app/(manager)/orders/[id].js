import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { api } from '../../../src/lib/api';
import { send } from '../../../src/lib/ws';
import { toast } from '../../../src/store/toast';
import { describe, when } from '../../../src/lib/audit';
import { money, orderLabel, clock, duration, plural } from '../../../src/lib/format';
import { useNow, minutesSince } from '../../../src/lib/useNow';
import { MANAGER_PATHS } from '../../../src/lib/paths';
import { printReceipt, shareReceipt } from '../../../src/lib/receipt';
import { isOpen, onFloor, allSettled, amountDue, goodPayments, itemCount, refundedTotal, methodLabel, readyItems, METHODS, TYPE_ICON, TYPE_LABEL } from '../../../src/lib/orders';
import { personLine } from '../../../src/lib/roles';
import { OrderTags } from '../../../src/components/OrderTags';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { H, Small, Title } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Card, Dash, Group } from '../../../src/components/Card';
import { Chip } from '../../../src/components/Chip';
import { Button } from '../../../src/components/Button';
import { TextField } from '../../../src/components/TextField';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Facts, Section, Timeline } from '../../../src/components/Bits';
import { ListRow } from '../../../src/components/Rows';
import { Line } from '../../../src/components/Lists';
import { ListState, Notice } from '../../../src/components/Feedback';
import { orderRows, LINE_INSET } from '../../../src/components/OrderLines';
import { BillSummary } from '../../../src/components/BillSummary';
import { TableSheet } from '../../../src/components/TableSheet';
import { useDesk } from '../../../src/lib/desk';
import { DeskOrder } from '../../../src/screens/desk/Order';
import { PinSheet } from '../../../src/components/PinSheet';
import { useTakeOff } from '../../../src/components/TakeOff';

// One order: who, where and how long; every dish with its kitchen state; the bill; and the
// actions its state allows. Below, the tickets sent to the kitchen and everything that ever
// happened to the order, each with the person and the time.
export default function OrderDetail() {
  const router = useRouter();
  const desk = useDesk();
  const id = Number(useLocalSearchParams().id);
  const restaurant = useAuth((s) => s.restaurant);
  const manages = useCan('orders.manage');
  const collects = useCan('payments.collect');
  const refunds = useCan('refunds.issue');
  // While the order is in progress the live copy keeps this screen current; its history is re-read on each change.
  const live = useLive((s) => s.orders.find((o) => o.id === id));
  const table = useLive((s) => (live?.table_id ? s.tables.find((x) => x.id === live.table_id) : null));
  const now = useNow();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [refund, setRefund] = useState(null); // { amount, method, reason } while the refund sheet is open
  const [askPin, setAskPin] = useState(false);

  const stamp = live ? `${live.status}|${live.total}|${live.paid_total}|${live.items.map((i) => i.status + i.qty).join()}|${live.pending_approvals.length}|${live.payments.length}|${live.table_id}` : '';
  const load = () => {
    setError(null);
    api(`/orders/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(load, [id, stamp]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = live ?? data?.order;
  const off = useTakeOff(order);
  if (!order) {
    return (
      <Screen header={<AppHeader title="Order" back />}>
        <ListState loading={!error} error={error} onRetry={load} rowHeight={120} />
      </Screen>
    );
  }

  const open = isOpen(order);
  const dineIn = order.type === 'dine_in';
  const settled = allSettled(order);
  const due = amountDue(order);
  const ready = readyItems(order);
  const paid = goodPayments(order);
  const refundable = Math.max(0, Math.round((paid.filter((p) => p.kind === 'payment').reduce((s, p) => s + p.amount, 0) - refundedTotal(order)) * 100) / 100);
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
  const running = onFloor(order) && !order.paid_at; // still being served: the time counts up

  const act = async (key, fn, done) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done, { tone: 'success' });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const doRefund = async (pin) => {
    await send('payment.refund', { orderId: order.id, amount: Number(refund.amount), method: refund.method, reason: refund.reason, pin });
    setAskPin(false);
    setRefund(null);
    toast(`${money(Number(refund.amount))} refunded`, { tone: 'success', duration: 4000 });
  };

  // What comes next, in the dock. Only what this order's state allows is offered.
  const asksBill = open && settled && !order.bill_requested_at && manages && order.pending_approvals.length === 0;
  const takes = open && settled && collects;
  const footer =
    open && ready.length > 0 && manages ? (
      <Button title={`Mark Served (${ready.reduce((n, i) => n + i.qty, 0)})`} variant="success" icon="check-all" loading={busy === 'serve'} onPress={() => act('serve', () => send('waiter.deliver', { itemIds: ready.map((i) => i.id) }), 'Marked served')} />
    ) : asksBill || takes ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {asksBill ? <Button title="Request Bill" variant={takes ? 'secondary' : 'primary'} loading={busy === 'bill'} onPress={() => act('bill', () => send('bill.request', { orderId: order.id }), 'Added to the payment queue')} style={takes ? { paddingHorizontal: 16 } : { flex: 1 }} /> : null}
        {takes ? <Button title="Bill & Payment" after={asksBill ? undefined : 'arrow-right'} onPress={() => router.push(MANAGER_PATHS.bill(order.id))} style={{ flex: 1, paddingHorizontal: 12 }} /> : null}
      </View>
    ) : order.status === 'paid' && (manages || collects) ? (
      <Button title={dineIn ? 'Close Table' : 'Complete Order'} loading={busy === 'close'} onPress={() => act('close', () => send('order.close', { orderId: order.id }), `${orderLabel(order)} closed`)} />
    ) : null;

  const onTake = open && manages && !order.paid_total ? off.take : null;

  const sheets = (
    <>
      {off.sheets}
      {sheet && table ? <TableSheet table={table} onClose={() => setSheet(false)} paths={{ ...MANAGER_PATHS, order: () => `/orders/${order.id}` }} /> : null}

      <BottomSheet
        visible={!!refund && !askPin}
        onClose={() => setRefund(null)}
        title="Refund"
        subtitle={`Up to ${money(refundable)} can be given back on this bill. The bill and its payments stay on record; the refund is added to them.`}
        footer={<Button title="Continue" disabled={!refund || !(Number(refund.amount) > 0) || Number(refund.amount) > refundable || !refund.reason.trim()} onPress={() => setAskPin(true)} />}
      >
        <TextField
          label="Amount"
          icon="cash-refund"
          value={refund?.amount ?? ''}
          onChangeText={(v) => setRefund((r) => ({ ...r, amount: v.replace(/[^0-9.]/g, '') }))}
          keyboardType="decimal-pad"
          maxLength={9}
          error={Number(refund?.amount) > refundable ? `No more than ${money(refundable)} can be given back.` : undefined}
        />
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(restaurant?.settings?.payment_methods ?? ['cash', 'upi', 'card']).map((m) => (
            <Chip key={m} label={METHODS[m]?.label ?? m} selected={refund?.method === m} onPress={() => setRefund((r) => ({ ...r, method: m }))} />
          ))}
        </View>
        <TextField label="Reason" icon="note-text-outline" value={refund?.reason ?? ''} onChangeText={(reason) => setRefund((r) => ({ ...r, reason }))} placeholder="Why is the money going back?" autoCapitalize="sentences" maxLength={200} />
      </BottomSheet>
      <PinSheet
        visible={askPin}
        text={refund ? `To refund ${money(Number(refund.amount))}` : ''}
        confirmLabel="Refund"
        onSubmit={doRefund}
        onClose={() => setAskPin(false)}
        onForgot={() => { setAskPin(false); setRefund(null); router.push('/more/settings/pin'); }}
      />
    </>
  );

  if (desk) {
    return (
      <DeskOrder
        order={order}
        data={data}
        error={error}
        onRetry={load}
        due={due}
        paid={paid}
        busy={busy}
        settled={settled}
        onServe={open && ready.length > 0 && manages ? () => act('serve', () => send('waiter.deliver', { itemIds: ready.map((i) => i.id) }), 'Marked served') : null}
        readyCount={ready.reduce((n, i) => n + i.qty, 0)}
        onAskBill={asksBill ? () => act('bill', () => send('bill.request', { orderId: order.id }), 'Added to the payment queue') : null}
        onPay={takes ? () => router.push(MANAGER_PATHS.bill(order.id)) : null}
        onClose={order.status === 'paid' && (manages || collects) ? () => act('close', () => send('order.close', { orderId: order.id }), `${orderLabel(order)} closed`) : null}
        onAdd={open && manages && !order.handed_over_at ? () => router.push(`/orders/add/${order.id}`) : null}
        onTake={onTake}
        onTable={table && onFloor(order) && manages ? () => setSheet(true) : null}
        onPrint={order.paid_at || collects ? () => act('print', () => printReceipt(order, restaurant)) : null}
        onRefund={order.paid_at && refunds && refundable > 0 ? () => setRefund({ amount: String(refundable), method: paid[0]?.method ?? 'cash', reason: '' }) : null}
      >
        {sheets}
      </DeskOrder>
    );
  }

  const half = { flex: 1, minHeight: 52 };

  return (
    <Screen narrow header={<AppHeader title={orderLabel(order)} subtitle={[`Order #${order.number}`, order.area_name].filter(Boolean).join(' · ')} crumbIcon={TYPE_ICON[order.type]} back />} footer={footer}>
      <View style={{ gap: 12 }}>
        <Group>
          <Facts
            facts={[
              [TYPE_LABEL[order.type], dineIn && order.guests ? plural(order.guests, 'guest') : plural(itemCount(order), 'item')],
              [order.waiter_name, 'Waiter'],
              running ? [duration(minutesSince(order.created_at, now)), `since ${clock(order.created_at)}`] : [new Date(order.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' }), clock(order.created_at)],
            ]}
          />
        </Group>
        <OrderTags order={order} chips max={8} style={{ paddingHorizontal: 4 }} />
        {order.customer_phone || order.delivery_address ? (
          <Group>
            <ListRow left={<Icon name={order.customer_phone ? 'cellphone' : 'map-marker-outline'} />} title={order.customer_phone || order.delivery_address} sub={order.customer_phone ? order.delivery_address || undefined : undefined} />
          </Group>
        ) : null}
        {order.pending_approvals.length > 0 ? <Notice tone="warning" icon="shield-check-outline" text={`${plural(order.pending_approvals.length, 'request')} waiting for approval. The bill cannot be settled until ${order.pending_approvals.length === 1 ? 'it is' : 'they are'} decided.`} /> : null}

        <Group inset={LINE_INSET}>
          {orderRows({ order, showStatus: !order.paid_at, showKot: true, cancel: true, onTake })}
          {open && manages ? <ListRow low left={<Icon name="plus" size={20} />} title="Add Items" onPress={() => router.push(`/orders/add/${order.id}`)} /> : null}
        </Group>

        <Section title="Bill Summary" icon="receipt-text-outline" style={{ paddingTop: 8 }}>
          <Card style={{ paddingVertical: 14 }}>
            <BillSummary bill={order} huge />
            {paid.length > 0 ? (
              <>
                <Dash />
                {paid.map((p) => (
                  <Line key={p.id} label={`${p.kind === 'refund' ? 'Refund' : 'Paid'} · ${methodLabel(p.method)}${p.reference ? ` · ref ${p.reference}` : ''} · ${clock(p.created_at)}${p.by_name ? ` · ${p.by_name}` : ''}`} value={`${p.kind === 'refund' ? '− ' : ''}${money(p.amount)}`} tone={p.kind === 'refund' ? 'error' : 'success'} />
                ))}
                {open && due > 0 && order.paid_total > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 4 }}>
                    <H style={{ flex: 1 }}>Still to pay</H>
                    <Title tabular>{money(due)}</Title>
                  </View>
                ) : null}
              </>
            ) : null}
          </Card>
          {order.discount_reason ? <Small style={{ paddingHorizontal: 8 }}>Discount reason: {order.discount_reason}</Small> : null}
        </Section>

        {open && !settled ? <Notice text="The bill can be asked for once every dish is served, removed or cancelled." /> : null}
        {order.paid_at ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Print Bill" icon="printer-outline" variant="secondary" small loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={half} />
            <Button title="Share" icon="share-variant-outline" variant="secondary" small loading={busy === 'share'} onPress={() => act('share', async () => { if ((await shareReceipt(order, restaurant)) === 'copied') toast('Bill copied. Paste it into a message.', { icon: 'check' }); })} style={half} />
          </View>
        ) : null}
        {order.paid_at && refunds && refundable > 0 ? (
          <Group>
            <ListRow left={<Icon name="cash-refund" />} title="Refund" chevron onPress={() => setRefund({ amount: String(refundable), method: paid[0]?.method ?? 'cash', reason: '' })} />
          </Group>
        ) : null}
        {table && onFloor(order) && manages ? (
          <Group>
            <ListRow left={<Icon name="table-furniture" />} title="Split, Merge or Transfer" chevron onPress={() => setSheet(true)} />
          </Group>
        ) : null}

        {data?.kots?.length ? (
          <Section title={`Kitchen tickets (${data.kots.length})`} icon="pot-steam-outline" style={{ paddingTop: 8 }}>
            <Card style={{ paddingVertical: 10 }}>
              {data.kots.map((kot) => (
                <Line key={kot.id} label={[`KOT #${kot.number}`, kot.terminal_name, kot.note].filter(Boolean).join(' · ')} value={`${clock(kot.sent_at)}${kot.sent_by_name ? ` · ${kot.sent_by_name}` : ''}`} muted />
              ))}
            </Card>
          </Section>
        ) : null}

        <Section title={`History${data ? ` (${data.audit.length})` : ''}`} icon="history" style={{ paddingTop: 8 }}>
          {!data ? (
            <ListState loading={!error} error={error} onRetry={load} rows={2} rowHeight={64} />
          ) : data.audit.length === 0 ? (
            <Small style={{ paddingHorizontal: 4 }}>Nothing recorded yet.</Small>
          ) : (
            <Card>
              <Timeline
                entries={[...data.audit].reverse().map((entry) => {
                  const title = describe(entry);
                  // The reason is said once: most sentences carry it already.
                  const reason = entry.reason && !title.includes(entry.reason) ? entry.reason : null;
                  return { key: entry.id, title, sub: [personLine(entry.user_name, entry.user_role) ?? 'System', when(entry.at), reason].filter(Boolean).join(' · ') };
                })}
              />
            </Card>
          )}
        </Section>
      </View>

      {sheets}
    </Screen>
  );
}
