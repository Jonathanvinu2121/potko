// What an order and its bill are waiting for, and the sums on the bill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allSettled, amountDue, handedOver, isOpen, itemCount, onFloor, orderStage, orderTags, pendingDiscount, refundedTotal } from '../src/lib/orders.js';
import { billState, paidBy, sumsOf } from '../src/lib/billState.js';
import { approvalAsk, approvalBill, approvalShort } from '../src/lib/approvals.js';
import { receiptHtml, receiptText } from '../src/lib/receipt.js';

const dish = (status, qty = 1, more = {}) => ({ id: Math.random(), name_snapshot: 'Butter Naan', status, qty, unit_price: 50, ...more });
const order = (more = {}) => ({ id: 1, number: 1732, type: 'dine_in', table_label: 'T9', status: 'delivered', items: [dish('delivered', 2)], pending_approvals: [], payments: [], total: 105, paid_total: 0, ...more });

test('an order is open until it is paid, closed, cancelled or merged', () => {
  for (const status of ['new', 'accepted', 'preparing', 'partly_ready', 'ready', 'delivered']) assert.ok(isOpen(order({ status })), status);
  for (const status of ['paid', 'closed', 'cancelled', 'merged']) assert.ok(!isOpen(order({ status })), status);
});

test('a paid table is held until it is closed; one sent to the counter is free', () => {
  assert.ok(onFloor(order({ status: 'paid' })));
  assert.ok(!onFloor(order({ status: 'closed' })));
  assert.ok(handedOver(order({ handed_over_at: '2026-12-26T10:00:00Z' })));
  assert.ok(!onFloor(order({ handed_over_at: '2026-12-26T10:00:00Z' })));
});

test('money already taken is said before the request for the bill', () => {
  const asked = '2026-12-26T10:00:00Z';
  assert.equal(orderStage(order({ bill_requested_at: asked })).key, 'bill_requested');
  assert.equal(orderStage(order({ bill_requested_at: asked, paid_total: 50 })).key, 'payment_pending');
  assert.equal(orderStage(order({ status: 'paid', bill_requested_at: asked, paid_total: 105 })).label, 'Paid');
});

test('dishes that never came do not count', () => {
  const o = order({ items: [dish('delivered', 2), dish('unavailable', 3), dish('removed'), dish('cancelled'), dish('ready')] });
  assert.equal(itemCount(o), 3);
  assert.ok(!allSettled(o));
  assert.ok(allSettled(order({ items: [dish('delivered'), dish('cancelled')] })));
});

test('the tags of an order count servings and name what a manager must decide', () => {
  const tags = orderTags(order({ status: 'preparing', items: [dish('ready', 2), dish('preparing'), dish('delivered')], pending_approvals: [{ type: 'discount' }, { type: 'discount' }] }));
  assert.deepEqual(tags.map((t) => t.label), ['Discount waiting', '2 ready', '1 preparing', '1 served']);
  assert.deepEqual(orderTags(order({ status: 'cancelled' })).map((t) => t.label), ['Cancelled']);
});

test('what is still to pay is never a fraction of a paisa, and never below nothing', () => {
  assert.equal(amountDue(order({ total: 0.3, paid_total: 0.1 })), 0.2);
  assert.equal(amountDue(order({ total: 105, paid_total: 0 })), 105);
  assert.equal(amountDue(order({ total: 105, paid_total: 120 })), 0);
});

test('only money that really moved is counted', () => {
  const o = order({ status: 'paid', payments: [
    { method: 'card', status: 'failed', amount: 105 },
    { method: 'upi', status: 'successful', amount: 105 },
    { method: 'cash', status: 'successful', kind: 'refund', amount: 20 },
  ] });
  assert.equal(paidBy(o), 'UPI');
  assert.equal(refundedTotal(o), 20);
  assert.equal(paidBy(order({ payments: [{ method: 'upi', status: 'successful', amount: 5 }, { method: 'cash', status: 'successful', amount: 100 }] })), '2 payments');
});

