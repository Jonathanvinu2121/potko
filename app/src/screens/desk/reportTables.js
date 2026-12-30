// The tables of each report, for a spreadsheet. Amounts are plain numbers, so they can be added up.
import { saveCsv } from '../../lib/csv';
import { TYPE_LABEL, methodLabel } from '../../lib/orders';
import { hourSpan, lastDay, periodDates } from '../../lib/reports';
import { ROLE_LABEL } from '../../lib/roles';

const n2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const STEP = { hour: 'Hour', day: 'Day', week: 'Week from', month: 'Month from' };
const type = (x) => TYPE_LABEL[x.type] ?? x.type;

const TREND = [['Bills', 'orders'], ['Gross sales', 'gross'], ['Discounts', 'discounts'], ['Net sales', 'net_sales'], ['Tax', 'tax'], ['Items', 'items']];
const trend = (report, title, columns) => ({ title, head: [STEP[report.period.unit], ...columns.map(([label]) => label)], rows: report.trend.map((r) => [r.bucket, ...columns.map(([, key]) => (r[key] == null ? '' : n2(r[key])))]) });
const beside = (rows, previous) => ({ title: 'Numbers', head: ['', 'This period', 'Period before'], rows: rows.map(([label, now, before]) => [label, now == null ? '' : n2(now), previous && before != null ? n2(before) : '']) });
const DISH = ['Dish', 'Item ID', 'Category', 'Sold', 'Revenue'];
const dish = (r) => [r.name, r.code, r.category, r.qty, n2(r.revenue)];

