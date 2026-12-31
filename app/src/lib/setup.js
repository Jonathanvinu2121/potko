// Setting up a new restaurant, step by step (app/(setup)): the steps, what each one says about itself in
// the list, what it suggests, and what it sends to the server (server/src/routes/setup.js).
import { plural } from './format';
import { METHODS } from './orders';
import { ROLE_LABEL } from './roles';
import { showCode } from './start';

export const STEPS = [
  { key: 'restaurant', title: 'Your restaurant', short: 'Restaurant', glyph: 'store', about: 'Address, phone and GSTIN for the bill', path: '/setting-up/restaurant' },
  { key: 'tables', title: 'Tables', short: 'Tables', glyph: 'tables', about: 'Your dining areas and their tables', path: '/setting-up/tables' },
  { key: 'menu', title: 'Menu', short: 'Menu', glyph: 'menu-card', about: 'Your dishes and their prices', path: '/setting-up/menu' },
  { key: 'kitchens', title: 'Kitchens', short: 'Kitchens', glyph: 'kitchen', about: 'Where each dish is cooked', path: '/setting-up/kitchens' },
  { key: 'staff', title: 'Staff', short: 'Staff', glyph: 'users', about: 'Who works here, and their sign-in', path: '/setting-up/staff' },
  { key: 'billing', title: 'Bills and payment', short: 'Bills', glyph: 'receipt', about: 'Tax, and how guests pay', path: '/setting-up/billing' },
];
export const stepOf = (key) => STEPS.find((s) => s.key === key);

// 'done', 'later' or null (not yet). What was set up elsewhere in the app counts too.
export function stepState(key, data) {
  const said = data.steps[key];
  if (said === 'done') return 'done';
  const open = !data.practice; // it works with what it has, whoever set that up
  const there = {
    restaurant: open,
    kitchens: open,
    billing: open,
    tables: data.areas.some((a) => a.tables > 0),
    menu: data.categories.some((c) => c.dishes > 0),
    staff: data.people.length > 1,
  }[key];
  return there ? 'done' : said;
}
export const doneCount = (data) => STEPS.filter((s) => stepState(s.key, data) === 'done').length;
// The first step that was neither done nor put off, after the given one; then from the start.
export function nextStep(data, after) {
  const from = STEPS.findIndex((s) => s.key === after) + 1;
  return [...STEPS.slice(from), ...STEPS.slice(0, from)].find((s) => s.key !== after && !stepState(s.key, data)) ?? null;
}

const sum = (list, key) => list.reduce((n, x) => n + x[key], 0);
// What a step holds, in a few words.
export function stepNote(key, data) {
  const { profile = {}, settings = {} } = data.restaurant;
  const state = stepState(key, data);
  if (state !== 'done') return state === 'later' ? 'Left for later' : stepOf(key).about;
  if (key === 'restaurant') return [profile.address && 'Address', profile.phone && 'phone', profile.gstin && 'GSTIN'].filter(Boolean).join(', ').replace(/^p/, 'P') || 'Name only';
  if (key === 'tables') return `${plural(sum(data.areas, 'tables'), 'table')} in ${plural(data.areas.length, 'area')}`;
  if (key === 'menu') return `${plural(sum(data.categories, 'dishes'), 'dish', 'dishes')} in ${plural(data.categories.filter((c) => c.dishes).length, 'category', 'categories')}`;
  if (key === 'kitchens') return data.kitchens.map((k) => k.name).join(', ');
  if (key === 'staff') return data.people.length > 1 ? `${plural(data.people.length - 1, 'person', 'people')} besides you` : 'Only you';
  const rate = settings.tax?.rate ?? 0;
  return [rate ? `GST ${rate}%` : 'No GST', (settings.payment_methods ?? []).map((m) => METHODS[m]?.label).filter(Boolean).join(', ')].filter(Boolean).join(', ');
}

// ---------- Tables ----------

