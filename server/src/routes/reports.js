// Reports. Every number is added up here on the server, over the restaurant's own business days
// in its own time zone, from bills that were actually paid.
//
// Definitions used everywhere (the app shows them next to the numbers):
//   Gross sales  the menu value of what was sold on paid bills, before discounts and tax
//   Net sales    paid bills after discounts and before tax, with refunds taken off
//   Collected    money taken, by payment method, less refunds
//   Before       the same length of time just before, up to the same moment of it: at 3 pm "today" is
//                compared with yesterday until 3 pm, not with the whole of yesterday
// Cancelled, removed and voided dishes and cancelled orders are never counted as sales or as work done.
const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requirePerm, numbersFor } = require('../permissions');
const { settingsOf, businessDayStart, zoneParts, zoneTime } = require('../settings');
const { kpis } = require('./manage');
const ws = require('../ws/events');

const router = express.Router();
router.use(requirePerm('reports.view'));
const bad = (message) => new AppError(400, 'bad_input', message);
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');

const RANGES = { today: 1, '7d': 7, '30d': 30, '3m': 90, '1y': 365 };
const LABELS = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '3m': 'Last 3 months', '1y': 'Last year' };

// Turns ?range=today|7d|30d|3m|1y or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD into the exact
// period, the equal period just before it, and the size of the steps a trend chart should use.
async function readPeriod(req) {
  const settings = settingsOf((await db.query('SELECT settings FROM restaurants WHERE id = $1', [req.user.restaurantId])).rows[0].settings);
  const zone = settings.timezone;
  const [h, m] = settings.day_start.split(':').map(Number);
  const now = new Date();
  const today = businessDayStart(settings, now);
  const range = String(req.query.range || 'today');
  let from;
  let to;
  let label;
  if (range === 'custom') {
    const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(req.query.from || ''));
    const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(req.query.to || ''));
    if (!a || !b) throw bad('Choose the first and last day');
    from = zoneTime(zone, +a[1], +a[2], +a[3], h, m);
    to = zoneTime(zone, +b[1], +b[2], +b[3] + 1, h, m);
    if (!(to > from)) throw bad('The last day is before the first day');
    if (to - from > 400 * 86400000) throw bad('Choose a period of up to 13 months');
    label = a[0] === b[0] ? a[0] : `${a[0]} to ${b[0]}`;
  } else {
    const days = RANGES[range];
    if (!days) throw bad('Unknown period');
    from = businessDayStart(settings, now, -(days - 1));
    to = new Date(today.getTime() + 86400000);
    label = LABELS[range];
  }
  const days = Math.max(1, Math.round((to - from) / 86400000));
  const ran = Math.min(to.getTime(), now.getTime()) - from.getTime();
  const prevFrom = new Date(from.getTime() - (to - from));
  const unit = days <= 1 ? 'hour' : days <= 31 ? 'day' : days <= 92 ? 'week' : 'month';
  return {
    settings, zone, range, label, days, unit, now,
    from, to,
    prevFrom,
    prevTo: from,
    prevUntil: ran > 0 ? new Date(prevFrom.getTime() + ran) : from,
    offsetMinutes: h * 60 + m,
  };
}

// SQL for the bucket a time falls in, on the restaurant's clock. Days, weeks and months follow
// the business day (a 1 am bill belongs to the evening before); hours are plain clock hours.
function bucketSql(column, unit) {
  // ($5 is named in both forms so the same list of values fits either query.)
  if (unit === 'hour') return `to_char(date_trunc('hour', (${column} AT TIME ZONE $4) + make_interval(mins => $5 * 0)), 'YYYY-MM-DD HH24:00')`;
  return `to_char(date_trunc('${unit}', (${column} AT TIME ZONE $4) - make_interval(mins => $5)), 'YYYY-MM-DD')`;
}

// Every hour of the day so far, and every day, week or month of the period, so quiet times show as zero.
function emptyBuckets(period, from, to) {
  const keys = [];
  const p = zoneParts(from, period.zone);
  const key = (month, day) => {
    const at = new Date(Date.UTC(p.year, month, day));
    return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
  };
  if (period.unit === 'hour') {
    const end = Math.min(to.getTime(), period.now.getTime());
    for (let t = from.getTime(); t < end; t += 3600000) {
      const q = zoneParts(new Date(t), period.zone);
      keys.push(`${q.year}-${pad(q.month)}-${pad(q.day)} ${pad(q.hour)}:00`);
    }
  } else if (period.unit === 'day') {
    for (let d = 0; d < period.days; d += 1) keys.push(key(p.month - 1, p.day + d));
  } else if (period.unit === 'week') {
    const monday = p.day - ((new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 6) % 7);
    for (let d = monday; d < p.day + period.days; d += 7) keys.push(key(p.month - 1, d));
  } else {
    const last = key(p.month - 1, p.day + period.days - 1);
    for (let m = p.month - 1; key(m, 1) <= last; m += 1) keys.push(key(m, 1));
  }
  return keys;
}

