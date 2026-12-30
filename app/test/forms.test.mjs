// The dish form and the GSTIN.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, dishBody, dishProblems, kitchenWords, kitchensOf, onlyNumber, startDish } from '../src/lib/dishForm.js';
import { validGstin } from '../src/lib/gstin.js';

const tax = { rate: 5, mode: 'exclusive' };
const fresh = (more = {}) => ({ ...startDish({ item: null, category: 1, items: [], tax }), name: 'Dal Makhani', price: '260', ...more });
const row = (name, price) => ({ key: name, name, price });

test('a new dish starts at the end of its category, with the restaurant’s own tax', () => {
  const form = startDish({ item: null, category: 1, items: [{ id: 1, category_id: 1 }, { id: 2, category_id: 2 }], tax });
  assert.equal(form.position, 2);
  assert.equal(form.ownTax, false);
  assert.equal(form.tax_rate, '5');
  assert.equal(form.available, true);
});

test('what is missing is said with the step it is on', () => {
  assert.deepEqual(dishProblems(fresh(), true), []);
  const steps = (form) => dishProblems(form, true).map(([step]) => step);
  assert.deepEqual(steps(fresh({ name: ' ' })), ['details']);
  assert.deepEqual(steps(fresh({ code: 'much too long a code' })), ['details']);
  assert.deepEqual(steps(fresh({ price: '' })), ['price']);
  assert.deepEqual(steps(fresh({ price: '', open_price: true })), []);
  assert.deepEqual(steps(fresh({ price: '', portions: [row('Half', '140'), row('', '260')] })), ['portions']);
  assert.deepEqual(steps(fresh({ addons: [row('', '20')] })), ['addons']);
  assert.deepEqual(steps(fresh({ ownTax: true, tax_rate: '101' })), ['price']);
  assert.deepEqual(steps(fresh({ portions: [row('', '')], addons: [row('', '')] })), [], 'empty rows are left out');
});

test('what is sent: portions, add-ons, the tax and the kitchens', () => {
  const body = dishBody(fresh({ code: 'dal01', price: '', portions: [row('Half ', '140'), row('Full', '260'), row('', '')], addons: [row('Extra butter', '')], ownTax: true, tax_rate: '12', inclusive: true, terminal_ids: [2] }), null, true);
  assert.deepEqual(body.sizes, [{ label: 'Half', price: 140 }, { label: 'Full', price: 260 }]);
  assert.equal(body.price, 260);
  assert.equal(body.code, 'DAL01');
  assert.deepEqual(body.modifier_groups[0].options, [{ name: 'Extra butter', price: 0 }]);
  assert.deepEqual([body.tax_rate, body.tax_mode, body.terminal_ids], [12, 'inclusive', [2]]);
  assert.deepEqual(dishBody(fresh({ open_price: true, portions: [row('Half', '140')] }), null, true).sizes, [], 'an open price has no portions');
  assert.ok(!('code' in dishBody(fresh({ code: 'DAL01' }), { code: 'DAL01' }, true)), 'an unchanged Item ID is not sent');
});

test('a dish edited and saved without a change stays as it was', () => {
  const item = { id: 1, category_id: 1, name: 'Thali', code: 'TH1', price: 300, sizes: [], tax_rate: null, tax_mode: null, veg: true, available: false, modifier_groups: [{ name: 'Bread', options: [{ name: 'Naan', price: 20 }] }, { name: 'Sweet', options: [] }], terminal_ids: [1], addon_ids: [9] };
  const body = dishBody(startDish({ item, category: 1, items: [item], tax }), item, true);
  assert.deepEqual([body.name, body.price, body.available, body.tax_rate, body.terminal_ids, body.addonIds], ['Thali', 300, false, null, [1], [9]]);
  assert.deepEqual(body.modifier_groups.map((g) => g.name), ['Bread', 'Sweet'], 'older groups are kept');
});

test('letters are kept out of a price and spaces out of an Item ID', () => {
  assert.equal(onlyNumber('₹1,240.50'), '1240.50');
  assert.equal(cleanCode('dal 01!'), 'DAL01');
});

test('a dish without a kitchen of its own goes to the default one', () => {
  const kitchens = [{ id: 1, name: 'Main Kitchen', is_default: true }, { id: 2, name: 'Tandoor' }];
  assert.deepEqual(kitchensOf({}, kitchens).map((k) => k.name), ['Main Kitchen']);
  assert.deepEqual(kitchensOf({ terminal_ids: [2, 99] }, kitchens).map((k) => k.name), ['Tandoor']);
  assert.equal(kitchenWords([{}, { terminal_ids: [2] }], kitchens), 'Main Kitchen +1');
  assert.equal(kitchenWords([], kitchens), 'No dishes yet');
});

test('a GSTIN is only right with its own check letter', () => {
  assert.ok(validGstin('27AAPFU0939F1ZV'));
  assert.ok(validGstin(' 27aapfu0939f1zv '));
  assert.ok(!validGstin('27AAPFU0939F1ZW'));
  assert.ok(!validGstin('27AAPFU0939F1Z'));
  assert.ok(!validGstin(''));
});
