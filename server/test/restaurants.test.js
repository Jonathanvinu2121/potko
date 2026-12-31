// Several restaurants on one server: a second one signs itself up, sets itself up step by step, tries
// things out and opens; and neither can see or touch anything of the other.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startAll, signIn, call, PASSWORD } = require('./helpers');

// Test values for this in-memory server only.
const owner = { restaurantName: 'Chai Corner', adminName: 'Leela', loginId: 'A-101', password: 'test-pass-123', pin: '2468' };

let env;
let base;
let anita; // the admin of the restaurant with the sample data
let leela; // the admin of the new one
let code; // the new one's code
const signUp = (more = {}) => call(base, '/auth/setup', { method: 'POST', body: { ...owner, ...more } });
const login = (body) => call(base, '/auth/login', { method: 'POST', body });
const rows = async (sql, args) => (await env.pg.query(sql, args)).rows;

const join = (loginId, role, password) => signIn(base, loginId, role, { password, restaurant: code }); // somebody of the new one

test.before(async () => {
  for (const key of ['SIGNUP', 'SETUP_CODE']) delete process.env[key];
  env = await startAll();
  delete process.env.DEV_LOGIN; // a developer's own .env has it
  base = env.base;
  anita = await signIn(base, 'A-101', 'admin');
});
test.after(async () => {
  for (const key of ['SIGNUP', 'SETUP_CODE']) delete process.env[key];
  anita?.close();
  leela?.close();
  await env.stop();
});

test('who may set up a restaurant follows the server’s setting', async () => {
  const start = async () => (await call(base, '/auth/start')).data;
  assert.deepEqual(await start(), { restaurants: 1, signup: 'closed', ready: true, demo: false, web: false, sample: null });
  process.env.SETUP_CODE = 'test-setup-code';
  assert.equal((await signUp({ setupCode: 'test-setup-code' })).data.error, 'setup_done');

  process.env.SIGNUP = 'code';
  delete process.env.SETUP_CODE;
  assert.deepEqual([(await start()).signup, (await start()).ready, (await signUp()).data.error], ['code', false, 'setup_not_ready']);
  process.env.SETUP_CODE = 'test-setup-code';
  assert.equal((await start()).ready, true);
  assert.equal((await signUp({ setupCode: 'wrong' })).data.error, 'wrong_setup_code');
  const made = await signUp({ setupCode: 'test-setup-code' });
  assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.deepEqual([made.data.restaurant.name, made.data.restaurant.practice, made.data.restaurant.setting_up, made.data.user.login_id], ['Chai Corner', true, true, 'A-101']);
  assert.match(made.data.restaurant.code, /^[1-9]\d{5}$/);
  code = made.data.restaurant.code;
  leela = await join('A-101', 'admin', owner.password);
  assert.equal(leela.restaurant.name, 'Chai Corner');

  process.env.SIGNUP = 'open';
  assert.deepEqual(await start(), { restaurants: 2, signup: 'open', ready: true, demo: false, web: false, sample: null });
  assert.equal((await signUp({ restaurantName: 'Third Place', password: '123' })).status, 400);
  const third = await signUp({ restaurantName: 'Third Place' });
  assert.equal(third.status, 201);
  assert.notEqual(third.data.restaurant.code, code);
});

test('the same Staff ID in two restaurants: the code says which', async () => {
  const sample = anita.restaurant.code;
  assert.equal((await call(base, `/auth/restaurant/${code}`)).data.name, 'Chai Corner');
  assert.equal((await call(base, `/auth/restaurant/${code.slice(0, 3)}%20${code.slice(3)}`)).data.name, 'Chai Corner');
  assert.equal((await call(base, '/auth/restaurant/000000')).data.error, 'no_restaurant');

  assert.equal((await login({ loginId: 'A-101', password: PASSWORD, role: 'admin' })).data.error, 'restaurant_needed');
  assert.equal((await login({ restaurant: sample, loginId: 'a-101', password: PASSWORD, role: 'admin' })).data.user.name, 'Anita');
  assert.equal((await login({ restaurant: code, loginId: 'A-101', password: owner.password, role: 'admin' })).data.user.name, 'Leela');
  assert.equal((await login({ restaurant: code, loginId: 'A-101', password: PASSWORD, role: 'admin' })).data.error, 'wrong_credentials');
  assert.equal((await login({ restaurant: '000000', loginId: 'A-101', password: PASSWORD })).data.error, 'no_restaurant');
  // Nobody else has W-104, so an app that knows no codes still gets in; but not into another restaurant.
  assert.equal((await login({ loginId: 'W-104', password: PASSWORD, role: 'waiter' })).data.user.name, 'Maya');
  assert.equal((await login({ restaurant: code, loginId: 'W-104', password: PASSWORD, role: 'waiter' })).data.error, 'wrong_credentials');
});

