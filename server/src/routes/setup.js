// The set-up of a new restaurant, step by step in the app: its dining areas and tables, its menu,
// its kitchens, and then opening for business. (Its details and bills are saved with PATCH /restaurant,
// its people with POST /users.) Every step is saved whole or not at all, and can be done again later.
const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requirePerm } = require('../permissions');
const { audit } = require('../orders');
const { publicRestaurant, getRestaurant } = require('../restaurants');
const { AREA_KINDS } = require('./floor');
const { readItem, insertItem, insertCategory } = require('./menu');
const ws = require('../ws/events');

const router = express.Router();
router.use(requirePerm('settings.manage')); // the admin
const bad = (message) => new AppError(400, 'bad_input', message);
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const twice = (names) => names.find((name, i) => names.findIndex((other) => same(other, name)) !== i);

const STEPS = ['restaurant', 'tables', 'menu', 'kitchens', 'staff', 'billing'];
// Practice orders older than this are never cleared: somebody has been trading without opening.
const PRACTICE_DAYS = 14;

// ---------- Where the set-up stands ----------

// The orders placed before opening. can_clear: they are few days old, so they were for practice.
async function practiceOf(q, restaurantId) {
  const { rows } = await q.query(
    `SELECT r.practice_since AS since, count(o.id)::int AS orders, min(o.created_at) AS first_at, COALESCE(sum(o.paid_total), 0) AS paid,
            count(o.id) FILTER (WHERE o.status NOT IN ('closed', 'cancelled', 'merged'))::int AS open,
            COALESCE(min(o.created_at) > now() - make_interval(days => $2), true) AS can_clear
       FROM restaurants r LEFT JOIN orders o ON o.restaurant_id = r.id WHERE r.id = $1 GROUP BY r.id`,
    [restaurantId, PRACTICE_DAYS]
  );
  return rows[0].since ? rows[0] : null;
}

// Everything the pages of the set-up start from, in one answer.
async function overview(q, restaurantId) {
  const all = async (sql) => (await q.query(sql, [restaurantId])).rows;
  const restaurant = await getRestaurant(q, restaurantId);
  const areas = await all(
    `SELECT a.id, a.name, a.kind, count(t.id)::int AS tables, COALESCE(mode() WITHIN GROUP (ORDER BY t.seats), 4)::int AS seats,
            count(t.id) FILTER (WHERE t.status <> 'free')::int AS busy
       FROM dining_areas a JOIN floors f ON f.id = a.floor_id
       LEFT JOIN tables t ON t.area_id = a.id AND NOT t.archived AND t.parent_table_id IS NULL
      WHERE a.restaurant_id = $1 AND a.deleted_at IS NULL GROUP BY a.id, f.sort, f.id ORDER BY f.sort, f.id, a.sort, a.id`
  );
  const kitchens = await all(
    `SELECT k.id, k.name, k.is_default,
            (SELECT count(*)::int FROM user_terminals ut JOIN users u ON u.id = ut.user_id WHERE ut.terminal_id = k.id AND u.active AND u.deleted_at IS NULL) AS chefs
       FROM kitchen_terminals k WHERE k.restaurant_id = $1 AND k.active ORDER BY k.sort, k.id`
  );
  // A category is cooked where most of its dishes are; a dish with no kitchen of its own, at the default one.
  const home = kitchens.find((k) => k.is_default)?.id ?? kitchens[0]?.id ?? null;
  const categories = (await all(
    `SELECT c.id, c.name, count(m.id)::int AS dishes, mode() WITHIN GROUP (ORDER BY m.terminal_id) FILTER (WHERE m.id IS NOT NULL) AS kitchen_id,
            count(m.id) FILTER (WHERE m.terminal_id IS NULL)::int AS homeless
       FROM categories c LEFT JOIN menu_items m ON m.category_id = c.id AND m.deleted_at IS NULL
      WHERE c.restaurant_id = $1 AND c.deleted_at IS NULL GROUP BY c.id ORDER BY c.sort, c.id`
  )).map(({ homeless, ...c }) => ({ ...c, kitchen_id: homeless * 2 >= c.dishes || !kitchens.some((k) => k.id === c.kitchen_id) ? home : c.kitchen_id }));
  const people = await all(
    `SELECT u.id, u.name, u.role, u.login_id, u.last_login_at IS NOT NULL AS signed_in,
            COALESCE((SELECT json_agg(ut.terminal_id) FROM user_terminals ut WHERE ut.user_id = u.id), '[]') AS kitchens
       FROM users u WHERE u.restaurant_id = $1 AND u.active AND u.deleted_at IS NULL
      ORDER BY array_position(ARRAY['admin', 'manager', 'cashier', 'waiter', 'chef'], u.role), u.id`
  );
  const { rows: [{ numbered }] } = await q.query(
    `SELECT COALESCE(bool_and(label ~ '^T[0-9]+$' AND status = 'free'), true) AS numbered FROM tables WHERE restaurant_id = $1 AND NOT archived AND parent_table_id IS NULL`, [restaurantId]);
  return {
    restaurant: publicRestaurant(restaurant),
    steps: Object.fromEntries(STEPS.map((step) => [step, restaurant.setup.steps?.[step] ?? null])),
    finished_at: restaurant.setup.finished_at ?? null,
    areas,
    numbered, // the tables are numbered through, T1 and on, when the areas are saved (PUT /setup/tables)
    categories,
    kitchens,
    people,
    practice: await practiceOf(q, restaurantId),
  };
}

