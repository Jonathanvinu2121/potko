// Rows put in order by dragging (components/DragList).

// The row at place `from`, moved to place `to`.
export function movedTo(rows, from, to) {
  const next = [...rows];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// The rows in the order they were dropped in, for as long as the server has not answered. The rows
// themselves are the newest: one that came in meanwhile stands at the end, one that is gone is left out.
//   keys  the keys of the rows as they were dropped, top to bottom
export function inOrder(rows, keyOf, keys) {
  const place = new Map(keys.map((key, index) => [key, index]));
  const at = (row) => place.get(keyOf(row)) ?? keys.length;
  return [...rows].sort((a, b) => at(a) - at(b));
}
