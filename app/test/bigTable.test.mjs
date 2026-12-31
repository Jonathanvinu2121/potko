// One big table for tables joined for one party: where it stands, on the floors of the design's boards and on
// floors nobody drew.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bigChairs, bigSize, bigTable } from '../src/lib/bigTable.js';

// A card as the boards write it: left, top, width, height.
const card = (left, top, w, h) => ({ x: left + w / 2, y: top + h / 2, w, h });
const box = ({ x, y, w, h }) => ({ left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 });
const cover = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, on the board ${want}`);
const like = (at, [left, top, w, h], by = 12) => {
  const b = box(at);
  near(b.left, left, by, 'left');
  near(b.top, top, by, 'top');
  near(at.w, w, by, 'width');
  near(at.h, h, by + 4, 'height');
};

// The floor of the phone's boards, 358 × 458.
const PHONE = { T1: card(15, 15, 110, 104), T2: card(255, 27, 94, 104), T5: card(49, 150, 96, 105), T4: card(182, 150, 138, 104), T3: card(16, 286, 110, 104), T6: card(238, 286, 110, 104) };
// The floor of the tablet's boards, 778 wide.
const TABLET = {
  T1: card(28, 17, 158, 122), T2: card(404, 31, 135, 122), T3: card(592, 17, 158, 122), T4: card(28, 177, 226, 122), T5: card(306, 193, 135, 122), T6: card(479, 177, 158, 122),
  T7: card(58, 347, 226, 122), T8: card(336, 337, 158, 122), T9: card(554, 351, 158, 122), T10: card(36, 509, 135, 122), T11: card(216, 519, 158, 122), T12: card(442, 509, 271, 122),
};
const place = (floor, w, h, names, seats, kind = 'phone') =>
  bigTable({ spots: names.map((n) => floor[n]), others: Object.keys(floor).filter((n) => !names.includes(n)).map((n) => floor[n]), floor: { left: 0, right: w, top: 0, bottom: h }, seats, kind, planWidth: w, s: 1 });

test('two tables: one table lying where the main one stood, as on the board', () => {
  const at = place(PHONE, 358, 458, ['T4', 'T1'], 10);
  assert.equal(at.upright, false);
  like(at, [161, 141, 188, 132]);
});

test('three tables: one table standing up over the places of the two that stood above each other', () => {
  const at = place(PHONE, 358, 458, ['T4', 'T1', 'T2'], 12);
  assert.equal(at.upright, true);
  like(at, [161, 41, 188, 220], 14); // on the board its top is at 55; here it covers all of T2's place
  assert.ok(box(at).top <= box(PHONE.T2).top + 1 && box(at).bottom >= box(PHONE.T4).bottom - 1);
});

test('between the columns of a phone’s floor it is slim, over the places of its tables', () => {
  // Three columns with little room between them, as in the sample restaurant: T1 and T4 stand above each other.
  const floor = {};
  for (let i = 0; i < 9; i += 1) floor[`T${i + 1}`] = card(14 + (i % 3) * 122, 20 + Math.floor(i / 3) * 125, 100, 104);
  const at = place(floor, 372, 420, ['T4', 'T1', 'T7'], 12);
  assert.equal(at.upright, true);
  assert.ok(at.w >= 108 && at.w <= 120, `width ${at.w}`);
  for (const n of ['T1', 'T4', 'T7']) assert.ok(cover(at, floor[n]), `over ${n}`);
  for (const n of ['T2', 'T5', 'T8']) assert.ok(!cover(at, floor[n]), `not over ${n}`);
  // Two that stand far apart: the guests sit at the main one, so that is where the table is.
  const apart = place(floor, 372, 420, ['T3', 'T4'], 8);
  assert.equal(apart.small, true);
  assert.ok(cover(apart, floor.T3) && !cover(apart, floor.T4));
});

test('on a tablet it is as long as the column of its tables', () => {
  const at = place(TABLET, 778, 735, ['T4', 'T1', 'T7'], 16, 'tablet');
  assert.equal(at.upright, true);
  like(at, [28, 17, 173, 452], 4);
});

test('a row of tables becomes a table lying in that row, over the main one', () => {
  const at = place(TABLET, 778, 735, ['T1', 'T2', 'T3'], 14, 'tablet');
  assert.equal(at.upright, false);
  assert.ok(cover(at, TABLET.T1) && cover(at, TABLET.T2));
  assert.ok(at.w > 300 && box(at).left <= box(TABLET.T1).left + 1);
});

test('it never covers another table, whichever tables are joined, and stays inside the plan', () => {
  for (const [floor, w, h, kind] of [[PHONE, 358, 458, 'phone'], [TABLET, 778, 735, 'tablet'], [PHONE, 358, 458, 'desk']]) {
    const names = Object.keys(floor);
    for (const a of names)
      for (const b of names)
        for (const c of [...names, null]) {
          if (a === b || c === a || c === b) continue;
          const group = [a, b, c].filter(Boolean);
          for (const seats of [4, 8, 14, 24]) {
            const at = place(floor, w, h, group, seats, kind);
            const b2 = box(at);
            assert.ok(b2.left >= 0 && b2.top >= 0 && b2.right <= w && b2.bottom <= h, `${group} leaves the plan`);
            for (const n of names) if (!group.includes(n)) assert.ok(!cover(at, floor[n]), `${group} (${seats}) covers ${n}`);
          }
        }
  }
});

test('a crowded floor: the group is still one card, where its main table stands', () => {
  // Twelve tables with only 6 points between them.
  const floor = {};
  for (let i = 0; i < 12; i += 1) floor[`T${i + 1}`] = card(4 + (i % 3) * 117, 4 + Math.floor(i / 3) * 110, 110, 104);
  const at = place(floor, 358, 452, ['T1', 'T12'], 8);
  assert.equal(at.small, true);
  assert.ok(at.w >= 110 && at.w <= 118 && at.h === 104 && Math.abs(at.x - floor.T1.x) < 4 && at.y === floor.T1.y);
  // Two that stand beside each other have the room of both.
  const pair = place(floor, 358, 452, ['T1', 'T2'], 8);
  assert.ok(!pair.small && pair.w >= 188);
  assert.ok(cover(pair, floor.T1) && cover(pair, floor.T2) && !cover(pair, floor.T3) && !cover(pair, floor.T4));
});

test('the plan’s scale is the big table’s scale too', () => {
  const small = Object.fromEntries(Object.entries(PHONE).map(([k, p]) => [k, { x: p.x * 0.8, y: p.y * 0.8, w: p.w * 0.8, h: p.h * 0.8 }]));
  const at = bigTable({ spots: [small.T4, small.T1], others: [small.T2, small.T3, small.T5, small.T6], floor: { left: 0, right: 286, top: 0, bottom: 366 }, seats: 10, kind: 'phone', planWidth: 286, s: 0.8 });
  near(at.w, 188 * 0.8, 1, 'width');
  near(at.h, 132 * 0.8, 1, 'height');
});

test('guests take the chairs of the first side first', () => {
  assert.deepEqual(bigChairs(5, 2), [[true, true, false], [false, false]]);
  assert.deepEqual(bigChairs(4, 3), [[true, true], [true, false]]);
  assert.deepEqual(bigChairs(4, null), [[true, true], [true, true]]);
  assert.ok(bigSize(40, 'phone', 358).lying.w <= 270 && bigSize(40, 'phone', 358).upright.h <= 330);
});