function fill(period, rows, blank, from = period.from, to = period.to) {
  const byKey = new Map(rows.map((r) => [r.bucket, r]));
  return [...new Set([...emptyBuckets(period, from, to), ...rows.map((r) => r.bucket)])].sort().map((bucket) => ({ ...blank, ...byKey.get(bucket), bucket }));
}

// Rows of several questions about the same steps, put together step by step.
function together(...lists) {
  const all = new Map();
  for (const row of lists.flat()) all.set(row.bucket, { ...all.get(row.bucket), ...row });
  return [...all.values()];
}
const stepArgs = (restaurantId, period, from, to) => [restaurantId, from, to, period.zone, period.offsetMinutes];

const head = (period) => ({ range: period.range, label: period.label, from: period.from, to: period.to, unit: period.unit, days: period.days, timezone: period.zone });
const PAID = `o.restaurant_id = $1 AND o.paid_at >= $2 AND o.paid_at < $3 AND o.status IN ('paid', 'closed')`;

// What was sold on paid bills, and the parties served per table per day (table orders only).
async function soldIn(restaurantId, from, to, days) {
  const args = [restaurantId, from, to];
  const items = (await db.query(
    `SELECT COALESCE(sum(i.qty), 0)::int AS items, COALESCE(sum(i.qty * i.unit_price), 0) AS revenue, count(DISTINCT o.id)::int AS bills
       FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${PAID} AND i.status = 'delivered'`,
    args
  )).rows[0];
  const turns = (await db.query(
    `SELECT count(*)::int AS parties,
            (SELECT count(*)::int FROM tables t WHERE t.restaurant_id = $1 AND t.active AND NOT t.archived AND t.parent_table_id IS NULL) AS tables
       FROM orders o WHERE ${PAID} AND o.type = 'dine_in' AND o.parent_order_id IS NULL`,
    args
  )).rows[0];
  return { ...items, turnover: turns.tables > 0 ? round2(turns.parties / turns.tables / days) : null };
}

// Paid bills step by step: how many, their value, what was given away, dishes and parties.
async function paidTrend(restaurantId, period, from = period.from, to = period.to) {
  const { rows } = await db.query(
    `SELECT ${bucketSql('o.paid_at', period.unit)} AS bucket, count(*)::int AS orders,
            COALESCE(sum(o.subtotal), 0) AS gross, COALESCE(sum(o.discount_amount), 0) AS discounts,
            COALESCE(sum(o.taxable), 0) AS net_sales, COALESCE(sum(o.tax_total), 0) AS tax,
            COALESCE(sum((SELECT sum(i.qty) FROM order_items i WHERE i.order_id = o.id AND i.status = 'delivered')), 0)::int AS items,
            count(*) FILTER (WHERE o.type = 'dine_in' AND o.parent_order_id IS NULL)::int AS parties
       FROM orders o WHERE ${PAID} GROUP BY 1 ORDER BY 1`,
    stepArgs(restaurantId, period, from, to)
  );
  return fill(period, rows, { orders: 0, gross: 0, discounts: 0, net_sales: 0, tax: 0, items: 0, parties: 0 }, from, to);
}
// The whole period before, for the dashed line of a chart; null when nothing was sold in it.
async function trendBefore(restaurantId, period) {
  const rows = await paidTrend(restaurantId, period, period.prevFrom, period.prevTo);
  return rows.some((r) => r.orders > 0) ? rows : null;
}

// GET /reports/overview — the headline numbers, the same numbers for the period before (only
// offered when that period had sales to compare with), and the trend.
router.get('/overview', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  const current = await kpis(restaurantId, period.from, period.to);
  const sold = await soldIn(restaurantId, period.from, period.to, period.days);
  const before = await kpis(restaurantId, period.prevFrom, period.prevUntil);
  const soldBefore = before.orders > 0 ? await soldIn(restaurantId, period.prevFrom, period.prevUntil, period.days) : null;
  res.json({
    period: head(period),
    kpis: { ...current, items_sold: sold.items, table_turnover: sold.turnover },
    // No made-up growth: without sales in the period before there is nothing to compare with.
    previous: soldBefore ? { ...before, items_sold: soldBefore.items, table_turnover: soldBefore.turnover } : null,
    trend: await paidTrend(restaurantId, period),
    previous_trend: await trendBefore(restaurantId, period),
  });
});

