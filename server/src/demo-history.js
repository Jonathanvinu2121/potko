// Two months of business for the demo restaurant, so that its reports, charts and comparisons have
// something to show. Made up, but like a real place: lunch and dinner, busier weekends, dishes that
// sell and some that hardly do, a few discounts, cancelled dishes and refunds. Always the same for the
// same day, and up to three quarters of an hour ago: every table is free when the demo starts.
//   prepareHistory(q)   when the demo is built: up to a week from now
//   bringUpToDate(q)    when it starts: up to a while ago
// Thinking all of it up takes more than twice the work of loading the saved database, and the free plan has a
// tenth of a processor: the first visitor would wait for it. Moving the dates takes next to nothing.
// q.query(text, values) works on the demo database, never on a restaurant's.
const { computeBill } = require('./bill');
const { settingsOf, businessDayStart } = require('./settings');

const MINUTE = 60000;
const WEEK = 7 * 24 * 60 * MINUTE;
const QUIET = 45 * MINUTE; // nothing has happened since
const JUST_NOW = 5 * MINUTE; // but the staff are still there
const WEEKDAY = [1.35, 0.75, 0.8, 0.9, 1, 1.25, 1.5]; // Sunday first
const HOURS = [[12, 7], [13, 11], [14, 9], [15, 4], [16, 3], [17, 3], [18, 5], [19, 11], [20, 16], [21, 17], [22, 10], [23, 4]];
const TYPES = [['dine_in', 62], ['takeaway', 23], ['delivery', 15]];
const METHODS = [['upi', 50], ['card', 28], ['cash', 22]];
const GUESTS = ['Rahul', 'Priya', 'Arjun', 'Neha S', 'Vikas', 'Simran', 'Karan', 'Anjali', 'Imran', 'Pooja', 'Daniel', 'Meera'];
// How often a dish is ordered beside what the menu itself says; two that nobody orders.
const TASTE = { STR04: 0.1, DES02: 0.2, RIC04: 0, BRD04: 0 };
// When each person works: login, days off (0 Sunday), and from – to in hours.
const SHIFTS = [
  ['M-102', [], [[11, 23.5]]],
  ['W-105', [1], [[11.5, 15.5], [18, 23.4]]],
  ['W-104', [2], [[12, 15], [18.5, 23]]],
  ['C-103', [], [[11, 16], [17, 23.5]]],
  ['C-107', [2], [[17.5, 23.5]]],
  ['K-106', [], [[11.8, 23.6]]],
];

