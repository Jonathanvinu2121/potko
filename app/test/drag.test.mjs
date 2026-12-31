// Rows put in order by dragging: how they stand while the server is being told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inOrder, movedTo } from '../src/lib/dragOrder.js';

const rows = (...ids) => ids.map((id) => ({ id }));
const ids = (list) => list.map((row) => row.id).join(' ');
const keyOf = (row) => row.id;

test('a row moves down or up, the others keep their order', () => {
  const before = rows(1, 2, 3, 4);
  assert.equal(ids(movedTo(before, 0, 2)), '2 3 1 4');
  assert.equal(ids(movedTo(before, 3, 0)), '4 1 2 3');
  assert.equal(ids(before), '1 2 3 4', 'the list it was given is left alone');
});

test('the dropped order holds while the old one is still the server’s', () => {
  assert.equal(ids(inOrder(rows(1, 2, 3), keyOf, [2, 3, 1])), '2 3 1');
});

test('the rows are the newest ones: changed, added at the end, gone', () => {
  const now = [{ id: 1, name: 'Naan' }, { id: 5 }, { id: 3 }, { id: 6 }];
  const shown = inOrder(now, keyOf, [2, 3, 1]);
  assert.equal(ids(shown), '3 1 5 6');
  assert.equal(shown[1].name, 'Naan');
});