async function moneyIn(restaurantId, from, to) {
  const args = [restaurantId, from, to];
  const totals = (await db.query(
    `SELECT count(*)::int AS orders,
            COALESCE(sum(o.subtotal), 0) AS gross, COALESCE(sum(o.discount_amount), 0) AS discounts,
            COALESCE(sum(o.service_charge), 0) AS service_charge, COALESCE(sum(o.taxable), 0) AS taxable,
            COALESCE(sum(o.tax_total), 0) AS tax, COALESCE(sum(o.round_off), 0) AS round_off, COALESCE(sum(o.total), 0) AS billed
       FROM orders o WHERE ${PAID}`,
    args
  )).rows[0];
  const methods = (await db.query(
    `SELECT p.method,
            count(*) FILTER (WHERE p.kind = 'payment')::int AS payments,
            COALESCE(sum(p.amount) FILTER (WHERE p.kind = 'payment'), 0) AS amount,
            COALESCE(sum(p.amount) FILTER (WHERE p.kind = 'refund'), 0) AS refunds
       FROM payments p
      WHERE p.restaurant_id = $1 AND p.created_at >= $2 AND p.created_at < $3 AND p.status = 'successful'
      GROUP BY 1 ORDER BY 3 DESC`,
    args
  )).rows;
  const { refunds, net_sales } = await kpis(restaurantId, from, to);
  return { methods, totals: { ...totals, refunds, net_sales, collected: round2(methods.reduce((sum, r) => sum + r.amount - r.refunds, 0)) } };
}

// GET /reports/sales — revenue step by step, by payment method, by order type and over time.
router.get('/sales', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  const args = [restaurantId, period.from, period.to];
  const { totals, methods } = await moneyIn(restaurantId, period.from, period.to);
  const before = (await moneyIn(restaurantId, period.prevFrom, period.prevUntil)).totals;
  const byType = (await db.query(
    `SELECT o.type, count(*)::int AS orders, COALESCE(sum(o.taxable), 0) AS net_sales, COALESCE(sum(o.total), 0) AS billed
       FROM orders o WHERE ${PAID} GROUP BY 1 ORDER BY 3 DESC`,
    args
  )).rows;
  const collected = (await db.query(
    `SELECT ${bucketSql('p.created_at', period.unit)} AS bucket, COALESCE(sum(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END), 0) AS collected
       FROM payments p WHERE p.restaurant_id = $1 AND p.created_at >= $2 AND p.created_at < $3 AND p.status = 'successful' GROUP BY 1`,
    stepArgs(restaurantId, period, period.from, period.to)
  )).rows;
  const taxLines = (await db.query(
    `SELECT line ->> 'label' AS label, sum((line ->> 'amount')::numeric) AS amount
       FROM orders o, jsonb_array_elements(o.tax_lines) AS line
      WHERE ${PAID} GROUP BY 1 ORDER BY 1`,
    args
  )).rows;
  res.json({
    period: head(period),
    totals,
    previous: before.orders > 0 ? before : null,
    by_method: methods,
    by_type: byType,
    tax_lines: taxLines,
    trend: fill(period, together(await paidTrend(restaurantId, period), collected), { orders: 0, gross: 0, discounts: 0, net_sales: 0, tax: 0, collected: 0 }),
    previous_trend: await trendBefore(restaurantId, period),
  });
});

