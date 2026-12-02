// The hierarchy: nobody reads the name, profile, numbers or presence of someone above them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn, live, PIN } = require('./helpers');

let env;
let admin;
let manager;
let maya; // waiter
let amit; // waiter
let neha; // cashier
let sanjay; // chef at every kitchen
let menu;
let tables;
const item = (code) => menu.find((m) => m.code === code);
const refreshTables = async () => { tables = (await manager.get('/sync')).data.tables; };

// Sends an order from a waiter and walks it through the kitchen to "everything served".
async function servedOrder(waiter, label, lines, guests = 2) {
  await waiter.send('table.lock', { tableId: tables.find((t) => t.label === label).id });
  let order = await waiter.send('order.create', { type: 'dine_in', tableId: tables.find((t) => t.label === label).id, guests, items: lines });
  await sanjay.send('chef.accept', { orderId: order.id });
  await sanjay.send('chef.start', { orderId: order.id });
  order = await sanjay.send('chef.allReady', { orderId: order.id });
  const served = await waiter.send('waiter.deliver', { itemIds: order.items.map((i) => i.id) });
  return served.orders[0];
}

test.before(async () => {
  env = await startAll();
  admin = await signIn(env.base, 'A-101', 'admin');
  manager = await signIn(env.base, 'M-102', 'manager');
  maya = await signIn(env.base, 'W-104', 'waiter');
  amit = await signIn(env.base, 'W-105', 'waiter');
  neha = await signIn(env.base, 'K-106', 'cashier');
  sanjay = await signIn(env.base, 'C-103', 'chef');
  menu = (await maya.get('/menu')).data.items;
  await refreshTables();
});

test.after(async () => {
  for (const who of [admin, manager, maya, amit, neha, sanjay]) who?.close?.();
  await env.stop();
});

test('an admin is only “Admin” to everyone below: no name, profile, numbers or presence', async () => {
  const name = admin.user.name;
  const free = async () => { await refreshTables(); return tables.find((t) => t.status === 'free' && t.area_name === 'Main Hall' && !t.joined_to_id && t.label !== 'T1'); };

  // The admin takes part in an evening: asks nothing of anyone, but decides a request, takes a
  // payment, adds a dish and changes a waiter.
  const spot = await free();
  const order = await servedOrder(maya, spot.label, [{ menuItemId: item('STR01').id, qty: 2 }]);
  const request = await maya.send('approval.request', { type: 'discount', orderId: order.id, payload: { type: 'pct', value: 50, reason: 'Opening night' } });
  assert.equal((await admin.send('approval.decide', { approvalId: request.id, approve: true, pin: PIN })).status, 'approved');
  await admin.send('order.addItems', { orderId: order.id, items: [{ menuItemId: item('BRD02').id, qty: 1 }] });
  await sanjay.send('chef.accept', { orderId: order.id });
  await sanjay.send('chef.start', { orderId: order.id });
  const cooked = await sanjay.send('chef.allReady', { orderId: order.id });
  await maya.send('waiter.deliver', { itemIds: live(cooked).filter((i) => i.status === 'ready').map((i) => i.id) });
  const bill = (await admin.get(`/orders/${order.id}`)).data.order;
  await admin.send('payment.add', { orderId: order.id, method: 'cash', amount: 10 });
  assert.equal((await admin.patch(`/users/${amit.user.id}`, { phone: '+91 90000 00001' })).status, 200);
  assert.ok(bill.total > 10);

  // What an order, a request, a ticket and the trail say about it.
  const seenBy = async (who, path) => JSON.stringify((await who.get(path)).data);
  const own = (await admin.get(`/orders/${order.id}`)).data;
  assert.equal(own.order.payments.at(-1).by_name, name); // the admin reads their own name
  assert.ok(own.audit.some((a) => a.user_name === name));
  for (const who of [manager, neha]) {
    const data = (await who.get(`/orders/${order.id}`)).data;
    assert.equal(data.order.payments.at(-1).by_name, 'Admin');
    assert.ok(data.audit.some((a) => a.user_name === 'Admin'));
    assert.ok(data.approvals.some((a) => a.decided_by_name === 'Admin'));
    assert.ok(data.kots.some((k) => k.sent_by_name === 'Admin'));
    for (const path of [`/orders/${order.id}`, '/orders?from=2020-01-01&to=2099-01-01', '/approvals', `/approvals/${request.id}`, '/sync', '/tables']) {
      assert.ok(!(await seenBy(who, path)).includes(name), `${who.user.role} reads the admin's name at ${path}`);
    }
  }
  for (const who of [maya, sanjay]) for (const path of ['/sync', '/tables']) assert.ok(!(await seenBy(who, path)).includes(name), `${who.user.role} at ${path}`);

  // Staff: not in the list, no profile, no orders, nothing that can be done to the account.
  const id = admin.user.id;
  assert.ok(!(await seenBy(manager, '/users')).includes(name));
  assert.equal((await manager.get(`/users/${id}`)).status, 404);
  assert.equal((await manager.get(`/users/${id}/orders`)).status, 404);
  assert.ok([403, 404].includes((await manager.patch(`/users/${id}`, { name: 'Someone' })).status));
  assert.ok([403, 404].includes((await manager.post(`/users/${id}/logout`, {})).status));
  assert.ok([403, 404].includes((await manager.post(`/users/${id}/otp`, {})).status));
  assert.ok([403, 404].includes((await manager.del(`/users/${id}`)).status));
  const trail = (await manager.get(`/users/${amit.user.id}`)).data.activity;
  assert.ok(trail.some((a) => a.by_role === 'admin' && a.by_name === 'Admin'));
  assert.ok(!JSON.stringify(trail).includes(name));

  // Reports: the admin's takings and hours are the admin's own business.
  const range = '?range=today';
  assert.ok((await admin.get(`/reports/staff${range}`)).data.counter.some((r) => r.id === id));
  assert.ok(!(await seenBy(manager, `/reports/staff${range}`)).includes(name));
  assert.equal((await manager.get(`/reports/staff/${id}${range}`)).status, 404);
  assert.equal((await manager.get(`/reports/staff/${maya.user.id}${range}`)).status, 200);

  // Live: nothing that reached a screen below carries the name, and nobody below hears that the
  // admin came or went.
  for (const who of [manager, neha, maya, amit, sanjay]) {
    assert.ok(!JSON.stringify(who.events).includes(name), `${who.user.role} heard the admin's name`);
  }
  const before = manager.events.length;
  const again = await signIn(env.base, 'A-101', 'admin');
  again.close();
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.ok(!manager.events.slice(before).some((e) => e.type === 'staff.presence' && e.payload.userId === id));
  const coming = await signIn(env.base, 'K-106', 'cashier');
  coming.close();
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.ok(manager.events.slice(before).some((e) => e.type === 'staff.presence' && e.payload.userId === neha.user.id));

  // What somebody gets back from their own action carries no admin's name either.
  const settled = await neha.send('payment.add', { orderId: order.id, method: 'cash' });
  assert.equal(settled.payments[0].by_name, 'Admin');
  assert.equal(settled.payments.at(-1).by_name, neha.user.name);
  const closed = await maya.send('order.close', { orderId: order.id });
  for (const reply of [settled, closed]) assert.ok(!JSON.stringify(reply).includes(name));
});
