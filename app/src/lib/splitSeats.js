// How a table is split by seats: how many tables it can become, what they are called, and the seats each
// of them starts with. (The server checks the same.) parts: the table's parts now, when it is split
// already; party: how many guests sit at it, when it is still whole.
const MAX_PARTS = 12;
const numberOf = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;
const add = (list) => list.reduce((a, b) => a + b, 0);

// Shares `total` out over `count` parts as evenly as possible: 5 over 2 = [3, 2].
const even = (total, count) => Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));

// The same in pairs, as tables are made: 6 over 2 = [4, 2], 8 over 2 = [4, 4]. An odd seat goes to the
// smallest; where there is no pair for everybody, they are shared one by one.
function inPairs(total, count) {
  const pairs = Math.floor(total / 2);
  if (pairs < count) return even(total, count);
  const list = even(pairs, count).map((n) => n * 2);
  if (total % 2) list[list.indexOf(Math.min(...list))] += 1;
  return list;
}

// The names the parts will have: kept parts keep theirs, new ones take the lowest free number.
export function namesFor(parent, parts, count) {
  const used = new Set(parts.slice(0, count).map((p) => numberOf(p.label)));
  return Array.from({ length: count }, (_, i) => {
    if (parts[i]) return parts[i].label;
    let n = 1;
    while (used.has(n)) n += 1;
    used.add(n);
    return `${parent.label}.${n}`;
  });
}

// What can be split, from who sits where:
//   nobody seated     every part gets at least one seat: 2 parts up to the table's seats
//   a party seated    the party stays together on the first part, which has at least their seats, and
//                     only the free seats make further parts: 4 seats with 2 guests can be 2 + 2 or
//                     2 + 1 + 1, never four parts; a full table cannot be split
//   already split     a part with guests keeps at least their seats; the free seats are shared again
// Gives { least, most, minOf }: how many parts, and the least seats of part i. most < least: it cannot.
export function seatingOf(parent, parts, party) {
  if (parts.length > 0) {
    const need = parts.map((p) => (p.order_id ? Math.max(1, p.order_guests || 1) : 1));
    const lastHeld = parts.reduce((last, p, i) => (p.order_id || p.locked_by ? i : last), -1);
    return { least: Math.max(2, lastHeld + 1), most: Math.min(MAX_PARTS, parts.length + parent.seats - add(need)), minOf: (i) => need[i] ?? 1 };
  }
  if (party > 0) return { least: 2, most: Math.min(MAX_PARTS, 1 + parent.seats - party), minOf: (i) => (i === 0 ? party : 1) };
  return { least: 2, most: Math.min(MAX_PARTS, parent.seats), minOf: () => 1 };
}

// The seats each part starts with: shared in pairs (boards TableSplit, Mark 2, and TabTableSplit: 6 seats
// are 4 and 2, with 2 guests or with 3). A party that needs more has it from the largest of the others,
// in pairs too while every other part keeps one. On a table that is split already the parts keep their
// seats, and seats come from or go to the free ones.
export function seatsFor(parent, parts, party, count, minOf) {
  if (!parts.length) {
    const list = inPairs(parent.seats, count);
    const paired = party + (party % 2);
    const need = parent.seats - paired >= 2 * (count - 1) ? paired : party;
    while (list[0] < need) {
      const largest = Math.max(...list.slice(1));
      list[list.lastIndexOf(largest)] -= 1;
      list[0] += 1;
    }
    return list;
  }
  const list = Array.from({ length: count }, (_, i) => parts[i]?.seats ?? 1);
  let diff = parent.seats - add(list);
  for (let i = count - 1; i >= 0 && diff !== 0; i -= 1) {
    if (diff > 0) {
      if (!parts[i]?.order_id || i === 0) {
        list[i] += diff;
        diff = 0;
      }
    } else {
      const take = Math.min(-diff, list[i] - minOf(i));
      list[i] -= take;
      diff += take;
    }
  }
  if (diff > 0) list[count - 1] += diff;
  return list;
}

// One seat more or less for part i: it comes from, or goes to, the next part that can spare one or take
// one. Gives the new seats, or null when no other part has a seat to give.
export function giveSeat(seats, i, step, minOf) {
  const others = Array.from({ length: seats.length - 1 }, (_, k) => (i + 1 + k) % seats.length);
  const other = step > 0 ? others.find((k) => seats[k] > minOf(k)) : others[0];
  if (other === undefined || seats[i] + step < minOf(i)) return null;
  return seats.map((n, k) => (k === i ? n + step : k === other ? n - step : n));
}
