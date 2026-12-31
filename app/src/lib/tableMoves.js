// What can be done to tables on the floor, each with its way back: a party moves to another table,
// whole tables are joined for one party, a table is split by seats, the parts of a split table are put
// together again. Every function does it on the server and returns what to tell the floor
// ({ text, sub, more, tableIds, undo }, see store/floorNote).
import { send } from './ws';
import { useLive } from '../store/live';
import { groupLabel } from './units';
import { plural, tableName } from './format';

const live = () => useLive.getState().tables;
// A bill that somebody already paid a part of is never merged, so what needs a merge has no way back.
const partPaid = (orderId) => !!orderId && useLive.getState().orders.find((o) => o.id === orderId)?.paid_total > 0;
const partNumber = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;
export const partsOf = (tables, parentId) => tables.filter((x) => x.parent_table_id === parentId).sort((a, b) => partNumber(a.label) - partNumber(b.label));
export const seatsOf = (table) => table.seats + (table.joined || []).reduce((n, j) => n + j.seats, 0);
// 'T1 + T2' -> 'Table 1 + Table 2': the words a guest would use, never 'Table T1'.
export const named = (label) => String(label).split(/\s*\+\s*/).map(tableName).join(' + ');

// ---- a party moves ----

export async function moveParty({ orderId, from, to }) {
  const joined = (from.joined || []).map((j) => j.id);
  const siblings = from.parent_table_id ? partsOf(live(), from.parent_table_id) : [];
  await send('table.transfer', { orderId, toTableId: to.id });
  const undo = async () => {
    // A split table whose last party left is one table again: go back to it and cut it as it was.
    const there = live().some((x) => x.id === from.id);
    const home = there ? from.id : from.parent_table_id;
    await send('table.transfer', { orderId, toTableId: home });
    if (!there && siblings.length > 1) await send('table.split', { tableId: home, parts: [from, ...siblings.filter((p) => p.id !== from.id)].map((p) => ({ seats: p.seats })) });
    if (joined.length) await send('table.merge', { tableIds: [from.id, ...joined] });
    const back = there ? from : live().find((x) => x.parent_table_id === home && x.order_id === orderId) ?? { id: home, label: from.label };
    return { text: `Back at ${named(groupLabel(from))}`, tableIds: [back.id] };
  };
  return { text: `${named(groupLabel(from))} moved to ${named(groupLabel(to))}`, more: 'Kitchen tickets and bill updated', tableIds: [to.id], undo: joined.length && partPaid(orderId) ? undefined : undo };
}

// ---- whole tables joined for one party ----

//   tables  all of them; the bill stays on the one that has it (the lead), which is named first
export async function joinTables(tables) {
  // Tables set up together before (T5 + T6) are set up together again by Undo.
  const groups = tables.filter((x) => x.joined?.length).map((x) => [x.id, ...x.joined.map((j) => j.id)]);
  const { table } = await send('table.merge', { tableIds: tables.map((x) => x.id) });
  const parties = tables.filter((x) => x.order_id).length;
  const undo = async () => {
    await send('table.unjoin', { tableId: table.id });
    for (const tableIds of groups) await send('table.merge', { tableIds });
    return { text: `${tables.map((x) => groupLabel(x)).join(', ')} are apart again`, tableIds: tables.map((x) => x.id) };
  };
  const seats = tables.reduce((n, x) => n + seatsOf(x), 0);
  // Two bills made one cannot be taken apart again.
  return { text: `${groupLabel(table)} merged`, sub: `${plural(seats, 'seat')} · one order · one bill`, tableIds: [table.id], undo: parties > 1 ? undefined : undo };
}

// Joined tables stand on their own again; the order stays on the first.
export async function separateTables(table) {
  const ids = [table.id, ...table.joined.map((j) => j.id)];
  await send('table.unjoin', { tableId: table.id });
  const undo = async () => {
    await send('table.merge', { tableIds: ids });
    return { text: `${groupLabel(table)} are together again`, tableIds: [table.id] };
  };
  return { text: `${groupLabel(table)} are apart again`, more: table.order_id ? `Order and bill stay on ${named(table.label)}` : undefined, tableIds: ids, undo };
}

// ---- a table cut by seats ----

// Cuts a table as `before` says: parts that are still there keep their party, the others come back free.
async function cutAs(parentId, before) {
  const now = partsOf(live(), parentId);
  const kept = before.map((p) => (now.some((x) => x.id === p.id) ? { id: p.id, seats: p.seats } : { seats: p.seats }));
  // On a table that is whole again its party takes the first part.
  const first = before.findIndex((p) => p.order_id);
  const parts = now.length || first < 1 ? kept : [kept[first], ...kept.filter((_, i) => i !== first)];
  return send('table.split', { tableId: parentId, parts });
}

//   parts   [{ id?, seats, guests? }]
//   before  its parts now, when it is already split
export async function splitTable({ parent, parts, before = [] }) {
  const { parts: made } = await send('table.split', { tableId: parent.id, parts });
  const ids = made.map((p) => p.table_id);
  const undo = async () => {
    if (before.length) {
      await cutAs(parent.id, before);
      return { text: `${named(parent.label)} is split as before`, tableIds: before.map((p) => p.id) };
    }
    const now = partsOf(live(), parent.id);
    if (now.filter((p) => p.status !== 'free' || p.locked_by).length > 1) throw new Error(`${named(parent.label)} has new guests, so it stays split`);
    await send('table.merge', { tableIds: ids });
    return { text: `${named(parent.label)} is one table again`, tableIds: [parent.id] };
  };
  const labels = made.map((p) => p.table_label);
  const list = labels.length > 2 ? plural(labels.length, 'table') : labels.join(' and ');
  const more = parent.order_id ? `Order and bill stay on ${labels[0]}` : `${plural(parent.seats, 'seat')} in all`;
  return { text: `${named(parent.label)} split into ${list}`, more, tableIds: ids, undo: !before.length && partPaid(parent.order_id) ? undefined : undo };
}

// The parts of a split table put together again: all of them, or some.
export async function mergeParts({ parent, parts, chosen }) {
  const { table } = await send('table.merge', { tableIds: chosen.map((p) => p.id) });
  const whole = chosen.length === parts.length;
  const parties = chosen.filter((p) => p.order_id).length;
  const undo = async () => {
    await cutAs(parent.id, parts);
    return { text: `${named(parent.label)} is split as before`, tableIds: partsOf(live(), parent.id).map((p) => p.id) };
  };
  return { text: whole ? `${named(parent.label)} is one table again` : `${chosen.map((p) => p.label).join(' + ')} are one table`, more: `${plural(chosen.reduce((n, p) => n + p.seats, 0), 'seat')}${parties ? ' · one order · one bill' : ''}`, tableIds: [table.id], undo: parties > 1 ? undefined : undo };
}
