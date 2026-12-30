// Shared by the report screens: the date choices, the query they turn into, and chart labels.
// Every number comes added up from the server, in the restaurant's own business day and time zone.

import { duration } from './format';

export const RANGES = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: '3m', label: '3 Months' },
  { key: '1y', label: '1 Year' },
  { key: 'custom', label: 'Custom' },
];

// period: { range, from?, to? } with from/to as YYYY-MM-DD for a custom range.
export const periodQuery = (period) =>
  period.range === 'custom' ? `range=custom&from=${period.from}&to=${period.to}` : `range=${period.range}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-10-09 19:00" -> "7p"; "2026-10-09" -> "9" (days), "9 Oct" (weeks), "Oct" (months).
export function bucketLabel(bucket, unit) {
  const [date, time] = bucket.split(' ');
  const [, month, day] = date.split('-').map(Number);
  if (unit === 'hour') {
    const hour = Number(time.slice(0, 2));
    return `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`;
  }
  if (unit === 'month') return MONTHS[month - 1];
  if (unit === 'week') return `${day} ${MONTHS[month - 1]}`;
  return String(day);
}

// The same bucket in full, for a screen reader and for lists: "9 Oct", "9 Oct, 7 PM".
export function bucketName(bucket, unit) {
  const [date, time] = bucket.split(' ');
  const [, month, day] = date.split('-').map(Number);
  if (unit === 'month') return `${MONTHS[month - 1]} ${date.slice(0, 4)}`;
  const base = `${day} ${MONTHS[month - 1]}`;
  if (unit === 'hour') return `${base}, ${hourName(Number(time.slice(0, 2)))}`;
  return unit === 'week' ? `Week of ${base}` : base;
}

export const hourName = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

// How a number moved against the period before. Null when there is nothing to compare with:
// the screens then say "Not enough data" instead of inventing a percentage.
export function change(current, previous) {
  if (previous == null || !(Number(previous) > 0)) return null;
  const pct = ((Number(current) - Number(previous)) / Number(previous)) * 100;
  const flat = Math.abs(pct) < 0.5;
  return { pct: Math.round(Math.abs(pct)), up: flat || pct > 0, flat };
}
// The same in a small space: "↑ 12%".
export const arrow = ({ pct, up, flat }) => (flat ? 'Same' : `${up ? '↑' : '↓'} ${pct}%`);
// And read out: "up 12%".
export const inWords = (text) => text?.replace('↑', 'up').replace('↓', 'down');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const parts = (bucket) => {
  const [year, month, day] = bucket.slice(0, 10).split('-').map(Number);
  return { year, month: MONTHS[month - 1], day, weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] };
};
// The steps of a wide chart: "7p", "Thu" (a week), "24 Nov", "Nov"; and in full for its label.
export function axisLabel(bucket, unit, days) {
  if (unit !== 'day') return bucketLabel(bucket, unit);
  const d = parts(bucket);
  return days <= 7 ? d.weekday : `${d.day} ${d.month}`;
}
export function axisName(bucket, unit) {
  if (unit === 'hour') return hourSpan(Number(bucket.slice(11, 13)));
  if (unit !== 'day') return bucketName(bucket, unit);
  const d = parts(bucket);
  return `${d.weekday}, ${d.day} ${d.month}`;
}
// 21 -> "9 – 10 PM"
export const hourSpan = (hour) => {
  const next = (hour + 1) % 24;
  return hour < 12 === next < 12 ? `${hour % 12 || 12} – ${hourName(next)}` : `${hourName(hour)} – ${hourName(next)}`;
};

// A moment of the last business day of a period (which ends when the next one begins, perhaps at six
// in the morning).
export const lastDay = (period) => new Date(period.to).getTime() - 23 * 3600000;

// The days a report covers, on the restaurant's calendar: "24 Nov – 23 Dec 2026".
export function periodDates(period) {
  const show = (at, more) => new Date(at).toLocaleDateString('en-GB', { timeZone: period.timezone, day: 'numeric', month: 'short', ...more });
  const last = lastDay(period);
  if (period.days <= 1) return show(period.from, { weekday: 'short', year: 'numeric' });
  const [a, b] = [show(period.from, { year: 'numeric' }), show(last, { year: 'numeric' })];
  const first = a.slice(-8) === b.slice(-8) ? a.split(' ')[0] : a.slice(-4) === b.slice(-4) ? a.slice(0, -5) : a;
  return `${first} – ${b}`;
}

// What a number is held against, in words.
const VERSUS = { today: 'vs yesterday by now', '7d': 'vs previous 7 days', '30d': 'vs previous 30 days', '3m': 'vs previous 3 months', '1y': 'vs previous year' };
export const versus = (period) => VERSUS[period.range] ?? (period.days === 1 ? 'vs the day before' : `vs the ${period.days} days before`);

// How a number moved, for a line under it: { text: '+12.4%', good }. good is null when it hardly moved.
//   less  a fall is good news (discounts, minutes);  minutes  said in minutes, not in per cent;
//   neither  up or down is no news in itself (hours signed in)
export function moved(now, before, { less, minutes, neither } = {}) {
  if (now == null || before == null) return null;
  const by = Number(now) - Number(before);
  if (minutes) {
    const m = Math.round(by);
    return { text: m === 0 ? 'Same' : `${m > 0 ? '+' : '−'}${Math.abs(m)} min`, good: m === 0 ? null : less ? m < 0 : m > 0 };
  }
  if (!(Number(before) > 0)) return null;
  const pct = (by / Number(before)) * 100;
  if (Math.abs(pct) < 0.05) return { text: 'Same', good: null };
  const size = Math.abs(pct);
  const text = pct >= 900 ? `${Math.round(Number(now) / Number(before))}×` : `${pct > 0 ? '+' : '−'}${size >= 100 ? Math.round(size) : size.toFixed(1).replace(/\.0$/, '')}%`;
  return { text, good: neither ? null : less ? pct < 0 : pct > 0 };
}

// "9 Oct 2026", and "24 Nov – 23 Dec 2026" for the days from one to another (YYYY-MM-DD).
export const dayWords = (day, { year = true } = {}) => { const d = parts(day); return `${d.day} ${d.month}${year ? ` ${d.year}` : ''}`; };
export const spanWords = (from, to) => (from === to ? dayWords(from) : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} – ${dayWords(to)}` : `${dayWords(from, { year: from.slice(0, 4) !== to.slice(0, 4) })} – ${dayWords(to)}`);

