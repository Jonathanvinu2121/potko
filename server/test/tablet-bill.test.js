// The bill on the waiter's tablet: a manager approves right there with their own PIN, a request is
// taken back, a bill is left unpaid under a guest's name, and the bills paid today are looked up.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn, PIN } = require('./helpers');

let env;
let admin;
let manager;
let maya; // waiter who takes payment
let amit; // waiter set to "Close table only"
let sanjay; // chef
let dish;
let n = 0;

test.before(async () => {
  env = await startAll();
  admin = await signIn(env.base, 'A-101', 'admin');
  manager = await signIn(env.base, 'M-102', 'manager');
  maya = await signIn(env.base, 'W-104', 'waiter');
  amit = await signIn(env.base, 'W-105', 'waiter');
  sanjay = await signIn(env.base, 'C-103', 'chef');
  dish = (await manager.get('/menu')).data.items.find((m) => m.code === 'STR01');
});
test.after(async () => {
  for (const who of [admin, manager, maya, amit, sanjay]) who?.close?.();
  await env.stop();
});

// A party of this waiter with two dishes served, ready for the bill.
async function served(waiter = maya) {
  const table = (await manager.post('/tables', { label: `TB${++n}`, seats: 4, area_id: 1 })).data.table;
  await waiter.send('table.lock', { tableId: table.id });
  const order = await waiter.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, items: [{ menuItemId: dish.id, qty: 2 }] });
  await sanjay.send('chef.accept', { orderId: order.id });
  await sanjay.send('chef.start', { orderId: order.id });
  const ready = await sanjay.send('chef.allReady', { orderId: order.id });
  await waiter.send('waiter.deliver', { itemIds: ready.items.map((i) => i.id) });
  return { ...order, table };
}
const askDiscount = (who, order, value = 20) => who.send('approval.request', { type: 'discount', orderId: order.id, payload: { type: 'pct', value, reason: 'Regular customer' } });
const orderOf = async (who, id) => (await who.get('/sync')).data.orders.find((o) => o.id === id);
const lastAudit = async (action) => (await env.pg.query('SELECT * FROM audit_logs WHERE action = $1 ORDER BY id DESC LIMIT 1', [action])).rows[0];

test('the people who can approve by PIN: only who may decide and has a PIN, never the asker', async () => {
  const { people } = await maya.send('approval.deciders');
  assert.deepEqual(people.map((p) => p.role).sort(), ['admin', 'manager']);
  assert.ok(people.every((p) => p.online && p.id !== maya.user.id));
  // A waiter reads an admin as "Admin", here as everywhere.
  assert.equal(people.find((p) => p.role === 'admin').name, 'Admin');
  assert.equal(people.find((p) => p.role === 'manager').name, manager.user.name);
  assert.ok(!JSON.stringify(people).includes('hash'));
  assert.equal((await sanjay.try('approval.deciders')).error, 'forbidden');

  // Without a PIN nobody can approve at the tablet.
  await env.pg.query('UPDATE users SET pin_hash = NULL WHERE id = $1', [admin.user.id]);
  assert.deepEqual((await maya.send('approval.deciders')).people.map((p) => p.role), ['manager']);
});

test('a manager types their PIN at the waiter’s tablet: approved in the manager’s name', async () => {
  const order = await served();
  const request = await askDiscount(maya, order);
  const before = (await orderOf(maya, order.id)).total;
  const by = manager.user.id;
  assert.equal((await maya.try('approval.decide', { approvalId: request.id, approve: true, pin: '000000', by })).error, 'wrong_pin');

  // The discount is given exactly as it was asked for, whatever else is sent along.
  const done = await maya.send('approval.decide', { approvalId: request.id, approve: true, pin: PIN, by, override: { type: 'pct', value: 90 } });
  assert.equal(done.status, 'approved');
  assert.equal(done.decided_by, by);
  assert.equal(done.decided_by_name, manager.user.name);
  const now = await orderOf(maya, order.id);
  assert.equal(Number(now.discount_value), 20);
  assert.ok(now.total < before);
  assert.equal(now.pending_approvals.length, 0);

  const line = await lastAudit('discount.approved');
  assert.equal(line.user_id, by);
  assert.equal(line.new.on_device_of, maya.user.name);
  const wrong = await lastAudit('pin.failed');
  assert.deepEqual([wrong.user_id, wrong.entity_id], [maya.user.id, by]); // who tried, and on whose PIN
});