// GET /reports/menu — what sells and what does not, in the chosen period.
router.get('/menu', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  const args = [restaurantId, period.from, period.to];
  const sold = (await db.query(
    `SELECT i.menu_item_id AS id, max(i.name_snapshot) AS name, m.code, c.name AS category,
            sum(i.qty)::int AS qty, sum(i.qty * i.unit_price) AS revenue
       FROM order_items i
       JOIN orders o ON o.id = i.order_id
       JOIN menu_items m ON m.id = i.menu_item_id
       JOIN categories c ON c.id = m.category_id
      WHERE ${PAID} AND i.status = 'delivered'
      GROUP BY i.menu_item_id, m.code, c.name`,
    args
  )).rows;
  // On the menu now, and not sold once in the period. Kept apart from "sold least".
  const never = (await db.query(
    `SELECT m.id, m.name, m.code, c.name AS category, m.available
       FROM menu_items m JOIN categories c ON c.id = m.category_id
      WHERE m.restaurant_id = $1 AND m.deleted_at IS NULL AND c.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
                         WHERE i.menu_item_id = m.id AND ${PAID} AND i.status = 'delivered')
      ORDER BY c.sort, m.sort, m.id`,
    args
  )).rows;
  const onMenu = (await db.query('SELECT count(*)::int AS n FROM menu_items m JOIN categories c ON c.id = m.category_id WHERE m.restaurant_id = $1 AND m.deleted_at IS NULL AND c.deleted_at IS NULL', [restaurantId])).rows[0].n;
  const trend = (await db.query(
    `SELECT ${bucketSql('o.paid_at', period.unit)} AS bucket, sum(i.qty)::int AS items, sum(i.qty * i.unit_price) AS revenue,
            count(DISTINCT o.id)::int AS bills, count(DISTINCT i.menu_item_id)::int AS dishes
       FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE ${PAID} AND i.status = 'delivered' GROUP BY 1`,
    stepArgs(restaurantId, period, period.from, period.to)
  )).rows;
  const now = await soldIn(restaurantId, period.from, period.to, period.days);
  const before = await soldIn(restaurantId, period.prevFrom, period.prevUntil, period.days);
  const categories = new Map();
  for (const row of sold) {
    const c = categories.get(row.category) || { category: row.category, qty: 0, revenue: 0, items: 0 };
    c.qty += row.qty;
    c.revenue = round2(c.revenue + row.revenue);
    c.items += 1;
    categories.set(row.category, c);
  }
  const by = (key, dir = -1) => (a, b) => dir * (a[key] - b[key]) || a.name.localeCompare(b.name);
  res.json({
    period: head(period),
    // on_menu: the dishes on the menu now; bills: the paid bills they were sold on
    totals: { items_sold: sold.reduce((sum, r) => sum + r.qty, 0), revenue: round2(sold.reduce((sum, r) => sum + r.revenue, 0)), different_items: sold.length, on_menu: onMenu, bills: now.bills },
    previous: before.bills > 0 ? { items_sold: before.items, revenue: before.revenue, bills: before.bills } : null,
    trend: fill(period, trend, { items: 0, revenue: 0, bills: 0, dishes: 0 }),
    top_by_qty: sold.slice().sort(by('qty')).slice(0, 10),
    top_by_revenue: sold.slice().sort(by('revenue')).slice(0, 10),
    least_ordered: sold.slice().sort(by('qty', 1)).slice(0, 10),
    never_ordered: never,
    categories: [...categories.values()].sort((a, b) => b.revenue - a.revenue),
  });
});

// Orders are counted when they were taken, whether or not they are paid yet. Cancelled and merged ones are left out.
const TAKEN = `o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3 AND o.status NOT IN ('cancelled', 'merged')`;
const PREP = 'round(avg(extract(epoch FROM (i.ready_at - i.created_at)) / 60)::numeric, 1)';
const COOKED = `${TAKEN} AND i.ready_at IS NOT NULL AND i.status IN ('ready', 'delivered')`;
const TABLE_TIME = 'round(avg(extract(epoch FROM (o.paid_at - o.created_at)) / 60)::numeric, 0)';
const LEFT_TABLE = `${TAKEN} AND o.type = 'dine_in' AND o.paid_at IS NOT NULL`;

// How many orders were taken and cancelled, and how long the kitchen and the tables took.
//   Preparation time: from the dish reaching the kitchen to "ready". Dishes without both times
//   (older orders, or never cooked) are left out rather than guessed.
//   Table time: from the first dish sent to the bill being paid.
async function serviceIn(restaurantId, from, to) {
  const args = [restaurantId, from, to];
  const counts = (await db.query(
    `SELECT count(*) FILTER (WHERE o.status NOT IN ('cancelled', 'merged'))::int AS orders,
            count(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled
       FROM orders o WHERE o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3`,
    args
  )).rows[0];
  const prep = (await db.query(`SELECT ${PREP} AS minutes, count(*)::int AS dishes FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${COOKED}`, args)).rows[0];
  const table = (await db.query(`SELECT ${TABLE_TIME} AS minutes, count(*)::int AS tables FROM orders o WHERE ${LEFT_TABLE}`, args)).rows[0];
  return { ...counts, prep: prep.dishes > 0 ? prep : null, table_time: table.tables > 0 ? table : null };
}

