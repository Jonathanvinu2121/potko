// The floor as people see it, who may serve what, and the form that says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { floorUnits, groupLabel, unitLabel, unitPieces, unitRows, unitSeats, unitTables } from '../src/lib/units.js';
import { areaAllowed, tableAllowed } from '../src/lib/access.js';
import { accessBody, floorsOf, includedTables, rangeIds, rulesFrom, staffBody, staffProblem, startStaff } from '../src/lib/staffForm.js';

const table = (id, label, more = {}) => ({ id, label, seats: 4, status: 'free', active: true, area_id: 1, parent_table_id: null, joined_to_id: null, ...more });
const floor = [
  table(1, 'T1'),
  table(4, 'T4', { status: 'split', seats: 6 }),
  table(42, 'T4.2', { parent_table_id: 4, seats: 3, status: 'occupied' }),
  table(41, 'T4.1', { parent_table_id: 4, seats: 3 }),
  table(5, 'T5', { status: 'ready', order_guests: 7, joined: [{ id: 6, label: 'T6', seats: 4 }] }),
  table(6, 'T6', { joined_to_id: 5, status: 'ready' }),
  table(7, 'T7', { active: false }),
];

test('split tables hold their parts in order, joined tables stand as one, closed ones are left out', () => {
  const units = floorUnits(floor);
  assert.deepEqual(units.map((u) => [u.kind, unitLabel(u), unitSeats(u)]), [['single', 'T1', 4], ['split', 'T4', 6], ['joined', 'T5 + T6', 8]]);
  assert.deepEqual(units[1].parts.map((p) => p.label), ['T4.1', 'T4.2']);
  assert.equal(groupLabel(floor[4]), 'T5 + T6');
});

test('a drawing gets every row of a unit, a count only the tables with a state of their own', () => {
  const [, split, joined] = floorUnits(floor);
  assert.deepEqual(unitRows(split).map((t) => t.label), ['T4', 'T4.1', 'T4.2']);
  assert.deepEqual(unitTables(split).map((t) => t.label), ['T4.1', 'T4.2']);
  assert.deepEqual(unitRows(joined).map((t) => t.label), ['T5', 'T6']);
  assert.deepEqual(unitTables(joined).map((t) => t.label), ['T5']);
  assert.deepEqual(unitPieces(joined).map((p) => [p.label, p.status, p.guests]), [['T5', 'ready', 7], ['T6', 'ready', 7]]);
  assert.deepEqual(unitPieces(split).map((p) => p.short), ['.1', '.2']);
});

test('a waiter with nothing assigned serves every table; else only their own, parts of a split one too', () => {
  const access = { areas: { 1: { mode: 'tables', tables: [4] }, 2: { mode: 'all' } } };
  assert.ok(tableAllowed({}, floor[0]));
  assert.ok(tableAllowed(null, floor[0]));
  assert.ok(!tableAllowed(access, floor[0]));
  assert.ok(tableAllowed(access, floor[1]));
  assert.ok(tableAllowed(access, floor[2]), 'a part follows its table');
  assert.ok(tableAllowed(access, table(20, 'R1', { area_id: 2 })));
  assert.ok(!tableAllowed(access, table(30, 'P1', { area_id: 3 })));
  assert.ok(areaAllowed(access, 1) && !areaAllowed(access, 3) && areaAllowed({}, 3));
});

const areas = [{ id: 1, name: 'Main Hall', floor_id: 1, floor_name: 'Ground Floor' }, { id: 2, name: 'Rooftop', floor_id: 2, floor_name: 'First Floor' }];
const tables = [table(1, 'T1'), table(2, 'T2'), table(3, 'T3'), table(20, 'R1', { area_id: 2 })];

test('the form of a waiter’s tables gives back what it was given', () => {
  for (const access of [{}, { areas: { 1: { mode: 'all' } } }, { areas: { 1: { mode: 'tables', tables: [1, 3] }, 2: { mode: 'all' } } }, { areas: { 1: { mode: 'tables', tables: [1, 2], from: 1, to: 2 } } }]) {
    assert.deepEqual(accessBody(areas, tables, rulesFrom(areas, access)), access);
  }
});

test('a range of tables may be given from either end', () => {
  assert.deepEqual(rangeIds(tables, 3, 1), [1, 2, 3]);
  assert.deepEqual(rangeIds(tables, 1, 99), []);
  assert.deepEqual(includedTables(areas[0], tables, { 1: { on: true, mode: 'range', from: 2, to: 3 } }).map((x) => x.id), [2, 3]);
  assert.deepEqual(includedTables(areas[0], tables, { 1: { on: false } }), []);
});

test('areas are grouped by floor only when there is more than one', () => {
  assert.deepEqual(floorsOf(areas).map((g) => g.name), ['Ground Floor', 'First Floor']);
  assert.deepEqual(floorsOf(areas.slice(0, 1)).map((g) => g.name), [null]);
});

test('a new person: what is missing is said part by part', () => {
  const at = { areas, tables };
  const form = { ...startStaff(null, areas), name: 'Asha Verma', login_id: 'W-108', password: 'long enough' };
  assert.equal(staffProblem('basic', form, at), null);
  assert.match(staffProblem('basic', { ...form, name: ' ' }, at), /full name/);
  assert.match(staffProblem('basic', { ...form, login_id: 'W' }, at), /Staff ID/);
  assert.match(staffProblem('basic', { ...form, password: 'short' }, at), /6 characters/);
  assert.equal(staffProblem('basic', { ...form, password: '' }, { ...at, id: 7 }), null, 'someone already on the staff keeps their password');
  assert.match(staffProblem('areas', { ...form, rules: { 1: { on: false }, 2: { on: false } } }, at), /one dining area/);
  assert.match(staffProblem('tables', { ...form, rules: { 1: { on: true, mode: 'tables', tables: [] }, 2: { on: true, mode: 'all' } } }, at), /tables of Main Hall/);
  assert.match(staffProblem('terminals', { ...form, role: 'chef', terminals: [] }, at), /one kitchen/);
  assert.match(staffProblem('payment', { ...form, custom: true, customText: '120' }, at), /0 to 100%/);
});

test('nobody can change their own role or switch themselves off', () => {
  const user = { id: 3, name: 'Rohan', login_id: 'M-102', role: 'manager', active: true, permissions: {} };
  const body = staffBody(startStaff(user, areas), { id: 3, myself: true, isAdmin: false, areas, tables });
  assert.ok(!('role' in body) && !('active' in body) && !('password' in body));
  const other = staffBody(startStaff(user, areas), { id: 3, myself: false, isAdmin: true, areas, tables });
  assert.equal(other.role, 'manager');
  assert.equal(other.active, true);
});