test('wrong tries lock a Staff ID in its own restaurant only', async () => {
  const wrong = (restaurant) => login({ restaurant, loginId: 'K-900', password: 'nope-nope' });
  let last;
  for (let i = 0; i < 5; i += 1) last = await wrong(code);
  assert.equal(last.data.error, 'locked');
  assert.equal((await wrong(anita.restaurant.code)).data.error, 'wrong_credentials');
});

test('one-tap sign-in opens the sample restaurant only', async () => {
  const flag = process.env.DEV_LOGIN;
  process.env.DEV_LOGIN = '1';
  try {
    assert.deepEqual((await call(base, '/auth/start')).data.sample, { code: anita.restaurant.code, name: anita.restaurant.name });
    const { users } = (await call(base, '/auth/dev')).data;
    assert.ok(users.some((u) => u.name === 'Maya') && !users.some((u) => u.name === 'Leela'));
    assert.equal((await call(base, '/auth/dev-login', { method: 'POST', body: { userId: leela.user.id } })).status, 404);
  } finally {
    if (flag === undefined) delete process.env.DEV_LOGIN;
    else process.env.DEV_LOGIN = flag;
  }
});

const labels = async (area) => (await leela.get('/tables')).data.tables.filter((x) => !area || x.area_name === area).map((x) => `${x.label}/${x.seats}`);

test('set-up, tables: the areas as listed, numbered through, and changed again later', async () => {
  const empty = (await leela.get('/setup')).data;
  assert.deepEqual([empty.areas.map((a) => [a.name, a.tables]), empty.kitchens.map((k) => k.name), empty.categories, empty.steps.tables, empty.finished_at], [[['Main Hall', 0]], ['Main Kitchen'], [], null, null]);
  assert.equal(empty.numbered, true);

  const [hall] = empty.areas;
  const put = (areas) => leela.put('/setup/tables', { areas });
  let now = (await put([{ id: hall.id, name: 'Hall', tables: 3, seats: 4 }, { name: 'Terrace', kind: 'outdoor', tables: 2, seats: 2 }])).data;
  assert.deepEqual(now.areas.map((a) => [a.name, a.kind, a.tables, a.seats]), [['Hall', 'indoor', 3, 4], ['Terrace', 'outdoor', 2, 2]]);
  assert.equal(now.steps.tables, 'done');
  assert.deepEqual(await labels(), ['T1/4', 'T2/4', 'T3/4', 'T4/2', 'T5/2']);

  // One more in the hall: the numbers still run through. One table for six keeps its seats.
  const [, second] = (await leela.get('/tables')).data.tables;
  await leela.patch(`/tables/${second.id}`, { seats: 6 });
  const [a, b] = now.areas;
  await put([{ id: a.id, name: 'Hall', tables: 4, seats: 4 }, { id: b.id, name: 'Terrace', kind: 'outdoor', tables: 1, seats: 2 }]);
  assert.deepEqual(await labels(), ['T1/4', 'T2/6', 'T3/4', 'T4/4', 'T5/2']);
  // Names swapped, an area taken away and another added.
  now = (await put([{ id: a.id, name: 'Terrace', tables: 4, seats: 4 }, { id: b.id, name: 'Hall', kind: 'outdoor', tables: 1, seats: 2 }])).data;
  assert.deepEqual(now.areas.map((x) => x.name), ['Terrace', 'Hall']);
  now = (await put([{ id: a.id, name: 'Main Hall', tables: 4, seats: 4 }, { name: 'Garden', kind: 'outdoor', tables: 2, seats: 4 }])).data;
  assert.deepEqual([now.areas.map((x) => [x.name, x.tables]), await labels('Garden')], [[['Main Hall', 4], ['Garden', 2]], ['T5/4', 'T6/4']]);

  // A table somebody named keeps its name, and nothing is numbered anew any more.
  await leela.patch(`/tables/${second.id}`, { label: 'Window' });
  await put([{ id: a.id, name: 'Main Hall', tables: 5, seats: 4 }, { id: now.areas[1].id, name: 'Garden', kind: 'outdoor', tables: 2, seats: 4 }]);
  assert.deepEqual(await labels(), ['T1/4', 'Window/6', 'T3/4', 'T4/4', 'T7/4', 'T5/4', 'T6/4']);
  assert.equal((await leela.get('/setup')).data.numbered, false);

  for (const [areas, why] of [
    [[], /at least one/], [[{ name: '', tables: 1 }], /needs a name/], [[{ name: 'A', tables: 1 }, { name: 'a', tables: 1 }], /Two dining areas/],
    [[{ name: 'A', tables: 61 }], /60 tables/], [[{ name: 'A', tables: 1, seats: 0 }], /seats/], [[{ id: 999999, name: 'A', tables: 1 }], /another screen/],
  ]) assert.match((await put(areas)).data.message, why);
  assert.equal((await labels()).length, 7);
});