// GET /reports/orders — when orders come, how long the kitchen and the tables take, the mix, and
// what was taken off or given back.
router.get('/orders', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  const args = [restaurantId, period.from, period.to];
  const steps = stepArgs(restaurantId, period, period.from, period.to);
  const byMinute = (await db.query(
    `SELECT (extract(hour FROM o.created_at AT TIME ZONE $4) * 60 + extract(minute FROM o.created_at AT TIME ZONE $4))::int AS minute, count(*)::int AS orders
       FROM orders o WHERE ${TAKEN} GROUP BY 1`,
    [...args, period.zone]
  )).rows;
  const byDay = (await db.query(
    `SELECT extract(isodow FROM (o.created_at AT TIME ZONE $4) - make_interval(mins => $5))::int AS day, count(*)::int AS orders
       FROM orders o WHERE ${TAKEN} GROUP BY 1 ORDER BY 1`,
    steps
  )).rows;
  const byType = (await db.query(
    `SELECT o.type, count(*)::int AS orders, count(*) FILTER (WHERE o.paid_at IS NOT NULL)::int AS paid,
            COALESCE(sum(o.taxable) FILTER (WHERE o.paid_at IS NOT NULL), 0) AS net_sales
       FROM orders o WHERE ${TAKEN} GROUP BY 1 ORDER BY 2 DESC`,
    args
  )).rows;
  const now = await serviceIn(restaurantId, period.from, period.to);
  const before = await serviceIn(restaurantId, period.prevFrom, period.prevUntil);
  const trend = together(
    (await db.query(`SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, count(*)::int AS orders FROM orders o WHERE ${TAKEN} GROUP BY 1`, steps)).rows,
    (await db.query(`SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, ${PREP} AS prep FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${COOKED} GROUP BY 1`, steps)).rows,
    (await db.query(`SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, ${TABLE_TIME} AS table_time FROM orders o WHERE ${LEFT_TABLE} GROUP BY 1`, steps)).rows
  );
  // Whole orders called off; dishes taken off an order after the kitchen had started; money given back.
  const cancelled = (await db.query(
    `SELECT count(DISTINCT o.id)::int AS count, COALESCE(sum(i.qty * i.unit_price), 0) AS amount
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
      WHERE o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3 AND o.status = 'cancelled'`,
    args
  )).rows[0];
  const voided = (await db.query(
    `SELECT COALESCE(sum(i.qty), 0)::int AS count, COALESCE(sum(i.qty * i.unit_price), 0) AS amount
       FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${TAKEN} AND i.status = 'cancelled'`,
    args
  )).rows[0];
  const refunded = (await db.query(
    `SELECT count(DISTINCT p.order_id)::int AS count, COALESCE(sum(p.amount), 0) AS amount
       FROM payments p WHERE p.restaurant_id = $1 AND p.created_at >= $2 AND p.created_at < $3 AND p.kind = 'refund' AND p.status = 'successful'`,
    args
  )).rows[0];
  const between = (test) => byMinute.reduce((sum, r) => sum + (test(r.minute) ? r.orders : 0), 0);
  const minuteOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: between((m) => Math.floor(m / 60) === hour) }));
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => ({ day: name, orders: byDay.find((r) => r.day === i + 1)?.orders || 0 }));
  const services = period.settings.services.map((s) => {
    const [a, b] = [minuteOf(s.from), minuteOf(s.to)];
    return { name: s.name, from: s.from, to: s.to, orders: between((m) => (b > a ? m >= a && m < b : m >= a || m < b)) };
  });
  const peakHour = hours.slice().sort((a, b) => b.orders - a.orders)[0];
  const peakDay = days.slice().sort((a, b) => b.orders - a.orders)[0];
  res.json({
    period: head(period),
    totals: { orders: now.orders, cancelled: now.cancelled },
    previous: before.orders > 0 ? before : null,
    trend: fill(period, trend, { orders: 0, prep: null, table_time: null }),
    peak_hour: peakHour.orders > 0 ? peakHour : null,
    peak_day: peakDay.orders > 0 && period.days > 1 ? peakDay : null,
    by_hour: hours,
    by_day: days,
    by_type: byType,
    services,
    taken_off: { cancelled, voided, refunded },
    prep: now.prep,
    table_time: now.table_time,
  });
});

