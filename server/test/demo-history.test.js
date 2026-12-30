// The public demo's made-up two months: its numbers add up like those of real bills, and the
// restaurant is ready for the next guest.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn } = require('./helpers');
const { prepareHistory, bringUpToDate } = require('../src/demo-history');

const DAY = 24 * 60 * 60000;
let app;
let manager;
test.before(async () => {
  app = await startAll();
  await prepareHistory(app.pg); // when the demo is built
});
test.after(() => app.stop());

test('whenever the demo starts, its two months end a while ago', async () => {
  // At once, after three days, just before and long after the week it was prepared for.
  for (const days of [0, 3, 6.9, 36.2]) {
    const now = new Date(Date.now() + days * DAY);
    await app.pg.transaction(async (tx) => {
      const one = async (text) => (await tx.query(text)).rows[0];
      await bringUpToDate(tx, now);
      const orders = await one('SELECT min(created_at) AS oldest, max(created_at) AS newest, max(number) AS last, count(DISTINCT number)::int AS n FROM orders');
      assert.ok(now - orders.newest < DAY, `day ${days}: the newest order is of ${orders.newest.toISOString()}`);
      assert.ok(now - orders.oldest > 60 * DAY, `day ${days}: the oldest order is of ${orders.oldest.toISOString()}`); // thirty days, and the thirty before
      assert.equal(orders.n, orders.last, 'no order number is missing');
      const latest = await one(`SELECT greatest((SELECT max(closed_at) FROM orders), (SELECT max(greatest(updated_at, delivered_at)) FROM order_items),
        (SELECT max(sent_at) FROM kots), (SELECT max(created_at) FROM payments), (SELECT max(greatest(last_seen_at, ended_at)) FROM sessions)) AS at`);
      assert.ok(latest.at < now, `day ${days}: something happens only at ${latest.at.toISOString()}`);
      const lost = await one(`SELECT (SELECT count(*) FROM order_items i LEFT JOIN orders o ON o.id = i.order_id LEFT JOIN kots k ON k.id = i.kot_id WHERE o.id IS NULL OR k.id IS NULL)
        + (SELECT count(*) FROM payments p LEFT JOIN orders o ON o.id = p.order_id WHERE o.id IS NULL)
        + (SELECT count(*) FROM kots k LEFT JOIN orders o ON o.id = k.order_id WHERE o.id IS NULL) AS n`);
      assert.equal(Number(lost.n), 0, 'every dish, ticket and payment has its order');
      const torn = await one(`SELECT (SELECT count(*) FROM orders o WHERE o.closed_at < o.created_at OR o.paid_at < o.created_at)
        + (SELECT count(*) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN kots k ON k.id = i.kot_id
            WHERE i.created_at <> o.created_at OR k.sent_at <> o.created_at OR i.updated_at < i.created_at OR i.started_at < i.created_at OR i.ready_at < i.started_at OR i.delivered_at < i.ready_at)
        + (SELECT count(*) FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.created_at < o.paid_at)
        + (SELECT count(*) FROM sessions WHERE last_seen_at < created_at OR ended_at < created_at) AS n`);
      assert.equal(Number(torn.n), 0, `day ${days}: all dates of an order moved together`);
      const next = await one('SELECT next_order_number AS "order", next_kot_number AS ticket, (SELECT max(number) FROM kots) AS last_ticket FROM restaurants');
      assert.deepEqual([next.order, next.ticket], [orders.last + 1, next.last_ticket + 1]);
      const busy = await one(`SELECT (count(*) FILTER (WHERE dow IN (0, 6)) / 2.0) / (count(*) FILTER (WHERE dow BETWEEN 1 AND 4) / 4.0) AS more
        FROM (SELECT extract(dow FROM created_at AT TIME ZONE 'Asia/Kolkata') AS dow FROM orders) d`);
      assert.ok(Number(busy.more) > 1.3, `day ${days}: a weekend day has ${Number(busy.more).toFixed(2)} times the orders of a weekday`);
      await tx.rollback();
    });
  }
});

test('a database that was not prepared gets its two months at the start', async () => {
  await app.pg.transaction(async (tx) => {
    await tx.query('TRUNCATE orders, sessions CASCADE');
    assert.ok((await bringUpToDate(tx)).orders > 1000);
    await tx.rollback();
  });
});

test('and then it starts', async () => {
  await bringUpToDate(app.pg);
  manager = await signIn(app.base, 'M-102', 'manager', { live: false });
});
const report = async (path) => (await manager.get(`/reports/${path}`)).data;

test('the bills of the demo add up to the money taken', async () => {
  const { totals, previous, trend, by_method: methods } = await report('sales?range=30d');
  assert.ok(totals.orders > 400, String(totals.orders));
  assert.ok(previous.orders > 300);
  assert.ok(trend.length === 30 && trend.slice(0, 29).every((d) => d.orders > 0));
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
  near(totals.billed - totals.refunds, totals.collected);
  near(totals.gross - totals.discounts, totals.taxable);
  near(totals.taxable + totals.tax + totals.round_off, totals.billed);
  near(methods.reduce((sum, m) => sum + m.amount - m.refunds, 0), totals.collected);
});

test('some dishes sell, some hardly, and two never', async () => {
  const menu = await report('menu?range=30d');
  assert.equal(menu.never_ordered.length, 2);
  assert.ok(menu.top_by_qty[0].qty > menu.least_ordered[0].qty * 5);
});

test('every table is free and the next order simply gets the next number', async () => {
  const busy = (await app.pg.query("SELECT count(*)::int AS n FROM tables WHERE status <> 'free'")).rows[0].n;
  assert.equal(busy, 0);
  const waiter = await signIn(app.base, 'W-104', 'waiter');
  try {
    const last = (await app.pg.query('SELECT max(number) AS n FROM orders')).rows[0].n;
    const dish = (await app.pg.query("SELECT id FROM menu_items WHERE code = 'BRD02'")).rows[0].id;
    const order = await waiter.send('order.create', { clientId: 'after-the-history', type: 'takeaway', customerName: 'Asha', items: [{ menuItemId: dish, qty: 2 }] });
    assert.equal(order.number, last + 1);
  } finally {
    waiter.close();
  }
});