// Mulberry32: the same row of numbers on every start.
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insert(q, table, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 500) {
    await q.query(`INSERT INTO ${table} (${cols.join(', ')}) SELECT ${cols.join(', ')} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, [JSON.stringify(rows.slice(i, i + 500))]);
  }
}

async function addHistory(q, { now = new Date(), days = 62, perDay = 26 } = {}) {
  const roll = dice(20261009);
  const between = (a, b) => a + roll() * (b - a);
  const weighted = (list) => {
    let at = roll() * list.reduce((sum, [, w]) => sum + w, 0);
    return list.find(([, w]) => (at -= w) < 0)?.[0] ?? list[list.length - 1][0];
  };
  const one = async (text, values) => (await q.query(text, values)).rows;
  const [restaurant] = await one('SELECT id, settings FROM restaurants ORDER BY id LIMIT 1');
  const settings = settingsOf(restaurant.settings);
  const people = Object.fromEntries((await one('SELECT id, login_id FROM users')).map((u) => [u.login_id, u.id]));
  const tables = await one('SELECT id, label, seats FROM tables ORDER BY id');
  const [{ id: main }] = await one('SELECT id FROM kitchen_terminals WHERE is_default');
  const dishes = (await one('SELECT id, code, name, veg, price, order_count, terminal_ids FROM menu_items ORDER BY id'))
    .map((d) => [{ ...d, price: Number(d.price), kitchen: d.terminal_ids[0] ?? main }, d.order_count * (TASTE[d.code] ?? 1)]);
  const breads = dishes.filter(([d]) => d.code.startsWith('BRD'));

  const [orders, items, kots, payments, sessions] = [[], [], [], [], []];
  const until = now.getTime() - QUIET;
  const startHour = Number(settings.day_start.slice(0, 2));
  for (let back = days - 1; back >= 0; back -= 1) {
    const day = businessDayStart(settings, now, -back);
    const at = (hour) => day.getTime() + (hour - startHour) * 60 * MINUTE;
    const weekday = new Date(at(12) + 5.5 * 60 * MINUTE).getUTCDay();
    for (const [login, off, parts] of SHIFTS) {
      if (off.includes(weekday)) continue;
      parts.forEach(([a, b], i) => {
        const from = at(a) + between(-12, 8) * MINUTE;
        const to = Math.min(at(b) + between(-5, 15) * MINUTE, now.getTime() - JUST_NOW);
        if (to > from) sessions.push({ id: `history-${login}-${back}-${i}`, user_id: people[login], restaurant_id: restaurant.id, device: login.startsWith('W') ? 'Android phone' : login.startsWith('C') ? 'Kitchen tablet' : 'Chrome on Windows', created_at: new Date(from), last_seen_at: new Date(to), ended_at: new Date(to), end_reason: 'logout' });
      });
    }
    const many = Math.round(perDay * WEEKDAY[weekday] * (0.92 + 0.16 * (1 - back / days)) * between(0.85, 1.15));
    const times = Array.from({ length: many }, () => at(weighted(HOURS)) + between(0, 60) * MINUTE).sort((a, b) => a - b);
    for (const taken of times) {
      const type = weighted(TYPES);
      const [soon, late] = type === 'dine_in' ? [38, 74] : type === 'takeaway' ? [14, 26] : [28, 46];
      const paid = taken + between(soon, late) * MINUTE;
      if (paid > until) continue;
      const id = orders.length + 1;
      const dine = type === 'dine_in';
      const table = dine ? tables[Math.floor(roll() * tables.length)] : null;
      const waiter = people[weekday === 1 || (weekday !== 2 && roll() < 0.38) ? 'W-104' : 'W-105'];
      const calledOff = roll() < 0.024;
      const lines = new Map();
      for (let n = Math.round(dine ? between(2, 5) : between(1, 3)); n > 0; n -= 1) {
        const dish = weighted(dishes);
        lines.set(dish.id, { dish, qty: dish.code.startsWith('BRD') || dish.code.startsWith('DRK') ? Math.round(between(1, 4)) : roll() < 0.18 ? 2 : 1 });
      }
      if (dine && roll() < 0.5) { const dish = weighted(breads); if (!lines.has(dish.id)) lines.set(dish.id, { dish, qty: Math.round(between(2, 5)) }); }
      const tickets = new Map();
      const rows = [...lines.values()].map(({ dish, qty }, i) => {
        if (!tickets.has(dish.kitchen)) {
          tickets.set(dish.kitchen, kots.length + 1);
          kots.push({ id: kots.length + 1, restaurant_id: restaurant.id, order_id: id, terminal_id: dish.kitchen, number: kots.length + 1, table_label: table?.label ?? null, sent_by: waiter, sent_at: new Date(taken) });
        }
        const off = calledOff ? 'removed' : i > 0 && roll() < 0.011 ? 'cancelled' : 'delivered';
        const ready = taken + between(dish.kitchen === main ? 9 : 5, dish.kitchen === main ? 21 : 15) * MINUTE;
        const cook = dish.kitchen === 2 && weekday !== 2 && roll() < 0.8 && taken > at(17.5) ? people['C-107'] : people['C-103'];
        return {
          order_id: id, menu_item_id: dish.id, name_snapshot: dish.name, veg: dish.veg, qty, unit_price: dish.price, customisations: [],
          tax_rate: settings.tax.rate, tax_mode: settings.tax.mode, status: off, terminal_id: dish.kitchen, terminal_ids: [dish.kitchen], kot_id: tickets.get(dish.kitchen),
          created_at: new Date(taken), updated_at: new Date(ready), started_at: off === 'delivered' ? new Date(taken + 2 * MINUTE) : null, ready_at: off === 'delivered' ? new Date(ready) : null,
          ready_by: off === 'delivered' ? cook : null, delivered_at: off === 'delivered' ? new Date(ready + 2 * MINUTE) : null, delivered_by: off === 'delivered' ? waiter : null,
        };
      });
      const pct = !calledOff && roll() < 0.06 ? 10 : 0;
      // item_discount is worked out from the dishes, not kept on the order.
      const { item_discount, ...bill } = computeBill(rows.filter((r) => r.status === 'delivered'), { discountValue: pct, serviceChargePct: dine ? settings.service_charge_pct : 0, serviceTaxRate: settings.tax.rate, taxSplit: settings.tax.split, roundOff: settings.round_off });
      const method = weighted(METHODS);
      const counter = people[waiter === people['W-104'] && roll() < 0.6 ? 'W-104' : 'K-106'];
      orders.push({
        id, restaurant_id: restaurant.id, number: id, type, table_id: table?.id ?? null, guests: dine ? Math.max(1, Math.min(table.seats, Math.round(between(1.6, 5)))) : null,
        customer_name: dine ? null : GUESTS[Math.floor(roll() * GUESTS.length)], status: calledOff ? 'cancelled' : 'closed', waiter_id: waiter, at_counter: false, split_adjust: 0,
        discount_type: 'pct', discount_value: pct, discount_pct: pct, discount_reason: pct ? 'Regular guest' : null, discount_by: pct ? people['M-102'] : null, ...bill, tax_lines: bill.tax_lines,
        payment_method: calledOff ? null : method, paid_total: calledOff ? 0 : bill.total, paid_at: calledOff ? null : new Date(paid), settled_by: calledOff ? null : counter,
        created_at: new Date(taken), closed_at: new Date(calledOff ? taken + 6 * MINUTE : paid + 2 * MINUTE),
      });
      items.push(...rows);
      if (calledOff) continue;
      const pay = { restaurant_id: restaurant.id, order_id: id, kind: 'payment', method, amount: bill.total, status: 'successful', created_by: counter, created_at: new Date(paid) };
      payments.push(pay);
      if (roll() < 0.004) payments.push({ ...pay, kind: 'refund', amount: Math.min(bill.total, rows[0].unit_price), created_by: people['M-102'], created_at: new Date(paid + 9 * MINUTE) });
    }
  }
  items.forEach((row, i) => { row.id = i + 1; });
  payments.forEach((row, i) => { row.id = i + 1; });
  for (const [table, rows] of [['orders', orders], ['kots', kots], ['order_items', items], ['payments', payments]]) {
    await insert(q, table, rows);
    if (rows.length) await q.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), $1::int)`, [rows.length]);
  }
  await insert(q, 'sessions', sessions);
  await q.query('UPDATE restaurants SET next_order_number = $2, next_kot_number = $3 WHERE id = $1', [restaurant.id, orders.length + 1, kots.length + 1]);
  return { orders: orders.length, items: items.length, payments: payments.length };
}

