// The office's reports: what a period is compared with, the steps of a chart, the hours somebody was
// signed in, and what was taken off or given back.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn } = require('./helpers');

const HOUR = 3600000;
let app;
let manager;
let restaurantId;
let waiterId;
let dishId;
let from; // the start of today, on the restaurant's clock
let number = 9000;

test.before(async () => {
  app = await startAll();
  manager = await signIn(app.base, 'M-102', 'manager', { live: false });
  restaurantId = (await app.pg.query('SELECT id FROM restaurants')).rows[0].id;
  waiterId = (await app.pg.query("SELECT id FROM users WHERE login_id = 'W-105'")).rows[0].id;
  dishId = (await app.pg.query('SELECT id FROM menu_items ORDER BY id LIMIT 1')).rows[0].id;
  from = new Date((await report('overview?range=today')).period.from);
});
test.after(() => app.stop());

const report = async (path) => {
  const { status, data } = await manager.get(`/reports/${path}`);
  assert.equal(status, 200, `${path}: ${JSON.stringify(data)}`);
  return data;
};
const at = (day, hours) => new Date(from.getTime() + day * 24 * HOUR + hours * HOUR);
// An order of one dish, taken at a moment and (unless it is called off) paid half an hour later.
async function order(when, amount, { status = 'closed', items = [['delivered', 1]], paid = true } = {}) {
  number += 1;
  const paidAt = paid && status === 'closed' ? when : null;
  const { rows } = await app.pg.query(
    `INSERT INTO orders (restaurant_id, number, type, customer_name, status, waiter_id, subtotal, taxable, total, created_at, paid_at)
     VALUES ($1, $2, 'takeaway', 'Test', $3, $4, $5, $5, $5, $6, $7) RETURNING id`,
    [restaurantId, number, status, waiterId, amount, when, paidAt]
  );
  for (const [state, qty] of items) {
    await app.pg.query('INSERT INTO order_items (order_id, menu_item_id, name_snapshot, qty, unit_price, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [rows[0].id, dishId, 'Test dish', qty, amount, state, when]);
  }
  return rows[0].id;
}
const session = (id, start, end, seen = end) =>
  app.pg.query('INSERT INTO sessions (id, user_id, restaurant_id, device, created_at, last_seen_at, ended_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, waiterId, restaurantId, 'Test phone', start, seen, end]);

test('today is compared with yesterday up to the same moment, never with nothing', async () => {
  const quiet = await report('overview?range=today');
  assert.equal(quiet.previous, null);
  assert.equal(quiet.previous_trend, null);
  await order(at(-1, 0.0005), 100); // just after yesterday began
  await order(new Date(from.getTime() - 1000), 900); // the last second of yesterday
  const now = await report('overview?range=today');
  assert.equal(now.previous.orders, 1);
  assert.equal(now.previous.net_sales, 100);
  assert.equal(now.previous.items_sold, 1);
  // The dashed line of the chart is the whole of yesterday.
  assert.equal(now.previous_trend.length, 24);
  assert.equal(now.previous_trend.reduce((sum, r) => sum + r.net_sales, 0), 1000);
  const sales = await report('sales?range=today');
  assert.equal(sales.previous.gross, 100);
  const menu = await report('menu?range=today');
  assert.deepEqual(menu.previous, { items_sold: 1, revenue: 100, bills: 1 });
});

test('a chart has every day, week and month of its period', async () => {
  assert.equal((await report('overview?range=30d')).trend.length, 30);
  const weeks = (await report('sales?range=3m')).trend.map((r) => r.bucket);
  assert.ok(weeks.length >= 13 && weeks.length <= 14, String(weeks.length));
  for (let i = 1; i < weeks.length; i += 1) assert.equal(Date.parse(weeks[i]) - Date.parse(weeks[i - 1]), 7 * 24 * HOUR);
  const months = (await report('menu?range=1y')).trend.map((r) => r.bucket);
  assert.ok(months.length === 12 || months.length === 13, String(months.length));
  assert.ok(months.every((m) => m.endsWith('-01')));
  // The steps add up to the total beside them.
  const month = await report('sales?range=30d');
  assert.equal(month.trend.reduce((sum, r) => sum + r.gross, 0), month.totals.gross);
});

test('the menu report says how much of the menu sold', async () => {
  const { totals, never_ordered: never } = await report('menu?range=7d');
  assert.equal(totals.on_menu - never.length, 1);
  assert.equal(totals.bills, 2);
});

test('two phones at once are one shift, and a session left open lasts until it was last seen', async () => {
  const day = (await report('staff?range=today')).week_days[5]; // yesterday
  await session('t-1', at(-1, 10), at(-1, 14));
  await session('t-2', at(-1, 12), at(-1, 15));
  await session('t-3', at(-1, 16), null, at(-1, 16.5));
  const data = await report(`staff?range=custom&from=${day}&to=${day}`);
  const amit = data.waiters.find((w) => w.id === waiterId);
  assert.equal(amit.hours, 5.5);
  assert.equal(amit.week[5], 5.5);
  assert.equal(amit.week[6], 0);
  assert.deepEqual(amit.today, []);
  assert.equal(amit.online, false);
  assert.equal(data.team.sales_per_hour, Math.round((1000 / data.waiters.reduce((sum, w) => sum + (w.hours ?? 0), 0)) * 100) / 100);
  assert.equal((await report(`staff/${waiterId}?range=custom&from=${day}&to=${day}`)).person.hours, 5.5);
  // The same hours, step by step: every hour of that day, and every day of a week.
  const sum = (rows) => Math.round(rows.reduce((total, r) => total + r.hours, 0) * 10) / 10;
  assert.equal(data.trend.length, 24);
  assert.ok(Math.abs(sum(data.trend) - data.team.hours) <= 0.2, `${sum(data.trend)} is not ${data.team.hours}`);
  assert.ok(data.trend.some((r) => r.people === 0 && r.hours === 0 && r.sales_per_hour === null));
  const week = await report('staff?range=7d');
  assert.equal(week.trend.length, 7);
  assert.ok(Math.abs(sum(week.trend) - week.team.hours) <= 0.4);
  assert.equal(week.trend[5].hours, data.team.hours);
});

test('orders called off, dishes taken off and money given back are told apart', async () => {
  const start = Number(manager.restaurant.settings?.day_start?.slice(0, 2) ?? 0);
  const lunch = at(-2, 13 - start); // one in the afternoon, two days ago
  const day = (await report('staff?range=today')).week_days[4];
  await order(lunch, 200, { status: 'cancelled', items: [['removed', 2]] });
  const bill = await order(lunch, 150, { items: [['delivered', 1], ['cancelled', 3]] });
  await app.pg.query("INSERT INTO payments (restaurant_id, order_id, kind, method, amount, status, created_by, created_at) VALUES ($1, $2, 'refund', 'cash', 40, 'successful', $3, $4)", [restaurantId, bill, waiterId, lunch]);
  const data = await report(`orders?range=custom&from=${day}&to=${day}`);
  assert.deepEqual(data.totals, { orders: 1, cancelled: 1 });
  assert.deepEqual(data.taken_off, { cancelled: { count: 1, amount: 400 }, voided: { count: 3, amount: 450 }, refunded: { count: 1, amount: 40 } });
  assert.equal(data.peak_hour.hour, 13);
  assert.equal(data.services.find((s) => s.from <= '13:00' && s.to > '13:00').orders, 1);
  assert.deepEqual(data.by_type.map((x) => [x.type, x.orders, x.paid, x.net_sales]), [['takeaway', 1, 1, 150]]);
});