// Writes down that a step is done, or left for later.
async function mark(q, restaurantId, step, state) {
  await q.query(`UPDATE restaurants SET setup = setup || jsonb_build_object('steps', COALESCE(setup->'steps', '{}') || jsonb_build_object($2::text, $3::text)) WHERE id = $1`, [restaurantId, step, state]);
}

// The admin's other screens show the same set-up.
async function answer(req, res, extra) {
  const now = await overview(db, req.user.restaurantId);
  ws.toRestaurant(req.user.restaurantId, 'restaurant.updated', now.restaurant);
  res.json({ ...now, ...extra });
}

// GET /setup
router.get('/', async (req, res) => {
  res.json(await overview(db, req.user.restaurantId));
});

// PATCH /setup { step, state: 'done' | 'later' }
router.patch('/', async (req, res) => {
  const { step, state } = req.body || {};
  if (!STEPS.includes(step)) throw bad('There is no such step');
  if (!['done', 'later'].includes(state)) throw bad('A step is done, or left for later');
  await mark(db, req.user.restaurantId, step, state);
  await answer(req, res);
});

// ---------- Dining areas and tables ----------

const AUTO = /^T\d+$/; // a name this page gave, not one somebody chose

// PUT /setup/tables { areas: [{ id?, name, kind?, tables, seats }] }
// The dining areas exactly as listed, each with this many tables. An area left out is taken away. Seats
// change the tables of an area only when they differ from what most of them have.
router.put('/tables', async (req, res) => {
  const { restaurantId } = req.user;
  const wanted = list(req.body?.areas).map((a) => ({
    id: a?.id == null ? null : Number(a.id),
    name: text(a?.name, 40),
    kind: a?.kind ?? 'indoor',
    tables: Number(a?.tables ?? 0),
    seats: Number(a?.seats ?? 4),
  }));
  if (!wanted.length) throw bad('Keep at least one dining area');
  if (wanted.length > 12) throw bad('Up to 12 dining areas here. More can be added under Tables.');
  for (const a of wanted) {
    if (!a.name) throw bad('Every dining area needs a name, for example Main Hall');
    if (!AREA_KINDS.includes(a.kind)) throw bad('Choose an area type');
    if (!Number.isInteger(a.tables) || a.tables < 0 || a.tables > 60) throw bad(`${a.name}: up to 60 tables`);
    if (!Number.isInteger(a.seats) || a.seats < 1 || a.seats > 50) throw bad(`${a.name}: 1 to 50 seats at a table`);
  }
  const double = twice(wanted.map((a) => a.name));
  if (double) throw bad(`Two dining areas are named ${double}`);

  await db.tx(async (client) => {
    const by = { restaurantId, userId: req.user.id, entity: 'area' };
    const { rows: held } = await client.query(
      `SELECT a.id, a.name, a.kind FROM dining_areas a WHERE a.restaurant_id = $1 AND a.deleted_at IS NULL ORDER BY a.sort, a.id FOR UPDATE`, [restaurantId]);
    const { rows: tables } = await client.query(
      'SELECT id, label, seats, area_id, status FROM tables WHERE restaurant_id = $1 AND NOT archived AND parent_table_id IS NULL ORDER BY sort, id FOR UPDATE', [restaurantId]);
    if (wanted.some((a) => a.id !== null && !held.some((h) => h.id === a.id))) throw new AppError(409, 'setup_changed', 'A dining area was changed or deleted on another screen. Open the page again.');
    const at = (areaId) => tables.filter((x) => x.area_id === areaId);
    const putAway = async (gone, area) => {
      const busy = gone.find((x) => x.status !== 'free');
      if (busy) throw new AppError(409, 'table_busy', `${busy.label} in ${area} is in use. Close it first.`);
      if (gone.length) await client.query('UPDATE tables SET archived = true, active = false, locked_by = NULL, locked_at = NULL WHERE id = ANY($1)', [gone.map((x) => x.id)]);
    };

    for (const area of held.filter((h) => !wanted.some((a) => a.id === h.id))) {
      await putAway(at(area.id), area.name);
      await client.query('UPDATE dining_areas SET deleted_at = now(), active = false WHERE id = $1', [area.id]);
      await audit(client, { ...by, action: 'area.delete', entityId: area.id, old: { name: area.name, kind: area.kind } });
    }
    // Names are freed first, so two areas may swap theirs.
    await client.query(`UPDATE dining_areas SET name = '~' || id WHERE restaurant_id = $1 AND deleted_at IS NULL`, [restaurantId]);
    const { rows: [floor] } = await client.query('SELECT id FROM floors WHERE restaurant_id = $1 AND deleted_at IS NULL ORDER BY sort, id LIMIT 1', [restaurantId]);
    const neat = tables.every((x) => AUTO.test(x.label)); // nobody has named a table yet
    const left = []; // every table that stays, area by area
    let top = Math.max(0, ...tables.filter((x) => AUTO.test(x.label)).map((x) => Number(x.label.slice(1))));

    for (const [i, area] of wanted.entries()) {
      const before = held.find((h) => h.id === area.id);
      if (before) await client.query('UPDATE dining_areas SET name = $2, kind = $3, sort = $4 WHERE id = $1', [area.id, area.name, area.kind, i + 1]);
      else {
        area.id = (await client.query('INSERT INTO dining_areas (restaurant_id, floor_id, name, kind, sort) VALUES ($1, $2, $3, $4, $5) RETURNING id', [restaurantId, floor.id, area.name, area.kind, i + 1])).rows[0].id;
      }
      const now = before ? at(area.id) : [];
      const stay = now.slice(0, area.tables);
      await putAway(now.slice(area.tables), area.name);
      const usual = [...new Set(now.map((x) => x.seats))].sort((a, b) => now.filter((x) => x.seats === b).length - now.filter((x) => x.seats === a).length || a - b)[0];
      if (stay.length && area.seats !== usual) await client.query('UPDATE tables SET seats = $2 WHERE id = ANY($1)', [stay.map((x) => x.id), area.seats]);
      for (let n = stay.length; n < area.tables; n += 1) {
        top += 1;
        const { rows } = await client.query(
          `INSERT INTO tables (restaurant_id, label, seats, area_id, sort) VALUES ($1, $2, $3, $4, (SELECT COALESCE(max(sort), 0) + 1 FROM tables WHERE restaurant_id = $1)) RETURNING id, status`,
          [restaurantId, `~T${top}`, area.seats, area.id]);
        stay.push({ ...rows[0], label: `T${top}`, added: true });
      }
      left.push(...stay);
      const what = { name: area.name, kind: area.kind, tables: area.tables, seats: area.seats };
      if (!before) await audit(client, { ...by, action: 'area.add', entityId: area.id, new: what });
      else if (before.name !== area.name || before.kind !== area.kind || now.length !== area.tables || (now.length && usual !== area.seats)) {
        await audit(client, { ...by, action: 'area.edit', entityId: area.id, old: { name: before.name, kind: before.kind, tables: now.length, seats: usual ?? null }, new: what });
      }
    }
    // While nobody has named a table or sits at one, they are numbered through: T1 to T10 in the first
    // area, T11 on in the next. Otherwise the new ones carry on from the highest number.
    if (neat && left.every((x) => x.status === 'free')) {
      if (left.length) await client.query(`UPDATE tables SET label = '~' || id WHERE id = ANY($1)`, [left.map((x) => x.id)]);
      for (const [i, x] of left.entries()) await client.query('UPDATE tables SET label = $2, sort = $3 WHERE id = $1', [x.id, `T${i + 1}`, i + 1]);
    } else {
      for (const x of left.filter((y) => y.added)) await client.query('UPDATE tables SET label = $2 WHERE id = $1', [x.id, x.label]);
    }
    await mark(client, restaurantId, 'tables', 'done');
  }).catch((err) => { throw err.code === '23505' ? new AppError(409, 'name_taken', 'A table or a dining area already has that name') : err; });

  ws.toRestaurant(restaurantId, 'floor.updated', {});
  await answer(req, res);
});

