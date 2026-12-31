// A restaurant's own database as version 2.0.3 left it, in the middle of a day, is brought up to date by the
// server at its start: nothing is lost, everything 2.0.3 had begun can be finished.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn, PIN } = require('./helpers');

const VERSION_2_0_3 = '007'; // its last migration

let env;
let manager;
let maya;
let sanjay;
let tableCount;

// Two open orders (one in the kitchen, one served and waiting for a discount) and a bill paid earlier.
async function aDayOf203(pg) {
  const one = async (text, args) => (await pg.query(text, args)).rows[0];
  const { id: r } = await one('SELECT id FROM restaurants');
  const { id: waiter } = await one("SELECT id FROM users WHERE name = 'Maya'");
  const { id: kitchen } = await one('SELECT id FROM kitchen_terminals ORDER BY id LIMIT 1');
  const dish = await one("SELECT id, name, veg, price FROM menu_items WHERE code = 'STR01'");
  let n = 0;
  const order = async (label, state, items, more = {}) => {
    n += 1;
    const table = await one('SELECT id FROM tables WHERE label = $1', [label]);
    const sum = dish.price * 2;
    const { id } = await one(
      `INSERT INTO orders (restaurant_id, number, type, table_id, guests, status, waiter_id, subtotal, taxable, tax_total, tax_lines, round_off, total, paid_total, paid_at, closed_at)
       VALUES ($1, $2, 'dine_in', $3, 2, $4, $5, $6, $6, $7, $8, 0, $9, $10, $11, $11) RETURNING id`,
      [r, 900 + n, table.id, state, waiter, sum, sum * 0.05, JSON.stringify([{ label: 'CGST 2.5%', amount: sum * 0.025 }, { label: 'SGST 2.5%', amount: sum * 0.025 }]), sum * 1.05, more.paid ? sum * 1.05 : 0, more.paid ?? null]
    );
    const kot = await one('INSERT INTO kots (restaurant_id, order_id, terminal_id, number, table_label, sent_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [r, id, kitchen, 900 + n, label, waiter]);
    await pg.query(
      `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, veg, qty, unit_price, status, tax_rate, terminal_id, kot_id, terminal_ids, note)
       VALUES ($1, $2, $3, $4, 2, $5, $6, 5, $7, $8, ARRAY[$7::int], 'less spicy')`,
      [id, dish.id, dish.name, dish.veg, dish.price, items, kitchen, kot.id]
    );
    if (!more.paid) await pg.query("UPDATE tables SET status = 'occupied' WHERE id = $1", [table.id]);
    return id;
  };
  await order('T1', 'preparing', 'preparing');
  const served = await order('T2', 'delivered', 'delivered');
  await order('T4', 'closed', 'delivered', { paid: new Date(Date.now() - 86400000).toISOString() });
  await pg.query("INSERT INTO approvals (restaurant_id, order_id, type, requested_by, payload) VALUES ($1, $2, 'discount', $3, $4)", [r, served, waiter, JSON.stringify({ type: 'pct', value: 10, reason: 'Birthday' })]);
  tableCount = (await one('SELECT count(*)::int AS n FROM tables')).n;
}

test.before(async () => {
  env = await startAll({ upTo: VERSION_2_0_3, fill: aDayOf203 });
  manager = await signIn(env.base, 'M-102', 'manager');
  maya = await signIn(env.base, 'W-104', 'waiter');
  sanjay = await signIn(env.base, 'C-103', 'chef');
});
test.after(async () => {
  for (const who of [manager, maya, sanjay]) who?.close?.();
  await env.stop();
});

const open = async (label) => (await manager.get('/sync')).data.orders.find((o) => o.table_label === label);

test('every newer migration is applied once, in order, and noted', async () => {
  const names = (await env.pg.query('SELECT name FROM schema_migrations ORDER BY applied_at, name')).rows.map((r) => r.name);
  const files = require('node:fs').readdirSync(require('node:path').join(__dirname, '../sql/migrations')).sort();
  assert.deepEqual(names, files);
  assert.ok(files.some((f) => f.slice(0, 3) > VERSION_2_0_3));
});

test('the day of 2.0.3 is all there: orders, amounts, the request, the tables, the kitchens', async () => {
  const cooking = await open('T1');
  assert.deepEqual([cooking.number, cooking.guests, cooking.subtotal, cooking.total, cooking.items[0].qty, cooking.items[0].status, cooking.items[0].note], [901, 2, 280, 294, 2, 'preparing', 'less spicy']);
  const { data } = await manager.get('/sync');
  assert.equal(data.tables.length, tableCount);
  assert.deepEqual(data.approvals.map((a) => [a.type, a.status, a.payload.value]), [['discount', 'pending', 10]]);
  assert.ok(data.terminals.length > 0 && data.terminals.every((k) => k.active && !k.short_name && !k.location));
  const old = (await env.pg.query('SELECT id FROM orders WHERE number = 903')).rows[0];
  assert.deepEqual([(await manager.get(`/orders/${old.id}`)).data.order.total, (await manager.get('/reports/overview?range=7d')).data.kpis.net_sales], [294, 280]);
});

test('its people sign in as before; it has a code now, and is open: nothing of it can be cleared as practice', async () => {
  const admin = await signIn(env.base, 'A-101', 'admin', { live: false }); // no code sent, as an app of 2.0.3 does
  assert.match(admin.restaurant.code, /^[1-9]\d{5}$/);
  assert.deepEqual([admin.restaurant.practice, admin.restaurant.setting_up], [false, false]);
  assert.equal((await admin.post('/setup/open', {})).data.error, 'already_open');
  assert.equal((await env.pg.query('SELECT count(*)::int AS n FROM orders')).rows[0].n, 3);
});

test('what 2.0.3 had begun is finished: cooked, served, approved, paid', async () => {
  const cooking = await open('T1');
  const ready = await sanjay.send('chef.allReady', { orderId: cooking.id });
  assert.equal(ready.status, 'ready');
  await maya.send('waiter.deliver', { itemIds: ready.items.map((i) => i.id) });
  await maya.send('payment.add', { orderId: cooking.id, method: 'cash', close: true });
  assert.equal(await open('T1').then((o) => (o ? o.status : 'gone')).then((s) => ['closed', 'gone'].includes(s)), true);

  const { approvals } = (await manager.get('/sync')).data;
  await manager.send('approval.decide', { approvalId: approvals[0].id, approve: true, pin: PIN });
  assert.deepEqual([(await open('T2')).discount_amount, (await open('T2')).total], [28, 265]); // 280 less 10%, and 5% tax: 264.60
});

test('and what is new works on it: a request taken back, a note for the kitchen, a kitchen’s details', async () => {
  const { id: orderId } = await open('T2');
  const asked = await maya.send('approval.request', { type: 'discount', orderId, payload: { type: 'pct', value: 50, reason: 'Late' } });
  await maya.send('approval.withdraw', { approvalId: (asked.approval ?? asked).id });
  assert.equal((await manager.get('/sync')).data.approvals.length, 0);

  const dish = (await maya.get('/menu')).data.items.find((i) => i.code === 'STR01');
  const free = (await maya.get('/sync')).data.tables.find((t) => t.label === 'T5');
  await maya.send('table.lock', { tableId: free.id });
  await maya.send('order.create', { type: 'dine_in', tableId: free.id, guests: 2, kitchenNote: 'Everything at once', items: [{ menuItemId: dish.id, qty: 1 }] });
  assert.equal((await env.pg.query('SELECT note FROM kots ORDER BY id DESC LIMIT 1')).rows[0].note, 'Everything at once');

  const kitchen = (await manager.get('/sync')).data.terminals[0];
  const saved = await manager.patch(`/terminals/${kitchen.id}`, { short_name: 'MN', target_minutes: 12, late_minutes: 20 });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
});