test('set-up, menu: many dishes at once, and none twice', async () => {
  const send = (categories) => leela.post('/setup/menu', { categories });
  const list = [
    { name: 'Hot Drinks', items: [{ name: 'Masala Chai', price: 30 }, { name: 'Filter Coffee', price: '45.50' }] },
    { name: 'Snacks', items: [{ name: 'Egg Puff', price: 40, veg: false }, { name: 'Bun Maska', price: 35 }] },
  ];
  const now = (await send(list)).data;
  assert.deepEqual([now.added, now.skipped, now.steps.menu, now.categories.map((c) => [c.name, c.dishes])], [4, 0, 'done', [['Hot Drinks', 2], ['Snacks', 2]]]);
  const again = (await send([{ name: 'hot drinks', items: [{ name: 'masala chai', price: 99 }, { name: 'Green Tea', price: 60 }] }])).data;
  assert.deepEqual([again.added, again.skipped, again.categories[0].dishes], [1, 1, 3]);
  const { items } = (await leela.get('/menu')).data;
  assert.deepEqual(items.map((i) => [i.name, i.price, i.veg]).slice(0, 2), [['Masala Chai', 30, true], ['Filter Coffee', 45.5, true]]);
  assert.equal(items.find((i) => i.name === 'Egg Puff').veg, false);
  for (const [categories, why] of [
    [[], /at least one dish/], [[{ name: '', items: [{ name: 'X', price: 1 }] }], /category a name/], [[{ name: 'Y', items: [{ name: 'X' }] }], /price for X/],
    [[{ name: 'Y', items: [{ name: 'X', price: -1 }] }], /price for X/], [[{ name: 'Y', items: [{ name: '', price: 1 }] }], /has no name/],
  ]) assert.match((await send(categories)).data.message, why);
  assert.equal((await leela.get('/setup')).data.categories.length, 2);
});

test('set-up, kitchens: who cooks what, and a kitchen taken away', async () => {
  let now = (await leela.get('/setup')).data;
  const [drinks, snacks] = now.categories;
  const [main] = now.kitchens;
  const put = (kitchens) => leela.put('/setup/kitchens', { kitchens });
  now = (await put([{ id: main.id, name: 'Kitchen', categories: [snacks.id] }, { name: 'Bar', categories: [drinks.id] }])).data;
  const bar = now.kitchens[1];
  assert.deepEqual([now.kitchens.map((k) => [k.name, k.is_default]), now.categories.map((c) => c.kitchen_id)], [[['Kitchen', true], ['Bar', false]], [bar.id, main.id]]);
  // One dish of the bar is moved by hand; saving the same page again leaves it there.
  const chai = (await leela.get('/menu?all=1')).data.items.find((i) => i.name === 'Masala Chai');
  await leela.patch(`/menu/items/${chai.id}`, { terminal_ids: [main.id] });
  now = (await put([{ id: main.id, name: 'Kitchen', categories: [snacks.id] }, { id: bar.id, name: 'Bar', categories: [drinks.id] }])).data;
  assert.deepEqual((await leela.get('/menu?all=1')).data.items.find((i) => i.id === chai.id).terminal_ids, [main.id]);
  // The bar goes: its dishes are cooked in the kitchen again.
  now = (await put([{ id: main.id, name: 'Main Kitchen', categories: [] }])).data;
  assert.deepEqual([now.kitchens.map((k) => k.name), now.categories.map((c) => c.kitchen_id)], [['Main Kitchen'], [main.id, main.id]]);
  now = (await put([{ id: main.id, name: 'Main Kitchen', categories: [snacks.id] }, { name: 'Bar', categories: [drinks.id] }])).data;
  assert.equal(now.steps.kitchens, 'done');
  for (const [kitchens, why] of [
    [[], /at least one/], [[{ name: '' }], /needs a name/], [[{ name: 'A' }, { name: 'a' }], /Two kitchens/],
    [[{ name: 'A', categories: [drinks.id] }, { name: 'B', categories: [drinks.id] }], /ticked in two/], [[{ name: 'A', categories: [999999] }], /another screen/],
  ]) assert.match((await put(kitchens)).data.message, why);
});

