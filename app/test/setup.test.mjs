// Setting up a restaurant: the way in, the steps, and what each of them sends to the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { partsOf } from '../src/lib/across.js';
import * as setup from '../src/lib/setup.js';
import { asksCode, firstPage, joinLink, readCode, showCode } from '../src/lib/start.js';
import { STARTER_MENUS } from '../src/lib/starterMenus.js';

const { computeBill } = createRequire(import.meta.url)('../../server/src/bill.js');

const fresh = {
  restaurant: { name: 'Spice Route', code: '482913', profile: {}, settings: { tax: { rate: 5, mode: 'exclusive', split: true }, payment_methods: ['cash', 'upi'] }, practice: true, setting_up: true },
  steps: { restaurant: null, tables: null, menu: null, kitchens: null, staff: null, billing: null },
  finished_at: null,
  areas: [{ id: 1, name: 'Main Hall', kind: 'indoor', tables: 0, seats: 4, busy: 0 }],
  categories: [],
  kitchens: [{ id: 7, name: 'Main Kitchen', is_default: true, chefs: 0 }],
  people: [{ id: 1, name: 'Priya', role: 'admin', login_id: 'A-101', signed_in: true, kitchens: [] }],
  practice: { since: '2026-12-31', orders: 0, paid: 0, open: 0, can_clear: true },
};

test('where the app opens before anybody has signed in', () => {
  const server = (more) => ({ restaurants: 1, signup: 'closed', ready: true, demo: false, web: false, ...more });
  assert.equal(firstPage(null, null), '/role', 'no answer yet: as before');
  assert.equal(firstPage(null, null, true), '/start', 'an online server may be asleep: the page that waits for it');
  assert.equal(firstPage(server(), null), '/role', 'the server of one restaurant asks for no code');
  assert.equal(firstPage(server({ restaurants: 0, signup: 'code' }), null), '/start');
  assert.equal(firstPage(server({ restaurants: 0 }), { code: '482913' }), '/start', 'nothing there any more');
  assert.equal(firstPage(server({ signup: 'open' }), null), '/start');
  assert.equal(firstPage(server({ restaurants: 2 }), null), '/start');
  assert.equal(firstPage(server({ restaurants: 2 }), { code: '482913' }), '/role', 'this device knows its restaurant');
  assert.equal(asksCode(server()), false);
});

test('a restaurant code is read as people type and say it', () => {
  assert.equal(readCode(' 482 913 '), '482913');
  assert.equal(readCode('482-9134'), '482913');
  assert.equal(readCode(undefined), '');
  assert.equal(showCode('482913'), '482 913');
  assert.equal(joinLink({ web: false }, '482913'), null);
  assert.match(joinLink({ web: true }, '482913'), /^https?:\/\/.+\/join\/482913$/);
});

test('the steps say what is there and which one comes next', () => {
  assert.equal(setup.doneCount(fresh), 0);
  assert.equal(setup.nextStep(fresh, null).key, 'restaurant');
  assert.equal(setup.nextStep(fresh, 'tables').key, 'menu');
  const later = { ...fresh, steps: { ...fresh.steps, restaurant: 'done', tables: 'done', menu: 'later', kitchens: 'done' }, areas: [{ ...fresh.areas[0], tables: 10 }] };
  assert.equal(setup.nextStep(later, 'kitchens').key, 'staff');
  assert.equal(setup.stepNote('menu', later), 'Left for later');
  assert.equal(setup.stepNote('tables', later), '10 tables in 1 area');
  assert.equal(setup.stepNote('restaurant', later), 'Name only');
  assert.equal(setup.missing(later).step, 'menu');
  // What was made on the ordinary pages counts as well.
  const elsewhere = { ...fresh, categories: [{ id: 3, name: 'Breads', dishes: 1, kitchen_id: 7 }, { id: 4, name: 'Empty', dishes: 0, kitchen_id: 7 }], people: [...fresh.people, { id: 2, name: 'Maya', role: 'waiter', login_id: 'W-102' }] };
  assert.equal(setup.stepNote('menu', elsewhere), '1 dish in 1 category');
  assert.equal(setup.stepNote('staff', elsewhere), '1 person besides you');
  assert.equal(setup.missing(elsewhere), null);
  const all = { ...elsewhere, steps: Object.fromEntries(setup.STEPS.map((s) => [s.key, 'done'])), areas: later.areas };
  assert.equal(setup.nextStep(all, 'billing'), null);
  assert.equal(setup.stepNote('billing', all), 'GST 5%, Cash, UPI');
  assert.equal(setup.stepNote('kitchens', all), 'Main Kitchen');
  // A restaurant that is open works with what it has, also one that never went through these steps.
  const open = { ...elsewhere, practice: null, areas: later.areas };
  assert.equal(setup.doneCount(open), 6);
  assert.equal(setup.doneCount({ ...open, categories: [] }), 5, 'but dishes it does not have');
});

