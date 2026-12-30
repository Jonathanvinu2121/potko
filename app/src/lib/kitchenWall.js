// How the kitchen TV lays its tickets out, without anything drawn: how a long ticket is split, which column
// each one goes into, and the short words of its top bar. (The drawing is components/KitchenDisplay.js.)
import { changeMarks, isWaiting, kotLabel, kotNotes, liveItems } from './kitchen';
import { plural } from './format';

const PER = 5; // dishes on a one-column ticket
export const PER_WIDE = 8; // dishes on each part of a split ticket, two columns wide
const LAST = 10; // the last part (or the only one) may hold this many, so no ticket is split for a dish or two

// A station's three-letter tag, from its name: Tandoor → TND, Chinese → CHN, Bar → BAR.
export function stationCode(name = '') {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length <= 3) return letters;
  let code = letters[0];
  for (const ch of letters.slice(1)) {
    if (code.length === 3) break;
    if (!'AEIOU'.includes(ch) && ch !== code[code.length - 1]) code += ch;
  }
  return (code + letters.slice(1)).slice(0, 3);
}

const minuteOf = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + (m || 0);
};
// The service that is on, by the restaurant's own hours: "Lunch Service" is Lunch here.
export function serviceNow(services, d) {
  const at = d.getHours() * 60 + d.getMinutes();
  const on = (services ?? []).find((x) => {
    const from = minuteOf(x.from),
      to = minuteOf(x.to);
    return from <= to ? at >= from && at < to : at >= from || at < to;
  });
  return on ? on.name.replace(/ service$/i, '') : null;
}

// Whether a browser runs on a television, by the name it gives itself (Samsung, LG, Sony, Fire TV, Chromecast,
// anything that ends in "TV"). In the app the device says so itself.
export const isTelevision = (agent = '') => /tv\b|web0s|tizen|bravia|crkey|chromecast/i.test(agent) || /\bAFT[A-Z0-9]+\b/.test(agent);

// ---- Names and counters on a screen of any width ----

// The small line under a ticket's name. It may take a second line, but breaks only between two facts
// (or between the numbers of several KOTs).
const whole = (fact) => fact.replace(/ /g, '\u00a0');
export function headFacts(order) {
  const kot = kotLabel(order)?.replace(' ', '\u00a0');
  const facts = order.type === 'dine_in' ? [kot, order.waiter_name?.split(' ')[0], order.guests ? whole(plural(order.guests, 'guest')) : null] : [kot, order.customer_name && order.car_number ? whole(order.car_number) : null];
  return facts.filter(Boolean).join('\u00a0· ');
}

// All of these count in pixels of the screen. `z` gives a length of the board there, `px` the size a text of
// the board is drawn in: never under 11, so on a small TV the words need more room than the scale says.

// Whether a name fits one line of `room` when its letters are made smaller, down to `least`. If not, it is
// written that small on two lines. (Android knows no lowest size for a text that shrinks to fit: a
// guest with a very long name would get letters nobody can read from the pass.)
export const nameFits = (name, least, room) => String(name).length * least * 0.52 <= room;

// A card in Up next: how wide it is when `count` of them share the strip, and what it leaves for the name
// beside the kind of order (its word, else its sign), the NEW mark and the time.
export const nextCard = (strip, count, z) => Math.min(z(300), (strip + z(10)) / count - z(10));
export const nextRoom = (card, { kind, fresh, time }, z, px) => card - z(55) - (kind ? kind.length * px(11) * 0.57 + z(14) : z(22)) - (fresh ? px(10) * 2.55 + z(22) : 0) - (time.length * px(15) * 0.57 + z(22));

// The least width of such a card: an ordinary name in its smallest letters beside all the rest (262 on the
// board; a little more than the scale says where letters stop getting smaller).
export const nextLeast = (z, px) => Math.max(z(262), Math.ceil('Priya Sharma'.length * px(14) * 0.52 - nextRoom(0, { kind: null, fresh: true, time: '12m' }, z, px)));

// How the kitchens' counters share the top bar: with their names; if those do not all fit, with the three
// letters their dishes carry on the tickets, in one row or in two.
export function barPlan(stations, room, z, px) {
  const wide = (word, letter) => stations.reduce((sum, s) => sum + z(56) + word(s).length * px(14) * letter + Math.max(2, String(s.total).length) * px(19) * 0.6, z(12) * (stations.length - 1));
  if (wide((s) => s.name, 0.59) <= room) return { short: false, rows: 1 };
  return { short: true, rows: wide((s) => s.code, 0.74) <= room ? 1 : 2 };
}