let waiter;
let chef;
test('set-up, staff: a password is made up and shown once, and they sign in with the code', async () => {
  const { kitchens } = (await leela.get('/setup')).data;
  const add = (body) => leela.post('/users', { make_password: true, ...body });
  const ravi = await add({ name: 'Ravi', login_id: 'W-104', role: 'waiter' }); // the sample restaurant has a W-104 too
  assert.equal(ravi.status, 201, JSON.stringify(ravi.data));
  assert.match(ravi.data.password, /^[a-z]+\d{4}$/);
  assert.equal((await add({ name: 'Other', login_id: 'w-104', role: 'waiter' })).data.error, 'id_taken');
  const tara = await add({ name: 'Tara', login_id: 'C-102', role: 'chef', terminals: kitchens.map((k) => k.id) });
  assert.equal(JSON.stringify((await leela.get(`/users/${tara.data.user.id}`)).data).includes(tara.data.password), false);

  waiter = await join('W-104', 'waiter', ravi.data.password);
  chef = await join('C-102', 'chef', tara.data.password);
  assert.deepEqual([waiter.user.name, chef.user.name], ['Ravi', 'Tara']);
  const { people } = (await leela.get('/setup')).data;
  assert.deepEqual(people.map((p) => [p.name, p.role, p.signed_in]), [['Leela', 'admin', true], ['Ravi', 'waiter', true], ['Tara', 'chef', true]]);

  assert.equal((await leela.patch('/setup', { step: 'staff', state: 'done' })).data.steps.staff, 'done');
  assert.equal((await leela.patch('/setup', { step: 'billing', state: 'later' })).data.steps.billing, 'later');
  assert.equal((await leela.patch('/setup', { step: 'nope', state: 'done' })).status, 400);
  assert.equal((await leela.patch('/setup', { step: 'staff', state: 'maybe' })).status, 400);
  // The set-up is the admin's.
  assert.equal((await waiter.get('/setup')).status, 403);
  assert.equal((await waiter.post('/setup/open', {})).status, 403);
});

test('a lost password: a new one is made up, the old one stops and its screens are signed out', async () => {
  const added = await leela.post('/users', { make_password: true, name: 'Sana', login_id: 'W-110', role: 'waiter' });
  const { id } = added.data.user;
  const sana = await join('W-110', 'waiter', added.data.password);
  assert.equal((await waiter.patch(`/users/${id}`, { make_password: true })).status, 403);

  const again = await leela.patch(`/users/${id}`, { make_password: true });
  assert.equal(again.status, 200, JSON.stringify(again.data));
  assert.match(again.data.password, /^[a-z]+\d{4}$/);
  assert.notEqual(again.data.password, added.data.password);
  assert.equal((await sana.get('/me')).status, 401);
  sana.close();
  assert.equal((await login({ restaurant: code, loginId: 'W-110', password: added.data.password, role: 'waiter' })).status, 401);
  const back = await join('W-110', 'waiter', again.data.password);
  assert.equal(back.user.name, 'Sana');
  back.close();

  // Any other change says nothing of a password, and the record says that it was reset, never to what.
  assert.deepEqual(Object.keys((await leela.patch(`/users/${id}`, { phone: '9800000199' })).data), ['user']);
  const log = await rows(`SELECT new FROM audit_logs WHERE entity = 'user' AND entity_id = $1 ORDER BY id`, [id]);
  assert.equal(log.some((l) => l.new?.password === 'reset'), true);
  assert.equal(JSON.stringify(log).includes(again.data.password), false);
  assert.equal((await leela.del(`/users/${id}`)).status, 200);
});

// One dine-in order from the table to the payment. Answers the order.
async function practise(label, { pay = true } = {}) {
  const { tables } = (await waiter.get('/sync')).data;
  const table = tables.find((x) => x.label === label);
  const dish = (await waiter.get('/menu')).data.items.find((i) => i.name === 'Bun Maska');
  await waiter.send('table.lock', { tableId: table.id });
  const order = await waiter.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, items: [{ menuItemId: dish.id, qty: 2 }] });
  await chef.send('chef.accept', { orderId: order.id });
  await chef.send('chef.start', { orderId: order.id, prepMinutes: 5 });
  const ready = await chef.send('chef.allReady', { orderId: order.id });
  await waiter.send('waiter.deliver', { itemIds: ready.items.map((i) => i.id) });
  if (pay) await waiter.send('payment.add', { orderId: order.id, method: 'cash', close: true });
  return order;
}

test('opening for business clears the practice orders, once, and starts the numbers again', async () => {
  const first = await practise('T1');
  const open = await practise('T3', { pay: false });
  const [whole] = (await waiter.get('/sync')).data.tables.filter((x) => x.label === 'T4');
  await waiter.send('table.split', { tableId: whole.id, parts: [{ seats: 2 }, { seats: 2 }] }); // a split table must not stop it
  assert.deepEqual([first.number, open.number], [1, 2]);
  const { practice } = (await leela.get('/setup')).data;
  assert.deepEqual([practice.orders >= 2, practice.open >= 1, practice.can_clear, practice.paid], [true, true, true, 74]);

  const done = await leela.post('/setup/open', {});
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.deepEqual([done.data.cleared, done.data.practice, done.data.restaurant.practice, done.data.restaurant.setting_up, !!done.data.finished_at], [practice.orders, null, false, false, true]);
  const { data } = await waiter.get('/sync');
  assert.deepEqual([data.orders, data.tables.map((x) => x.status).filter((s) => s !== 'free'), data.tables.length], [[], [], 7]);
  assert.equal((await leela.get('/reports/overview?range=7d')).data.kpis.net_sales, 0);
  assert.ok(waiter.events.some((e) => e.type === 'everything.changed'));

  const real = await practise('T1');
  assert.equal(real.number, 1);
  assert.equal((await leela.post('/setup/open', {})).data.error, 'already_open');
  assert.equal((await rows('SELECT count(*)::int AS n FROM orders WHERE restaurant_id = $1', [leela.restaurant.id]))[0].n, 1);
  const log = (await leela.get('/audit')).data;
  assert.ok(JSON.stringify(log).includes('restaurant.open'));
});