test('the set-up and the office: what is open underneath', () => {
  const at = (...names) => ({ routes: names.map((name) => ({ name })) });
  assert.deepEqual(partsOf(at('(setup)', '(manager)')), ['(setup)', '(manager)']);
  assert.deepEqual(partsOf({ routes: [{ name: '__root', state: at('(manager)') }] }), ['(manager)']);
  assert.deepEqual(partsOf(undefined), []);
});

test('dining areas: ten tables to start with, names of their own, numbers that carry on', () => {
  const start = setup.startAreas(fresh);
  assert.deepEqual(start, [{ id: 1, name: 'Main Hall', kind: 'indoor', tables: 10, seats: 4 }]);
  const more = [...start, setup.newArea(start)];
  assert.deepEqual([more[1].name, more[1].kind], ['Terrace', 'outdoor']);
  assert.equal(setup.firstTable(more, 1), 11);
  const full = [...more, { ...more[1], kind: 'private', name: 'Private Room' }, { ...more[1], kind: 'bar', name: 'Bar' }, { ...more[1], kind: 'custom', name: 'Dining Area' }];
  assert.equal(setup.newArea(full).name, 'Dining Area 2');
  assert.equal(setup.areasProblem(more), null);
  assert.match(setup.areasProblem([start[0], { ...start[0], name: ' main hall ' }]), /named main hall/);
  assert.match(setup.areasProblem([{ ...start[0], name: ' ' }]), /needs a name/);
  assert.match(setup.areasProblem([{ ...start[0], tables: 0 }]), /at least one table/);
});

test('a dish belongs to the menu once it has a price', () => {
  const [north] = STARTER_MENUS;
  const tikka = setup.dishKey('north', 'Starters', 'Paneer Tikka');
  const draft = {
    prices: { [tikka]: '280', [setup.dishKey('north', 'Breads', 'Butter Naan')]: ' 60 ', [setup.dishKey('north', 'Breads', 'Garlic Naan')]: '' },
    own: [
      { category: 'breads', dishes: [{ name: 'Rumali Roti', price: '45', veg: true }, { name: 'butter naan', price: '70', veg: true }] },
      { category: 'Fish', dishes: [{ name: 'Pomfret Fry', price: '520.50', veg: false }, { name: '', price: '', veg: true }] },
    ],
  };
  const typed = (category, dish) => ({ ...draft, own: [{ category, dishes: [{ veg: false, ...dish }] }] });
  const menu = setup.menuFrom(draft, STARTER_MENUS);
  assert.deepEqual(menu.map((c) => [c.name, c.items.map((d) => `${d.name} ${d.price} ${d.veg}`)]), [
    ['Starters', ['Paneer Tikka 280 true']],
    ['Breads', ['Butter Naan 60 true', 'Rumali Roti 45 true']],
    ['Fish', ['Pomfret Fry 520.5 false']],
  ]);
  assert.equal(setup.dishCount(menu), 4);
  assert.equal(setup.menuProblem(draft), null);
  assert.match(setup.menuProblem({ ...draft, prices: { [tikka]: '28o' } }), /price of Paneer Tikka/);
  assert.match(setup.menuProblem(typed('Fish', { name: 'Prawns', price: '' })), /price for Prawns/);
  assert.match(setup.menuProblem(typed('Fish', { name: '', price: '90' })), /no name/);
  assert.match(setup.menuProblem(typed('', { name: 'Prawns', price: '90' })), /category/);
  assert.equal(setup.withRoom([{ name: 'Prawns', price: '', veg: false }]).length, 2, 'a line for the next dish');
  assert.equal(setup.withRoom(setup.newOwn().dishes).length, 1);
  assert.equal(setup.priceOf('0'), 0);
  assert.equal(setup.priceOf('100001'), null);
  assert.ok(north.categories.length > 2);
});

