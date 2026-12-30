import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { api } from '../../../../src/lib/api';
import { send } from '../../../../src/lib/ws';
import { toast } from '../../../../src/store/toast';
import { useNow, minutesSince } from '../../../../src/lib/useNow';
import { approvalAsk, approvalBill, approvalShort } from '../../../../src/lib/approvals';
import { money, orderLabel, ago, tableName, elapsedShort, plural } from '../../../../src/lib/format';
import { ITEM_STATUS, liveItems, methodLabel } from '../../../../src/lib/orders';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, H, Small, Title } from '../../../../src/components/Txt';
import { Glyph } from '../../../../src/components/Glyph';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { Tabs } from '../../../../src/components/Lists';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { Avatar } from '../../../../src/components/Picture';
import { VegMark } from '../../../../src/components/VegMark';
import { dishName } from '../../../../src/components/OrderLines';
import { PinSheet } from '../../../../src/components/PinSheet';
import { Approvals } from '../../../../src/screens/desk/Approvals';
import { useDesk } from '../../../../src/lib/desk';
import { ReasonSheet } from '../../../../src/components/ReasonSheet';

const round2 = (n) => Math.round(n * 100) / 100;

// Each kind of request: its title, what was asked, what the bill is called after it, and the
// colour of the amount (boards M6 and M6b).
const LOOK = {
  discount: { title: 'Discount request', asked: 'Discount asked', after: 'After discount', ink: 'link' },
  cancel: { title: 'Cancel request', asked: 'Cancel asked', after: 'After cancel', ink: 'cancelInk' },
  void: { title: 'Void request', asked: 'Void asked', after: 'After void', ink: 'voidInk' },
  refund: { title: 'Refund request', asked: 'Refund asked', after: 'After refund', ink: 'errorText' },
};

// One request in full: what it asks, big, with the bill before and after it, who asked and why, and
// the bill's dishes. Decline (a reason is optional), or approve with the manager PIN; a discount can
// be changed before it is approved. Nothing changes until the server has checked the PIN.
export default function ApprovalPage() {
  const id = Number(useLocalSearchParams().id);
  return useDesk() ? <Approvals first={id} /> : <ApprovalDetail />;
}

