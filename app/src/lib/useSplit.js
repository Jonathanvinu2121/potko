// Splitting a table by seats, as the page of a phone or a desktop (screens/SplitTable) and the dialog of
// a tablet (screens/tab/SplitDialog) show it: how many tables, and the seats of each. A seat given to one
// table is taken from another, so they always add up to the table's own seats. The party stays together
// with its order on the first table; the others are free for new guests. Opened on a table that is
// already split, it shares the seats out again.
import { useState } from 'react';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { tellFloor } from '../store/floorNote';
import { partsOf, splitTable } from './tableMoves';
import { giveSeat, namesFor, seatingOf, seatsFor } from './splitSeats';
import { plural } from './format';

//   onDone  what closes the page or the dialog; the floor then says what was done, with Undo
export function useSplit(tableId, onDone) {
  const tables = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const [wanted, setWanted] = useState(null); // how many tables; null until chosen
  const [given, setGiven] = useState(null); // their seats, once somebody changed them
  const [told, setTold] = useState(1); // how many guests, for an order that does not say
  const [busy, setBusy] = useState(false);
  const asked = tables.find((x) => x.id === tableId);
  const parent = asked?.parent_table_id ? tables.find((x) => x.id === asked.parent_table_id) : asked;
  if (!parent || parent.seats < 2) return { synced, parent, cannot: true };

  const parts = parent.status === 'split' ? partsOf(tables, parent.id) : [];
  const again = parts.length > 0;
  const seated = !again && !!parent.order_id;
  const counted = seated && parent.order_guests > 0;
  const party = !seated ? 0 : counted ? parent.order_guests : told;
  const { least, most, minOf } = seatingOf(parent, parts, party);
  const full = most < least;
  const count = Math.max(least, Math.min(most, wanted ?? (again ? parts.length : 2)));
  const fresh = full ? [] : seatsFor(parent, parts, party, count, minOf);
  const seats = given?.length === count && given.every((n, i) => n >= minOf(i)) ? given : fresh;
  const names = namesFor(parent, parts, count);
  const changed = !again || count !== parts.length || seats.some((n, i) => n !== parts[i].seats);

  const choose = (n) => {
    setWanted(n);
    setGiven(null);
  };
  const what = (i) => {
    const part = parts[i];
    if (again && part) return part.order_id ? `${part.order_guests ? plural(part.order_guests, 'guest') : 'Guests'} seated` : part.locked_by ? `Taken by ${part.locked_by_name}` : 'Free';
    return i === 0 && seated ? 'Keeps the current order' : 'Free for new guests';
  };
  const rows = full
    ? []
    : names.map((name, i) => ({
        name,
        what: what(i),
        keeps: i === 0 && seated,
        seats: seats[i],
        min: minOf(i),
        max: giveSeat(seats, i, 1, minOf) ? parent.seats : seats[i],
        change: (n) => setGiven(giveSeat(seats, i, n > seats[i] ? 1 : -1, minOf) ?? seats),
      }));

  const split = async () => {
    setBusy(true);
    try {
      const list = seats.map((n, i) => ({ ...(parts[i] ? { id: parts[i].id } : {}), seats: n }));
      if (seated && !counted) list[0].guests = party;
      const done = await splitTable({ parent, parts: list, before: parts });
      onDone();
      tellFloor(done);
    } catch (err) {
      setBusy(false);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    }
  };

  // Two or three tables are one tap away; more are added below the list.
  const choices = Array.from({ length: Math.max(0, Math.min(3, most) - least + 1) }, (_, i) => least + i);
  if (!full && !choices.includes(count)) choices.push(count);
  return {
    synced,
    parent,
    parts,
    party,
    full, // the guests fill every seat: there is nothing to split off
    asks: seated && !counted ? { guests: told, most: parent.seats, tell: setTold } : null, // the order does not say how many guests
    count,
    choices,
    choose,
    more: count >= 3 && count < most ? () => choose(count + 1) : null,
    rows,
    together: names.join(' + '),
    used: seats.reduce((a, b) => a + b, 0),
    facts: [plural(parent.seats, 'seat'), party ? `${plural(party, 'guest')} seated` : again ? `split into ${parts.length}` : null].filter(Boolean),
    title: again && count === parts.length ? 'Save the seats' : `Split into ${count} tables`,
    changed,
    busy,
    split,
  };
}