test('the ready lists of dishes are clean', () => {
  const keys = new Set();
  for (const list of STARTER_MENUS) {
    for (const c of list.categories) {
      assert.ok(c.name.length <= 40);
      for (const d of c.dishes) {
        const key = setup.dishKey(list.key, c.name, d.name);
        assert.ok(!keys.has(key) && d.name.length <= 80 && typeof d.veg === 'boolean', key);
        assert.equal(d.veg, !/chicken|mutton|egg|omelette|fish|prawn/i.test(d.name), d.name);
        keys.add(key);
      }
    }
  }
  assert.ok(keys.size > 70);
});

test('a category is cooked in one kitchen', () => {
  const data = { kitchens: [{ id: 7, name: 'Main Kitchen', is_default: true }, { id: 8, name: 'Bar', is_default: false }], categories: [{ id: 1, kitchen_id: 7 }, { id: 2, kitchen_id: 7 }, { id: 3, kitchen_id: 8 }] };
  const cooked = (list) => list.map((k) => k.categories);
  let list = setup.startKitchens(data);
  assert.deepEqual(cooked(list), [[1, 2], [3]]);
  list = setup.moveCategory(list, 2, 1);
  assert.deepEqual(cooked(list), [[1], [3, 2]]);
  assert.deepEqual(cooked(setup.moveCategory(list, 2, 1)), [[1, 2], [3]], 'taken away from the bar, it goes home');
  assert.deepEqual(cooked(setup.moveCategory(list, 1, 0)), [[1], [3, 2]], 'the main kitchen keeps what nobody else cooks');
  assert.deepEqual(cooked(setup.dropKitchen(list, 1)), [[1, 3, 2]]);
  assert.match(setup.kitchensProblem([{ name: 'Bar' }, { name: 'bar ' }]), /Two kitchens/);
  assert.match(setup.kitchensProblem([{ name: '' }]), /needs a name/);
});

test('the next Staff ID, and what a new person is sent', () => {
  assert.equal(setup.suggestId('waiter', fresh.people), 'W-102');
  assert.equal(setup.suggestId('chef', [...fresh.people, { login_id: 'w-117' }, { login_id: 'maya@example.com' }]), 'C-118');
  assert.equal(setup.suggestId('manager', []), 'M-101');
  const text = setup.signInText({ restaurant: 'Spice Route', person: { name: 'Maya', role: 'waiter', login_id: 'W-102' }, password: 'mango4821', code: '482913', link: null });
  for (const part of ['Maya', 'Spice Route', '482 913', 'Waiter', 'W-102', 'mango4821']) assert.ok(text.includes(part), part);
  assert.match(setup.inviteText({ restaurant: 'Spice Route', code: '482913', link: null }), /^Spice Route on POTKO: .*482 913/);
  assert.match(setup.inviteText({ restaurant: 'Spice Route', code: '482913', link: 'https://a/join/482913' }), /open https:\/\/a\/join\/482913 on your phone/);
  assert.ok(!setup.signInText({ restaurant: 'x', person: { name: 'M', role: 'chef', login_id: 'C-1' }, password: 'p', code: '482913', link: 'https://a/join/482913' }).includes('482 913'), 'the link holds the code');
});

test('the sample bill is the bill the server would make', () => {
  const lines = [{ qty: 1, price: 280 }, { qty: 3, price: 60 }, { qty: 2, price: 49.5 }];
  for (const rate of [0, 5, 12, 18]) for (const mode of ['exclusive', 'inclusive']) for (const service of [0, 5, 7.5, 10]) for (const split of [true, false]) for (const round of [true, false]) {
    const mine = setup.sampleBill({ rate, mode, split, service, round }, lines);
    const real = computeBill(lines.map((l) => ({ qty: l.qty, unit_price: l.price, tax_rate: rate, tax_mode: mode })), { serviceChargePct: service, serviceTaxRate: rate, taxSplit: split, roundOff: round });
    const seen = (b) => ({ subtotal: b.subtotal, service_charge: b.service_charge, taxable: b.taxable, round_off: Math.round(b.round_off * 100) / 100 || 0, total: b.total, tax: b.tax_lines.map((l) => `${l.label} ${l.amount}`) });
    assert.deepEqual(seen(mine), seen(real), JSON.stringify({ rate, mode, service, split, round }));
  }
});

test('a UPI ID looks like one', () => {
  for (const id of ['spiceroute@okaxis', 'spice.route-1@upi', '9876543210@ybl']) assert.ok(setup.UPI.test(id), id);
  for (const id of ['spiceroute', '@upi', 'a@b', 'spice route@upi']) assert.ok(!setup.UPI.test(id), id);
});