function ApprovalDetail() {
  const t = useTheme();
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const hasPin = useAuth((s) => s.user?.has_pin);
  const decides = useCan('approvals.decide');
  const livePending = useLive((s) => s.approvals.some((a) => a.id === id));
  const now = useNow();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [adjust, setAdjust] = useState(null); // { type, value, note } while "Change the discount" is open
  const [askPin, setAskPin] = useState(false);
  const [declining, setDeclining] = useState(false);

  const load = () => {
    setError(null);
    api(`/approvals/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(load, [id, livePending]); // eslint-disable-line react-hooks/exhaustive-deps

  // Approvals › T10, as on the boards: the first step goes back to the list of requests.
  const trail = (last) => [{ label: 'Approvals', href: '/payments?tab=approvals' }, { label: last }];
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/payments?tab=approvals'));

  if (!data) {
    return (
      <Screen narrow header={<AppHeader crumbs={trail('Request')} />}>
        <ListState loading={!error} error={error} onRetry={load} rowHeight={110} />
      </Screen>
    );
  }

  const { approval: a, order, discounts_today: given_today } = data;
  const look = LOOK[a.type] ?? LOOK.discount;
  const p = a.payload || {};
  const waiting = a.status === 'pending';
  const approved = a.status === 'approved';
  const where = a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number });
  const ref = a.type === 'discount' || a.type === 'refund' ? `Bill #${a.order_number}` : `Order #${a.order_number}`;
  const isDiscount = a.type === 'discount';
  const isDish = a.type === 'cancel' || a.type === 'void';
  const item = order.items.find((i) => i.id === a.order_item_id);
  const kitchen = ITEM_STATUS[p.item_status ?? a.item_status];
  const dish = `${p.qty ?? a.item_qty}${p.of && p.qty < p.of ? ` of ${p.of}` : ''} × ${a.item_name}${a.item_size ? ` (${a.item_size})` : ''}`;
  const off = round2((p.total_before ?? 0) - (p.total_after ?? 0)) || p.amount || 0; // what a dish takes off the bill
  const pct = p.value ?? p.pct;
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

  // The approver may change what is given before confirming.
  const given = adjust ? { type: adjust.type, value: Number(adjust.value) || 0 } : { type: p.type || 'pct', value: pct };
  const givenAmount = given.type === 'amount' ? given.value : round2((order.subtotal * given.value) / 100);
  const changed = adjust && (adjust.type !== (p.type || 'pct') || Number(adjust.value) !== Number(pct));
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
    back();
  };

  const decline = async (reason) => {
    try {
      await send('approval.decide', { approvalId: a.id, approve: false, reason });
      toast(`${approvalShort(a)} declined · ${a.requested_by_name} notified`, { icon: 'close-circle-outline' });
      setDeclining(false);
      back();
    } catch (err) {
      fail(err);
    }
  };

  // The big line, and the bill before and after what is asked.
  const paid = p.paid ?? order.paid_total ?? 0;
  const hero = isDiscount
    ? { big: p.type === 'amount' ? `${money(p.value)} off` : `${pct}% · ${money(p.amount ?? 0)}`, from: ['Bill amount', p.total_before ?? order.total], to: [look.after, p.total_after ?? order.total] }
    : a.type === 'refund'
      ? { big: money(p.amount ?? 0), line: `Give back by ${methodLabel(p.method)}`, from: ['Paid', paid], to: [look.after, round2(paid - (p.amount ?? 0))] }
      : { big: `− ${money(off)}`, line: dish, from: ['Bill amount', p.total_before ?? order.total], to: [look.after, p.total_after ?? order.total] };
  const approveTitle = isDiscount ? (p.type === 'amount' ? `Approve ${money(p.value)}` : `Approve ${pct}%`) : 'Approve';
  const status = waiting
    ? { label: `Waiting · ${minutesSince(a.created_at, now) < 1 ? 'just now' : elapsedShort(minutesSince(a.created_at, now))}`, bg: 'primaryTint', ink: 'orangeInk', dot: 'primary' }
    : approved
      ? { label: 'Approved', bg: 'successTint', ink: 'successText', dot: 'success' }
      : { label: 'Declined', bg: 'fill', ink: 'textSecondary', dot: 'textSecondary' };

  const lines = liveItems(order);
  const qty = lines.reduce((n, i) => n + i.qty, 0);

  return (
    <Screen
      narrow
      header={<AppHeader crumbs={trail(a.table_label || `#${a.order_number}`)} onBack={back} quietBack />}
      footer={
        waiting && decides ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Decline" icon="close" variant="danger" onPress={() => setDeclining(true)} style={{ flex: 73 }} />
            {hasPin ? (
              <Button title={approveTitle} icon="check" onPress={() => setAskPin(true)} style={{ flex: 101 }} />
            ) : (
              <Button title="Set PIN first" icon="shield-lock-outline" onPress={() => router.push('/more/settings/pin')} style={{ flex: 101 }} />
            )}
          </View>
        ) : null
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={24} weight={600} accessibilityRole="header">
            {look.title}
          </Txt>
          <Txt size={13} weight={500} color="textSecondary" tabular>
            {where} · {ref}
          </Txt>
        </View>
        <View style={{ marginTop: 8, height: 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 15, backgroundColor: t.c[status.bg] }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[status.dot] }} />
          <Txt size={12} weight={600} color={status.ink} tabular>
            {status.label}
          </Txt>
        </View>
      </View>

      <View style={[{ marginTop: 13, gap: 14, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 16, borderRadius: t.radius.big, backgroundColor: t.c.card }, t.lift]}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Txt size={13} weight={500} color="textSecondary">
            {look.asked}
          </Txt>
          <Txt size={34} weight={600} color={look.ink} tabular numberOfLines={1} adjustsFontSizeToFit>
            {hero.big}
          </Txt>
          {hero.line ? (
            <Txt size={13} weight={600} center>
              {hero.line}
            </Txt>
          ) : null}
          {isDish && kitchen ? (
            <Txt size={12} weight={500} color="textSecondary" center>
              Kitchen: {kitchen.label}
              {item?.kot_number ? ` · KOT #${item.kot_number}` : ''}
            </Txt>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: t.c.background }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={12} weight={500} color="textSecondary">
              {hero.from[0]}
            </Txt>
            <Txt size={17} weight={600} tabular>
              {money(hero.from[1])}
            </Txt>
          </View>
          <View style={[{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>
            <Glyph name="arrow-right" size={14} color="textSecondary" />
          </View>
          <View style={{ flex: 1, gap: 2, alignItems: 'flex-end' }}>
            <Txt size={12} weight={500} color="textSecondary">
              {hero.to[0]}
            </Txt>
            <Txt size={17} weight={600} tabular>
              {money(hero.to[1])}
            </Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={a.requested_by_name} role={a.requested_by_role} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={11} weight={600} color="textSecondary" style={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
              Requested by
            </Txt>
            <Txt size={14} weight={600}>
              {a.requested_by_name}
              <Txt size={14} weight={500} color="textSecondary">
                {' '}
                · {ROLE_LABEL[a.requested_by_role] ?? a.requested_by_role}
              </Txt>
            </Txt>
            {p.reason ? (
              <Txt size={13} weight={500} color="textSecondary">
                “{p.reason}”
              </Txt>
            ) : null}
          </View>
        </View>
        {isDiscount && given_today ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 12, borderTopWidth: t.hair, borderTopColor: t.c.line }}>
            <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
              Discounts given today
            </Txt>
            <Txt size={13} weight={600} tabular>
              {given_today.count ? `${given_today.count} · ${money(given_today.amount)}` : 'None yet'}
            </Txt>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 12, marginTop: 12 }}>
        {!waiting ? (
          <Notice
            tone={approved ? 'success' : 'neutral'}
            icon={approved ? 'check' : 'close'}
            title={`${approved ? 'Approved' : 'Declined'} by ${a.decided_by_name ?? 'a manager'} · ${ago(a.decided_at)}`}
            text={p.decision_reason || undefined}
          />
        ) : null}
        {waiting && decides && !hasPin ? <Notice tone="warning" icon="shield-lock-outline" title="Set your Manager PIN first" text="Approving needs a PIN only you know." /> : null}
        {a.type === 'cancel' && waiting ? <Notice tone="warning" icon="alert-outline" text="The kitchen has already started this dish, so the food is lost if it is cancelled." /> : null}
        {waiting && decides && hasPin && isDiscount ? (
          <Button title="Approve a different amount" variant="link" onPress={() => setAdjust({ type: p.type || 'pct', value: String(pct ?? ''), note: '' })} style={{ alignSelf: 'center' }} />
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 16, marginBottom: 10 }}>
        <Txt size={15} weight={600} style={{ flex: 1 }}>
          Bill items
        </Txt>
        <Txt size={12} weight={500} color="textSecondary" tabular>
          {plural(lines.length, 'dish', 'dishes')} · {qty} qty
        </Txt>
      </View>
      <View style={[{ paddingHorizontal: 16, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift]}>
        {lines.map((i, n) => {
          const asked = i.id === a.order_item_id;
          return (
            <View key={i.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 39, paddingVertical: 10 }, n ? { borderTopWidth: t.hair, borderTopColor: t.c.line } : null]}>
              <Txt size={13} weight={600} color="textSecondary" tabular style={{ minWidth: 24 }}>
                {i.qty}×
              </Txt>
              <VegMark veg={i.veg} size={14} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={14} weight={600} color={asked ? look.ink : 'text'} numberOfLines={2}>
                  {dishName(i)}
                </Txt>
                {asked && waiting ? (
                  <Txt size={12} weight={500} color="textSecondary">
                    {a.type === 'void' ? 'Asked to void' : 'Asked to cancel'}
                  </Txt>
                ) : null}
              </View>
              <Txt size={14} weight={600} tabular>
                {money(round2(i.qty * i.unit_price))}
              </Txt>
            </View>
          );
        })}
      </View>

      <Button title="View full bill" variant="link" onPress={() => router.push(`/payments/bill/${order.id}`)} style={{ alignSelf: 'center', marginTop: 8 }} />

      <BottomSheet
        visible={!!adjust && !askPin}
        onClose={() => setAdjust(null)}
        title="Approve a different amount"
        subtitle={`${where} · ${ref}. ${a.requested_by_name} asked for ${approvalShort(a)}.`}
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
          {changed ? <Small>Changed from the {p.type === 'amount' ? money(p.value) : `${pct}%`} that was asked for.</Small> : null}
        </View>
        <TextField label="Note" optional icon="note-text-outline" value={adjust?.note ?? ''} onChangeText={(note) => setAdjust((d) => ({ ...d, note }))} placeholder="e.g. Birthday offer" autoCapitalize="sentences" maxLength={150} />
      </BottomSheet>

      <PinSheet
        visible={askPin}
        text={changed ? `To approve ${given.type === 'amount' ? money(given.value) : `${given.value}%`} off on ${where}` : approvalAsk(a, where)}
        summary={{ ...approvalBill(a), to: changed ? null : approvalBill(a).to }}
        onSubmit={approve}
        onClose={() => setAskPin(false)}
        onForgot={() => {
          setAskPin(false);
          setAdjust(null);
          router.push('/more/settings/pin');
        }}
      />
      <ReasonSheet
        visible={declining}
        title={`Decline: ${approvalShort(a)}?`}
        text={`A reason is optional. ${a.requested_by_name} sees it.`}
        reasons={isDiscount ? ['Not allowed', 'Too much', 'Ask me at the counter'] : ['Already cooked', 'Already served', 'Not allowed']}
        submitLabel="Decline"
        optional
        destructive
        onSubmit={decline}
        onClose={() => setDeclining(false)}
      />
    </Screen>
  );
}
