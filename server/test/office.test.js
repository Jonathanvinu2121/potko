// What the office does at a desktop: taking an order for a waiter, printing a bill before it is paid,
// and setting up a dining area in one go.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn } = require('./helpers');

let app;
let manager;
let waiter;
let chef;
let areaId;
test.before(async () => {
  app = await startAll();
  manager = await signIn(app.base, 'M-102', 'manager');
  waiter = await signIn(app.base, 'W-104', 'waiter');
  areaId = (await manager.get('/areas')).data.areas[0].id;
});
test.after(async () => {
  for (const who of [manager, waiter, chef]) who?.close();
  await app.stop();
});

const tablesOf = async (id = areaId) => (await manager.get('/tables')).data.tables.filter((x) => x.area_id === id && !x.parent_table_id);
const freeTable = async () => (await tablesOf()).find((x) => x.active && x.status === 'free');
const dish = async () => {
  const { data } = await manager.get('/menu');
  const items = data.items ?? data.categories.flatMap((c) => c.items);
  return items.find((i) => i.available && !(i.sizes?.length > 0) && !i.open_price && !(i.addon_groups?.length > 0));
};
const row = (x, more = {}) => ({ id: x.id, label: x.label, seats: x.seats, area_id: x.area_id, kind: x.kind, shape: x.shape, size: x.size, active: x.active, x: x.pos_x, y: x.pos_y, ...more });

test('a manager takes an order at a table and hands it to a waiter', async () => {
  const table = await freeTable();
  const item = await dish();
  await manager.send('table.lock', { tableId: table.id });
  const order = await manager.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, waiterId: waiter.user.id, items: [{ menuItemId: item.id, qty: 1, customisations: [], addons: [] }] });
  assert.equal(order.waiter_id, waiter.user.id);
  // It is the waiter's from now on: they may add to it.
  await waiter.send('order.addItems', { orderId: order.id, items: [{ menuItemId: item.id, qty: 1, customisations: [], addons: [] }] });
});

test('an order cannot be handed to somebody who is not a waiter', async () => {
  const item = await dish();
  const cook = (await manager.get('/users')).data.users.find((u) => u.role === 'chef');
  const r = await manager.try('order.create', { type: 'takeaway', customerName: 'Asha', waiterId: cook.id, items: [{ menuItemId: item.id, qty: 1, customisations: [], addons: [] }] });
  assert.equal(r.ok, false);
});

test('a chef cannot take an order', async () => {
  chef = await signIn(app.base, 'C-103', 'chef');
  const item = await dish();
  assert.equal((await chef.try('order.create', { type: 'takeaway', customerName: 'Asha', items: [{ menuItemId: item.id, qty: 1, customisations: [], addons: [] }] })).ok, false);
});

test('a bill is printed before it is paid by somebody who collects payments, not by a chef', async () => {
  const item = await dish();
  const order = await manager.send('order.create', { type: 'takeaway', customerName: 'Asha', items: [{ menuItemId: item.id, qty: 1, customisations: [], addons: [] }] });
  assert.equal((await manager.post(`/orders/${order.id}/receipt`, { kind: 'print' })).status, 200);
  assert.notEqual((await chef.post(`/orders/${order.id}/receipt`, { kind: 'print' })).status, 200);
  const detail = await manager.get(`/orders/${order.id}`);
  assert.ok('usual' in detail.data);
});