// ---------- Menu ----------

// POST /setup/menu { categories: [{ name, items: [{ name, price, veg }] }] }
// Puts many dishes on the menu at once. A category that is there already gets them too; a dish that is
// already in its category is left as it is, so sending the same list again adds nothing twice.
router.post('/menu', async (req, res) => {
  const { restaurantId } = req.user;
  const given = list(req.body?.categories).map((c) => ({ name: text(c?.name, 40), items: list(c?.items) })).filter((c) => c.name || c.items.length);
  const count = given.reduce((n, c) => n + c.items.length, 0);
  if (!count) throw bad('Add at least one dish');
  if (given.length > 40 || count > 300) throw bad('Up to 300 dishes at once. For a bigger menu, import a file.');
  const wanted = given.map((c) => {
    if (!c.name) throw bad('Give every category a name');
    const items = c.items.map((i) => {
      const name = text(i?.name, 80);
      if (!name) throw bad(`A dish in ${c.name} has no name`);
      const price = i?.price === '' || i?.price == null ? NaN : Number(i.price);
      if (!(price >= 0 && price <= 100000)) throw bad(`Enter a price for ${name}`);
      return readItem({ name, price: Math.round(price * 100) / 100, veg: i.veg !== false }, false);
    });
    return { name: c.name, items };
  });

  const done = await db.tx(async (client) => {
    const { rows: held } = await client.query('SELECT id, name, prefix FROM categories WHERE restaurant_id = $1 AND deleted_at IS NULL ORDER BY sort, id FOR UPDATE', [restaurantId]);
    let added = 0;
    for (const { name, items } of wanted) {
      let category = held.find((c) => same(c.name, name));
      if (!category) {
        const id = await insertCategory(client, restaurantId, req.user.id, { name });
        category = (await client.query('SELECT id, name, prefix FROM categories WHERE id = $1', [id])).rows[0];
        held.push(category);
      }
      const there = (await client.query('SELECT name FROM menu_items WHERE category_id = $1 AND deleted_at IS NULL', [category.id])).rows.map((x) => x.name);
      for (const item of items) {
        if (there.some((x) => same(x, item.name))) continue;
        await insertItem(client, restaurantId, req.user.id, category, item);
        there.push(item.name);
        added += 1;
      }
    }
    await mark(client, restaurantId, 'menu', 'done');
    return added;
  });
  ws.toRestaurant(restaurantId, 'menu.updated', {});
  await answer(req, res, { added: done, skipped: count - done });
});

