// A bill in words, wherever a waiter's tablet shows one (its card in the list of bills, its preview, the
// bill being paid): what it is waiting for, and the lines above its total.
import { isOpen, goodPayments, itemCount, methodLabel, orderStage, billOff } from './orders';
import { elapsedShort, money, money2, plural } from './format';
import { minutesSince } from './useNow';

// Paid · UPI, Paid · 3 payments
export function paidBy(order) {
  const takings = goodPayments(order).filter((p) => p.kind !== 'refund');
  return takings.length > 1 ? `${takings.length} payments` : methodLabel(takings[0]?.method ?? order.payment_method ?? 'other');
}

// Gives { key, label, tone }. key is where the bill stands in the list: 'asked' (the guests are waiting
// to pay), 'open' (they are still eating, or their food is on its way) or 'paid'.
//   now  gives the time since the bill was asked for as well: Requested 6m
export function billState(order, now) {
  const since = now && order.bill_requested_at ? minutesSince(order.bill_requested_at, now) : 0;
  if (!isOpen(order)) return { key: 'paid', label: `Paid · ${paidBy(order)}`, tone: 'success' };
  if (order.paid_total > 0) return { key: 'asked', label: `${money(order.paid_total)} paid`, tone: 'warning' };
  if (order.bill_requested_at) return { key: 'asked', label: !now ? 'Bill requested' : since >= 1 ? `Requested ${elapsedShort(since)}` : 'Requested now', tone: 'primary' };
  if (order.status === 'delivered') return { key: 'open', label: order.type === 'dine_in' ? 'Eating' : 'Handed over', tone: 'neutral' };
  return { key: 'open', label: orderStage(order).label, tone: 'neutral' };
}

const share = (n) => `${Number(Number(n).toFixed(1))}%`;

// The lines above the total, exactly as the server worked them out: [{ key, label, value, tone? }].
//   bill   an order, or the sums it would have with a discount (discount.preview)
//   order  whose dishes are counted; asked  { type, value } of a discount that is only asked for
export function sumsOf(bill, { order = bill, asked } = {}) {
  const cut = bill.discount_amount > 0;
  const kind = asked ?? { type: order.discount_type, value: order.discount_value };
  const lines = [{ key: 'items', label: `Items total (${plural(itemCount(order), 'item')})`, value: money2(bill.subtotal) }];
  const whole = cut ? billOff(bill, order) : 0;
  if (cut && bill.discount_amount > whole) lines.push({ key: 'dishes', label: 'Item discounts', value: `−${money2(bill.discount_amount - whole)}`, tone: 'link' });
  if (whole > 0) lines.push({ key: 'discount', label: `Discount${kind.type === 'amount' || !kind.value ? '' : ` ${share(kind.value)}`}`, value: `−${money2(whole)}`, tone: 'link' });
  if (bill.service_charge > 0) lines.push({ key: 'service', label: 'Service charge', value: money2(bill.service_charge) });
  if (cut || bill.service_charge > 0 || Number(bill.taxable) !== Number(bill.subtotal)) lines.push({ key: 'taxable', label: 'Taxable value', value: money2(bill.taxable) });
  for (const l of bill.tax_lines || []) lines.push({ key: l.label, label: l.label, value: money2(l.amount) });
  if (bill.round_off) lines.push({ key: 'round', label: 'Round off', value: `${bill.round_off > 0 ? '+' : '−'}${money2(Math.abs(bill.round_off))}` });
  return lines;
}