// The two months and a good week before them, so that enough is left whenever the demo starts.
const prepareHistory = (q) => addHistory(q, { now: new Date(Date.now() + WEEK), days: 70 });

const DATES = {
  orders: ['created_at', 'paid_at', 'closed_at'],
  kots: ['sent_at'],
  order_items: ['created_at', 'updated_at', 'started_at', 'ready_at', 'delivered_at'],
  payments: ['created_at'],
  sessions: ['created_at', 'last_seen_at', 'ended_at'],
};

// Moves what was prepared by whole weeks (a weekend stays a weekend) until it reaches today, and takes out
// what is still to come.
async function bringUpToDate(q, now = new Date()) {
  const one = async (text, values) => (await q.query(text, values)).rows[0];
  const { newest } = await one('SELECT max(created_at) AS newest FROM orders');
  if (!newest) return addHistory(q, { now });
  const until = now.getTime() - QUIET;
  const weeks = Math.max(0, Math.ceil((until - newest.getTime()) / WEEK));
  // Rows that belong together are moved and taken out together: no need to look up each link.
  await q.query("SET session_replication_role = 'replica'");
  if (weeks) {
    for (const [table, dates] of Object.entries(DATES)) {
      await q.query(`UPDATE ${table} SET ${dates.map((d) => `${d} = ${d} + $1::interval`).join(', ')}`, [`${weeks * 7 * 24} hours`]);
    }
  }
  // From the first order that is not over yet, so that no number is missing.
  const { first } = await one('SELECT min(id) AS first FROM orders WHERE closed_at > $1', [new Date(until)]);
  if (first) {
    for (const table of ['payments', 'order_items', 'kots']) await q.query(`DELETE FROM ${table} WHERE order_id >= $1`, [first]);
    await q.query('DELETE FROM orders WHERE id >= $1', [first]);
  }
  const lately = new Date(now.getTime() - JUST_NOW);
  await q.query('DELETE FROM sessions WHERE created_at >= $1', [lately]);
  await q.query('UPDATE sessions SET last_seen_at = $1, ended_at = $1 WHERE ended_at > $1', [lately]);
  await q.query("SET session_replication_role = 'origin'");
  for (const table of ['orders', 'kots', 'order_items', 'payments']) await q.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), max(id)) FROM ${table}`);
  await q.query('UPDATE restaurants SET next_order_number = (SELECT max(number) + 1 FROM orders), next_kot_number = (SELECT max(number) + 1 FROM kots)');
  return one('SELECT count(*)::int AS orders FROM orders');
}

module.exports = { prepareHistory, bringUpToDate, addHistory };
