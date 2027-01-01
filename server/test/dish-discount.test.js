// A discount on one dish: within a person's limit at once, above it with a manager, and never lost.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn, PIN } = require('./helpers');

let env, manager, maya, sanjay, dish;
let n = 0;

test.before(async () => {
  env = await startAll();
  manager = await signIn(env.base, 'M-102', 'manager');
  maya = await signIn(env.base, 'W-104', 'waiter');
  sanjay = await signIn(env.base, 'C-103', 'chef');
  dish = (await manager.get('/menu')).data.items.find((m) => m.code === 'STR01');
});
test.after(async () => {
  for (const who of [manager, maya, sanjay]) who?.close?.();
  await env.stop();
});

// Two lines of the same dish (2 and 1), served.
async function served() {
  const table = (await manager.post('/tables', { label: `DD${++n}`, seats: 4, area_id: 1 })).data.table;
  await maya.send('table.lock', { tableId: table.id });
  const order = await maya.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, items: [{ menuItemId: dish.id, qty: 2 }, { menuItemId: dish.id, qty: 1, note: 'less spicy' }] });
  await sanjay.send('chef.accept', { orderId: order.id });
  await sanjay.send('chef.start', { orderId: order.id });
  const ready = await sanjay.send('chef.allReady', { orderId: order.id });
  await maya.send('waiter.deliver', { itemIds: ready.items.map((i) => i.id) });
  return (await maya.get('/sync')).data.orders.find((o) => o.id === order.id);
}

test('within the limit it applies at once; above it, and stacked above it, a manager decides', async () => {
  const order = await served();
  const [two, one] = order.items;
  assert.equal((await maya.try('discount.apply', { orderId: order.id, itemId: two.id, type: 'pct', value: 50, reason: 'Complaint' })).error, 'above_limit');
  const small = await maya.send('discount.apply', { orderId: order.id, itemId: one.id, type: 'pct', value: 3, reason: 'Complaint' });
  assert.equal(small.discount_amount, Math.round(one.unit_price * 3) / 100);
  assert.ok(small.total <= order.total);
  // 3% of the whole bill on top of the dish's is more than the 3% this waiter may give in all.
  assert.equal((await maya.try('discount.apply', { orderId: order.id, type: 'pct', value: 3, reason: 'Complaint' })).error, 'above_limit');
  assert.equal((await maya.try('discount.apply', { orderId: order.id, itemId: one.id, type: 'amount', value: one.unit_price + 1, reason: 'x' })).error, 'bad_discount');

  const asked = await maya.send('approval.request', { type: 'discount', orderId: order.id, itemId: two.id, payload: { type: 'amount', value: 40, reason: 'Complaint' } });
  assert.equal(asked.payload.item, two.name_snapshot);
  assert.equal(asked.payload.amount, 40);
  await manager.send('approval.decide', { approvalId: asked.id, approve: true, pin: PIN.manager ?? PIN });
  const now = (await manager.get('/sync')).data.orders.find((o) => o.id === order.id);
  assert.equal(Number(now.items.find((i) => i.id === two.id).discount_value), 40);
  assert.equal(now.discount_amount, Math.round((40 + small.discount_amount) * 100) / 100);

  const cleared = await manager.send('discount.apply', { orderId: order.id, type: 'pct', value: 0, all: true });
  assert.equal(cleared.discount_amount, 0);
  assert.equal(cleared.total, order.total);
});

test('rupees off a dish shrink with what is cancelled of it, and stay through a merge', async () => {
  const order = await served();
  const two = order.items[0];
  await manager.send('discount.apply', { orderId: order.id, itemId: two.id, type: 'amount', value: 40, reason: 'Complaint' });
  const ask = await maya.send('approval.request', { type: 'cancel', orderId: order.id, itemId: two.id, payload: { reason: 'One too many', qty: 1 } });
  await manager.send('approval.decide', { approvalId: ask.id, approve: true, pin: PIN.manager ?? PIN });
  let now = (await manager.get('/sync')).data.orders.find((o) => o.id === order.id);
  assert.equal(now.discount_amount, 20);
  assert.equal(now.total, ask.payload.total_after);

  const other = await served();
  await manager.send('discount.apply', { orderId: other.id, itemId: other.items[0].id, type: 'amount', value: 10, reason: 'Complaint' });
  await manager.send('table.merge', { tableIds: [order.table_id, other.table_id] });
  const after = (await manager.get('/sync')).data.orders.filter((o) => [order.id, other.id].includes(o.id));
  assert.equal(after.reduce((sum, o) => sum + o.discount_amount, 0), 30);
});
