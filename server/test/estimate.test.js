// What the bill would come to before the dishes are sent: the waiter's tablet shows it beside the
// menu, and it must be what the bill then really says.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn } = require('./helpers');

let app;
let admin;
let waiter;
let other;
let items;
let table;
test.before(async () => {
  app = await startAll();
  admin = await signIn(app.base, 'A-101', 'admin');
  waiter = await signIn(app.base, 'W-104', 'waiter');
  other = await signIn(app.base, 'W-105', 'waiter');
  const menu = (await waiter.get('/menu')).data.items.filter((i) => i.available && !i.open_price && !(i.modifier_groups ?? []).some((g) => g.required || g.min > 0));
  const sized = menu.find((i) => i.sizes.length > 1);
  items = [
    { menuItemId: menu.find((i) => !i.sizes.length).id, qty: 3 },
    { menuItemId: sized.id, qty: 1, size: sized.sizes[0].label },
  ];
  table = (await waiter.get('/tables')).data.tables.find((x) => x.status === 'free' && x.active && !x.parent_table_id);
});
test.after(async () => {
  for (const who of [admin, waiter, other]) who?.close();
  await app.stop();
});

const SUMS = ['subtotal', 'service_charge', 'taxable', 'tax_total', 'round_off', 'total'];
const same = (bill, order) => assert.deepEqual(SUMS.map((k) => Number(bill[k])), SUMS.map((k) => Number(order[k])));

test('an estimate comes to what the bill then says, for a table and to take away', async () => {
  assert.equal((await admin.patch('/restaurant', { service_charge_pct: 10 })).status, 200);
  await waiter.send('table.lock', { tableId: table.id });
  const seated = await waiter.send('order.estimate', { type: 'dine_in', items });
  const order = await waiter.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, items });
  same(seated.bill, order);
  assert.ok(Number(order.service_charge) > 0); // guests at a table pay for the service …
  const away = await waiter.send('order.estimate', { type: 'takeaway', items });
  same(away.bill, await waiter.send('order.create', { type: 'takeaway', customerName: 'Asha', items }));
  assert.equal(Number(away.bill.service_charge), 0); // … somebody who takes it away does not

  // On top of what the table already ordered.
  const more = await waiter.send('order.estimate', { orderId: order.id, items });
  same(more.bill, await waiter.send('order.addItems', { orderId: order.id, items }));
  await admin.patch('/restaurant', { service_charge_pct: 0 });
});

test('an estimate changes nothing, and is for the order’s own waiter', async () => {
  const order = await waiter.send('order.create', { type: 'takeaway', customerName: 'Ravi', items });
  await waiter.send('order.estimate', { orderId: order.id, items });
  const now = (await waiter.get('/sync')).data.orders.find((o) => o.id === order.id);
  assert.equal(now.items.length, items.length);
  assert.equal(Number(now.total), Number(order.total));
  assert.equal((await other.try('order.estimate', { orderId: order.id, items })).error, 'not_your_order');
  assert.equal((await waiter.try('order.estimate', { orderId: 999999, items })).error, 'no_order');
  assert.equal((await waiter.try('order.estimate', { type: 'takeaway', items: [] })).error, 'no_items');
});

test('a note for the kitchen is on every dish sent with it, and on no other', async () => {
  const note = 'Everything at once, please';
  const order = await waiter.send('order.create', { type: 'takeaway', customerName: 'Meera', items, kitchenNote: `  ${note} ` });
  assert.ok(order.items.length > 0 && order.items.every((i) => i.kot_note === note));
  const more = await waiter.send('order.addItems', { orderId: order.id, items });
  assert.deepEqual(more.items.map((i) => i.kot_note), [...order.items.map(() => note), ...items.map(() => null)]);
});

test('somebody who sees no bills gets no amounts', async () => {
  assert.equal((await admin.patch(`/users/${other.user.id}`, { can_collect_payment: false })).status, 200);
  const hidden = await signIn(app.base, 'W-105', 'waiter');
  assert.deepEqual(await hidden.send('order.estimate', { type: 'takeaway', items }), { bill: null });
  hidden.close();
});
