// Splitting a table by seats: who keeps which seats (lib/splitSeats).
import test from 'node:test';
import assert from 'node:assert/strict';
import { giveSeat, namesFor, seatingOf, seatsFor } from '../src/lib/splitSeats.js';

const table = (seats, more = {}) => ({ id: 4, label: 'T4', seats, ...more });
const part = (label, seats, more = {}) => ({ id: label, label, seats, order_id: null, locked_by: null, ...more });
const start = (parent, parts, party, count) => seatsFor(parent, parts, party, count, seatingOf(parent, parts, party).minOf);

test('seats are shared in pairs, as tables are made, down to one seat each', () => {
  const { least, most } = seatingOf(table(6), [], 0);
  assert.deepEqual([least, most], [2, 6]);
  assert.deepEqual(start(table(6), [], 0, 2), [4, 2]);
  assert.deepEqual(start(table(8), [], 0, 2), [4, 4]);
  assert.deepEqual(start(table(6), [], 0, 3), [2, 2, 2]);
  assert.deepEqual(start(table(10), [], 0, 3), [4, 4, 2]);
  // An odd seat, and too few for a pair each.
  assert.deepEqual(start(table(5), [], 0, 2), [3, 2]);
  assert.deepEqual(start(table(7), [], 0, 2), [4, 3]);
  assert.deepEqual(start(table(3), [], 0, 2), [2, 1]);
  assert.deepEqual(start(table(6), [], 0, 4), [2, 2, 1, 1]);
});

test('guests stay together: their part never has fewer seats than there are guests', () => {
  // The boards: 6 seats with 2 guests (tablet) and with 3 (phone).
  assert.deepEqual(start(table(6), [], 2, 2), [4, 2]);
  assert.deepEqual(start(table(6), [], 3, 2), [4, 2]);
  assert.deepEqual(start(table(6), [], 3, 3), [3, 2, 1]);
  assert.deepEqual(start(table(4), [], 3, 2), [3, 1]);
  assert.deepEqual(start(table(8), [], 5, 2), [6, 2]);
  assert.deepEqual(start(table(12), [], 7, 3), [8, 2, 2]);
  const { minOf, most } = seatingOf(table(6), [], 3);
  assert.equal(minOf(0), 3);
  assert.equal(minOf(1), 1);
  assert.equal(most, 4);
  // From 4 + 2 they can go down to their own three seats, and no further.
  assert.deepEqual(giveSeat([4, 2], 0, -1, minOf), [3, 3]);
  assert.equal(giveSeat([3, 3], 0, -1, minOf), null);
  assert.equal(giveSeat([3, 3], 1, 1, minOf), null);
});

test('a table its guests fill cannot be split', () => {
  const { least, most } = seatingOf(table(4), [], 4);
  assert.ok(most < least);
});

test('a seat given to one part comes from the next that can spare one, so the sum stays', () => {
  const one = () => 1;
  assert.deepEqual(giveSeat([2, 2, 2], 0, 1, one), [3, 1, 2]);
  assert.deepEqual(giveSeat([3, 1, 2], 0, 1, one), [4, 1, 1]);
  assert.equal(giveSeat([4, 1, 1], 0, 1, one), null);
  assert.deepEqual(giveSeat([4, 1, 1], 0, -1, one), [3, 2, 1]);
});

test('split again: guests keep their part, new parts take the lowest free number', () => {
  const parts = [part('T4.1', 2, { order_id: 9, order_guests: 2 }), part('T4.3', 4)];
  const { least, most, minOf } = seatingOf(table(6), parts, 0);
  assert.deepEqual([least, most, minOf(0), minOf(1)], [2, 5, 2, 1]);
  assert.deepEqual(namesFor(table(6), parts, 4), ['T4.1', 'T4.3', 'T4.2', 'T4.4']);
  assert.deepEqual(start(table(6), parts, 0, 3), [2, 3, 1]);
  // A part somebody is seating guests at right now is not given up either.
  assert.equal(seatingOf(table(6), [part('T4.1', 2), part('T4.2', 2), part('T4.3', 2, { locked_by: 5 })], 0).least, 3);
});