export const AREA_KINDS = [
  { value: 'indoor', label: 'Indoor', name: 'Main Hall' },
  { value: 'outdoor', label: 'Outdoor', name: 'Terrace' },
  { value: 'private', label: 'Private', name: 'Private Room' },
  { value: 'bar', label: 'Bar', name: 'Bar' },
  { value: 'custom', label: 'Other', name: 'Dining Area' },
];
// The areas the page starts with. For a restaurant that has no tables yet it suggests ten for four people.
export function startAreas(data) {
  const suggested = data.steps.tables === 'done' || data.areas.some((a) => a.tables) ? 0 : 10;
  return data.areas.map((a) => ({ id: a.id, name: a.name, kind: a.kind, tables: a.tables || suggested, seats: a.tables ? a.seats : 4 }));
}
const unlike = (name, taken) => {
  const used = (x) => taken.some((y) => y.trim().toLowerCase() === x.toLowerCase());
  if (!used(name)) return name;
  let n = 2;
  while (used(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
};
// One more area: the first kind that is not there yet, under its usual name.
export function newArea(areas) {
  const kind = ['outdoor', 'private', 'bar'].find((k) => !areas.some((a) => a.kind === k)) ?? 'custom';
  return { id: null, name: unlike(AREA_KINDS.find((k) => k.value === kind).name, areas.map((a) => a.name)), kind, tables: 4, seats: 4 };
}
export function areasProblem(areas) {
  const names = areas.map((a) => a.name.trim().toLowerCase());
  if (names.some((n) => !n)) return 'Every dining area needs a name';
  const twice = areas.find((a, i) => names.indexOf(a.name.trim().toLowerCase()) !== i);
  if (twice) return `Two dining areas are named ${twice.name.trim()}`;
  if (!areas.some((a) => a.tables > 0)) return 'Add at least one table';
  return null;
}
// T1, T2 …: the numbers an area's tables will have. The server numbers them through the same way.
export const firstTable = (areas, index) => sum(areas.slice(0, index), 'tables') + 1;

// ---------- Menu ----------

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const priceOf = (text) => (/^\d{1,6}(\.\d{1,2})?$/.test(String(text ?? '').trim()) && Number(text) <= 100000 ? Number(text) : null);
export const dishKey = (list, category, name) => `${list}|${category}|${name}`;

// What was typed, as the server takes it: a dish of a ready list belongs to the menu once it has a price.
//   draft  { prices: { key: '120' }, own: [{ category, dishes: [{ name, price, veg }] }] }
export function menuFrom(draft, lists) {
  const out = [];
  const add = (category, dish) => {
    const at = out.find((c) => same(c.name, category)) ?? out[out.push({ name: category, items: [] }) - 1];
    if (!at.items.some((d) => same(d.name, dish.name))) at.items.push(dish);
  };
  for (const list of lists) {
    for (const category of list.categories) {
      for (const dish of category.dishes) {
        const price = priceOf(draft.prices[dishKey(list.key, category.name, dish.name)]);
        if (price !== null) add(category.name, { name: dish.name, price, veg: dish.veg });
      }
    }
  }
  for (const own of draft.own) {
    for (const dish of own.dishes) {
      const price = priceOf(dish.price);
      if (dish.name.trim() && price !== null) add(own.category.trim(), { name: dish.name.trim(), price, veg: dish.veg });
    }
  }
  return out;
}
export const dishCount = (categories) => categories.reduce((n, c) => n + c.items.length, 0);
// What still keeps the dishes from being added.
export function menuProblem(draft) {
  const wrong = Object.entries(draft.prices).find(([, text]) => String(text).trim() && priceOf(text) === null);
  if (wrong) return `Check the price of ${wrong[0].split('|')[2]}`;
  for (const own of draft.own) {
    for (const dish of own.dishes) {
      const name = dish.name.trim();
      if (name && priceOf(dish.price) === null) return `Type a price for ${name}`;
      if (!name && String(dish.price).trim()) return 'A dish has a price but no name';
      if (name && !own.category.trim()) return `Give the category of ${name} a name`;
    }
  }
  return null;
}
// The dishes of a category being typed: there is always one empty line for the next.
export function withRoom(dishes) {
  const last = dishes[dishes.length - 1];
  return last && !last.name.trim() && !String(last.price).trim() ? dishes : [...dishes, { name: '', price: '', veg: last?.veg ?? true }];
}
export const newOwn = () => ({ category: '', dishes: withRoom([]) });

// ---------- Kitchens ----------

export const KITCHEN_NAMES = ['Tandoor', 'Bar', 'Bakery', 'Grill', 'Drinks Counter', 'Dessert Counter'];
export const startKitchens = (data) => data.kitchens.map((k) => ({ id: k.id, name: k.name, home: k.is_default, categories: data.categories.filter((c) => c.kitchen_id === k.id).map((c) => c.id) }));
// A category is cooked in one kitchen: given to one, it leaves the other. Taken away, it goes to the first.
export function moveCategory(kitchens, id, to) {
  const from = kitchens.findIndex((k) => k.categories.includes(id));
  const home = Math.max(0, kitchens.findIndex((k) => k.home));
  const at = from === to ? home : to;
  return kitchens.map((k, i) => ({ ...k, categories: i === at ? [...new Set([...k.categories, id])] : k.categories.filter((c) => c !== id) }));
}
export function dropKitchen(kitchens, index) {
  const gone = kitchens[index];
  const left = kitchens.filter((_, i) => i !== index);
  const home = Math.max(0, left.findIndex((k) => k.home));
  return left.map((k, i) => (i === home ? { ...k, categories: [...k.categories, ...gone.categories] } : k));
}
export function kitchensProblem(kitchens) {
  const names = kitchens.map((k) => k.name.trim().toLowerCase());
  if (names.some((n) => !n)) return 'Every kitchen needs a name';
  const twice = kitchens.find((k, i) => names.indexOf(k.name.trim().toLowerCase()) !== i);
  return twice ? `Two kitchens are named ${twice.name.trim()}` : null;
}

// ---------- Staff ----------

export const HIRE = [
  { role: 'waiter', text: 'Takes orders and serves' },
  { role: 'chef', text: 'Cooks, on the kitchen screen' },
  { role: 'cashier', text: 'Settles the bills' },
  { role: 'manager', text: 'Runs the floor and approves' },
];
const LETTER = { admin: 'A', manager: 'M', cashier: 'K', waiter: 'W', chef: 'C' };
// The next Staff ID: the letter of the role and one more than the highest number in use.
export function suggestId(role, people) {
  const highest = people.reduce((n, p) => Math.max(n, Number(/^[a-z]+-?(\d{1,5})$/i.exec(p.login_id ?? '')?.[1] ?? 0)), 100);
  return `${LETTER[role] ?? 'S'}-${highest + 1}`;
}
// How the staff reach the restaurant on their own phones, to send to them.
export const inviteText = ({ restaurant, link, code }) =>
  link ? `${restaurant} on POTKO: open ${link} on your phone, then sign in with your Staff ID.` : `${restaurant} on POTKO: open the app, type the restaurant code ${showCode(code)}, then sign in with your Staff ID.`;
// What a new person needs to sign in, to send to them.
export function signInText({ restaurant, person, password, link, code }) {
  return [
    `${person.name}, this is your sign-in for ${restaurant} on POTKO.`,
    link ? `Open: ${link}` : null,
    code && !link ? `Restaurant code: ${showCode(code)}` : null,
    `Role: ${ROLE_LABEL[person.role]}`,
    `Staff ID: ${person.login_id}`,
    `Password: ${password}`,
    'You can change the password in the app, under Settings.',
  ].filter(Boolean).join('\n');
}

// ---------- Bills ----------

export const GST = [
  { value: 5, title: 'GST 5%', text: 'Most restaurants and cafés' },
  { value: 18, title: 'GST 18%', text: 'Some hotels, for example' },
  { value: 0, title: 'No GST', text: 'Not registered, or on the composition scheme' },
];
export const SERVICE = [0, 5, 10];
export const UPI = /^[a-z0-9._-]{2,}@[a-z][a-z0-9.-]{1,}$/i;
// What a guest pays for a few dishes with the chosen tax, worked out as the server does it for a real bill
// (server/src/bill.js): in paise, the service charge on the value without tax, CGST and SGST equal.
export function sampleBill({ rate, mode, split, service, round }, lines) {
  const settle = (x) => (split ? 2 * Math.round(x / 2) : Math.round(x));
  const items = lines.reduce((n, l) => n + l.qty * Math.round(l.price * 100), 0);
  const inside = mode === 'inclusive' ? settle(items - items / (1 + rate / 100)) : 0;
  const before = items - inside;
  const charge = Math.round((before * service) / 100);
  const tax = inside + settle((((mode === 'inclusive' ? 0 : items) + charge) * rate) / 100);
  const exact = before + charge + tax;
  const total = round ? Math.round(exact / 100) * 100 : exact;
  const line = (name, pct, amount) => ({ label: `${name} ${Number(pct.toFixed(2))}%`, amount: amount / 100 });
  return {
    subtotal: items / 100,
    discount_amount: 0,
    service_charge: charge / 100,
    taxable: (before + charge) / 100,
    tax_lines: !tax ? [] : split ? ['CGST', 'SGST'].map((name) => line(name, rate / 2, tax / 2)) : [line('GST', rate, tax)],
    round_off: (total - exact) / 100,
    total: total / 100,
  };
}

// ---------- Opening ----------

// What is still missing for a first order, in words; null: everything is there.
export function missing(data) {
  if (!data.categories.some((c) => c.dishes > 0)) return { step: 'menu', text: 'Put at least one dish on the menu first' };
  return null;
}
