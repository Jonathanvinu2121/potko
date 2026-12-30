// The kitchen: where a ticket stands, when it is late, and how the TV lays the tickets out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { atTerminals, changeMarks, changesOf, finished, kitchenGlyph, kitchenLabel, kitchenStage, kotLabel, limitsOf, openTickets, progress, sectionOf, ticketTone, waitingTickets } from '../src/lib/kitchen.js';
import { barPlan, guess, headFacts, isTelevision, nameFits, nextCard, nextLeast, nextRoom, pack, serviceNow, stationCode, unitsOf } from '../src/lib/kitchenWall.js';

const at = (minutes) => new Date(Date.UTC(2026, 11, 26, 12, minutes)).toISOString();
let id = 0;
const dish = (status, more = {}) => ({ id: (id += 1), name_snapshot: 'Dal Makhani', status, qty: 1, terminal_id: 1, created_at: at(0), kot_id: 10, kot_number: 12, ...more });
const ticket = (...items) => ({ id: 1, number: 1732, type: 'dine_in', table_label: 'T9', created_at: at(0), items });

test('a ticket is new while anything waits to be accepted, done when all is ready', () => {
  const stage = (...statuses) => kitchenStage(ticket(...statuses.map((s) => dish(s))));
  assert.equal(stage('sent', 'preparing', 'ready'), 'new');
  assert.equal(stage('accepted', 'preparing'), 'preparing');
  assert.equal(stage('accepted', 'ready'), 'accepted');
  assert.equal(stage('ready', 'delivered', 'cancelled'), 'done');
  assert.equal(stage('unavailable', 'removed'), null);
  assert.equal(sectionOf(ticket(dish('accepted'))), 'preparing');
  assert.equal(sectionOf(ticket(dish('removed'))), null);
});

test('a chef sees only the dishes of their own kitchens, also of a dish cooked at two', () => {
  const o = ticket(dish('sent', { terminal_id: 1 }), dish('sent', { terminal_id: 2, name_snapshot: 'Naan' }), dish('sent', { terminal_ids: [1, 2], name_snapshot: 'Thali' }));
  assert.deepEqual(atTerminals(o, [2]).items.map((i) => i.name_snapshot), ['Naan', 'Thali']);
  assert.deepEqual(atTerminals(o, [3]).items, []);
});

test('progress is counted in servings', () => {
  assert.deepEqual(progress(ticket(dish('ready', { qty: 2 }), dish('preparing', { qty: 3 }), dish('cancelled', { qty: 9 }))), { ready: 2, total: 5 });
});

test('a ticket turns amber and red at the kitchen’s own times, else at the restaurant’s', () => {
  assert.deepEqual(limitsOf([], 15), { late: 15, slow: 10 });
  assert.deepEqual(limitsOf([{ target_minutes: 8, late_minutes: 12 }], 15), { late: 12, slow: 8 });
  assert.deepEqual(limitsOf([{ target_minutes: 8, late_minutes: 12 }, { target_minutes: 5, late_minutes: 20 }], 15), { late: 12, slow: 5 }, 'the strictest of several');
  assert.deepEqual(limitsOf([{ target_minutes: 25 }], 15), { late: 25, slow: 25 }, 'never late before its own target');
  const limits = { slow: 10, late: 15 };
  assert.deepEqual([9, 10, 14, 15].map((m) => ticketTone(m, limits)), ['fresh', 'slow', 'slow', 'late']);
});

test('a finished ticket knows how long it took and whether it was picked up', () => {
  const o = ticket(dish('ready', { ready_at: at(9) }), dish('delivered', { ready_at: at(14), delivered_at: at(15) }));
  assert.deepEqual(finished(o), { at: at(14), minutes: 14, pickedUp: false });
  assert.equal(finished(ticket(dish('ready', { ready_at: at(9) }), dish('preparing'))), null);
  assert.equal(finished(ticket(dish('delivered', { ready_at: at(3) }))).pickedUp, true);
});

test('the kitchens page counts one ticket for every KOT with a dish still to make', () => {
  const o = ticket(dish('preparing', { qty: 2, created_at: at(5) }), dish('sent', { kot_id: 11, created_at: at(9) }), dish('ready', { kot_id: 12 }));
  const list = openTickets([o], 1, new Date(at(20)).getTime());
  assert.deepEqual(list.map((t) => [t.id, t.minutes, t.dishes]), [[10, 15, 2], [11, 11, 1]]);
  assert.deepEqual(openTickets([o], 2, Date.now()), []);
});

test('the longest wait comes first in Up next', () => {
  const [a, b] = [{ ...ticket(dish('sent', { created_at: at(8) })), id: 1 }, { ...ticket(dish('accepted', { created_at: at(2) })), id: 2 }];
  assert.deepEqual(waitingTickets([a, b]).map((t) => [t.order.id, t.fresh]), [[2, false], [1, true]]);
});