test('orders that were real are kept: on request, and always when they go back weeks', async () => {
  const { data } = await signUp({ restaurantName: 'Busy Place', loginId: 'A-101' });
  const id = data.restaurant.id;
  const token = data.token;
  const post = (path, body) => call(base, path, { token, method: 'POST', body });
  assert.equal((await post('/setup/open', {})).data.error, 'no_menu');
  await post('/setup/menu', { categories: [{ name: 'Tea', items: [{ name: 'Chai', price: 20 }] }] });
  const order = (n, days) => env.pg.query(`INSERT INTO orders (restaurant_id, number, type, customer_name, waiter_id, status, created_at) VALUES ($1, $2, 'takeaway', 'Guest', $3, 'closed', now() - make_interval(days => $4))`, [id, n, data.user.id, days]);
  await order(1, 20);
  await order(2, 1);
  assert.equal((await call(base, '/setup', { token })).data.practice.can_clear, false);
  assert.equal((await post('/setup/open', {})).data.error, 'not_practice');
  assert.equal((await post('/setup/open', { keep: true })).data.cleared, 0);
  assert.equal((await rows('SELECT count(*)::int AS n FROM orders WHERE restaurant_id = $1', [id]))[0].n, 2);
});

test('a restaurant that was there before is open: its orders can never be cleared', async () => {
  assert.deepEqual([anita.restaurant.practice, anita.restaurant.setting_up], [false, false]);
  assert.equal((await anita.post('/setup/open', {})).data.error, 'already_open');
});

test('the codes given to restaurants already there are all different', async () => {
  const [{ n }] = await rows(`SELECT count(DISTINCT (100000 + (i::bigint * 7919 + 899999) % 900000))::int AS n FROM generate_series(1, 20000) i`);
  assert.equal(n, 20000);
});

// ---------- Nobody reaches the other restaurant ----------

// A fingerprint of everything the sample restaurant has.
async function fingerprint() {
  const [{ id }] = await rows('SELECT min(id) AS id FROM restaurants');
  const out = {};
  for (const table of ['floors', 'dining_areas', 'tables', 'categories', 'menu_items', 'kitchen_terminals', 'users', 'orders', 'kots', 'payments', 'approvals', 'images', 'imports', 'audit_logs']) {
    out[table] = (await rows(`SELECT count(*)::int AS n, md5(COALESCE(string_agg(x::text, '|' ORDER BY x.id::text), '')) AS sum FROM ${table} x WHERE restaurant_id = $1`, [id]))[0];
  }
  out.lines = (await rows(`SELECT count(*)::int AS n, md5(COALESCE(string_agg(i::text, '|' ORDER BY i.id), '')) AS sum FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.restaurant_id = $1`, [id]))[0];
  out.kitchens = (await rows(`SELECT md5(string_agg(ut::text, '|' ORDER BY ut.user_id, ut.terminal_id)) AS sum FROM user_terminals ut JOIN users u ON u.id = ut.user_id WHERE u.restaurant_id = $1`, [id]))[0];
  out.restaurant = (await rows('SELECT md5(r::text) AS sum FROM restaurants r WHERE id = $1', [id]))[0];
  return out;
}