test('at the tablet nobody approves but a manager, and only what was asked there', async () => {
  const order = await served();
  const request = await askDiscount(maya, order);
  const go = (more) => maya.try('approval.decide', { approvalId: request.id, approve: true, pin: PIN, ...more });
  assert.equal((await go({})).error, 'forbidden'); // the waiter's own word is not enough …
  assert.equal((await go({ by: amit.user.id })).error, 'forbidden'); // … nor another waiter's
  assert.equal((await go({ by: 999999 })).error, 'no_manager');
  assert.equal((await go({ by: admin.user.id })).error, 'no_pin');
  assert.equal((await go({ by: manager.user.id, approve: false })).error, 'approve_only');
  // Somebody else's request is not decided from here.
  assert.equal((await amit.try('approval.decide', { approvalId: request.id, approve: true, pin: PIN, by: manager.user.id })).error, 'not_your_request');
  assert.equal((await orderOf(maya, order.id)).pending_approvals.length, 1);

  // Wrong tries on the tablet lock the tablet, not the manager's own screen.
  let last;
  for (let i = 0; i < 5; i += 1) last = await go({ by: manager.user.id, pin: '9999' });
  assert.equal(last.error, 'pin_locked');
  assert.equal((await go({ by: manager.user.id })).error, 'pin_locked');
  assert.equal((await manager.send('approval.decide', { approvalId: request.id, approve: true, pin: PIN })).status, 'approved');
  assert.equal((await go({ by: manager.user.id })).error, 'already_decided');
});

test('a request is taken back by the person who asked, and the bill can be paid', async () => {
  const order = await served();
  const request = await askDiscount(maya, order);
  assert.equal((await maya.try('payment.add', { orderId: order.id, method: 'upi' })).error, 'approval_pending');
  // The order says who asked and since when: the tablet shows it beside the bill.
  const [waiting] = (await orderOf(maya, order.id)).pending_approvals;
  assert.deepEqual([waiting.id, waiting.requested_by, waiting.requested_by_name], [request.id, maya.user.id, maya.user.name]);
  assert.ok(Math.abs(Date.now() - new Date(waiting.requested_at).getTime()) < 60000);
  assert.equal((await amit.try('approval.withdraw', { approvalId: request.id })).error, 'not_your_request');
  assert.equal((await manager.try('approval.withdraw', { approvalId: request.id })).error, 'not_your_request');

  const back = await maya.send('approval.withdraw', { approvalId: request.id });
  assert.equal(back.status, 'withdrawn');
  assert.equal((await orderOf(maya, order.id)).pending_approvals.length, 0);
  // It leaves the manager's list of waiting requests at once, and is not listed as an answer.
  const heard = manager.events.filter((e) => e.type === 'approval.decided' && e.payload.id === request.id).pop();
  assert.equal(heard.payload.status, 'withdrawn');
  assert.ok(!(await manager.get('/sync')).data.approvals.some((a) => a.id === request.id));
  assert.ok(!(await manager.get('/approvals?status=decided')).data.approvals.some((a) => a.id === request.id));
  assert.equal((await lastAudit('discount.withdrawn')).user_id, maya.user.id);

  assert.equal((await maya.try('approval.withdraw', { approvalId: request.id })).error, 'already_decided');
  assert.equal((await manager.try('approval.decide', { approvalId: request.id, approve: true, pin: PIN })).error, 'already_decided');
  assert.equal((await maya.send('payment.add', { orderId: order.id, method: 'upi' })).status, 'paid');
});

test('“Pay later” keeps who will pay, and leaves a name that is already there', async () => {
  const order = await served();
  const later = await maya.send('order.handover', { orderId: order.id, customerName: ' Ravi Kumar ', customerPhone: '98450 12345' });
  assert.deepEqual([later.customer_name, later.customer_phone], ['Ravi Kumar', '98450 12345']);
  const bill = await orderOf(manager, order.id);
  assert.equal(bill.customer_name, 'Ravi Kumar');
  assert.ok(bill.handed_over_at && bill.status !== 'paid');

  const plain = await served();
  assert.equal((await maya.send('order.handover', { orderId: plain.id, customerName: '', customerPhone: '  ' })).customer_name, null);
});

test('the bills paid today: a waiter’s own, the latest first, also after the table was closed', async () => {
  const first = await served();
  await maya.send('payment.add', { orderId: first.id, method: 'cash', received: 5000 });
  await maya.send('order.close', { orderId: first.id });
  const second = await served();
  await maya.send('payment.add', { orderId: second.id, method: 'upi' });
  const open = await served();

  const { data } = await maya.get('/orders/paid-today');
  assert.deepEqual(data.orders.slice(0, 2).map((o) => o.id), [second.id, first.id]);
  assert.ok(data.orders.every((o) => o.waiter_id === maya.user.id && o.id !== open.id));
  assert.equal(data.orders[0].payment_method, 'upi');
  assert.equal(data.orders[1].items.length, 1);
  // Yesterday's are not today's.
  await env.pg.query(`UPDATE orders SET paid_at = paid_at - interval '2 days' WHERE id = $1`, [first.id]);
  assert.ok(!(await maya.get('/orders/paid-today')).data.orders.some((o) => o.id === first.id));
  // Somebody who may not see bills gets none.
  assert.equal((await amit.get('/orders/paid-today')).status, 403);
});
