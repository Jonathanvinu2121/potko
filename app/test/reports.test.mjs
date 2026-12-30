// The words and sums of the reports. (The numbers themselves come from the server, with its own tests.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrow, axisLabel, axisName, bucketLabel, bucketName, busyHours, change, dayString, hourSpan, inWords, isDay, minuteWords, moved, periodDates, periodQuery, serviceWords, spanWords, startHour, versus } from '../src/lib/reports.js';
import { toCsv } from '../src/lib/csv.js';

test('what the server is asked for', () => {
  assert.equal(periodQuery({ range: '7d' }), 'range=7d');
  assert.equal(periodQuery({ range: 'custom', from: '2026-12-01', to: '2026-12-09' }), 'range=custom&from=2026-12-01&to=2026-12-09');
});

test('the steps of a chart, short on the axis and in full for a screen reader', () => {
  assert.equal(bucketLabel('2026-10-09 19:00', 'hour'), '7p');
  assert.equal(bucketLabel('2026-10-09 00:00', 'hour'), '12a');
  assert.equal(bucketName('2026-10-09 19:00', 'hour'), '9 Oct, 7 PM');
  assert.equal(bucketLabel('2026-10-05', 'week'), '5 Oct');
  assert.equal(bucketName('2026-10-01', 'month'), 'Oct 2026');
  assert.equal(axisLabel('2026-12-26', 'day', 7), 'Sat');
  assert.equal(axisLabel('2026-11-24', 'day', 30), '24 Nov');
  assert.equal(axisName('2026-12-26 21:00', 'hour'), '9 – 10 PM');
  assert.equal(axisName('2026-12-26', 'day'), 'Sat, 26 Dec');
  assert.equal(hourSpan(11), '11 AM – 12 PM');
  assert.equal(hourSpan(23), '11 PM – 12 AM');
});

test('an arrow only when something moved', () => {
  assert.equal(arrow(change(129, 100)), '↑ 29%');
  assert.equal(arrow(change(994, 1000)), '↓ 1%');
  assert.equal(inWords(arrow(change(994, 1000))), 'down 1%');
  assert.equal(arrow(change(5, 5)), 'Same');
  assert.equal(arrow(change(996, 1000)), 'Same', 'less than half a percent');
  assert.equal(change(996, 1000).up, true, 'and it is not shown as a fall');
});

test('a change is only told when there is something to compare with', () => {
  assert.equal(change(100, 0), null);
  assert.equal(change(100, null), null);
  assert.deepEqual(change(120, 100), { pct: 20, up: true, flat: false });
  assert.equal(moved(5, 0), null);
  assert.deepEqual(moved(112.4, 100), { text: '+12.4%', good: true });
  assert.deepEqual(moved(80, 100, { less: true }), { text: '−20%', good: true }, 'fewer discounts are good news');
  assert.deepEqual(moved(12, 15, { minutes: true, less: true }), { text: '−3 min', good: true });
  assert.deepEqual(moved(100, 100), { text: 'Same', good: null });
  assert.deepEqual(moved(1200, 100), { text: '12×', good: true });
});

const kolkata = (from, to, days, range = 'custom') => ({ from, to, days, range, timezone: 'Asia/Kolkata' });

test('the days of a report are those of the restaurant, whose day may end at five in the morning', () => {
  const week = kolkata('2026-12-19T23:30:00Z', '2026-12-26T23:30:00Z', 7, '7d'); // 5 AM in India
  assert.equal(periodDates(week), '20 – 26 Dec 2026');
  assert.equal(startHour(week), 5);
  assert.equal(periodDates(kolkata('2026-11-23T23:30:00Z', '2026-12-23T23:30:00Z', 30)), '24 Nov – 23 Dec 2026');
  assert.equal(periodDates(kolkata('2025-12-29T23:30:00Z', '2026-01-04T23:30:00Z', 6)), '30 Dec 2025 – 4 Jan 2026');
  assert.equal(periodDates(kolkata('2026-12-25T23:30:00Z', '2026-12-26T23:30:00Z', 1)), 'Sat, 26 Dec 2026');
  assert.equal(versus(week), 'vs previous 7 days');
  assert.equal(versus(kolkata('', '', 9)), 'vs the 9 days before');
});

test('one in the morning comes after eleven at night', () => {
  const rows = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: [12, 23, 1].includes(hour) ? 3 : 0 }));
  const hours = busyHours(rows, kolkata('2026-12-25T23:30:00Z', '', 1)).map((r) => r.hour);
  assert.equal(hours[0], 12);
  assert.equal(hours.at(-1), 1);
  assert.ok(hours.indexOf(23) < hours.indexOf(1));
  assert.deepEqual(busyHours(rows.map((r) => ({ ...r, orders: 0 })), kolkata('2026-12-25T23:30:00Z', '', 1)), []);
});

test('days, hours and minutes in words', () => {
  assert.equal(spanWords('2026-12-26', '2026-12-26'), '26 Dec 2026');
  assert.equal(spanWords('2026-12-01', '2026-12-09'), '1 – 9 Dec 2026');
  assert.ok(isDay('2026-12-26') && !isDay('26-12-2026') && !isDay('2026-13-40'));
  assert.match(dayString(-1), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(serviceWords('12:00', '15:30'), '12 – 3:30 PM');
  assert.equal(serviceWords('11:00', '15:00'), '11 AM – 3 PM');
  assert.equal(minuteWords(0.2), '<1 min');
  assert.equal(minuteWords(75), '1 h 15 min');
});

test('an exported report: commas and quotes are kept, and nothing is worked out as a formula', () => {
  const csv = toCsv([{ title: 'Dishes', head: ['Dish', 'Sold'], rows: [['Naan, butter', 12], ['=SUM(A1)', 1], ['The "special"', null]] }, { title: 'Days', rows: [['-5', -5]] }]);
  assert.equal(csv, 'Dishes\r\nDish,Sold\r\n"Naan, butter",12\r\n\'=SUM(A1),1\r\n"The ""special""",\r\n\r\nDays\r\n\'-5,-5');
});