// A ticket's height in the board's pixels before it has been measured (the board's own estimate).
export function guess(unit) {
  let h = 98 + (!unit.wide && headFacts(unit.order).length > 30 ? 16 : 0) + 44 + (unit.part === 0 && unit.all.some((i) => i.allergy_note) ? 30 : 0) + (unit.part === unit.parts - 1 ? (unit.all.filter((i) => i.note).length + kotNotes(unit.all).length) * 22 : 0);
  const rowH = unit.items.map((i) => 42 + changeMarks(i).length * 18 + ((i.size ? `${i.name_snapshot} (${i.size})` : i.name_snapshot).length > (unit.wide ? 22 : 18) ? 22 : 0));
  if (unit.wide) for (let r = 0; r < rowH.length; r += 2) h += Math.max(rowH[r], rowH[r + 1] || 0);
  else rowH.forEach((x) => (h += x));
  return h;
}

// The tickets on the fire as the parts the screen shows: up to 5 dishes in one column, up to 10 across
// two, more than that split into parts of 8 (the last up to 10) that sit side by side. A page that
// scrolls keeps each ticket in one piece.
export function unitsOf(cooking, columns, split) {
  return cooking.map((order) => {
    const all = liveItems(order).filter((i) => !isWaiting(i));
    const parts = [];
    for (let p = 0; p < all.length; p += parts[parts.length - 1].length) parts.push(all.slice(p, split && all.length - p > LAST ? p + PER_WIDE : undefined));
    return parts.map((items, part) => {
      const wide = columns >= 2 && items.length > PER;
      return { key: `${order.id}:${part}:${wide ? 2 : 1}`, order, all, items, part, parts: parts.length, wide, cols: wide ? 2 : 1 };
    });
  });
}

// Packs the tickets into the columns: each order (all its parts side by side) goes where its top is
// highest, and a one-column ticket left above a gap is stretched down to close it. A gap with nothing above
// it (a wide party that starts lower than an empty column) is kept in mind for a later ticket that fits it.
export function pack(groups, columns, colWidth, gap, heightOf) {
  const H = Array(columns).fill(0);
  const last = Array(columns).fill(null);
  const holes = Array.from({ length: columns }, () => null); // per column: { top, bottom }
  const placed = [];
  // The highest hole a ticket fits into; it takes all of it, so nothing is left open below it.
  const fill = (unit) => {
    const height = heightOf(unit);
    let best = null;
    for (let c = 0; c + unit.cols <= columns; c++) {
      const span = holes.slice(c, c + unit.cols);
      if (span.some((h) => !h)) continue;
      const top = Math.max(...span.map((h) => h.top));
      const bottom = Math.min(...span.map((h) => h.bottom));
      if (bottom - top >= height && (!best || top < best.top)) best = { c, top, bottom };
    }
    if (!best) return false;
    const { c, top, bottom } = best;
    placed.push({ unit, left: c * (colWidth + gap), top, width: unit.cols * colWidth + (unit.cols - 1) * gap, height: bottom - top, stretched: true });
    holes.fill(null, c, c + unit.cols);
    return true;
  };
  const place = (units) => {
    if (units.length === 1 && fill(units[0])) return;
    const w = units.reduce((n, u) => n + u.cols, 0);
    let best = 0;
    let bestTop = Infinity;
    for (let c = 0; c + w <= columns; c++) {
      const top = Math.max(...H.slice(c, c + w));
      if (top < bestTop) {
        bestTop = top;
        best = c;
      }
    }
    for (let k = best; k < best + w; k++) {
      const q = last[k];
      if (q && q.unit.cols === 1 && H[k] < bestTop) {
        q.height += bestTop - H[k];
        q.stretched = true;
        H[k] = bestTop;
      } else if (H[k] < bestTop) holes[k] = { top: H[k], bottom: bestTop - gap };
    }
    let c = best;
    for (const unit of units) {
      const p = { unit, left: c * (colWidth + gap), top: bestTop, width: unit.cols * colWidth + (unit.cols - 1) * gap, height: heightOf(unit), stretched: false };
      for (let k = c; k < c + unit.cols; k++) {
        H[k] = bestTop + p.height + gap;
        last[k] = p;
      }
      c += unit.cols;
      placed.push(p);
    }
  };
  for (const units of groups) {
    if (units.reduce((n, u) => n + u.cols, 0) <= columns) place(units);
    else units.forEach((u) => place([u]));
  }
  return { placed, height: Math.max(0, ...H.map((h) => h - gap)) };
}