test('no address and no live action of one restaurant reaches the other', async () => {
  // A day in the sample restaurant: an order with a request waiting, a paid one, a picture.
  const maya = await signIn(base, 'W-104', 'waiter', { restaurant: anita.restaurant.code });
  const theirs = (await anita.get('/sync')).data;
  const [t1, t2, t3] = theirs.tables.filter((x) => x.status === 'free');
  const menu = (await anita.get('/menu?all=1')).data;
  const sell = async (table) => {
    await maya.send('table.lock', { tableId: table.id });
    return maya.send('order.create', { type: 'dine_in', tableId: table.id, guests: 2, items: [{ menuItemId: menu.items[0].id, qty: 2, ...(menu.items[0].sizes.length ? { size: menu.items[0].sizes[0].label } : null) }] });
  };
  const order = await sell(t1);
  const paid = await sell(t2);
  const sanjay = await signIn(base, 'C-103', 'chef', { restaurant: anita.restaurant.code });
  await sanjay.send('chef.accept', { orderId: paid.id });
  await sanjay.send('chef.start', { orderId: paid.id, prepMinutes: 5 });
  await sanjay.send('chef.allReady', { orderId: paid.id });
  await maya.send('waiter.deliver', { itemIds: paid.items.map((i) => i.id) });
  sanjay.close();
  await maya.send('payment.add', { orderId: paid.id, method: 'cash' });
  const asked = await maya.send('approval.request', { type: 'discount', orderId: order.id, payload: { type: 'pct', value: 50, reason: 'Late' } });
  const approval = asked.approval ?? asked;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]).toString('base64');
  const { id: image } = (await anita.post('/images', { data: png })).data;
  maya.close();

  const ids = {
    floors: theirs.floors[0].id, areas: theirs.areas[0].id, tables: t3.id, terminals: theirs.terminals[0].id, images: image, orders: order.id,
    approvals: approval.id, users: maya.user.id, items: menu.items[0].id, categories: menu.categories[0].id, staff: maya.user.id, import: 'no-such-import', sessions: 'no-such-session', restaurant: '000000',
  };
  const mine = (await leela.get('/sync')).data;
  const ours = (await leela.get('/setup')).data;
  const before = await fingerprint();

  // Every address with an id in it, taken from the server itself, with what the app would send.
  const send = {
    'PATCH /floors/:id': { name: 'Taken' }, 'POST /floors/:id/move': { direction: 'down' }, 'PATCH /areas/:id': { name: 'Taken' }, 'POST /areas/:id/move': { direction: 'down' },
    'PUT /areas/:id/tables/order': { ids: [t3.id] }, 'PATCH /tables/:id': { label: 'Mine' }, 'PUT /areas/:id/layout': { positions: [{ id: t3.id, x: 0.5, y: 0.5 }] },
    'PUT /areas/:id/setup': { tables: [], removed: [t3.id] }, 'PATCH /terminals/:id': { name: 'Taken' }, 'PUT /terminals/:id/chefs': { userIds: [] }, 'PUT /terminals/:id/items': { itemIds: [] },
    'POST /menu/import/:id/commit': { mode: 'add' }, 'PATCH /menu/items/:id': { name: 'Taken' }, 'PATCH /menu/items/:id/availability': { available: false }, 'POST /menu/items/:id/duplicate': {},
    'POST /menu/items/:id/move': { direction: 'down' }, 'PATCH /menu/categories/:id': { name: 'Taken' }, 'PUT /menu/categories/:id/order': { ids: [menu.items[0].id] }, 'POST /menu/categories/:id/move': { direction: 'down' },
    'POST /orders/:id/receipt': { channel: 'print' }, 'PATCH /users/:id': { name: 'Taken' }, 'POST /users/:id/logout': {}, 'POST /users/:id/otp': {}, 'POST /me/sessions/:id/logout': {},
  };
  const files = { auth: '/auth', me: '/me', sync: '/sync', import: '/menu/import', menu: '/menu', images: '/images', orders: '/orders', users: '/users', reports: '/reports', setup: '/setup', floor: '', manage: '' };
  // A few addresses say "choose one of yours" instead of "there is no such".
  const notYours = /^(Choose a dining area|Choose a category|The list changed while you were moving it)/;
  const wrong = [];
  let tried = 0;
  const lists = [];
  for (const [file, at] of Object.entries(files)) {
    for (const { route } of require(`../src/routes/${file}`).stack.filter((l) => l.route)) {
      for (const method of Object.keys(route.methods).map((m) => m.toUpperCase())) {
        const address = `${at}${route.path === '/' ? '' : route.path}`;
        if (!/:/.test(address)) {
          if (method === 'GET' && at !== '/auth') lists.push(address || '/');
          continue;
        }
        const name = `${method} ${address}`;
        const kind = address.split('/').filter(Boolean).slice(0, -1).findLast((part, i, all) => ids[part] !== undefined && /^:/.test(address.split('/').filter(Boolean)[all.indexOf(part) + 1] ?? ''));
        assert.ok(kind, `which id does ${name} take?`);
        assert.ok(['GET', 'DELETE'].includes(method) || send[name], `what does the app send to ${name}?`);
        const { status, data } = await call(base, address.replace(/:\w+/, ids[kind]), { token: leela.token, method, body: send[name] });
        if (!(status >= 400 && status < 500)) wrong.push(`${name}: ${status} ${JSON.stringify(data).slice(0, 200)}`);
        // Refused for what was sent, not for whose it is: then this test has shown nothing.
        else if (data.error === 'bad_input' && !notYours.test(data.message)) wrong.push(`${name} was not tried: ${data.message}`);
        tried += 1;
      }
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(tried >= 39, `${tried} addresses`);

  // Our own record, given something of theirs.
  const [hall] = ours.areas;
  const kitchen = ours.kitchens[0];
  const dish = (await leela.get('/menu')).data.items[0];
  const drinks = ours.categories[0];
  for (const [method, address, body] of [
    ['POST', '/areas', { name: 'New', floor_id: ids.floors }],
    ['POST', '/tables', { label: 'X1', area_id: ids.areas }],
    ['PATCH', `/tables/${mine.tables[0].id}`, { area_id: ids.areas }],
    ['PUT', '/areas/order', { ids: [ids.areas] }],
    ['PUT', `/areas/${hall.id}/tables/order`, { ids: [ids.tables] }],
    ['PUT', `/areas/${hall.id}/setup`, { tables: [{ id: ids.tables, label: 'X2', seats: 4 }] }],
    ['PUT', `/areas/${hall.id}/setup`, { tables: [], removed: [ids.tables] }],
    ['PUT', `/terminals/${kitchen.id}/chefs`, { userIds: [theirs.terminals[0].chefs[0].id] }],
    ['PUT', `/terminals/${kitchen.id}/items`, { itemIds: [ids.items] }],
    ['POST', '/menu/items', { name: 'X', price: 1, category_id: ids.categories }],
    ['POST', '/menu/items', { name: 'X', price: 1, category_id: drinks.id, terminal_ids: [ids.terminals] }],
    ['PATCH', `/menu/items/${dish.id}`, { category_id: ids.categories }],
    ['PUT', '/menu/categories/order', { ids: [ids.categories] }],
    ['PATCH', `/menu/categories/${drinks.id}`, { items: [ids.items] }],
    ['PATCH', `/menu/categories/${drinks.id}`, { terminal_ids: [ids.terminals] }],
    ['POST', '/users', { name: 'X', login_id: 'C-900', password: 'test-pass-123', role: 'chef', terminals: [ids.terminals] }],
    ['POST', '/users', { name: 'X', login_id: 'W-900', password: 'test-pass-123', role: 'waiter', access: { areas: { [ids.areas]: { mode: 'all' } } } }],
    ['PATCH', `/users/${chef.user.id}`, { terminals: [ids.terminals] }],
    ['PUT', '/setup/tables', { areas: [{ id: ids.areas, name: 'X', tables: 0, seats: 4 }] }],
    ['PUT', '/setup/kitchens', { kitchens: [{ id: ids.terminals, name: 'X', categories: [] }] }],
    ['PUT', '/setup/kitchens', { kitchens: [{ id: kitchen.id, name: 'X', categories: [ids.categories] }] }],
  ]) {
    const { status, data } = await call(base, address, { token: leela.token, method, body });
    assert.ok(status >= 400 && status < 500, `${method} ${address} ${JSON.stringify(body)}: ${status} ${JSON.stringify(data).slice(0, 160)}`);
  }
  // A dish of theirs is not suggested with ours (an unknown id is left out without a word).
  await leela.patch(`/menu/items/${dish.id}`, { addonIds: [ids.items] });
  assert.deepEqual((await leela.get('/menu')).data.items.find((i) => i.id === dish.id).addon_ids, []);

  // Every live action, by whoever is allowed most.
  const line = order.items[0].id;
  const said = [];
  for (const [type, payload, by = leela] of [
    ['table.lock', { tableId: ids.tables }], ['table.release', { tableId: t1.id }], ['order.create', { type: 'dine_in', tableId: ids.tables, items: [{ menuItemId: dish.id, qty: 1 }] }],
    ['order.create', { type: 'takeaway', customerName: 'X', items: [{ menuItemId: ids.items, qty: 1 }] }], ['order.create', { type: 'takeaway', customerName: 'X', waiterId: maya.user.id, items: [{ menuItemId: dish.id, qty: 1 }] }],
    ['order.addItems', { orderId: order.id, items: [{ menuItemId: dish.id, qty: 1 }] }], ['order.estimate', { orderId: order.id, items: [{ menuItemId: dish.id, qty: 1 }] }],
    ['item.edit', { itemId: line, qty: 9 }], ['item.remove', { itemId: line }], ['waiter.deliver', { itemIds: [line] }, waiter],
    ['chef.accept', { orderId: order.id }, chef], ['chef.deny', { orderId: order.id, itemIds: [line], reason: 'other' }, chef], ['chef.start', { orderId: order.id, prepMinutes: 5 }, chef],
    ['chef.itemReady', { itemId: line }, chef], ['chef.itemUndo', { itemId: line }, chef], ['chef.allReady', { orderId: order.id }, chef],
    ['discount.preview', { orderId: order.id, type: 'pct', value: 10 }], ['discount.apply', { orderId: order.id, type: 'pct', value: 10, reason: 'x' }],
    ['approval.preview', { orderId: order.id, type: 'discount', payload: { type: 'pct', value: 10 } }], ['approval.request', { type: 'discount', orderId: order.id, payload: { type: 'pct', value: 50, reason: 'x' } }, waiter],
    ['approval.decide', { approvalId: approval.id, approve: true, pin: owner.pin }], ['approval.withdraw', { approvalId: approval.id }],
    ['bill.request', { orderId: order.id }], ['table.close', { orderId: order.id }], ['payment.add', { orderId: order.id, method: 'cash' }], ['payment.mark', { orderId: order.id, method: 'cash' }],
    ['order.close', { orderId: paid.id }], ['order.handover', { orderId: order.id }], ['order.reopen', { orderId: paid.id, reason: 'x', pin: owner.pin }],
    ['payment.refund', { orderId: paid.id, amount: 1, reason: 'x', pin: owner.pin }], ['table.split', { tableId: t1.id, parts: [{ seats: 1 }, { seats: 1 }] }],
    ['table.merge', { tableIds: [t1.id, t2.id] }], ['table.merge', { tableIds: [mine.tables[0].id, t3.id] }], ['table.unjoin', { tableId: t1.id }], ['table.transfer', { orderId: order.id, tableId: ids.tables, toTableId: ids.tables }],
  ]) {
    const r = await by.try(type, payload);
    // (Letting go of a table that is not yours is answered with nothing, and does nothing: see below.)
    if (r.ok && r.payload !== null) wrong.push(`${type} went through: ${JSON.stringify(r.payload).slice(0, 200)}`);
    else if (r.error === 'server_error') wrong.push(`${type}: server error`);
    said.push(`${type}: ${r.message}`);
  }
  assert.deepEqual(wrong, []);
  if (process.env.SAY) console.log(said.join('\n'));

  assert.deepEqual(await fingerprint(), before);

  // And nothing of theirs is in any list we get, nor did a live message of theirs come to our screens.
  const names = ['Anita', 'Rohan', 'Maya', 'Amit', 'Neha', 'Sanjay', 'Vikram', 'Downtown', ...menu.items.map((i) => i.name)];
  const extra = { '/reports/sales': '?range=30d', '/reports/overview': '?range=30d', '/reports/menu': '?range=30d', '/reports/orders': '?range=30d', '/reports/staff': '?range=30d', '/reports/daily': '?range=30d', '/menu/import/template': null, '/menu/search': '?q=a', '/orders': '?q=1' };
  let read = 0;
  for (const address of [...new Set(lists)].filter((a) => extra[a] !== null)) {
    const { status, data } = await leela.get(`${address}${extra[address] ?? ''}`);
    assert.ok(status < 500, `${address}: ${status}`);
    if (status !== 200) continue;
    read += 1;
    const found = names.find((name) => JSON.stringify(data).includes(`"${name}`));
    assert.equal(found, undefined, `${address} shows ${found}`);
  }
  assert.ok(read > 18, `${read} lists`);
  for (const who of [leela, waiter, chef]) assert.ok(!who.events.some((e) => names.some((name) => JSON.stringify(e).includes(`"${name}`))), `${who.user.name} got a message of the other restaurant`);
  waiter.close();
  chef.close();
});

