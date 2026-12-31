// How amounts, names and times are written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ago, clock, count, duration, elapsed, elapsedShort, initials, listed, money, money2, moneyShort, orderLabel, plural, tableName } from '../src/lib/format.js';

test('money is grouped the Indian way, with paise only when there are any', () => {
  assert.equal(money(0), '₹0');
  assert.equal(money(999), '₹999');
  assert.equal(money(1420), '₹1,420');
  assert.equal(money(123456), '₹1,23,456');
  assert.equal(money(12345678), '₹1,23,45,678');
  assert.equal(money(19.2), '₹19.20');
  assert.equal(money('1420.5'), '₹1,420.50');
  assert.equal(money(-50), '−₹50');
  assert.equal(money(undefined), '₹0');
});

test('tax lines always carry two decimals', () => {
  assert.equal(money2(32), '₹32.00');
  assert.equal(money2(-0.45), '−₹0.45');
  assert.equal(money2(100000), '₹1,00,000.00');
});

test('short amounts are said in thousands, lakhs and crores', () => {
  assert.equal(moneyShort(561), '₹561');
  assert.equal(moneyShort(48200), '₹48.2k');
  assert.equal(moneyShort(480000), '₹4.8L');
  assert.equal(moneyShort(12000000), '₹1.2Cr');
  assert.equal(moneyShort(1000), '₹1k');
  assert.equal(moneyShort(-2500), '−₹2.5k');
});

test('a table is said in words only when it has a plain number', () => {
  assert.equal(tableName('T5'), 'Table 5');
  assert.equal(tableName('T4.1'), 'Table 4.1');
  assert.equal(tableName('R2'), 'R2');
  assert.equal(tableName('T3 + T4'), 'T3 + T4');
  assert.equal(tableName(), '');
});

test('an order is named the same way, saved or still being written', () => {
  assert.equal(orderLabel({ type: 'dine_in', table_label: 'T9' }), 'Table 9');
  assert.equal(orderLabel({ type: 'dine_in', table: { label: 'T9' } }), 'Table 9');
  assert.equal(orderLabel({ type: 'delivery', customer_name: 'Priya' }), 'Delivery · Priya');
  assert.equal(orderLabel({ type: 'takeaway', customer_name: 'Rahul', car_number: 'MH12AB1234' }), 'Takeaway · MH12AB1234');
  assert.equal(orderLabel({ type: 'takeaway', customerName: 'Rahul', carNumber: '' }), 'Takeaway · Rahul');
});

test('minutes are written long, short and shortest', () => {
  assert.equal(duration(75), '1 h 15 min');
  assert.equal(duration(120), '2 h');
  assert.equal(duration(-3), '0 min');
  assert.equal(elapsed(99), '99 min');
  assert.equal(elapsed(125), '2h 5m');
  assert.equal(elapsed(60 * 24 * 3), '3 days');
  assert.equal(elapsedShort(8), '8m');
  assert.equal(elapsedShort(125), '2h 5m');
  assert.equal(elapsedShort(60 * 24 * 3), '3d');
});

test('the clock says AM and PM, also at noon and midnight', () => {
  assert.equal(clock(new Date(2026, 11, 26, 0, 5)), '12:05 AM');
  assert.equal(clock(new Date(2026, 11, 26, 12, 0)), '12:00 PM');
  assert.equal(clock(new Date(2026, 11, 26, 21, 5, 9), { seconds: true }), '9:05:09 PM');
});

test('how long ago something was', () => {
  const now = new Date(2026, 11, 26, 20, 0).getTime();
  const before = (minutes) => ago(new Date(now - minutes * 60000).toISOString(), now);
  assert.equal(before(0), 'Just now');
  assert.equal(before(59), '59 min ago');
  assert.equal(before(60), '1 hour ago');
  assert.equal(before(185), '3 hours ago');
  assert.equal(before(60 * 30), 'Yesterday');
  assert.equal(ago(null, now), 'Never');
});

test('counts and names', () => {
  assert.equal(count(1234567), '12,34,567');
  assert.equal(plural(1, 'dish', 'dishes'), '1 dish');
  assert.equal(plural(0, 'guest'), '0 guests');
  assert.equal(listed(['Table 3', 'Table 5', 'Table 6']), 'Table 3, Table 5 and Table 6');
  assert.equal(listed(['Table 3', 'Table 5']), 'Table 3 and Table 5');
  assert.equal(listed(['Table 3']), 'Table 3');
  assert.equal(listed([]), '');
  assert.equal(initials('Maya Rao Singh'), 'MR');
  assert.equal(initials('  '), '?');
});
