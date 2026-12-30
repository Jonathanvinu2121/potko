// What happened on a person's account and what they asked for, in words, a day at a time: the
// activity of a profile (boards M11d and Staff detail).
import { accountEvent } from './audit';
import { money, plural, tableName } from './format';
import { ROLE_LABEL } from './roles';

// The last 30 days, in the phone's own time.
export function lastMonth() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 29);
  return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(new Date().toISOString())}`;
}

export const PAYMENT = { take: 'Can take payment', close: 'Close table only', none: 'No access' };

// What a request they made says in their activity (board M11d): Asked 10% discount · Table 10.
function requestTitle(r) {
  const p = r.payload || {};
  const qty = p.qty ?? r.item_qty ?? 1;
  const place = r.table_label ? tableName(r.table_label) : `Order #${r.order_number}`;
  const what =
    r.type === 'discount'
      ? p.value == null && p.pct == null
        ? 'Asked a discount'
        : `Asked ${p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} discount`
      : r.type === 'refund'
        ? `Asked a refund${p.amount != null ? ` of ${money(p.amount)}` : ''}`
        : `Asked to ${r.type === 'void' ? 'void' : 'cancel'} ${plural(qty, 'item')}`;
  return `${what} · ${place}`;
}
const REQUEST_LOOK = {
  discount: { glyph: 'tag', tone: 'primaryTint', color: 'primary' },
  cancel: { glyph: 'close', tone: 'errorTint', color: 'errorText' },
  void: { glyph: 'receipt-x', tone: 'voidTint', color: 'voidInk' },
  refund: { glyph: 'cash', tone: 'errorTint', color: 'errorText' },
};
// The square beside an account event: a sign-in plain, a change grey, a lock-out red.
function accountLook(entry) {
  const n = entry.new || {};
  if (entry.action === 'session.login') return { glyph: 'sign-in', tone: 'fill', color: 'text' };
  if (/logout|revoke/.test(entry.action)) return { glyph: 'sign-out', tone: 'track', color: 'textSecondary' };
  if (/failed|delete/.test(entry.action) || n.active === false) return { glyph: 'user-off', tone: 'errorTint', color: 'errorText' };
  if (n.active === true) return { glyph: 'user', tone: 'successTint', color: 'successText' };
  if (n.password) return { glyph: 'lock', tone: 'track', color: 'textSecondary' };
  if (n.payment_access || n.can_collect_payment !== undefined) return { glyph: 'money', tone: 'track', color: 'textSecondary' };
  if (n.access) return { glyph: 'layers', tone: 'track', color: 'textSecondary' };
  if (n.terminals) return { glyph: 'kitchen', tone: 'track', color: 'textSecondary' };
  if (n.permissions) return { glyph: 'shield', tone: 'track', color: 'textSecondary' };
  return { glyph: 'user', tone: 'track', color: 'textSecondary' };
}
// Today, Yesterday, 2 Dec
function dayOf(iso) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

//   data  GET /users/:id;  → [{ day, list: [{ key, at, title, look: { glyph, tone, color } }] }], newest first
export function activityDays({ user: person, activity, requests }) {
  const byOther = (entry) => (entry.user_id && entry.user_id !== person.id ? (entry.by_name === ROLE_LABEL[entry.by_role] ? entry.by_name : entry.by_name || ROLE_LABEL[entry.by_role] || 'staff') : null);
  const events = [
    ...activity.map((entry) => {
      const n = entry.new || {};
      const device = entry.action === 'session.login' && n.device && !/unknown/i.test(n.device) ? n.device : null;
      const base = entry.action === 'user.edit' && n.payment_access ? `Payment set to ${PAYMENT[n.payment_access] ?? n.payment_access}` : accountEvent(entry).title;
      const by = byOther(entry);
      return { key: `a${entry.id}`, at: entry.at, title: `${base}${device ? ` on ${device}` : ''}${by ? ` · by ${by}` : ''}`, look: accountLook(entry) };
    }),
    ...(requests ?? []).map((r) => ({ key: `r${r.id}`, at: r.created_at, title: requestTitle(r), look: REQUEST_LOOK[r.type] ?? REQUEST_LOOK.discount })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const days = [];
  for (const e of events) {
    const day = dayOf(e.at);
    if (days.length && days[days.length - 1].day === day) days[days.length - 1].list.push(e);
    else days.push({ day, list: [e] });
  }
  return days;
}