// ---------- Kitchens ----------

// PUT /setup/kitchens { kitchens: [{ id?, name, categories: [category ids] }] }
// The kitchens exactly as listed, and what each one cooks. A category in no list is cooked at the default
// kitchen. A kitchen left out is taken away; one that has cooked already is switched off instead.
router.put('/kitchens', async (req, res) => {
  const { restaurantId } = req.user;
  const wanted = list(req.body?.kitchens).map((k) => ({ id: k?.id == null ? null : Number(k.id), name: text(k?.name, 40), categories: [...new Set(list(k?.categories).map(Number))] }));
  if (!wanted.length) throw bad('Keep at least one kitchen');
  if (wanted.length > 12) throw bad('Up to 12 kitchens');
  if (wanted.some((k) => !k.name)) throw bad('Every kitchen needs a name, for example Tandoor');
  const double = twice(wanted.map((k) => k.name));
  if (double) throw bad(`Two kitchens are named ${double}`);
  const cooked = wanted.flatMap((k) => k.categories);
  if (new Set(cooked).size !== cooked.length) throw bad('A category is ticked in two kitchens');

  await db.tx(async (client) => {
    const by = { restaurantId, userId: req.user.id, entity: 'terminal' };
    const now = await overview(client, restaurantId);
    const { rows: held } = await client.query('SELECT id, name, active, is_default FROM kitchen_terminals WHERE restaurant_id = $1 ORDER BY sort, id FOR UPDATE', [restaurantId]);
    if (wanted.some((k) => k.id !== null && !held.some((h) => h.id === k.id)) || cooked.some((id) => !now.categories.some((c) => c.id === id))) {
      throw new AppError(409, 'setup_changed', 'The kitchens or the menu were changed on another screen. Open the page again.');
    }
    const gone = held.filter((h) => h.active && !wanted.some((k) => k.id === h.id));
    // A kitchen that comes back, or a new one with the name of one switched off earlier, is that same kitchen.
    for (const k of wanted) if (k.id === null) k.id = held.find((h) => !h.active && same(h.name, k.name))?.id ?? null;
    await client.query(`UPDATE kitchen_terminals SET name = '~' || id WHERE id = ANY($1)`, [wanted.filter((k) => k.id !== null).map((k) => k.id)]);
    for (const [i, k] of wanted.entries()) {
      const before = held.find((h) => h.id === k.id);
      if (before) await client.query('UPDATE kitchen_terminals SET name = $2, sort = $3, active = true WHERE id = $1', [k.id, k.name, i + 1]);
      else k.id = (await client.query('INSERT INTO kitchen_terminals (restaurant_id, name, sort) VALUES ($1, $2, $3) RETURNING id', [restaurantId, k.name, i + 1])).rows[0].id;
      if (!before) await audit(client, { ...by, action: 'terminal.add', entityId: k.id, new: { name: k.name } });
      else if (before.name !== k.name) await audit(client, { ...by, action: 'terminal.edit', entityId: k.id, old: { name: before.name }, new: { name: k.name } });
    }
    const home = wanted.find((k) => held.some((h) => h.id === k.id && h.is_default)) ?? wanted[0];
    await client.query('UPDATE kitchen_terminals SET is_default = (id = $2) WHERE restaurant_id = $1', [restaurantId, home.id]);

    for (const k of gone) {
      await client.query('UPDATE menu_items SET terminal_ids = array_remove(terminal_ids, $1), terminal_id = (array_remove(terminal_ids, $1))[1] WHERE $1 = ANY(terminal_ids) OR terminal_id = $1', [k.id]);
      await client.query('DELETE FROM user_terminals WHERE terminal_id = $1', [k.id]);
      const used = (await client.query('SELECT 1 FROM order_items WHERE terminal_id = $1 UNION ALL SELECT 1 FROM kots WHERE terminal_id = $1 LIMIT 1', [k.id])).rows[0];
      if (used) await client.query('UPDATE kitchen_terminals SET active = false WHERE id = $1', [k.id]);
      else await client.query('DELETE FROM kitchen_terminals WHERE id = $1', [k.id]);
      await audit(client, { ...by, action: used ? 'terminal.edit' : 'terminal.delete', entityId: k.id, old: { name: k.name, active: true }, ...(used ? { new: { name: k.name, active: false } } : null) });
    }
    // Only what moves is touched: a dish that was given a kitchen of its own keeps it.
    for (const c of now.categories) {
      const to = wanted.find((k) => k.categories.includes(c.id)) ?? home;
      if (to.id === c.kitchen_id) continue;
      const own = to === home ? [] : [to.id];
      await client.query('UPDATE menu_items SET terminal_id = $2, terminal_ids = $3::int[] WHERE category_id = $1 AND deleted_at IS NULL', [c.id, own[0] ?? null, own]);
      await audit(client, { ...by, entity: 'category', action: 'category.edit', entityId: c.id, new: { name: c.name, terminal_ids: own } });
    }
    await mark(client, restaurantId, 'kitchens', 'done');
  }).catch((err) => { throw err.code === '23505' ? new AppError(409, 'name_taken', 'There is already a kitchen with that name') : err; });

  ws.toRestaurant(restaurantId, 'floor.updated', {});
  ws.toRestaurant(restaurantId, 'menu.updated', {});
  await answer(req, res);
});