export const reportTables = {
  overview: ({ overview: o }) => {
    const p = o.previous;
    return [
      beside([['Net sales', o.kpis.net_sales, p?.net_sales], ['Paid bills', o.kpis.orders, p?.orders], ['Average order value', o.kpis.average_order, p?.average_order], ['Discounts given', o.kpis.discounts, p?.discounts], ['Refunds', o.kpis.refunds, p?.refunds], ['Items sold', o.kpis.items_sold, p?.items_sold], ['Parties per table per day', o.kpis.table_turnover, p?.table_turnover]], p),
      trend(o, 'Over time', TREND),
    ];
  },
  sales: ({ sales: s }) => {
    const [a, p] = [s.totals, s.previous];
    return [
      beside([['Paid bills', a.orders, p?.orders], ['Gross sales', a.gross, p?.gross], ['Discounts', a.discounts, p?.discounts], ['Service charge', a.service_charge, p?.service_charge], ['Taxable value', a.taxable, p?.taxable], ['Tax', a.tax, p?.tax], ['Round off', a.round_off, p?.round_off], ['Billed', a.billed, p?.billed], ['Refunds', a.refunds, p?.refunds], ['Net sales, less refunds', a.net_sales, p?.net_sales], ['Collected', a.collected, p?.collected]], p),
      { title: 'Tax', head: ['Tax', 'Amount'], rows: s.tax_lines.map((x) => [x.label, n2(x.amount)]) },
      { title: 'Payment methods', head: ['Method', 'Payments', 'Taken', 'Refunds', 'Collected'], rows: s.by_method.map((m) => [methodLabel(m.method), m.payments, n2(m.amount), n2(m.refunds), n2(m.amount - m.refunds)]) },
      { title: 'Order types', head: ['Type', 'Bills', 'Net sales', 'Billed'], rows: s.by_type.map((x) => [type(x), x.orders, n2(x.net_sales), n2(x.billed)]) },
      trend(s, 'Over time', [...TREND.slice(0, 5), ['Collected', 'collected']]),
    ];
  },
  menu: ({ menu: m }) => [
    beside([['Items sold', m.totals.items_sold, m.previous?.items_sold], ['Menu revenue', m.totals.revenue, m.previous?.revenue], ['Paid bills', m.totals.bills, m.previous?.bills], ['Different dishes sold', m.totals.different_items], ['Dishes on the menu', m.totals.on_menu]], m.previous),
    { title: 'Categories', head: ['Category', 'Sold', 'Revenue', 'Dishes sold'], rows: m.categories.map((c) => [c.category, c.qty, n2(c.revenue), c.items]) },
    { title: 'Top dishes by quantity', head: DISH, rows: m.top_by_qty.map(dish) },
    { title: 'Top dishes by revenue', head: DISH, rows: m.top_by_revenue.map(dish) },
    { title: 'Least ordered', head: DISH, rows: m.least_ordered.map(dish) },
    { title: 'Never ordered', head: ['Dish', 'Item ID', 'Category', 'On sale'], rows: m.never_ordered.map((r) => [r.name, r.code, r.category, r.available ? 'Yes' : 'No']) },
  ],
  orders: ({ orders: o }) => [
    beside([['Orders taken', o.totals.orders, o.previous?.orders], ['Orders cancelled', o.totals.cancelled, o.previous?.cancelled], ['Average prep time, minutes', o.prep?.minutes, o.previous?.prep?.minutes], ['Average table time, minutes', o.table_time?.minutes, o.previous?.table_time?.minutes]], o.previous),
    { title: 'By hour', head: ['Hour', 'Orders'], rows: o.by_hour.map((h) => [hourSpan(h.hour), h.orders]) },
    { title: 'By day of the week', head: ['Day', 'Orders'], rows: o.by_day.map((d) => [d.day, d.orders]) },
    { title: 'Order types', head: ['Type', 'Orders', 'Paid', 'Net sales'], rows: o.by_type.map((x) => [type(x), x.orders, x.paid, n2(x.net_sales)]) },
    { title: 'Taken off', head: ['', 'Count', 'Amount'], rows: [['Cancelled orders', 'cancelled'], ['Voided dishes', 'voided'], ['Refunded bills', 'refunded']].map(([label, key]) => [label, o.taken_off[key].count, n2(o.taken_off[key].amount)]) },
  ],
  staff: ({ staff: s }) => [
    { title: 'Waiters', head: ['Name', 'Hours signed in', 'Orders', 'Served', 'Sales', 'Collected', 'Sales per hour'], rows: s.waiters.map((w) => [w.name, w.hours ?? '', w.orders_handled, w.orders_served, n2(w.sales_handled), n2(w.payments_collected), w.hours > 0 ? n2(w.sales_handled / w.hours) : '']) },
    { title: 'Chefs', head: ['Name', 'Hours signed in', 'Dishes', 'Tickets', 'Average prep, minutes', 'Dishes per hour'], rows: s.chefs.map((c) => [c.name, c.hours ?? '', c.items_prepared, c.tickets_completed, c.avg_prep_minutes ?? '', c.hours > 0 ? n2(c.items_prepared / c.hours) : '']) },
    { title: 'Counter', head: ['Name', 'Role', 'Hours signed in', 'Collected'], rows: s.counter.map((c) => [c.name, ROLE_LABEL[c.role], c.hours ?? '', n2(c.payments_collected)]) },
  ],
};

const day = (iso, zone) => new Date(iso).toLocaleDateString('en-GB', { timeZone: zone }).split('/').reverse().join('-');
const file = (words) => words.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "spice-hub-sales-2026-11-24-to-2026-12-23.csv"; the first lines say whose numbers they are and when.
export function saveReport(name, period, restaurant, tables) {
  const from = day(period.from, period.timezone);
  const to = day(lastDay(period), period.timezone);
  const head = { title: `${restaurant?.name ?? 'POTKO'}: ${name} report`, rows: [['Period', periodDates(period)], ['Saved', new Date().toLocaleString('en-GB', { timeZone: period.timezone, dateStyle: 'medium', timeStyle: 'short' })]] };
  return saveCsv(`${file(`${restaurant?.name ?? 'potko'} ${name} ${from}`)}${from === to ? '' : `-to-${to}`}.csv`, [head, ...tables.filter((x) => x.rows.length)]);
}