test('a bill in the waiter’s list: open, asked for or paid', () => {
  const now = new Date('2026-12-26T10:06:30Z').getTime();
  const asked = '2026-12-26T10:00:00Z';
  assert.deepEqual(billState(order()), { key: 'open', label: 'Eating', tone: 'neutral' });
  assert.equal(billState(order({ type: 'takeaway' })).label, 'Handed over');
  assert.equal(billState(order({ bill_requested_at: asked }), now).label, 'Requested 6m');
  assert.equal(billState(order({ bill_requested_at: asked })).label, 'Bill requested');
  assert.equal(billState(order({ bill_requested_at: asked, paid_total: 50 }), now).label, '₹50 paid');
  assert.equal(billState(order({ status: 'paid', payments: [{ method: 'phonepe', status: 'successful', amount: 105 }] })).label, 'Paid · PhonePe');
});

test('the lines above the total are the server’s own sums', () => {
  const bill = order({ subtotal: 1000, discount_amount: 100, discount_type: 'percent', discount_value: 10, service_charge: 45, taxable: 945, tax_lines: [{ label: 'CGST (2.5%)', amount: 23.63 }, { label: 'SGST (2.5%)', amount: 23.63 }], round_off: -0.26 });
  assert.deepEqual(sumsOf(bill).map((l) => [l.label, l.value]), [
    ['Items total (2 items)', '₹1,000.00'],
    ['Discount 10%', '−₹100.00'],
    ['Service charge', '₹45.00'],
    ['Taxable value', '₹945.00'],
    ['CGST (2.5%)', '₹23.63'],
    ['SGST (2.5%)', '₹23.63'],
    ['Round off', '−₹0.26'],
  ]);
  const plain = order({ subtotal: 100, discount_amount: 0, service_charge: 0, taxable: 100, tax_lines: [], round_off: 0 });
  assert.deepEqual(sumsOf(plain).map((l) => l.key), ['items']);
});

test('a request for a manager says what it is about and what it does to the bill', () => {
  const ask = { type: 'discount', order_number: 1733, payload: { type: 'percent', value: 20, subtotal: 920, amount: 184, total_before: 966, total_after: 773 } };
  assert.equal(approvalShort(ask), '20% discount');
  assert.equal(approvalShort({ type: 'discount', payload: { type: 'amount', value: 100 } }), '₹100 discount');
  assert.equal(approvalAsk(ask, 'Table 10'), 'To approve 20% off on Table 10');
  assert.deepEqual(approvalBill(ask), { glyph: 'tag', title: 'Bill #1733', from: 966, to: 773 });
  assert.deepEqual(approvalBill({ type: 'refund', order_number: 7, payload: { paid: 100.1, amount: 50.05 } }), { glyph: 'cash', title: 'Bill #7', from: 100.1, to: 50.05 });
  assert.equal(pendingDiscount(order({ pending_approvals: [ask] })), ask);
});

test('the printed bill: sums, no mark-up from a guest’s name, and "Not paid yet" until it is', () => {
  const o = order({ type: 'takeaway', customer_name: '<b>Rahul</b>', subtotal: 100, taxable: 100, discount_amount: 0, service_charge: 0, tax_lines: [{ label: 'GST (5%)', amount: 5 }], waiter_name: 'Maya', created_at: '2026-12-26T10:00:00Z', items: [dish('delivered', 2), dish('unavailable', 1, { name_snapshot: 'Kulfi' })] });
  const html = receiptHtml(o, { name: 'Spice & Hub' });
  assert.match(html, /Spice &amp; Hub/);
  assert.match(html, /&lt;b&gt;Rahul&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>Rahul|Kulfi/);
  assert.match(html, /Not paid yet<\/td><td class="r">₹105/);
  assert.doesNotMatch(html, /<img/);
  assert.match(receiptHtml(o, { name: 'Spice Hub' }, 'data:image/png;base64,AAAA'), /<body>\s*<img class="logo" src="data:image\/png;base64,AAAA" alt=""><h1>Spice Hub/);
  const text = receiptText({ ...o, status: 'paid', paid_at: '2026-12-26T11:00:00Z', payments: [{ method: 'upi', status: 'successful', amount: 105 }] }, { name: 'Spice Hub' });
  assert.match(text, /^2 x Butter Naan {2}₹100$/m);
  assert.match(text, /^TOTAL: ₹105$/m);
  assert.match(text, /^Paid by UPI: ₹105$/m);
  assert.doesNotMatch(text, /Not paid yet/);
});
