// Pages behind the one in front rest: what they listen to is held back, and told once when they return.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDoor, ownAddress } from '../src/lib/shown.js';

// Something that changes, as a store does.
function source() {
  const listeners = new Set();
  return {
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    change: () => listeners.forEach((fn) => fn()),
    count: () => listeners.size,
  };
}

test('a page in front hears every change, a page behind it none', () => {
  const store = source();
  const door = makeDoor();
  let told = 0;
  door.behind(store.subscribe)(() => { told += 1; });
  store.change();
  store.change();
  assert.equal(told, 2);
  door.set(false);
  store.change();
  store.change();
  store.change();
  assert.equal(told, 2);
});

test('it is told once when it comes back, however much has changed, and hears everything again', () => {
  const store = source();
  const door = makeDoor();
  let told = 0;
  door.behind(store.subscribe)(() => { told += 1; });
  door.set(false);
  store.change();
  store.change();
  door.set(true);
  assert.equal(told, 1);
  door.set(true); // still in front: nothing new
  assert.equal(told, 1);
  store.change();
  assert.equal(told, 2);
});

test('a page that opens behind another one stays quiet until it is shown', () => {
  const store = source();
  const door = makeDoor(false);
  let told = 0;
  door.behind(store.subscribe)(() => { told += 1; });
  assert.equal(door.isOpen(), false);
  store.change();
  assert.equal(told, 0);
  door.set(true);
  assert.equal(told, 1);
});

test('a closed page leaves nothing behind', () => {
  const store = source();
  const door = makeDoor();
  let told = 0;
  const stop = door.behind(store.subscribe)(() => { told += 1; });
  assert.equal(store.count(), 1);
  stop();
  assert.equal(store.count(), 0);
  door.set(false);
  door.set(true);
  assert.equal(told, 0);
});

test('one that leaves while the door opens does not trouble the others', () => {
  const store = source();
  const door = makeDoor(false);
  const seen = [];
  const stops = [];
  stops.push(door.behind(store.subscribe)(() => { seen.push('a'); stops[1](); }));
  stops.push(door.behind(store.subscribe)(() => seen.push('b')));
  stops.push(door.behind(store.subscribe)(() => seen.push('c')));
  door.set(true);
  assert.deepEqual(seen, ['a', 'c']);
  store.change();
  assert.deepEqual(seen.slice(-2), ['a', 'c']);
});

test('a page keeps its own address while another one is in front', () => {
  let page = ownAddress({ mine: '/more', theirs: null }, true, '/more');
  assert.equal(page.mine, '/more');
  page = ownAddress(page, false, '/more'); // the page has changed, the address has not yet
  page = ownAddress(page, false, '/more/reports');
  assert.equal(page.mine, '/more', 'it is still sliding away');
  page = ownAddress(page, true, '/more/reports'); // back in front, the address is a moment late again
  assert.equal(page.mine, '/more');
  page = ownAddress(page, true, '/more');
  assert.equal(page.mine, '/more');
  page = ownAddress(page, true, '/more/staff'); // its own address changes while it is in front
  assert.equal(page.mine, '/more/staff');
});
