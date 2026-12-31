// Tables joined for one party are drawn as one big table with everybody's chairs round it (boards
// TableMergeDone Mark 4 and TabTableMergeDone). This finds the floor for it: where its tables stood, as
// long as the row or the column they stood in, and never over a table that is not its own.
// Places are points on the plan: x and y are the middle of a card, w and h its size.

const clamp = (v, least, most) => Math.max(least, Math.min(most, v));
const LONGEST = 1.7; // times its natural length: where its tables stood far apart, chairs would be lost on it

// Its size with its chairs, before the plan is scaled. Lying down the chairs are above and below it,
// standing up they are at its sides.
//   w, h          as it is drawn when there is room
//   least         as small as its words allow
//   slim          the least width where it stands over two or more of its tables' own places
export function bigSize(seats, kind, planWidth) {
  const side = Math.ceil(seats / 2);
  if (kind === 'tablet') {
    const plan = Math.min(planWidth, 1100);
    return {
      lying: { w: Math.max(side * 24 + 28, 200, Math.round(plan * 0.29)), h: 140, least: [170, 108] },
      upright: { w: Math.max(150, Math.round(plan * 0.2224)), h: clamp(side * 28 + 46, 180, 340), least: [140, 172] },
    };
  }
  return {
    lying: { w: clamp(side * 22 + 24, 188, 270), h: 132, least: [160, 104] },
    // Between the columns of a phone's floor it is as wide as the cards that stood there above each other.
    upright: { w: 188, h: clamp(side * 28 + 46, 172, 330), least: [146, 164], slim: 108 },
  };
}

// The free floor round a point: every rectangle that holds it, touches no other card and cannot be made
// taller. `gap` is kept to the other cards and to the walls.
function freeRound(at, others, floor, gap) {
  const walls = others.map((o) => ({ left: o.x - o.w / 2 - gap, right: o.x + o.w / 2 + gap, top: o.y - o.h / 2 - gap, bottom: o.y + o.h / 2 + gap }));
  const edge = { left: floor.left + gap, right: floor.right - gap, top: floor.top + gap, bottom: floor.bottom - gap };
  const lefts = new Set([edge.left, ...walls.map((o) => o.right).filter((x) => x > edge.left && x < at.x)].map(Math.round));
  const rights = new Set([edge.right, ...walls.map((o) => o.left).filter((x) => x < edge.right && x > at.x)].map(Math.round));
  const found = [];
  for (const left of lefts)
    for (const right of rights) {
      let { top, bottom } = edge;
      for (const o of walls) {
        if (o.right <= left + 1 || o.left >= right - 1) continue;
        if (o.bottom <= at.y) top = Math.max(top, o.bottom);
        else if (o.top >= at.y) bottom = Math.min(bottom, o.top);
        else bottom = -Infinity; // it stands beside the point: this rectangle would run into it
      }
      if (right > left && bottom > top) found.push({ left, right, top, bottom });
    }
  return found;
}