export const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

// YYYY-MM-DD of a day `offset` days from today, on the phone's calendar.
export function dayString(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The hour the restaurant's day begins (6), on its own clock.
export const startHour = (period) => Number(new Date(period.from).toLocaleString('en-GB', { timeZone: period.timezone, hour: '2-digit', hourCycle: 'h23' })) || 0;

// The hours with something in them, in the order of the restaurant's day: one in the morning comes
// after eleven at night. rows: [{ hour, orders }] for 0 to 23.
export function busyHours(rows, period) {
  const start = startHour(period);
  const day = Array.from({ length: 24 }, (_, i) => rows[(start + i) % 24]);
  const used = day.map((r, i) => (r.orders > 0 ? i : -1)).filter((i) => i >= 0);
  return used.length ? day.slice(used[0], used[used.length - 1] + 1) : [];
}

// Minutes in words; what took less than half a minute is not "0 min".
export const minuteWords = (m) => (m < 0.5 ? '<1 min' : duration(m));

// "12:00" to "15:30" -> "12 – 3:30 PM"
export function serviceWords(from, to) {
  const say = (time, half) => {
    const [h, m] = time.split(':').map(Number);
    return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${half ? (h < 12 ? ' AM' : ' PM') : ''}`;
  };
  const same = Number(from.slice(0, 2)) < 12 === Number(to.slice(0, 2)) < 12;
  return `${say(from, !same)} – ${say(to, true)}`;
}
