// The form of a person on the staff, the same on a phone and on a desktop: what it starts with, what
// is still wrong with it, and what is sent to the server.
import { SENIOR } from '../store/staff';

export const LOGIN = /^[A-Za-z0-9._@+-]{3,60}$/;
export const ROLE_ORDER = ['waiter', 'chef', 'cashier', 'manager', 'admin'];
export const LIMITS = [0, 3, 5, 10, 15, 20];
export const PAYMENT = {
  take: { title: 'Can take payment', text: 'Makes the bill and takes payment directly' },
  close: { title: 'Close table only', text: 'Closes the table; a manager or cashier takes the payment' },
  none: { title: 'No access', text: 'Cannot close the table or take payment' },
};

// The ids from the first to the last table of a range, in the area's own order.
export function rangeIds(tables, from, to) {
  const a = tables.findIndex((x) => x.id === from);
  const b = tables.findIndex((x) => x.id === to);
  if (a < 0 || b < 0) return [];
  return tables.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.id);
}

// What the server keeps for a waiter: nothing at all means every area and table, now and later.
export function accessBody(areas, tables, rules) {
  const on = areas.filter((a) => rules[a.id]?.on);
  if (on.length === areas.length && on.every((a) => rules[a.id].mode === 'all')) return {};
  const out = {};
  for (const area of on) {
    const rule = rules[area.id];
    const mine = tables.filter((x) => x.area_id === area.id);
    if (rule.mode === 'tables') out[area.id] = { mode: 'tables', tables: rule.tables };
    else if (rule.mode === 'range') out[area.id] = { mode: 'tables', tables: rangeIds(mine, rule.from, rule.to), from: rule.from, to: rule.to };
    else out[area.id] = { mode: 'all' };
  }
  return { areas: out };
}

// The form's rules from what is saved for a person (or everything, for a new one).
export function rulesFrom(areas, saved) {
  const given = saved?.areas || {};
  const everywhere = Object.keys(given).length === 0;
  return Object.fromEntries(
    areas.map((area) => {
      const rule = given[area.id];
      if (everywhere || !rule) return [area.id, { on: everywhere, mode: 'all', tables: [], from: null, to: null }];
      const ranged = rule.mode === 'tables' && Number.isInteger(rule.from) && Number.isInteger(rule.to);
      return [area.id, { on: true, mode: rule.mode === 'tables' ? (ranged ? 'range' : 'tables') : 'all', tables: rule.tables || [], from: rule.from ?? null, to: rule.to ?? null }];
    })
  );
}

// Dining areas grouped by floor. With one floor there is a single group with no name.
export function floorsOf(areas) {
  const groups = [];
  for (const area of areas) {
    let group = groups.find((g) => g.id === area.floor_id);
    if (!group) groups.push((group = { id: area.floor_id, name: area.floor_name, areas: [] }));
    group.areas.push(area);
  }
  return groups.length > 1 ? groups : [{ id: null, name: null, areas }];
}

// The tables of an area that are theirs.
export function includedTables(area, tables, rules) {
  const rule = rules[area.id];
  const mine = tables.filter((x) => x.area_id === area.id);
  if (!rule?.on) return [];
  if (rule.mode === 'all') return mine;
  const ids = rule.mode === 'tables' ? rule.tables : rangeIds(mine, rule.from, rule.to);
  return mine.filter((x) => ids.includes(x.id));
}

export function startStaff(user, areas) {
  if (!user) return { name: '', login_id: '', phone: '', email: '', password: '', image_id: null, role: 'waiter', active: true, rules: rulesFrom(areas, null), payment: 'take', prices: true, terminals: [], limit: 3, custom: false, customText: '', reports: true, approvals: true };
  const limit = Number(user.discount_limit ?? user.discount_limit_pct ?? 3);
  const custom = !LIMITS.includes(limit);
  return {
    name: user.name, login_id: user.login_id, phone: user.phone ?? '', email: user.email ?? '', password: '', image_id: user.image_id, role: user.role, active: user.active,
    rules: rulesFrom(areas, user.role === 'waiter' ? user.access : null),
    payment: user.payment_access ?? (user.can_collect_payment === false ? 'close' : 'take'),
    prices: user.permissions?.['prices.view'] !== false,
    terminals: user.terminals ?? [], limit, custom, customText: custom ? String(limit) : '',
    reports: user.permissions?.['reports.view'] !== false,
    approvals: user.permissions?.['approvals.decide'] !== false,
  };
}

export const limitWrong = (form) => form.custom && !(/^\d{1,3}(\.\d{1,2})?$/.test(form.customText.trim()) && Number(form.customText) <= 100);
// A waiter who does not take payment never sees an amount: their prices are not a choice.
export const neverSeesPrices = (form) => form.role === 'waiter' && form.payment !== 'take';

// Why a part cannot be left yet, or null when it is complete.
export function staffProblem(key, form, { id, areas, tables }) {
  const on = areas.filter((a) => form.rules[a.id]?.on);
  if (key === 'basic') {
    return !form.name.trim() ? 'Enter their full name'
      : !LOGIN.test(form.login_id.trim()) ? 'The Staff ID is 3 to 60 letters, digits, dots or dashes. An email address works too.'
        : !id && form.password.length < 6 ? 'The password needs at least 6 characters'
          : null;
  }
  if (key === 'areas') return areas.length > 0 && on.length === 0 ? 'Choose at least one dining area' : null;
  if (key === 'tables') {
    const empty = on.find((a) => form.rules[a.id].mode !== 'all' && includedTables(a, tables, form.rules).length === 0);
    return empty ? `Choose the tables of ${empty.name}` : null;
  }
  if (key === 'payment' || (key === 'prices' && form.role === 'cashier')) return limitWrong(form) ? 'Enter a discount limit from 0 to 100%' : null;
  if (key === 'terminals') return form.terminals.length === 0 ? 'Choose at least one kitchen' : null;
  return null;
}

export function staffBody(form, { id, myself, isAdmin, areas, tables }) {
  const body = { name: form.name, login_id: form.login_id.trim(), phone: form.phone, email: form.email, image_id: form.image_id, role: form.role };
  if (!id) body.password = form.password;
  if (form.role === 'waiter') {
    body.access = accessBody(areas, tables, form.rules);
    body.payment_access = form.payment;
  }
  if (form.role === 'chef') body.terminals = form.terminals;
  if (form.role === 'waiter' || form.role === 'cashier') {
    body.discount_limit_pct = form.limit;
    body.permissions = { 'prices.view': form.prices };
  }
  if (form.role === 'manager' && isAdmin) {
    body.permissions = { 'reports.view': form.reports, 'overview.view': form.reports, 'approvals.decide': form.approvals };
  }
  if (id && !myself) body.active = form.active;
  if (myself) delete body.role;
  return body;
}

// The roles this person may give: only an admin makes a manager or an admin.
export const rolesFor = (form, isAdmin) => ROLE_ORDER.filter((role) => role !== 'admin' || isAdmin || form.role === 'admin');
export const roleLocked = (role, form, { myself, isAdmin }) => !!myself || (SENIOR.includes(role) && !isAdmin && form.role !== role);