test('what to change on a dish: parcel first, then additions and what to leave out', () => {
  const item = dish('sent', { customisations: ['Less spicy', 'Parcel', 'Extra butter', 'Dry'], addons: [{ name: 'Cheese' }] });
  assert.equal(changesOf(item), 'Parcel · Cheese · Less spicy · Extra butter · Dry');
  assert.deepEqual(changeMarks(item).map((m) => [m.text, m.kind]), [['Parcel', 'how'], ['Cheese', 'plus'], ['Less spicy', 'minus'], ['Extra butter', 'plus'], ['Dry', 'how']]);
});

test('names and signs on the kitchen’s screens', () => {
  assert.equal(kotLabel(ticket(dish('sent', { kot_number: 15 }), dish('sent'), dish('sent'))), 'KOT #12, #15');
  assert.equal(kitchenLabel({ type: 'takeaway', car_number: 'MH12AB1234' }), 'Car MH12AB1234');
  assert.deepEqual(['Tandoor', 'Chinese', 'Cold', 'Bar', 'Aa', 'Ooo Eee', ''].map((name) => stationCode(name)), ['TND', 'CHN', 'CLD', 'BAR', 'AA', 'OOO', '']);
  assert.deepEqual([{ name: 'Main', is_default: true }, { name: 'Juice Bar' }, { name: 'Desserts' }, { name: 'Tandoor' }, { name: 'Bar', icon: 'star' }].map(kitchenGlyph), ['kitchen', 'glass', 'cake', 'chef-hat', 'star']);
});

test('the small line under a ticket’s name breaks only between two facts', () => {
  const two = { ...ticket(dish('sent', { kot_number: 3557 }), dish('sent', { kot_number: 3556 })), waiter_name: 'Maya Nair', guests: 4 };
  assert.equal(headFacts(two), 'KOT\u00a0#3556, #3557\u00a0· Maya\u00a0· 4\u00a0guests');
  assert.equal(headFacts({ ...two, type: 'takeaway', customer_name: 'Priya Sharma', car_number: 'MH 12 AB 1234' }), 'KOT\u00a0#3556, #3557\u00a0· MH\u00a012\u00a0AB\u00a01234');
  assert.equal(headFacts({ ...two, type: 'takeaway', car_number: 'MH12AB1234' }), 'KOT\u00a0#3556, #3557', 'without a name the car is the ticket’s name already');
  assert.equal(headFacts({ ...ticket(), waiter_name: null }), '');
});

// The TV's own scale: lengths are rounded to half a pixel, letters are never drawn under 11.
const screen = (k) => ({ z: (n) => Math.round(n * k * 2) / 2, px: (n) => Math.max(11, Math.round(n * k)) });

test('a long name is written smaller, and on two lines only when the smallest letters are still too wide', () => {
  const { px } = screen(1);
  assert.equal(nameFits('Priya Sharma', px(18), 170), true);
  assert.equal(nameFits('Dr. Padmanabhan Krishnamoorthy Ayyangar', px(18), 170), false);
  assert.equal(nameFits('Dr. Padmanabhan Krishnamoorthy Ayyangar', px(18), 470), true, 'a ticket two columns wide has room for it');
});

test('Up next: the cards always fill the strip and never more, on a screen of any size', () => {
  for (const [strip, k] of [[1790, 1], [1180, 0.72], [868, 0.72], [1400, 0.8], [2840, 1.6]]) {
    const { z, px } = screen(k);
    const most = Math.floor((strip + z(10)) / (nextLeast(z, px) + z(10)));
    const card = nextCard(strip, most, z);
    assert.ok(card >= z(262) && card <= z(300), `${strip} wide: a card of ${card}`);
    assert.ok(most * card + (most - 1) * z(10) <= strip + 0.001, `${strip} wide: ${most} cards of ${card}`);
    const row = { fresh: true, time: '12m' };
    assert.ok(nextRoom(card, { ...row, kind: null }, z, px) > nextRoom(card, { ...row, kind: 'Takeaway' }, z, px), 'the sign leaves more for the name than the word');
    assert.ok(nameFits('Priya Sharma', px(14), nextRoom(card, { ...row, kind: null }, z, px)), `${strip} wide: an ordinary name fits beside the sign`);
  }
  assert.equal(nextCard(1790, 1, screen(1).z), 300, 'one card alone does not take the whole strip');
  assert.ok(Math.abs(nextLeast(screen(1).z, screen(1).px) - 262) <= 1, 'the board’s own least width');
});

