// One order on a desktop: its dishes, its kitchen tickets and everything that happened to it at the
// left; the money and what can be done next at the right.
import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { minutesSince, useNow } from '../../lib/useNow';
import { clock, duration, money, money2, orderLabel, plural } from '../../lib/format';
import { isOpen, methodLabel, onFloor, TYPE_LABEL } from '../../lib/orders';
import { describe, when } from '../../lib/audit';
import { personLine } from '../../lib/roles';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Timeline } from '../../components/Bits';
import { ListState, Notice } from '../../components/Feedback';
import { taxLabel } from '../../components/DiscountSheet';
import { DeskButton, Panel, Pill } from '../../components/Desk';
import { DotLine, Lifecycle, OrderDetails, PanelTabs } from './DeskBill';

const TILE = { dine_in: 'tables', takeaway: 'bag', delivery: 'delivery' };
const STATE = { open: ['In progress', 'primary'], needs_payment: ['Bill asked', 'primary'], paid: ['Paid', 'success'], closed: ['Closed', 'neutral'], cancelled: ['Cancelled', 'error'], merged: ['Merged', 'neutral'] };

function Row({ label, value, tone = 'textSecondary', strong }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={13} weight={500} color={tone} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt size={strong ? 24 : 13} weight={600} tabular>
        {value}
      </Txt>
    </View>
  );
}

export function DeskOrder({ order, data, error, onRetry, due, paid, busy, settled, readyCount, onServe, onAskBill, onPay, onClose, onAdd, onTake, onTable, onPrint, onRefund, children }) {
  const t = useTheme();
  const now = useNow();
  const [tab, setTab] = useState('order');
  const [state, tone] = STATE[order.status] ?? STATE.open;
  const running = onFloor(order) && !order.paid_at;
  const tax = (order.tax_lines ?? []).reduce((n, l) => n + Number(l.amount), 0);
  const facts = [
    ['Taken', clock(order.created_at)],
    [running ? 'Running' : 'Finished', running ? duration(minutesSince(order.created_at, now)) : clock(order.closed_at ?? order.paid_at ?? order.updated_at ?? order.created_at)],
    ['Waiter', order.waiter_name],
    order.customer_name ? ['Customer', order.customer_name] : null,
    order.customer_phone ? ['Phone', order.customer_phone] : null,
    order.delivery_address ? ['Address', order.delivery_address] : null,
    order.car_number ? ['Car', order.car_number] : null,
  ].filter(Boolean);
  return (
    <Screen header={<AppHeader title={orderLabel(order)} crumbs={[{ label: 'Orders & floor', href: '/orders' }, { label: orderLabel(order) }]} right={
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {onTable ? <DeskButton glyph="tables" title="Split, merge or transfer" onPress={onTable} /> : null}
        {onAdd ? <DeskButton glyph="plus" title="Add items" onPress={onAdd} /> : null}
      </View>
    } />}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
        <Panel pad={22} gap={18} style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 16, borderWidth: 1, borderColor: t.c.primaryLine, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
              <Glyph name={TILE[order.type]} size={26} color="primary" />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Txt size={20} weight={600}>Order #{order.number}</Txt>
              <DotLine facts={[TYPE_LABEL[order.type], order.guests ? plural(order.guests, 'guest') : null, order.area_name, order.waiter_name]} />
            </View>
            <Pill dot label={state} tone={tone} />
          </View>
          <PanelTabs
            label="Order views"
            value={tab}
            onChange={setTab}
            options={[{ value: 'order', label: 'Order details' }, { value: 'kot', label: `KOT${data ? ` (${data.kots.length})` : ''}` }, { value: 'history', label: 'History' }]}
          />
          {tab === 'order' ? <OrderDetails order={order} data={data} onTake={onTake} /> : null}
          {tab === 'kot' ? <Lifecycle order={order} data={data} /> : null}
          {tab === 'history' ? (
            !data ? (
              <ListState loading={!error} error={error} onRetry={onRetry} rows={4} rowHeight={56} />
            ) : data.audit.length === 0 ? (
              <Txt size={13} color="textSecondary">Nothing recorded yet.</Txt>
            ) : (
              <Timeline
                entries={[...data.audit].reverse().map((e) => {
                  const title = describe(e);
                  return { key: e.id, title, sub: [personLine(e.user_name, e.user_role) ?? 'System', when(e.at), e.reason && !title.includes(e.reason) ? e.reason : null].filter(Boolean).join(' · ') };
                })}
              />
            )
          ) : null}
        </Panel>
        <View style={{ width: 340, gap: 16 }}>
          <Panel title="Bill" gap={12}>
            <View style={{ gap: 8 }}>
              <Row label="Items total" value={money2(order.subtotal)} />
              {order.discount_amount > 0 ? <Row label={`Discount${order.discount_reason ? ` · ${order.discount_reason}` : ''}`} value={`−${money2(order.discount_amount)}`} /> : null}
              {order.service_charge > 0 ? <Row label="Service charge" value={`+${money2(order.service_charge)}`} /> : null}
              {tax > 0 ? <Row label={taxLabel(order.tax_lines)} value={`+${money2(tax)}`} /> : null}
              {order.round_off ? <Row label="Round off" value={`${order.round_off > 0 ? '+' : '−'}${money2(Math.abs(order.round_off))}`} /> : null}
            </View>
            <View style={{ height: 1, backgroundColor: t.c.line }} />
            <Row label="Total" tone="text" value={money(order.total)} strong />
            {paid.map((p) => <Row key={p.id} label={`${p.kind === 'refund' ? 'Refund' : 'Paid'} · ${methodLabel(p.method)} · ${clock(p.created_at)}${p.by_name ? ` · ${p.by_name}` : ''}`} value={`${p.kind === 'refund' ? '−' : ''}${money(p.amount)}`} tone={p.kind === 'refund' ? 'errorText' : 'successText'} />)}
            {isOpen(order) && order.paid_total > 0 && due > 0 ? <Row label="Still to pay" tone="text" value={money(due)} strong /> : null}
            {order.pending_approvals.length ? <Notice tone="warning" icon="shield-check-outline" text={`${plural(order.pending_approvals.length, 'request')} waiting for approval.`} /> : null}
            {isOpen(order) && !settled ? <Txt size={12} weight={500} color="textSecondary">The bill can be asked for once every dish is served or taken off.</Txt> : null}
            <View style={{ gap: 10 }}>
              {onServe ? <DeskButton tall variant="primary" glyph="check-double" title={`Mark served (${readyCount})`} busy={busy === 'serve'} onPress={onServe} /> : null}
              {onPay ? <DeskButton tall variant={onServe ? 'plain' : 'primary'} title={`Bill & payment · ${money(due)}`} after="arrow-right" onPress={onPay} /> : null}
              {onAskBill ? <DeskButton tall glyph="receipt" title="Ask for the bill" busy={busy === 'bill'} onPress={onAskBill} /> : null}
              {onClose ? <DeskButton tall variant="primary" glyph="check" title={order.type === 'dine_in' ? 'Close table' : 'Complete order'} busy={busy === 'close'} onPress={onClose} /> : null}
              {onPrint ? <DeskButton tall glyph="printer" title="Print bill" busy={busy === 'print'} onPress={onPrint} /> : null}
              {onRefund ? <DeskButton tall variant="danger" glyph="cash" title="Refund" onPress={onRefund} /> : null}
            </View>
          </Panel>
          <Panel title="About this order" gap={12}>
            {facts.map(([label, value]) => <Row key={label} label={label} value={value} />)}
          </Panel>
        </View>
      </View>
      {children}
    </Screen>
  );
}