test('an admin with nobody to ask: whoever runs the server makes the new password', async () => {
  const db = require('../src/db');
  const { resetPassword } = require('../src/passwords');
  const several = await resetPassword(db, 'a-101');
  assert.equal(several.password, undefined); // which restaurant? nothing is changed
  assert.ok(several.people.length > 1 && several.people.some((p) => p.code === code && p.restaurant === 'Chai Corner'));
  assert.deepEqual(await resetPassword(db, 'A-999', code), { people: [] });
  assert.equal((await login({ restaurant: code, loginId: 'A-101', password: owner.password })).status, 200);

  const { people, password } = await resetPassword(db, 'A-101', code);
  assert.deepEqual(people.map((p) => p.restaurant), ['Chai Corner']);
  assert.equal((await login({ restaurant: code, loginId: 'A-101', password: owner.password })).data.error, 'wrong_credentials');
  assert.equal((await login({ restaurant: code, loginId: 'A-101', password })).status, 200);
  assert.equal((await rows("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1 AND end_reason = 'credential_reset'", [people[0].id]))[0].n > 0, true);
  assert.equal((await rows("SELECT new->>'password' AS what FROM audit_logs WHERE entity = 'user' AND entity_id = $1 AND user_id IS NULL ORDER BY id DESC LIMIT 1", [people[0].id]))[0].what, 'reset');
  const theirs = several.people.find((p) => p.code !== code); // the same Staff ID next door is left alone
  assert.equal((await rows("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1 AND end_reason = 'credential_reset'", [theirs.id]))[0].n, 0);
});

test('tries are counted by the real address: what a caller writes into the headers changes nothing', async () => {
  const look = async (nr, headers) => (await fetch(`${base}/auth/restaurant/${nr}`, { headers })).status;
  const five = async (headers) => {
    const said = [];
    for (let i = 1; i <= 5; i += 1) said.push(await look(100000, headers(`198.51.100.${i}`)));
    return said;
  };
  const before = process.env.RENDER;
  try {
    delete process.env.RENDER; // a server of one's own: the connection says who it is
    assert.equal((await five((made) => ({ 'x-forwarded-for': made, 'cf-connecting-ip': made }))).at(-1), 429);
    process.env.RENDER = 'true'; // online: Cloudflare says it
    assert.deepEqual(await five((made) => ({ 'x-forwarded-for': `${made}, 203.0.113.7`, 'cf-connecting-ip': '203.0.113.7' })), [404, 404, 404, 404, 429]);
    assert.equal(await look(code, { 'cf-connecting-ip': '203.0.113.8' }), 200); // nobody else is held up
  } finally {
    if (before === undefined) delete process.env.RENDER;
    else process.env.RENDER = before;
  }
});