test('the set-up of an area adds, changes, moves and removes tables together', async () => {
  const before = (await tablesOf()).filter((x) => x.status === 'free');
  const [a, b, c] = before;
  const r = await manager.put(`/areas/${areaId}/setup`, {
    tables: [row(a, { label: b.label, seats: 7 }), row(b, { label: a.label, x: 0.5, y: 0.5 }), { id: null, label: 'NEW1', seats: 3, area_id: areaId, kind: 'vip', shape: 'round', x: 0.9, y: 0.9 }],
    removed: [c.id],
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const after = await tablesOf();
  const get = (id) => after.find((x) => x.id === id);
  assert.equal(get(a.id).label, b.label); // the two swapped names
  assert.equal(get(b.id).label, a.label);
  assert.equal(get(a.id).seats, 7);
  assert.equal(get(b.id).pos_x, 0.5);
  assert.equal(get(c.id), undefined);
  const added = after.find((x) => x.label === 'NEW1');
  assert.deepEqual([added.seats, added.kind, added.shape, added.pos_x], [3, 'vip', 'round', 0.9]);
});

test('when one change is refused, none of the set-up is saved', async () => {
  const all = await tablesOf();
  const busy = all.find((x) => x.status !== 'free');
  const free = all.find((x) => x.status === 'free');
  const refused = await manager.put(`/areas/${areaId}/setup`, { tables: [row(free, { seats: 9 })], removed: [busy.id] });
  assert.equal(refused.data.error, 'table_busy');
  assert.equal((await manager.put(`/areas/${areaId}/setup`, { tables: [row(free, { seats: 9 }), row(busy, { active: false })] })).data.error, 'table_busy');
  assert.equal((await manager.put(`/areas/${areaId}/setup`, { tables: [row(free, { seats: 9, label: busy.label })] })).data.error, 'name_taken');
  assert.equal((await tablesOf()).find((x) => x.id === free.id).seats, free.seats);
});

test('only somebody who may set up tables can, and only their own', async () => {
  const table = await freeTable();
  assert.equal((await waiter.put(`/areas/${areaId}/setup`, { tables: [row(table, { seats: 2 })] })).status, 403);
  assert.equal((await manager.put(`/areas/${areaId}/setup`, { tables: [row({ ...table, id: 999999 })] })).data.error, 'setup_changed');
});

test('a kitchen keeps its own times and details', async () => {
  const kitchen = (await manager.get('/terminals')).data.terminals[0];
  const { status, data } = await manager.patch(`/terminals/${kitchen.id}`, { icon: 'chef-hat', short_name: 'MAIN', location: 'Behind the hall', target_minutes: 12, late_minutes: 18 });
  assert.equal(status, 200);
  const now = data.terminals.find((k) => k.id === kitchen.id);
  assert.deepEqual([now.icon, now.short_name, now.location, now.target_minutes, now.late_minutes], ['chef-hat', 'MAIN', 'Behind the hall', 12, 18]);
  assert.equal(now.name, kitchen.name);
  assert.equal((await manager.patch(`/terminals/${kitchen.id}`, { late_minutes: 10 })).status, 400); // late before its target
  assert.equal((await manager.patch(`/terminals/${kitchen.id}`, { icon: 'rocket' })).status, 400);
  assert.equal((await manager.patch(`/terminals/${kitchen.id}`, { target_minutes: 0 })).status, 400);
  assert.equal((await waiter.patch(`/terminals/${kitchen.id}`, { location: 'Mine' })).status, 403);
  // Emptied again: the restaurant's own times count.
  const back = (await manager.patch(`/terminals/${kitchen.id}`, { target_minutes: null, late_minutes: null, short_name: '' })).data.terminals.find((k) => k.id === kitchen.id);
  assert.deepEqual([back.target_minutes, back.late_minutes, back.short_name], [null, null, null]);
});

test('how long each kitchen took today is for the office only', async () => {
  const { status, data } = await manager.get('/terminals/today');
  assert.equal(status, 200);
  assert.ok(Array.isArray(data.kitchens));
  assert.equal((await waiter.get('/terminals/today')).status, 403);
});

test('the kitchen TV gets the average ticket time of its own kitchens', async () => {
  const kitchens = (await manager.get('/terminals')).data.terminals.map((k) => k.id);
  const { status, data } = await manager.get(`/terminals/pace?ids=${kitchens.join(',')}`);
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(data).sort(), ['before', 'minutes', 'tickets']);
  assert.ok(data.minutes === null || data.minutes >= 0);
  // Asked for no kitchen, or by someone who works at none: nothing to add up.
  for (const who of [manager, waiter]) assert.deepEqual((await who.get('/terminals/pace')).data, { minutes: null, tickets: 0, before: null });
  assert.equal((await waiter.get(`/terminals/pace?ids=${kitchens[0]}`)).data.minutes, null);
});

test('the office still hears of an order that was closed a moment ago, not of an older one', async () => {
  const closed = (await app.pg.query("SELECT id, status, closed_at FROM orders WHERE waiter_id IS NOT NULL AND status NOT IN ('merged', 'cancelled') ORDER BY id LIMIT 1")).rows[0];
  const held = async (who) => (await who.get('/sync')).data.orders.some((o) => o.id === closed.id);
  const close = (minutes) => app.pg.query("UPDATE orders SET status = 'closed', closed_at = now() - make_interval(mins => $2) WHERE id = $1", [closed.id, minutes]);
  await close(3);
  assert.deepEqual([await held(manager), await held(waiter)], [true, false]);
  await close(40);
  assert.equal(await held(manager), false);
  await app.pg.query('UPDATE orders SET status = $2, closed_at = $3 WHERE id = $1', [closed.id, closed.status, closed.closed_at]);
});

const menuNow = async () => {
  const { categories, items } = (await manager.get('/menu')).data;
  return categories.map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) }));
};

test('a category is saved with its dishes in order, and a dish of another one moves here', async () => {
  const [first, second] = (await menuNow()).filter((c) => c.items.length >= 2);
  const own = first.items.map((i) => i.id).reverse();
  const guest = second.items[0].id;
  assert.equal((await manager.patch(`/menu/categories/${first.id}`, { items: [guest, ...own] })).status, 200);
  const after = await menuNow();
  assert.deepEqual(after.find((c) => c.id === first.id).items.map((i) => i.id), [guest, ...own]);
  assert.ok(!after.find((c) => c.id === second.id).items.some((i) => i.id === guest));
  // Leaving one of its own dishes out would lose it: refused, and nothing changes.
  assert.equal((await manager.patch(`/menu/categories/${first.id}`, { items: own })).status, 409);
  assert.equal((await menuNow()).find((c) => c.id === first.id).items.length, own.length + 1);
  assert.equal((await waiter.patch(`/menu/categories/${first.id}`, { items: [guest, ...own] })).status, 403);
});

test('choosing a kitchen for a category sends every dish of it there', async () => {
  const category = (await menuNow()).find((c) => c.items.length >= 2);
  const kitchens = (await manager.get('/terminals')).data.terminals;
  const kitchen = kitchens.find((k) => !k.is_default && k.active) ?? kitchens[0];
  assert.equal((await manager.patch(`/menu/categories/${category.id}`, { terminal_ids: [kitchen.id] })).status, 200);
  const rows = (await app.pg.query('SELECT terminal_ids FROM menu_items WHERE category_id = $1 AND deleted_at IS NULL', [category.id])).rows;
  assert.ok(rows.length >= 2 && rows.every((r) => r.terminal_ids.length === 1 && r.terminal_ids[0] === kitchen.id));
  assert.ok((await manager.patch(`/menu/categories/${category.id}`, { terminal_ids: [999999] })).status >= 400);
});

test('a mistyped address answers that nothing is there, not that the server broke', async () => {
  for (const path of ['/orders/xyz', '/users/99999999999', '/orders/1.5']) assert.equal((await manager.get(path)).status, 404, path);
});