// ---------- Open for business ----------

// Takes the practice orders away with everything that hangs on them, frees the tables and starts the
// numbers at 1 again. The audit log keeps what was done.
async function clearPractice(client, restaurantId) {
  const run = (sql) => client.query(sql, [restaurantId]);
  await run('DELETE FROM approvals WHERE restaurant_id = $1');
  await run('DELETE FROM payments WHERE restaurant_id = $1');
  await run('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE restaurant_id = $1)');
  await run('DELETE FROM kots WHERE restaurant_id = $1');
  await run('DELETE FROM orders WHERE restaurant_id = $1');
  await run(`UPDATE tables SET status = 'free', locked_by = NULL, locked_at = NULL, joined_to_id = NULL WHERE restaurant_id = $1`);
  await run('DELETE FROM tables WHERE restaurant_id = $1 AND parent_table_id IS NOT NULL'); // the parts of split tables
  await run('UPDATE menu_items SET order_count = 0 WHERE restaurant_id = $1');
  await run('UPDATE restaurants SET next_order_number = 1, next_kot_number = 1 WHERE id = $1');
}

// POST /setup/open { keep? }     keep: the orders so far stay (they were real)
// Once: a restaurant that is open has no practice orders any more, so nothing can be cleared by mistake.
router.post('/open', async (req, res) => {
  const { restaurantId } = req.user;
  const keep = req.body?.keep === true;
  const cleared = await db.tx(async (client) => {
    await client.query('SELECT 1 FROM restaurants WHERE id = $1 FOR UPDATE', [restaurantId]); // no order gets a number meanwhile
    const practice = await practiceOf(client, restaurantId);
    if (!practice) throw new AppError(409, 'already_open', 'The restaurant is already open');
    const dish = await client.query('SELECT 1 FROM menu_items WHERE restaurant_id = $1 AND deleted_at IS NULL LIMIT 1', [restaurantId]);
    if (!dish.rows[0]) throw new AppError(409, 'no_menu', 'Put at least one dish on the menu first');
    const clear = !keep && practice.orders > 0;
    if (clear && !practice.can_clear) throw new AppError(409, 'not_practice', `The first of these orders is more than ${PRACTICE_DAYS} days old, so they are kept.`);
    if (clear) await clearPractice(client, restaurantId);
    await client.query(`UPDATE restaurants SET practice_since = NULL, setup = setup || jsonb_build_object('finished_at', now()) WHERE id = $1`, [restaurantId]);
    await audit(client, { restaurantId, userId: req.user.id, action: 'restaurant.open', entity: 'restaurant', entityId: restaurantId, new: { practice_orders: practice.orders, cleared: clear } });
    return clear ? practice.orders : 0;
  });
  ws.toRestaurant(restaurantId, 'menu.updated', {});
  ws.toRestaurant(restaurantId, 'everything.changed', {}); // every screen reads its orders and tables again
  await answer(req, res, { cleared });
});

module.exports = router;
module.exports.practiceOf = practiceOf;