test('a television is known by the name its browser gives itself, and nothing else is taken for one', () => {
  const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0';
  for (const tv of ['(SMART-TV; LINUX; Tizen 6.5)', '(Web0S; Linux/SmartTV)', '(Linux; Android 12; BRAVIA 4K VH2)', '(Linux; Android 11; SHIELD Android TV)', '(Linux; Android 9; MiTV-MOOQ0)', '(Linux; Android 7.1.2; AFTMM)', '(Linux; Android 12; Chromecast)', '(X11; Linux armv7l) CrKey/1.56'])
    assert.equal(isTelevision(`Mozilla/5.0 ${tv} ${chrome} Safari/537.36`), true, tv);
  for (const not of ['(Windows NT 10.0; Win64; x64)', '(Macintosh; Intel Mac OS X 10_15_7)', '(Linux; Android 13; SM-X200)', '(Linux; Android 10; K)', '(iPad; CPU OS 17_0 like Mac OS X)', '(X11; CrOS x86_64 14541.0.0)'])
    assert.equal(isTelevision(`Mozilla/5.0 ${not} ${chrome} Mobile Safari/537.36`), false, not);
  assert.equal(isTelevision(undefined), false);
});

test('the kitchens in the top bar: their names, else the letters on their dishes, in one row or two', () => {
  const kitchens = ['Main Kitchen', 'Tandoor', 'Bar & Drinks', 'Dessert Counter'].map((name, i) => ({ name, code: stationCode(name), total: i * 10 }));
  const plan = (list, room, k) => { const { z, px } = screen(k); return barPlan(list, room, z, px); };
  assert.deepEqual(plan(kitchens, 990, 1), { short: false, rows: 1 });
  assert.deepEqual(plan(kitchens, 391, 0.72), { short: true, rows: 1 });
  assert.deepEqual(plan(kitchens, 231, 0.72), { short: true, rows: 2 });
  assert.deepEqual(plan([{ name: 'To cook', code: 'TND', total: 3 }], 231, 0.72), { short: false, rows: 1 });
});

test('the service that is on, also one that goes past midnight', () => {
  const services = [{ name: 'Lunch Service', from: '12:00', to: '15:30' }, { name: 'Dinner', from: '19:00', to: '01:00' }];
  const on = (h, m = 0) => serviceNow(services, new Date(2026, 11, 26, h, m));
  assert.deepEqual([on(12), on(15, 30), on(23), on(0, 59), on(1)], ['Lunch', null, 'Dinner', 'Dinner', null]);
  assert.equal(serviceNow(undefined, new Date()), null);
});

test('a long ticket is split on a screen that does not scroll, never for a dish or two', () => {
  const of = (n) => ticket(...Array.from({ length: n }, () => dish('preparing')));
  const shape = (n, columns, split) => unitsOf([of(n)], columns, split)[0].map((u) => [u.items.length, u.cols]);
  assert.deepEqual(shape(5, 5, true), [[5, 1]]);
  assert.deepEqual(shape(6, 5, true), [[6, 2]]);
  assert.deepEqual(shape(10, 5, true), [[10, 2]]);
  assert.deepEqual(shape(11, 5, true), [[8, 2], [3, 1]]);
  assert.deepEqual(shape(30, 5, true), [[8, 2], [8, 2], [8, 2], [6, 2]]);
  assert.deepEqual(shape(30, 5, false), [[30, 2]]);
  assert.deepEqual(shape(30, 1, false), [[30, 1]]);
});

test('a ticket’s height is guessed before it is measured: more dishes and notes are taller', () => {
  const height = (...items) => guess(unitsOf([ticket(...items)], 1, true)[0][0]);
  assert.ok(height(dish('preparing'), dish('preparing')) > height(dish('preparing')));
  assert.ok(height(dish('preparing', { note: 'no onion' })) > height(dish('preparing')));
  assert.ok(height(dish('preparing', { allergy_note: 'nuts' })) > height(dish('preparing')));
});

test('packing: in 4,000 made-up kitchens no ticket is lost, cut, outside the screen or over another', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // the same kitchens every time
  const W = 290;
  const GAP = 12;
  for (let run = 0; run < 4000; run += 1) {
    const columns = 1 + Math.floor(random() * 6);
    const groups = [];
    for (let i = 0; i < 1 + Math.floor(random() * 14); i += 1) {
      const parts = random() < 0.15 ? 2 + Math.floor(random() * 2) : 1;
      groups.push(Array.from({ length: parts }, () => ({ cols: columns >= 2 && random() < (parts > 1 ? 0.8 : 0.25) ? 2 : 1, h: 120 + Math.round(random() * 380) })));
    }
    const { placed, height } = pack(groups, columns, W, GAP, (unit) => unit.h);
    assert.equal(placed.length, groups.flat().length, `kitchen ${run}: a ticket is missing`);
    placed.forEach((p, i) => {
      assert.ok(p.left >= 0 && p.left + p.width <= columns * W + (columns - 1) * GAP && p.top >= 0 && p.top + p.height <= height, `kitchen ${run}: a ticket is outside`);
      assert.ok(p.height >= p.unit.h, `kitchen ${run}: a ticket is cut`);
      for (const q of placed.slice(i + 1)) {
        const over = p.left < q.left + q.width && q.left < p.left + p.width && p.top < q.top + q.height + GAP && q.top < p.top + p.height + GAP;
        assert.ok(!over, `kitchen ${run}: two tickets lie over each other`);
      }
    });
  }
});