// When people were signed in between two moments: id -> [[from, to], …]. Somebody with two phones is
// signed in once, not twice; a session whose screen is open now lasts until now, any other until it
// was ended or last seen.
async function signedIn(restaurantId, from, to, onlyUser = null) {
  const { rows } = await db.query(
    `SELECT s.id, s.user_id, s.created_at, s.ended_at, s.last_seen_at FROM sessions s
      WHERE s.restaurant_id = $1 AND s.created_at < $3 AND ($4::int IS NULL OR s.user_id = $4)
        AND (s.ended_at IS NULL OR s.ended_at > $2)
      ORDER BY s.user_id, s.created_at`,
    [restaurantId, from, to, onlyUser]
  );
  const now = Date.now();
  const people = new Map();
  for (const s of rows) {
    const until = s.ended_at ? s.ended_at.getTime() : ws.onlineSessions(s.user_id).has(s.id) ? now : s.last_seen_at.getTime();
    const a = Math.max(s.created_at.getTime(), from.getTime());
    const b = Math.min(until, to.getTime());
    if (b <= a) continue;
    const list = people.get(s.user_id) || [];
    const last = list[list.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else list.push([a, b]);
    people.set(s.user_id, list);
  }
  return people;
}
// The team step by step: how many waiters and chefs were signed in and for how many hours, the sales
// for every hour of a waiter, and how long the kitchen took. A step with only a few minutes of a waiter
// says nothing about sales per hour, so it is left empty.
async function teamTrend(restaurantId, period, rows) {
  const ids = (...roles) => rows.filter((r) => roles.includes(r.role)).map((r) => r.id);
  const here = await signedIn(restaurantId, period.from, period.to);
  const steps = emptyBuckets(period, period.from, period.to).map((bucket) => {
    const [y, m, d, h] = bucket.split(/[- :]/).map(Number);
    const hourly = period.unit === 'hour';
    return { bucket, at: zoneTime(period.zone, y, m, d, hourly ? h : Math.floor(period.offsetMinutes / 60), hourly ? 0 : period.offsetMinutes % 60).getTime() };
  });
  const hours = (id, i) => {
    const [a, b] = [steps[i].at, steps[i + 1]?.at ?? period.to.getTime()];
    return (here.get(id) || []).reduce((sum, [x, y]) => sum + Math.max(0, Math.min(y, b) - Math.max(x, a)), 0) / 3600000;
  };
  const args = stepArgs(restaurantId, period, period.from, period.to);
  const sales = new Map((await db.query(
    `SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, COALESCE(sum(o.taxable), 0) AS sales FROM orders o
      WHERE o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3 AND o.paid_at IS NOT NULL
        AND o.status NOT IN ('cancelled', 'merged') AND o.waiter_id = ANY($6::int[]) GROUP BY 1`,
    [...args, ids('waiter')]
  )).rows.map((r) => [r.bucket, Number(r.sales)]));
  const prep = new Map((await db.query(`SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, ${PREP} AS prep FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${COOKED} GROUP BY 1`, args)).rows.map((r) => [r.bucket, r.prep]));
  return steps.map(({ bucket }, i) => {
    const each = ids('waiter', 'chef').map((id) => hours(id, i));
    const waiters = ids('waiter').reduce((sum, id) => sum + hours(id, i), 0);
    return {
      bucket,
      people: each.filter((h) => h > 0).length,
      hours: Math.round(each.reduce((a, b) => a + b, 0) * 10) / 10,
      sales_per_hour: waiters >= 0.25 ? round2((sales.get(bucket) || 0) / waiters) : null,
      prep: prep.get(bucket) ?? null,
    };
  });
}
const hoursOf = (list) => (list ? Math.round(list.reduce((sum, [a, b]) => sum + b - a, 0) / 360000) / 10 : null);

async function staffRows(restaurantId, from, to, onlyUser = null) {
  const args = [restaurantId, from, to];
  const people = (await db.query(
    `SELECT id, name, role, active, image_id, deleted_at IS NOT NULL AS deleted FROM users
      WHERE restaurant_id = $1 AND role IN ('waiter', 'chef', 'cashier', 'manager', 'admin') AND ($2::int IS NULL OR id = $2)`,
    [restaurantId, onlyUser]
  )).rows;
  const taken = (await db.query(
    `SELECT o.waiter_id AS id, count(*)::int AS orders_handled,
            count(*) FILTER (WHERE o.status IN ('delivered', 'paid', 'closed'))::int AS orders_served,
            COALESCE(sum(o.taxable) FILTER (WHERE o.paid_at IS NOT NULL), 0) AS sales_handled
       FROM orders o
      WHERE o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3 AND o.status NOT IN ('cancelled', 'merged')
      GROUP BY 1`,
    args
  )).rows;
  const paid = (await db.query(
    `SELECT p.created_by AS id, COALESCE(sum(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END), 0) AS payments_collected
       FROM payments p
      WHERE p.restaurant_id = $1 AND p.created_at >= $2 AND p.created_at < $3 AND p.status = 'successful'
      GROUP BY 1`,
    args
  )).rows;
  const cooked = (await db.query(
    `SELECT i.ready_by AS id, sum(i.qty)::int AS items_prepared, count(DISTINCT i.kot_id)::int AS tickets_completed,
            round(avg(extract(epoch FROM (i.ready_at - i.created_at)) / 60)::numeric, 1) AS avg_prep_minutes
       FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE o.restaurant_id = $1 AND i.ready_at >= $2 AND i.ready_at < $3 AND i.ready_by IS NOT NULL AND i.status IN ('ready', 'delivered')
      GROUP BY 1`,
    args
  )).rows;
  const here = await signedIn(restaurantId, from, to, onlyUser);
  const find = (list, id) => list.find((r) => r.id === id) || {};
  return people.map((p) => ({
    ...p,
    orders_handled: 0, orders_served: 0, sales_handled: 0, payments_collected: 0, items_prepared: 0, tickets_completed: 0, avg_prep_minutes: null,
    ...find(taken, p.id), ...find(paid, p.id), ...find(cooked, p.id),
    hours: hoursOf(here.get(p.id)),
  }));
}

// GET /reports/staff — waiters ranked by the sales they handled, chefs by dishes prepared.
// Hours signed in are shown next to each, so a short shift is not read as poor work; so are the times
// they were signed in today, and the hours of the last seven days.
router.get('/staff', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  // Nobody reads the numbers of someone above them.
  const read = async (from, to) => (await staffRows(restaurantId, from, to)).filter((r) => numbersFor(req.user, r));
  const online = ws.onlineUsers(restaurantId);
  const starts = Array.from({ length: 7 }, (_, i) => businessDayStart(period.settings, period.now, i - 6));
  const dayEnd = new Date(starts[6].getTime() + 86400000);
  const week = await signedIn(restaurantId, starts[0], dayEnd);
  const inDay = (list, i) => list.map(([a, b]) => [Math.max(a, starts[i].getTime()), Math.min(b, (starts[i + 1] || dayEnd).getTime())]).filter(([a, b]) => b > a);
  const rows = (await read(period.from, period.to)).map((r) => {
    const list = week.get(r.id) || [];
    return { ...r, online: online.has(r.id), today: inDay(list, 6).map((x) => x.map((t) => new Date(t).toISOString())), week: starts.map((_, i) => hoursOf(inDay(list, i))) };
  });
  const worked = (r) => r.orders_handled > 0 || r.payments_collected > 0 || r.items_prepared > 0;
  const keep = (r) => (r.deleted || !r.active ? worked(r) : true);
  // The team's own numbers: hours of waiters and chefs, sales for every hour a waiter was signed in.
  const team = (list, prep) => {
    const of = (role, key) => list.filter((r) => r.role === role).reduce((sum, r) => sum + (r[key] || 0), 0);
    const waiterHours = of('waiter', 'hours');
    return { hours: Math.round((waiterHours + of('chef', 'hours')) * 10) / 10, sales_per_hour: waiterHours > 0 ? round2(of('waiter', 'sales_handled') / waiterHours) : null, prep_minutes: prep?.minutes ?? null };
  };
  const before = await read(period.prevFrom, period.prevUntil);
  const day = (at) => { const p = zoneParts(at, period.zone); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
  res.json({
    period: head(period),
    day: { from: starts[6], to: dayEnd, now: period.now },
    week_days: starts.map(day),
    team: team(rows, (await serviceIn(restaurantId, period.from, period.to)).prep),
    trend: await teamTrend(restaurantId, period, rows),
    previous: before.some(worked) ? team(before, (await serviceIn(restaurantId, period.prevFrom, period.prevUntil)).prep) : null,
    waiters: rows.filter((r) => r.role === 'waiter' && keep(r)).sort((a, b) => b.sales_handled - a.sales_handled || b.orders_handled - a.orders_handled || a.name.localeCompare(b.name)),
    chefs: rows.filter((r) => r.role === 'chef' && keep(r)).sort((a, b) => b.items_prepared - a.items_prepared || a.name.localeCompare(b.name)),
    counter: rows.filter((r) => ['cashier', 'manager', 'admin'].includes(r.role) && r.payments_collected !== 0).sort((a, b) => b.payments_collected - a.payments_collected),
  });
});

// GET /reports/staff/:id — one person over the period: numbers, trend, what they did, hours.
router.get('/staff/:id', async (req, res) => {
  const period = await readPeriod(req);
  const { restaurantId } = req.user;
  const id = Number(req.params.id);
  const [person] = await staffRows(restaurantId, period.from, period.to, id);
  if (!person || !numbersFor(req.user, person)) throw new AppError(404, 'no_user', 'No such person');
  const args = [restaurantId, period.from, period.to, period.zone, period.offsetMinutes, id];
  const trend = person.role === 'chef'
    ? (await db.query(
        `SELECT ${bucketSql('i.ready_at', period.unit)} AS bucket, sum(i.qty)::int AS value
           FROM order_items i JOIN orders o ON o.id = i.order_id
          WHERE o.restaurant_id = $1 AND i.ready_at >= $2 AND i.ready_at < $3 AND i.ready_by = $6 AND i.status IN ('ready', 'delivered')
          GROUP BY 1 ORDER BY 1`,
        args
      )).rows
    : (await db.query(
        `SELECT ${bucketSql('o.created_at', period.unit)} AS bucket, count(*)::int AS value
           FROM orders o
          WHERE o.restaurant_id = $1 AND o.created_at >= $2 AND o.created_at < $3 AND o.waiter_id = $6 AND o.status NOT IN ('cancelled', 'merged')
          GROUP BY 1 ORDER BY 1`,
        args
      )).rows;
  const activity = (await db.query(
    `SELECT l.id, l.action, l.entity, l.entity_id, l.at, l.old, l.new, l.reason, l.refs
       FROM audit_logs l
      WHERE l.restaurant_id = $1 AND l.user_id = $4 AND l.at >= $2 AND l.at < $3
      ORDER BY l.id DESC LIMIT 60`,
    [restaurantId, period.from, period.to, id]
  )).rows;
  const sessions = (await db.query(
    `SELECT id, device, created_at, last_seen_at, ended_at FROM sessions
      WHERE user_id = $1 AND created_at < $3 AND COALESCE(ended_at, last_seen_at) > $2
      ORDER BY created_at DESC LIMIT 30`,
    [id, period.from, period.to]
  )).rows;
  res.json({
    period: head(period),
    person,
    trend_label: person.role === 'chef' ? 'Dishes prepared' : 'Orders taken',
    trend: fill(period, trend, { value: 0 }),
    activity,
    sessions,
  });
});

// GET /reports/daily?from=&to= — the short daily report of version 1, kept for apps not yet updated.
router.get('/daily', async (req, res) => {
  const from = new Date(req.query.from);
  const to = new Date(req.query.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw bad('Choose a day');
  const args = [req.user.restaurantId, from.toISOString(), to.toISOString()];
  const sales = await db.query(
    `SELECT count(*)::int AS orders, COALESCE(sum(o.total), 0) AS total, COALESCE(sum(o.discount_amount), 0) AS discounts FROM orders o WHERE ${PAID}`,
    args
  );
  const byMethod = await db.query(`SELECT o.payment_method AS method, count(*)::int AS orders, sum(o.total) AS total FROM orders o WHERE ${PAID} GROUP BY 1 ORDER BY 3 DESC`, args);
  const byType = await db.query(`SELECT o.type, count(*)::int AS orders, sum(o.total) AS total FROM orders o WHERE ${PAID} GROUP BY 1 ORDER BY 3 DESC`, args);
  const topItems = await db.query(
    `SELECT i.name_snapshot AS name, sum(i.qty)::int AS qty, sum(i.qty * i.unit_price) AS total
       FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE ${PAID} AND i.status = 'delivered' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
    args
  );
  const open = await db.query(
    `SELECT count(*)::int AS orders, COALESCE(sum(total), 0) AS total FROM orders WHERE restaurant_id = $1 AND status NOT IN ('paid', 'closed', 'cancelled', 'merged')`,
    [req.user.restaurantId]
  );
  res.json({ sales: sales.rows[0], byMethod: byMethod.rows, byType: byType.rows, topItems: topItems.rows, open: open.rows[0], log: [] });
});

module.exports = router;