// The big table in one free rectangle, lying or upright; null when it does not fit.
function fit(free, size, upright, s, spots, floor) {
  const room = { w: free.right - free.left, h: free.bottom - free.top };
  const lead = spots[0];
  const here = spots.filter((p) => p.x > free.left && p.x < free.right && p.y > free.top && p.y < free.bottom);
  const leastW = here.length > 1 && size.slim ? size.slim : size.least[0];
  if (room.w < leastW * s || room.h < size.least[1] * s) return null;
  // The floor its tables leave free there.
  const left = Math.max(free.left, Math.min(...here.map((p) => p.x - p.w / 2)));
  const right = Math.min(free.right, Math.max(...here.map((p) => p.x + p.w / 2)));
  const top = Math.max(free.top, Math.min(...here.map((p) => p.y - p.h / 2)));
  const bottom = Math.min(free.bottom, Math.max(...here.map((p) => p.y + p.h / 2)));
  const natural = { w: size.w * s, h: size.h * s };
  const w = Math.min(room.w, upright ? natural.w : clamp(right - left, natural.w, natural.w * LONGEST));
  const h = Math.min(room.h, upright ? clamp(bottom - top, natural.h, natural.h * LONGEST) : natural.h);

  // Along its length it is in the middle of that floor, but always at the place of the main table.
  // Across, where that floor is wider than the table, it stands at the side of the nearer wall.
  const along = (from, to, long, near, half) => {
    const middle = (from + to) / 2;
    if (!here.includes(lead)) return middle;
    if (near - half < middle - long / 2) return near - half + long / 2;
    if (near + half > middle + long / 2) return near + half - long / 2;
    return middle;
  };
  const across = (from, to, wide, wall) => {
    if (to - from <= wide) return (from + to) / 2;
    return (from + to) / 2 < wall ? from + wide / 2 : to - wide / 2;
  };
  const x = upright ? across(left, right, w, (floor.left + floor.right) / 2) : along(left, right, w, lead.x, lead.w / 2);
  const y = upright ? along(top, bottom, h, lead.y, lead.h / 2) : across(top, bottom, h, (floor.top + floor.bottom) / 2);
  const at = { x: clamp(x, free.left + w / 2, free.right - w / 2), y: clamp(y, free.top + h / 2, free.bottom - h / 2), w, h, upright };

  // How good it is: over as many of its tables' places as can be, large enough, and with the form of the
  // row or the column they stood in. A table alone in its free floor is replaced by one lying down.
  const spread = (key) => Math.max(...here.map((p) => p[key])) - Math.min(...here.map((p) => p[key]));
  const shared = (a, b, side) => Math.max(0, Math.min(a[side.at] + a[side.of] / 2, b[side.at] + b[side.of] / 2) - Math.max(a[side.at] - a[side.of] / 2, b[side.at] - b[side.of] / 2));
  const covered = spots.reduce((sum, p) => sum + (shared(p, at, { at: 'x', of: 'w' }) * shared(p, at, { at: 'y', of: 'h' })) / (p.w * p.h), 0);
  const full = Math.min(1, w / natural.w) * Math.min(1, h / natural.h);
  const form = upright === spread('y') > spread('x') ? 1 : 0;
  const far = Math.hypot(at.x - lead.x, at.y - lead.y) / Math.hypot(floor.right - floor.left, floor.bottom - floor.top);
  return { at, score: covered + full * 1.5 + form - far * 0.2 };
}

// Gives { x, y, w, h, upright }, and small when there is no room for a big table: it then has the place
// and the size of the main table's own card.
//   spots   the places of its tables, the main one first
//   others  the places of everything else on the plan
//   floor   { left, right, top, bottom } where tables may stand
//   s       the plan's scale
export function bigTable({ spots, others, floor, seats, kind, planWidth, s }) {
  const size = bigSize(seats, kind, planWidth);
  for (const around of spots)
    for (const gap of [8, 4]) {
      let best = null;
      for (const free of freeRound(around, others, floor, gap))
        for (const upright of [false, true]) {
          const made = fit(free, upright ? size.upright : size.lying, upright, s, spots, floor);
          if (made && (!best || made.score > best.score)) best = made;
        }
      if (best) return best.at;
    }
  // As wide as the floor beside the main table allows, for a name of several tables.
  const [lead] = spots;
  const least = size.lying.least[0] * s;
  const wide = freeRound(lead, others, floor, 4)
    .filter((f) => f.right - f.left >= lead.w && f.top <= lead.y - lead.h / 2 && f.bottom >= lead.y + lead.h / 2)
    .sort((a, b) => b.right - b.left - (a.right - a.left))[0];
  if (!wide) return { ...pick(lead), upright: false, small: true };
  const w = Math.min(least, wide.right - wide.left);
  return { x: clamp(lead.x, wide.left + w / 2, wide.right - w / 2), y: lead.y, w, h: lead.h, upright: false, small: true };
}

const pick = ({ x, y, w, h }) => ({ x, y, w, h });

// The chairs on both sides of a big table, guests first: [[true, true, false], [false, false, false]].
// Lying down that is above and below it, standing up at its left and its right.
//   guests  null: every chair is as filled as the others (a free table)
export function bigChairs(seats, guests) {
  const first = Math.ceil(seats / 2);
  const sat = guests == null ? Infinity : guests;
  const row = (from, count) => Array.from({ length: count }, (_, i) => from + i < sat);
  return [row(0, first), row(first, Math.floor(seats / 2))];
}
