import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { api } from '../../../../src/lib/api';
import { send } from '../../../../src/lib/ws';
import { toast } from '../../../../src/store/toast';
import { approvalShort } from '../../../../src/lib/approvals';
import { money, orderLabel, clock, ago, tableName } from '../../../../src/lib/format';
import { APPROVAL_TYPES, ITEM_STATUS, TYPE_LABEL, liveItems, methodLabel } from '../../../../src/lib/orders';
import { personLine } from '../../../../src/lib/roles';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, H, Small, Title } from '../../../../src/components/Txt';
import { Card, Dash, Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { ListRow } from '../../../../src/components/Rows';
import { Section } from '../../../../src/components/Bits';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { Line, Tabs } from '../../../../src/components/Lists';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { IconTile, Avatar } from '../../../../src/components/Picture';
import { LINE_INSET, OrderLine, orderRows } from '../../../../src/components/OrderLines';
import { BillSummary } from '../../../../src/components/BillSummary';
import { PinSheet } from '../../../../src/components/PinSheet';
import { ReasonSheet } from '../../../../src/components/ReasonSheet';

const round2 = (n) => Math.round(n * 100) / 100;

// One request in full: what it takes off the bill, by whom and why, the order it is about, and what
// the bill would be afterwards. Reject, or approve with the manager PIN. Nothing changes until the
// server has checked the PIN.
export default function ApprovalDetail() {
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const hasPin = useAuth((s) => s.user?.has_pin);
  const decides = useCan('approvals.decide');
  const livePending = useLive((s) => s.approvals.some((a) => a.id === id));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [adjust, setAdjust] = useState(null); // { type, value, note } while "Approve Discount" is open
  const [askPin, setAskPin] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const load = () => {
    setError(null);
    api(`/approvals/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(load, [id, livePending]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) {
    return (
      <Screen narrow header={<AppHeader title="Request" back crumbIcon="shield-check-outline" />}>
        <ListState loading={!error} error={error} onRetry={load} rowHeight={110} />
      </Screen>
    );
  }

  const { approval: a, order } = data;
  const meta = APPROVAL_TYPES[a.type] ?? APPROVAL_TYPES.discount;
  const p = a.payload || {};
  const waiting = a.status === 'pending';
  const approved = a.status === 'approved';
  const where = a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number });
  const isDiscount = a.type === 'discount';
  const isDish = a.type === 'cancel' || a.type === 'void';
  const item = order.items.find((i) => i.id === a.order_item_id);
  const dish = `${p.qty ?? a.item_qty}${p.of && p.qty < p.of ? ` of ${p.of}` : ''} × ${a.item_name}${a.item_size ? ` (${a.item_size})` : ''}`;
  const off = round2((p.total_before ?? 0) - (p.total_after ?? 0)) || p.amount || 0; // what a dish takes off the bill
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

  // The approver may change what is given before confirming.
  const given = adjust ? { type: adjust.type, value: Number(adjust.value) || 0 } : { type: p.type || 'pct', value: p.value ?? p.pct };
  const givenAmount = given.type === 'amount' ? given.value : round2((order.subtotal * given.value) / 100);
  const changed = adjust && (adjust.type !== (p.type || 'pct') || Number(adjust.value) !== Number(p.value ?? p.pct));
  const overBill = given.type === 'amount' ? given.value > order.subtotal : given.value > 100;

  // Throws on a wrong PIN, so the PIN pad can show the message and ask again.
  const approve = async (pin) => {
    await send('approval.decide', {
      approvalId: a.id,
      approve: true,
      pin,
      reason: adjust?.note?.trim() || undefined,
      override: isDiscount && changed ? given : undefined,
    });
    setAskPin(false);
    setAdjust(null);
    toast(`${approvalShort(a)} approved · ${a.requested_by_name} notified`, { tone: 'success', duration: 4000 });
    router.back();
  };

  const reject = async (reason) => {
    try {
      await send('approval.decide', { approvalId: a.id, approve: false, reason });
      toast(`${approvalShort(a)} rejected · ${a.requested_by_name} notified`, { icon: 'close-circle-outline' });
      setRejecting(false);
      router.back();
    } catch (err) {
      fail(err);
    }
  };

  const startApprove = () => (isDiscount ? setAdjust({ type: p.type || 'pct', value: String(p.value ?? p.pct ?? ''), note: '' }) : setAskPin(true));

  const head = isDiscount
    ? { label: approvalShort(a), amount: p.amount ?? 0, text: `${p.type === 'amount' ? 'Fixed amount' : 'Percentage'}, on the items total${p.subtotal != null ? ` (${money(p.subtotal)})` : ''}` }
    : a.type === 'refund'
      ? { label: 'Refund requested', amount: p.amount, text: `Give back by ${methodLabel(p.method)}` }
      : { label: 'Taken off the bill', amount: off, text: `${dish}, with tax` };

  return (
    <Screen
      narrow
      header={<AppHeader title={meta.title} subtitle={`Request #A${a.id} · ${ago(a.created_at)}`} crumb={`Request #A${a.id}`} crumbIcon={meta.icon} back />}
      footer={
        waiting && decides ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Reject" icon="close" variant="secondary" onPress={() => setRejecting(true)} />
            {hasPin ? (
              <Button title="Approve" icon="check" onPress={startApprove} style={{ flex: 1 }} />
            ) : (
              <Button title="Open Manager PIN" icon="shield-lock-outline" onPress={() => router.push('/more/settings/pin')} style={{ flex: 1 }} />
            )}
          </View>
        ) : null
      }
    >
      <View style={{ alignItems: 'center', paddingTop: 2, paddingBottom: 16 }}>
        <Small center>{head.label}</Small>
        <Txt size={46} weight={700} color="error" tabular numberOfLines={1} adjustsFontSizeToFit>
          − {money(head.amount)}
        </Txt>
        <Small center tabular>
          {head.text}
        </Small>
      </View>

      <View style={{ gap: 12 }}>
        {!waiting ? (
          <Notice
            tone={approved ? 'success' : 'neutral'}
            icon={approved ? 'check' : 'close'}
            title={`${approved ? 'Approved' : 'Rejected'} by ${a.decided_by_name ?? 'a manager'} · ${ago(a.decided_at)}`}
            text={p.decision_reason || undefined}
          />
        ) : null}

        <Group inset={78}>
          <ListRow
            left={<IconTile icon={meta.icon} tone={meta.tone} />}
            title={where}
            sub={a.area_name || TYPE_LABEL[a.order_type]}
            right={
              <View style={{ alignItems: 'flex-end' }}>
                <H tabular>Order #{a.order_number}</H>
                <Small tabular>
                  {clock(a.order_created_at)} · {TYPE_LABEL[a.order_type]}
                </Small>
              </View>
            }
          />
          <ListRow
            left={<Avatar name={a.requested_by_name} role={a.requested_by_role} />}
            title={personLine(a.requested_by_name, a.requested_by_role)}
            sub={`Asked because: ${p.reason || 'No reason given'}`}
            right={<Chip label={waiting ? 'Pending' : approved ? 'Approved' : 'Rejected'} tone={waiting ? 'warning' : approved ? 'success' : 'neutral'} tall />}
          />
        </Group>

        {waiting && decides && !hasPin ? <Notice tone="warning" icon="shield-lock-outline" title="Set your Manager PIN first" text="Approving needs a PIN only you know." /> : null}

        {isDish ? (
          <Section title={a.type === 'void' ? 'Item to void (already served)' : 'Item to cancel'} icon={meta.icon} style={{ paddingTop: 8 }}>
            <Group>
              <View>
                <OrderLine qty={p.qty ?? a.item_qty} veg={item?.veg} name={a.item_name} details={[item ? money(item.unit_price) : null, a.item_size, p.of && p.qty < p.of ? `${p.qty} of ${p.of}` : null].filter(Boolean).join(' · ')} price={money(p.amount ?? a.item_amount)} style={{ paddingBottom: 10 }} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 14 }}>
                  <Chip label={`Kitchen: ${ITEM_STATUS[p.item_status ?? a.item_status]?.label ?? a.item_status}`} tone={ITEM_STATUS[p.item_status ?? a.item_status]?.tone ?? 'neutral'} />
                  {item?.kot_number ? <Chip label={`KOT #${item.kot_number}`} /> : null}
                </View>
              </View>
            </Group>
            {a.type === 'cancel' ? <Notice tone="warning" icon="alert-outline" text="The kitchen has already started this dish, so the food is lost if it is cancelled." /> : null}
            <Card>
              <Line label="Bill now" value={money(p.total_before ?? order.total)} />
              <Line label="Taken off the bill" value={`− ${money(off)}`} tone="error" />
              <Dash style={{ marginVertical: 8 }} />
              <Line label="Bill after" value={money(p.total_after ?? order.total)} strong />
            </Card>
          </Section>
        ) : null}

        {a.type === 'refund' ? (
          <Card>
            <Line label="Paid on this bill" value={money(p.paid ?? order.paid_total)} />
            <Line label={`Give back by ${methodLabel(p.method)}`} value={`− ${money(p.amount)}`} tone="error" />
          </Card>
        ) : null}

        <Section title={isDiscount && waiting ? 'Bill Details (Before Discount)' : 'Bill Details'} icon="receipt-text-outline" style={{ paddingTop: 8 }}>
          <Group inset={LINE_INSET}>{orderRows({ order: { ...order, items: liveItems(order) } })}</Group>
          <Card>
            <BillSummary bill={order} totalLabel={isDiscount && waiting ? 'Total amount (before discount)' : 'Total amount'} />
          </Card>
        </Section>

        {isDiscount && waiting ? (
          <Card>
            <Line label="Discount type" value={p.type === 'amount' ? `Fixed amount (${money(p.value)})` : `Percentage (${p.value ?? p.pct}%)`} />
            <Line label="Discount amount" value={`− ${money(p.amount ?? 0)}`} tone="error" />
            <Dash style={{ marginVertical: 8 }} />
            <Line label="Estimated total (after discount)" value={money(p.total_after ?? order.total)} strong />
          </Card>
        ) : null}
      </View>

      <BottomSheet
        visible={!!adjust && !askPin}
        onClose={() => setAdjust(null)}
        title="Approve Discount"
        subtitle={`${where} · Order #${a.order_number}. Change the discount here if you want to give something else.`}
        footer={<Button title="Confirm Approval" disabled={!(given.value > 0) || overBill} onPress={() => setAskPin(true)} />}
      >
        <Tabs choice options={[{ value: 'pct', label: 'Percentage' }, { value: 'amount', label: 'Fixed Amount' }]} value={adjust?.type ?? 'pct'} onChange={(type) => setAdjust((d) => ({ ...d, type, value: '' }))} style={{ marginTop: 4 }} />
        <TextField
          label={adjust?.type === 'amount' ? 'Discount amount (₹)' : 'Discount (%)'}
          icon={adjust?.type === 'amount' ? 'currency-inr' : 'percent-outline'}
          value={adjust?.value ?? ''}
          onChangeText={(text) => setAdjust((d) => ({ ...d, value: text.replace(/[^0-9.]/g, '') }))}
          keyboardType="decimal-pad"
          maxLength={8}
          error={overBill ? (adjust?.type === 'amount' ? `More than the items total (${money(order.subtotal)})` : 'More than 100%') : undefined}
          style={{ paddingTop: 4 }}
        />
        <View style={{ paddingHorizontal: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <H style={{ flex: 1 }}>Discount amount</H>
            <Title color="error" tabular>
              − {money(givenAmount)}
            </Title>
          </View>
          {changed ? <Small>Changed from the {p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} that was asked for.</Small> : null}
        </View>
        <TextField label="Note" optional icon="note-text-outline" value={adjust?.note ?? ''} onChangeText={(note) => setAdjust((d) => ({ ...d, note }))} placeholder="e.g. Birthday offer" autoCapitalize="sentences" maxLength={150} />
      </BottomSheet>

      <PinSheet
        visible={askPin}
        text={`Enter your PIN to approve: ${approvalShort(a)}`}
        onSubmit={approve}
        onClose={() => setAskPin(false)}
        onForgot={() => { setAskPin(false); setAdjust(null); router.push('/more/settings/pin'); }}
      />
      <ReasonSheet
        visible={rejecting}
        title={`Reject: ${approvalShort(a)}?`}
        text={`A reason is optional. ${a.requested_by_name} sees it.`}
        reasons={a.type === 'discount' ? ['Not allowed', 'Too much', 'Ask me at the counter'] : ['Already cooked', 'Already served', 'Not allowed']}
        submitLabel="Reject"
        optional
        destructive
        onSubmit={reject}
        onClose={() => setRejecting(false)}
      />
    </Screen>
  );
}
