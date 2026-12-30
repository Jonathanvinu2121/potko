import { memo, useEffect, useRef, useState } from 'react';
import { Dimensions, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { useTheme, Surface } from '../theme';
import { FLOOR_LEGEND, TABLE_STATUS } from '../lib/orders';
import { money, elapsed, plural } from '../lib/format';
import { minutesSince } from '../lib/useNow';
import { useFloorNote, takeBack } from '../store/floorNote';
import { useToastRoom } from '../store/toast';
import { Enter, Press } from '../theme/motion';
import { Txt, Small } from './Txt';
import { Icon } from './Icon';
import { Glyph, HIDDEN } from './Glyph';
import { Dot } from './Rows';
import { TablePieces } from './TableGraphic';

const SIZE = { small: 0.84, medium: 1, large: 1.18 };
const clamp = (v) => Math.max(0, Math.min(1, v));
const partNumber = (label) => Number(String(label).slice(String(label).lastIndexOf('.') + 1)) || 0;

// Tables with no place on the plan yet are laid out in rows of three, so a new area is usable at once.
export function autoPlace(tables) {
  const loose = tables.filter((t) => t.pos_x == null || t.pos_y == null);
  const rows = Math.max(1, Math.ceil(tables.length / 3));
  const spots = [];
  for (let r = 0; r < rows + 2; r += 1) for (let c = 0; c < 3; c += 1) spots.push({ x: 0.18 + c * 0.32, y: Math.min(0.94, 0.12 + r * (0.8 / Math.max(rows, 3))) });
  const taken = (s) => tables.some((t) => t.pos_x != null && Math.abs(t.pos_x - s.x) < 0.2 && Math.abs(t.pos_y - s.y) < 0.12);
  const free = spots.filter((s) => !taken(s));
  const placed = new Map();
  loose.forEach((t, i) => placed.set(t.id, free[i] ?? { x: 0.18 + (i % 3) * 0.32, y: 0.94 }));
  return tables.map((t) => (placed.has(t.id) ? { ...t, pos_x: placed.get(t.id).x, pos_y: placed.get(t.id).y, unplaced: true } : t));
}

// The plan is a scale drawing: places are fractions of its width and height, and every table is
// drawn at the size it has on a 390-wide phone (where the plan is 358 wide), then scaled with the
// plan, so tables never collide on a smaller phone.
const PLAN_WIDTH = 358;
const TILE_HEIGHT = 104;
const DESK_HEIGHT = 112; // on a desktop: chairs above and below the table, two lines under it, and air round them
const planScale = (width) => (width > 0 ? Math.max(0.75, Math.min(1.3, width / PLAN_WIDTH)) : 1);
// Four kinds of plan: 'phone'; 'tablet' (a waiter's), whose cards keep their height and get wider with
// the plan; 'desk', the service on a desktop; and 'setup', a desktop's plan while it is arranged.
//   [most seats, least width, share of the plan's width]
const TABLET_WIDTHS = [[2, 68, 0.117], [4, 78, 0.146], [6, 113, 0.2], [Infinity, 137, 0.24]];
const TABLET_HEIGHT = [104, 122]; // least, when the page is too low for all the rows, and as drawn
const PICK_HEIGHT = 80; // the least for a tile to choose from: only its name and one line
// A table's card is as wide as its chairs need.
function tileWidth(table, kind, planWidth) {
  const seats = table.seats || 2;
  if (kind === 'setup') return setupSize(table)[0];
  if (kind === 'desk') return Math.round((seats <= 6 ? 158 : 190) * (SIZE[table.size] ?? 1));
  if (kind === 'tablet') {
    const [, least, share] = TABLET_WIDTHS.find(([most]) => seats <= most);
    return Math.max(least, Math.round(share * Math.min(planWidth, 1100) * (SIZE[table.size] ?? 1)));
  }
  const base = (table.shape === 'round' && seats <= 4) || seats <= 2 ? 94 : seats <= 4 ? 110 : seats <= 6 ? 138 : 166;
  return Math.round(base * (SIZE[table.size] ?? 1));
}

// On the set-up page of a desktop a table has the shape it has in the room (board A5c).
function setupSize({ shape, seats }) {
  if (shape === 'round') return seats > 4 ? [120, 120] : [100, 100];
  if (shape === 'rectangle' || shape === 'booth') return [Math.max(180, Math.min(seats, 12) * 34), 96];
  return [seats > 6 ? 150 : seats > 4 ? 130 : 104, 96];
}
const SETUP_CHAIRS = 14; // a row of chairs and its gap, above and below
const tileHeight = (table, kind, tile) => (kind === 'setup' ? setupSize(table)[1] + SETUP_CHAIRS * 2 : tile);

// Tables that stand side by side get smaller cards when there is not room for them at full size, so
// they never cover each other.
function fitScale(width, tables, kind) {
  let scale = kind === 'phone' ? planScale(width) : kind === 'desk' ? 1.22 : 1;
  if (!width) return scale;
  for (const a of tables)
    for (const b of tables) {
      if (a === b || Math.abs(a.pos_y - b.pos_y) >= 0.09) continue;
      const room = Math.abs(a.pos_x - b.pos_x) * width;
      const need = (tileWidth(a, kind, width) + tileWidth(b, kind, width)) / 2 + 10;
      if (room > 0) scale = Math.min(scale, room / need);
    }
  return Math.max(0.62, scale);
}

// On a desktop the kitchen pass is written above the tables and the entrance below them.
const ROOM_TOP = 64;
const ROOM_END = 48;

// The plan is as tall as its tables need: rows that stand close together get a taller plan, so one
// table's card never runs into the one below it. On a tablet the cards first give up the space round
// their words, so the whole room stays in sight.
//   least  the height a tablet's or a desktop's page has for it
//   low    how low a tablet's cards may get
// Gives { height, tile }: the plan's height and that of a card.
function planHeight(width, tables, scale, kind, least, low) {
  if (!width) return { height: least || 456, tile: TILE_HEIGHT };
  let closest = 1;
  for (const a of tables)
    for (const b of tables) {
      const dy = b.pos_y - a.pos_y;
      if (dy >= 0.09 && dy < closest && Math.abs(a.pos_x - b.pos_x) < 0.3) closest = dy;
    }
  const needs = (tile) => (tile * scale + 12) / closest;
  if (kind === 'tablet') {
    const tile = Math.max(low, Math.min(TABLET_HEIGHT[1], Math.floor((least * closest - 12) / scale)));
    return { height: Math.round(Math.max(least, Math.min(needs(tile), 1600))), tile };
  }
  const tile = kind === 'desk' ? DESK_HEIGHT : TILE_HEIGHT;
  const height = kind === 'phone' ? Math.max(Math.min(width * 1.27, 640), Math.min(needs(tile), width * 2.6)) : Math.max(least, Math.min(needs(kind === 'setup' ? 148 : tile) + ROOM_TOP + ROOM_END, 1600));
  return { height: Math.round(height), tile };
}

// Faint dots on the floor, one every 14 points, drawn as one repeating pattern.
let dotsMade = 0;
const FloorDots = memo(function FloorDots({ width, height, color }) {
  const id = useRef(`floor-dots-${(dotsMade += 1)}`).current;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none" {...HIDDEN}>
      <Defs>
        <Pattern id={id} x={0} y={0} width={14} height={14} patternUnits="userSpaceOnUse">
          <Circle cx={7} cy={7} r={1} fill={color} />
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
});

// How a table looks in each state: free tables are amber, busy ones peach, a table whose food is
// ready is green with a glow round it.
//   kind  on a tablet a table that asked for the bill is tinted, so it is found from across the room
function lookOf(c, state, kind) {
  if (state === 'needs_payment' && kind === 'tablet') return { bg: c.primaryWash, edge: c.primaryLine, edgeWidth: 2, top: c.primaryTint, label: 'orangeInk', chair: c.primary, open: c.seatOpen, word: 'orangeInk' };
  if (state === 'ready') return { bg: c.successTint, edge: c.successLine, edgeWidth: 2, top: c.success, label: 'onSolid', chair: c.success, open: c.successLine, word: 'successText', halo: true };
  if (state === 'free') return { bg: c.card, edge: c.warningLine, edgeWidth: 1, top: c.warningTint, label: 'warningText', chair: c.warning, open: c.warning, word: 'amberInk' };
  if (state === 'split') return { bg: c.card, edge: c.cardLine, edgeWidth: 1, top: c.fill, label: 'text', chair: c.chair, open: c.chair, word: 'textSecondary' };
  return { bg: c.card, edge: c.primaryLine, edgeWidth: 1, top: c.primaryTint, label: 'text', chair: c.primary, open: c.seatOpen, word: state === 'paid' ? 'successText' : 'link' };
}

// The table seen from above, with its chairs round it. The chairs that guests sit on are filled,
// the rest are pale; guests take the chairs in reading order.
function TileArt({ shape, seats, label, look, guests, kind, least = 58 }) {
  if (kind === 'desk') return <WideArt shape={shape} seats={seats} label={label} look={look} guests={guests} />;
  const round = shape === 'round';
  const n = Math.max(1, seats || 1);
  const rest = Math.max(0, n - 2);
  const sides = round ? { left: 1, right: n >= 2 ? 1 : 0, top: Math.ceil(rest / 2), bottom: Math.floor(rest / 2) } : { left: 0, right: 0, top: Math.ceil(n / 2), bottom: Math.floor(n / 2) };
  let left = guests == null ? Infinity : guests;
  const sit = () => {
    left -= 1;
    return left >= 0;
  };
  const seat = {};
  for (const side of round ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right']) seat[side] = Array.from({ length: sides[side] }, sit);
  const chair = (on, upright, key) => <View key={key} style={{ width: upright ? 5 : 12, height: upright ? 12 : 5, borderRadius: 3, backgroundColor: on ? look.chair : look.open }} />;
  const row = (list, side) => (list.length ? <View style={{ flexDirection: 'row', gap: 4 }}>{list.map((on, i) => chair(on, false, side + i))}</View> : null);
  const tab = kind === 'tablet';
  const top = tab ? { width: [36, 36, 56, 78][sides.top] ?? 16 * sides.top + 14, height: 34, radius: 11 } : { width: Math.max(least, 30 * sides.top - 2), height: 36, radius: 12 };
  return (
    <View style={{ alignItems: 'center', gap: tab ? 5 : 4 }}>
      {row(seat.top, 'top')}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {seat.left.map((on, i) => chair(on, true, `left${i}`))}
        <View style={{ width: round ? (tab ? 36 : 40) : top.width, height: round ? (tab ? 36 : 40) : top.height, borderRadius: round ? 20 : shape === 'booth' ? 18 : top.radius, alignItems: 'center', justifyContent: 'center', backgroundColor: look.top }}>
          <Txt size={14} weight={600} color={look.label} numberOfLines={1} allowFontScaling={false}>
            {label}
          </Txt>
        </View>
        {seat.right.map((on, i) => chair(on, true, `right${i}`))}
      </View>
      {row(seat.bottom, 'bottom')}
    </View>
  );
}

// The same on a desktop: a wider table with its chairs above and below it.
function WideArt({ shape, seats, label, look, guests }) {
  const n = Math.max(1, seats || 1);
  const above = Math.ceil(n / 2);
  const sat = guests == null ? Infinity : guests;
  const w = n > 8 ? 8 : 15;
  const row = (from, count) =>
    count ? (
      <View style={{ flexDirection: 'row', gap: n > 8 ? 4 : 6 }}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={{ width: w, height: 5, borderRadius: 3, backgroundColor: from + i < sat ? look.chair : look.open }} />
        ))}
      </View>
    ) : null;
  return (
    <View style={{ alignItems: 'center', gap: 5 }}>
      {row(0, above)}
      <View style={{ width: shape === 'round' ? 96 : n > 6 ? 140 : 114, height: 36, borderRadius: shape === 'round' || shape === 'booth' ? 18 : 11, alignItems: 'center', justifyContent: 'center', backgroundColor: look.top }}>
        <Txt size={13} weight={600} color={look.label} numberOfLines={1} allowFontScaling={false}>
          {label}
        </Txt>
      </View>
      {row(above, n - above)}
    </View>
  );
}

// The plan of one dining area: every table where it stands in the room, as a card with its chairs.
//   Service view  tables show what is happening there and can be tapped. A split table is a card for
//                 each of its parts, tables joined for one party are one long card (see arrange).
//                 onPress(table) gets the table that was tapped, a part or a joined group's lead,
//                 onLongPress(table) the one that was held. Without room for that a split table is
//                 drawn whole, cut into its parts (onPress gets the whole table), and joined tables
//                 stand apart with a link mark.
//                 isTaken(table)  true for a table someone else serves: it carries a lock
//                 busyId          the table being taken right now, drawn faint
//                 dim(table)      true for tables a filter leaves out: drawn faint, still there
//                 notes          the plan tells what was just done to a table (store/floorNote)
//   Choosing      (pick) every table is a plain tile: pick(table) says how it looks and what a tap
//                 does: { state: 'start' | 'on' | 'can' | 'off', note, onPress, said }
//   Edit view     (editable) tables are plain and can be dragged; onMove(id, x, y) gets the new
//                 place as 0..1 of the plan's width and height.
//   roomy         the least height of a desktop's plan: wider tables, the kitchen pass above them and
//                 the entrance below
//   fill          the height a waiter's tablet has for it: its cards widen with the plan. selectedId is
//                 the table whose order is open beside it, ringed in ink
//   plain         the plan of the set-up pages: a white floor, the entrance as a tab, no kitchen pass; a
//                 table shows its seats, one that is switched off is dashed, a VIP table says so
//   zoom          1 fits the page; larger scrolls inside the plan
// tables: the area's tables. Parts of a split table are found among them and drawn inside their table.
export function FloorPlan({ tables, now, onPress, onLongPress, editable, onMove, selectedId, showAmount = true, isTaken, busyId, dim, brief, roomy, fill, plain, zoom = 1, notes, pick }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const whole = tables.filter((x) => !x.parent_table_id);
  const placed = autoPlace(whole);
  const partsOf = (table) => tables.filter((x) => x.parent_table_id === table.id).sort((a, b) => partNumber(a.label) - partNumber(b.label));
  const leadOf = (table) => (table.joined_to_id ? tables.find((x) => x.id === table.joined_to_id) : null);

  // While tables are dragged the plan keeps the height it opened with, so nothing jumps.
  const kind = fill ? 'tablet' : !roomy ? 'phone' : editable ? 'setup' : 'desk';
  const kept = useRef({ width: 0, height: 456, tile: TILE_HEIGHT, scale: 1 });
  if (!editable || kept.current.width !== width || kept.current.zoom !== zoom) {
    const fit = fitScale(width, placed, kind);
    kept.current = { width, zoom, scale: fit * zoom, ...planHeight(width, placed, fit, kind, fill || roomy, pick ? PICK_HEIGHT : TABLET_HEIGHT[0]) };
  }
  // top and room: where the tables may stand, from top down for `room` points.
  const h = kept.current.height;
  const box = { w: width * zoom, h: h * zoom, s: kept.current.scale, tile: kept.current.tile, top: roomy ? ROOM_TOP * zoom : 0, room: (h - (roomy ? ROOM_TOP + ROOM_END : 0)) * zoom };
  // Setting up and choosing seats show the furniture; service shows who sits together.
  const cards = box.w <= 0 ? [] : editable || plain ? placed.map((table) => ({ key: table.id, kind: 'table', table })) : arrange(placed, partsOf, box, kind);
  const ref = useRef(null);
  const { note, here, topSeen } = usePlanNote(ref, tables, !!notes);
  // For the note: every card's place, and which of them it is about.
  const stand = !here || zoom !== 1 ? [] : cards.map((c) => ({ ...(c.x == null ? spot(c.table, box, kind) : c), told: note.tableIds.some((id) => id === c.table.id || c.members?.some((m) => m.id === id) || tables.some((x) => x.id === id && x.parent_table_id === c.table.id)) }));

  return (
    <View
      ref={ref}
      collapsable={false}
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width) - 2)}
      style={[{ height: h + 2, borderRadius: fill ? 22 : 24, borderWidth: 1, borderColor: plain ? t.c.cardLine : t.c.floorLine, backgroundColor: plain && t.name !== 'dark' ? t.c.card : plain || fill ? t.c.inset : t.c.floor, overflow: 'hidden' }, t.outline]}
    >
      <Zoomed zoom={zoom} width={box.w} height={box.h}>
      {box.w > 0 ? <FloorDots width={box.w} height={box.h} color={plain ? t.c.chair : t.c.floorDot} /> : null}
      {roomy ? <Room plain={plain} /> : null}
      <Surface.Provider value="card">
        {cards.map(({ key, table, ...card }) =>
          pick ? (
            <PickTile key={key} table={table} card={{ ...card, ...(card.x == null ? spot(table, box, kind) : null) }} {...pick(table, card.kind)} />
          ) : card.kind !== 'table' ? (
            <UnitCard
              key={key}
              table={table}
              card={card}
              now={now}
              brief={brief}
              roomy={!!roomy}
              kind={kind}
              selected={!!fill && selectedId === table.id}
              lit={!!note?.tableIds.includes(table.id)}
              taken={!!isTaken?.(table)}
              busy={busyId === table.id}
              faded={!!dim?.(table)}
              onPress={onPress ? () => onPress(table) : undefined}
              onLongPress={onLongPress ? () => onLongPress(table) : undefined}
            />
          ) : (
              <PlanTable
                key={key}
                table={table}
                parts={editable ? [] : partsOf(table)}
                lead={editable ? null : leadOf(table)}
                lit={!!note?.tableIds.some((id) => id === table.id || partsOf(table).some((p) => p.id === id))}
                box={box}
                now={now}
                editable={editable}
                selected={selectedId === table.id}
                showAmount={showAmount}
                brief={brief}
                roomy={!!roomy}
                kind={kind}
                plain={!!plain}
                taken={!editable && !!isTaken?.(table)}
                busy={busyId === table.id}
                faded={!editable && !!dim?.(table)}
                onPress={onPress ? () => onPress(table) : undefined}
                onLongPress={onLongPress ? () => onLongPress(table) : undefined}
                onMove={onMove}
              />
          )
        )}
      </Surface.Provider>
      </Zoomed>
      {here ? <PlanNote note={note} place={noteSpot(note, stand, width, h, topSeen)} /> : null}
    </View>
  );
}

// A plan drawn larger or smaller than its frame: it scrolls inside the frame when it is larger.
function Zoomed({ zoom, width, height, children }) {
  if (zoom === 1) return children;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" horizontal contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        <View style={{ width, height }}>{children}</View>
      </ScrollView>
    </ScrollView>
  );
}

// The names on a desktop's plan: where the food comes from, and where guests come in.
function Room({ plain }) {
  const t = useTheme();
  if (plain) {
    return (
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', pointerEvents: 'none' }}>
        <View style={{ height: 36, paddingHorizontal: 22, borderTopLeftRadius: 12, borderTopRightRadius: 12, justifyContent: 'center', backgroundColor: t.c.track }}>
          <Txt size={12} weight={600} color="textSecondary" allowFontScaling={false}>
            ENTRANCE
          </Txt>
        </View>
      </View>
    );
  }
  return (
    <>
      <View style={{ position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center', pointerEvents: 'none' }}>
        <View style={{ height: 32, paddingHorizontal: 18, borderRadius: 10, justifyContent: 'center', backgroundColor: t.c.fill2 }}>
          <Txt size={12} weight={600} color="textMid" allowFontScaling={false} style={{ letterSpacing: 0.4 }}>
            KITCHEN PASS · COUNTER
          </Txt>
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: 10, left: 0, right: 0, alignItems: 'center', gap: 5, pointerEvents: 'none' }}>
        <View style={{ width: 120, height: 4, borderRadius: 2, backgroundColor: t.c.chair }} />
        <Txt size={11} weight={600} color="textSecondary" allowFontScaling={false} style={{ letterSpacing: 0.4 }}>
          ENTRANCE
        </Txt>
      </View>
    </>
  );
}

// The manager's plan names a table's state in one word (brief): every stage of an order is Occupied.
const BRIEF = { free: 'Free', ready: 'Ready', needs_payment: 'Bill asked', paid: 'Paid', split: 'Split' };

// Where a table stands: its middle and its size on the plan, kept inside the plan.
function spot(table, box, kind) {
  const w = tileWidth(table, kind, box.w) * box.s;
  const h = tileHeight(table, kind, box.tile) * box.s;
  return {
    x: Math.max(w / 2 + 2, Math.min(box.w - w / 2 - 2, table.pos_x * box.w)),
    y: box.top + Math.max(h / 2 + 2, Math.min(box.room - h / 2 - 2, table.pos_y * box.room)),
    w,
    h,
    s: box.s,
  };
}

function PlanTable({ table, parts, lead, lit, box, now, editable, selected, showAmount, brief, roomy, kind, plain, taken, busy, faded, onPress, onLongPress, onMove }) {
  const t = useTheme();
  const scale = box.s;
  const setup = kind === 'setup';
  const tab = kind === 'tablet';
  const w0 = tileWidth(table, kind, box.w);
  const h0 = tileHeight(table, kind, box.tile);
  const size = { w: w0 * scale, h: h0 * scale }; // as it is seen on the plan
  const [drag, setDrag] = useState(null); // { dx, dy } while a finger is moving the table
  const live = useRef({});
  live.current = { table, box, size, onMove, onPress };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
      // Once a table is being dragged the page under it must not start to scroll.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => setDrag({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_, g) => {
        const { table: tb, box: bx, size: sz, onMove: move, onPress: press } = live.current;
        setDrag(null);
        if (Math.abs(g.dx) < 4 && Math.abs(g.dy) < 4) return press?.();
        // Keep the whole table inside the plan and snap to a fine grid so tables line up.
        const snap = (v) => Math.round(v * 50) / 50;
        const x = clamp((tb.pos_x * bx.w + g.dx) / bx.w);
        const y = clamp((tb.pos_y * bx.room + g.dy) / bx.room);
        const minX = sz.w / 2 / bx.w;
        const minY = sz.h / 2 / bx.room;
        move?.(tb.id, snap(Math.max(minX, Math.min(1 - minX, x))), snap(Math.max(minY, Math.min(1 - minY, y))));
      },
      onPanResponderTerminate: () => setDrag(null),
    })
  ).current;

  // What the table shows: its parts when split, its lead's state when joined to another table.
  const shown = lead ?? table;
  const split = parts.length > 0;
  const linked = !!lead || (table.joined || []).length > 0;
  const state = editable ? 'free' : split ? 'split' : shown.status;
  const status = TABLE_STATUS[state] ?? TABLE_STATUS.free;
  const look = lookOf(t.c, TABLE_STATUS[state] ? state : 'free', kind);
  const minutes = editable || split || !shown.order_created_at ? null : minutesSince(shown.order_created_at, now);
  const guests = lead ? null : shown.order_guests || null;
  let word = editable ? null : brief ? (BRIEF[state] ?? 'Occupied') : status.short;
  let sub;
  if (editable || state === 'free') sub = `${table.seats} seats`;
  else if (split) sub = `${parts.length} parts`;
  else if (brief) {
    // The manager's plan: what is waiting at the table, else how long it has been going.
    const time = minutes === null ? null : elapsed(minutes);
    if (state === 'needs_payment' && showAmount && shown.order_total > 0) sub = money(shown.order_total);
    else if (state === 'ready' && shown.order_ready > 0) sub = `${shown.order_ready} ready`;
    else sub = guests && w0 >= 138 && time ? `${guests} guests · ${time}` : time;
  } else if (state === 'occupied' && guests) sub = `${guests} guests`;
  else sub = [minutes === null ? null : elapsed(minutes), showAmount && !lead && shown.order_total > 0 ? money(shown.order_total) : null].filter(Boolean).join(' · ') || null;

  if (plain && !editable) {
    // The set-up page: how long, asked for the bill or ready; and always how many it seats.
    if (!split) sub = `${table.seats} seats`;
    if (word === 'Occupied' && minutes !== null) word = elapsed(minutes);
  }
  const off = table.active === false;
  const tight = w0 < 100 && (word?.length ?? 0) > 12; // "Bill requested" on a small table

  // The card is laid out at its own size and scaled about its middle, which stays on its place.
  const at = spot(table, box, kind);
  const place = { position: 'absolute', left: at.x + (drag?.dx ?? 0) - w0 / 2, top: at.y + (drag?.dy ?? 0) - h0 / 2 };
  const told = plain ? (minutes === null ? null : elapsed(minutes)) : sub; // the set-up page writes the seats there, which are already said
  const said = split
    ? `${table.label}, split into ${parts.map((p) => `${p.label} ${(TABLE_STATUS[p.status] ?? TABLE_STATUS.free).short}`).join(', ')}`
    : `${table.label}, ${table.seats} seats${editable ? '' : `, ${status.short}${told && state !== 'free' ? `, ${told}` : ''}`}${lead ? `, joined to ${lead.label}` : ''}${taken ? ', served by someone else' : ''}`;
  const shadow = tab && selected ? `0px 0px 0px 5px ${t.c.shadow}` : look.halo || lit ? `0px 0px 0px 5px ${t.c.successHalo}` : t.name === 'light' ? '0px 4px 12px rgba(24, 24, 27, 0.05)' : undefined;
  const mark = (child) => (
    <View style={[{ position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>{child}</View>
  );

  const body = setup ? (
    <SetupArt table={table} width={w0} selected={selected || !!drag} />
  ) : plain && off ? (
    <View style={{ width: w0, height: h0, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: t.c.chair, backgroundColor: t.c.background, opacity: faded ? 0.35 : 1 }}>
      <Txt size={14} weight={600} color="textSecondary" allowFontScaling={false}>
        {table.label}
      </Txt>
      <Txt size={12} weight={500} color="textSecondary" allowFontScaling={false}>
        {table.seats} seats · Off
      </Txt>
    </View>
  ) : (
    <View
      style={[
        { width: w0, height: h0, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: lit || (tab && selected) ? 2 : look.edgeWidth, borderColor: tab && selected ? t.c.ink : lit ? t.c.success : selected || drag ? t.c.primary : look.edge, backgroundColor: look.bg, boxShadow: shadow },
        { opacity: table.active === false ? 0.45 : faded ? 0.35 : busy ? 0.6 : 1 },
        t.outline,
      ]}
    >
      {split ? (
        <TablePieces
          pieces={parts.map((p) => ({ key: p.id, seats: p.seats, status: p.status, guests: p.order_guests || undefined, label: p.label, short: `.${partNumber(p.label)}` }))}
          width={w0 - 12}
          height={30} // with its chairs and the two lines under it, it fits the tile (104)
        />
      ) : (
        <TileArt kind={kind} shape={table.shape} seats={table.seats} label={table.label} look={look} guests={editable || state === 'free' ? null : lead ? null : shown.order_guests || null} />
      )}
      {word ? (
        <Txt size={tab || tight ? 12 : 13} weight={600} color={look.word} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} allowFontScaling={false} style={{ marginTop: table.shape === 'round' && !split && !tab ? 8 : 6, maxWidth: w0 - (tight ? 4 : 8) }}>
          {word}
        </Txt>
      ) : null}
      {sub ? (
        <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: word ? (tab ? 3 : 2) : 6, maxWidth: w0 - 8 }}>
          {sub}
        </Txt>
      ) : null}
      {plain && table.kind === 'vip' ? (
        <View style={{ position: 'absolute', top: -16, height: 22, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: t.c.primaryTint }}>
          <Txt size={11} weight={600} color="orangeInk" allowFontScaling={false}>
            VIP
          </Txt>
        </View>
      ) : null}
      {linked && !editable ? mark(<Icon name="link-variant" size={13} color="text" />) : null}
      {taken ? mark(<Glyph name="lock" size={11} color="textSecondary" />) : null}
    </View>
  );

  if (editable) {
    return (
      <View
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${said}. Drag to move.`}
        accessibilityState={setup ? { selected } : undefined}
        aria-selected={setup ? selected : undefined}
        {...(setup ? arrowKeys(table, onMove, onPress) : null)}
        accessibilityActions={[
          { name: 'up', label: 'Move up' },
          { name: 'down', label: 'Move down' },
          { name: 'left', label: 'Move left' },
          { name: 'right', label: 'Move right' },
        ]}
        onAccessibilityAction={(e) => {
          const step = { up: [0, -0.06], down: [0, 0.06], left: [-0.06, 0], right: [0.06, 0] }[e.nativeEvent.actionName];
          if (step) onMove?.(table.id, clamp(table.pos_x + step[0]), clamp(table.pos_y + step[1]));
        }}
        style={[place, { zIndex: drag ? 5 : 1, borderRadius: 18, transform: [{ scale: drag ? scale * 1.06 : scale }] }, drag && t.name !== 'contrast' ? { filter: `drop-shadow(0px 8px 10px ${t.c.shadow})` } : null]}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      {...(roomy && onLongPress ? { onContextMenu: (e) => { e.preventDefault?.(); onLongPress(); } } : null)}
      accessibilityRole="button"
      accessibilityLabel={said}
      accessibilityHint={onLongPress ? (roomy && Platform.OS === 'web' ? 'Right-click for more options' : 'Hold for more options') : undefined}
      accessibilityState={tab ? { selected: !!selected } : undefined}
      aria-pressed={tab ? !!selected : undefined}
      style={({ pressed }) => [place, { transform: [{ scale: pressed ? scale * 0.96 : scale }] }]}
    >
      {body}
    </Pressable>
  );
}

// ---- Who sits together ----

const PART_GAP = 6;
const PIECE_GAP = 3;
const LONG_HEIGHT = 86;
const LONG_EDGE = 22; // from the edge of a long card to its first table
const partWidth = (seats) => (seats <= 2 ? 80 : seats <= 4 ? 96 : seats <= 6 ? 120 : 148);
const partLeast = (seats) => (seats <= 2 ? 60 : seats <= 4 ? 64 : seats <= 6 ? 94 : 124); // beside a close neighbour
// The state in one short word, for a card narrower than 76.
const TINY = { order_placed: 'Placed', needs_payment: 'Bill' };
const pieceWidth = (seats) => (seats <= 2 ? 52 : seats <= 4 ? 94 : seats <= 6 ? 138 : 166);
const pieceLeast = (seats) => Math.max(44, Math.ceil(seats / 2) * 16 + 4);
const add = (list) => list.reduce((a, b) => a + b, 0);

// What stands on the plan in service (boards TableSplitDone and TableMergeDone, Mark 2): a table of its
// own; a card for each part of a split table, side by side where the table stands; one long card for
// tables joined for one party, where one of them stands and there is floor for it. A card never covers
// another table: when there is no room, the tables stay where they are ('table') and the drawing says it.
//   { key, kind: 'table' | 'part' | 'group', table, x, y, w, h, s, members, widths }
function arrange(placed, partsOf, box, kind) {
  const rects = new Map(placed.map((x) => [x.id, [spot(x, box, kind)]]));
  const except = (ids) => [...rects].filter(([id]) => !ids.includes(id)).flatMap(([, list]) => list);
  const hits = (r, others) => others.some((o) => Math.abs(r.x - o.x) < (r.w + o.w) / 2 + 4 && Math.abs(r.y - o.y) < (r.h + o.h) / 2 + 4);
  const cards = new Map();
  const gone = new Set();

  for (const lead of placed) {
    const members = [lead, ...placed.filter((x) => x.joined_to_id === lead.id)];
    if (members.length < 2 || lead.joined_to_id) continue;
    const others = except(members.map((m) => m.id));
    // Each table as wide as its chairs need, less when the plan is too narrow for that.
    const most = (box.w - 8) / box.s - LONG_EDGE * 2 - PIECE_GAP * (members.length - 1);
    const wish = members.map((m) => pieceWidth(m.seats));
    const share = Math.min(1, most / add(wish));
    const widths = members.map((m, i) => Math.max(pieceLeast(m.seats), Math.floor(wish[i] * share)));
    if (add(widths) > most) continue;
    const w = (add(widths) + PIECE_GAP * (members.length - 1) + LONG_EDGE * 2) * box.s;
    const h = LONG_HEIGHT * box.s;
    const spots = members.map((m) => rects.get(m.id)[0]);
    const middle = { x: add(spots.map((p) => p.x)) / spots.length, y: add(spots.map((p) => p.y)) / spots.length };
    const at = [...spots, middle].map((p) => ({ x: Math.max(w / 2 + 2, Math.min(box.w - w / 2 - 2, p.x)), y: p.y, w, h, s: box.s })).find((r) => !hits(r, others));
    if (!at) continue;
    members.forEach((m) => gone.add(m.id) && rects.delete(m.id));
    rects.set(lead.id, [at]);
    cards.set(lead.id, [{ key: `group-${lead.id}`, kind: 'group', table: lead, members, widths, ...at }]);
  }

  for (const table of placed) {
    const parts = partsOf(table);
    if (table.status !== 'split' || parts.length < 2) continue;
    const at = rects.get(table.id)[0];
    // The free floor in this row, from the nearest table on one side to the nearest on the other.
    let from = 2;
    let to = box.w - 2;
    for (const o of except([table.id])) {
      if (Math.abs(o.y - at.y) >= (o.h + at.h) / 2 + 4) continue;
      if (o.x < at.x) from = Math.max(from, o.x + o.w / 2 + PART_GAP);
      else to = Math.min(to, o.x - o.w / 2 - PART_GAP);
    }
    // Short of room, every part gives up the same share of what it can spare.
    const gaps = PART_GAP * (parts.length - 1);
    const wish = add(parts.map((p) => partWidth(p.seats)));
    const least = add(parts.map((p) => partLeast(p.seats)));
    const cut = Math.max(0, Math.min(1, (wish + gaps - (to - from) / box.s) / (wish - least)));
    const widths = parts.map((p) => Math.floor(partWidth(p.seats) - (partWidth(p.seats) - partLeast(p.seats)) * cut));
    const total = add(widths) + gaps;
    const s = Math.min(box.s, (to - from) / total);
    if (s < Math.min(0.8, box.s)) continue;
    let left = Math.max(from, Math.min(to - total * s, at.x - (total * s) / 2));
    const made = parts.map((p, i) => {
      const w = widths[i] * s;
      const card = { key: `part-${p.id}`, kind: 'part', table: p, x: left + w / 2, y: at.y, w, h: tileHeight(p, kind, box.tile) * s, s };
      left += w + PART_GAP * s;
      return card;
    });
    gone.add(table.id);
    rects.set(table.id, made);
    cards.set(table.id, made);
  }

  return placed.flatMap((table) => cards.get(table.id) ?? (gone.has(table.id) ? [] : [{ key: table.id, kind: 'table', table }]));
}

const placeOf = ({ x, y, w, h, s }) => ({ position: 'absolute', left: x - w / s / 2, top: y - h / s / 2, width: w / s, height: h / s });

// A part of a split table, or the long card of tables joined for one party.
function UnitCard({ table, card, now, brief, roomy, kind, selected, lit, taken, busy, faded, onPress, onLongPress }) {
  const t = useTheme();
  const group = card.kind === 'group';
  const state = TABLE_STATUS[table.status] ? table.status : 'free';
  const status = TABLE_STATUS[state];
  const look = lookOf(t.c, state, kind);
  const free = state === 'free';
  const guests = table.order_guests || null;
  const seats = group ? add(card.members.map((m) => m.seats)) : table.seats;
  const time = table.order_created_at ? elapsed(minutesSince(table.order_created_at, now)) : null;
  const slim = !group && card.w / card.s < 76;
  const word = (slim && TINY[state]) || (brief ? (BRIEF[state] ?? 'Occupied') : status.short);
  // A joined table has one line. Where it is short of room, the seats go before the guests and the time.
  const room = group ? (card.w / card.s) * 0.94 : Infinity;
  const all = [guests && !free ? plural(guests, 'guest') : null, plural(seats, 'seat'), free ? null : time].filter(Boolean);
  const facts = [word, ...all].join(' · ').length * 6.1 > room && all.length > 1 ? all.filter((f) => f !== plural(seats, 'seat')) : all;
  const name = group ? card.members.map((m) => m.label).join(' + ') : table.label;
  const said = [name, group ? 'one table' : 'part of a split table', status.short, ...all, taken ? 'served by someone else' : null].filter(Boolean).join(', ');
  const soft = t.name === 'light' ? '0px 6px 16px rgba(24, 24, 27, 0.06)' : undefined;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      {...(roomy && onLongPress ? { onContextMenu: (e) => { e.preventDefault?.(); onLongPress(); } } : null)}
      accessibilityRole="button"
      accessibilityLabel={said}
      accessibilityHint={onLongPress ? (roomy && Platform.OS === 'web' ? 'Right-click for more options' : 'Hold for more options') : undefined}
      accessibilityState={kind === 'tablet' ? { selected: !!selected } : undefined}
      aria-pressed={kind === 'tablet' ? !!selected : undefined}
      style={({ pressed }) => [placeOf(card), { transform: [{ scale: pressed ? card.s * 0.96 : card.s }] }]}
    >
      <View
        style={[
          { flex: 1, alignItems: 'center', justifyContent: 'center', gap: group ? 6 : 0, borderRadius: 18, borderWidth: selected ? 2 : lit ? (group ? 1.5 : 2) : look.edgeWidth, borderColor: selected ? t.c.ink : lit ? t.c.success : look.edge, backgroundColor: look.bg },
          { boxShadow: selected ? `0px 0px 0px 5px ${t.c.shadow}` : look.halo || (lit && !group) ? `0px 0px 0px 5px ${t.c.successHalo}` : soft, opacity: faded ? 0.35 : busy ? 0.6 : 1 },
          t.outline,
        ]}
      >
        {group ? <LongTable members={card.members} widths={card.widths} look={look} guests={free ? null : guests} /> : <TileArt least={table.seats <= 2 ? 48 : 60} shape="square" seats={table.seats} label={table.label} look={look} guests={free ? null : guests} />}
        {group ? (
          <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ maxWidth: '94%' }}>
            <Txt size={12} weight={600} color={look.word} allowFontScaling={false}>
              {word}
            </Txt>
            {facts.filter(Boolean).map((f) => ` · ${f}`).join('')}
          </Txt>
        ) : (
          <>
            <Txt size={slim ? 12 : 13} weight={600} color={look.word} numberOfLines={1} adjustsFontSizeToFit={slim} minimumFontScale={0.85} allowFontScaling={false} style={{ marginTop: 6, maxWidth: slim ? '100%' : '94%' }}>
              {word}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: 2 }}>
              {plural(table.seats, 'seat')}
            </Txt>
          </>
        )}
        {taken ? (
          <View style={[{ position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>
            <Glyph name="lock" size={11} color="textSecondary" />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

// Tables pushed together: one top with a fine cut between them, the chairs of each above and below it.
// Guests take the chairs of the first table first.
function LongTable({ members, widths, look, guests }) {
  let left = guests == null ? Infinity : guests;
  const chairs = (count) => (
    <View style={{ height: 5, flexDirection: 'row', justifyContent: 'space-evenly' }}>
      {Array.from({ length: count }, (_, i) => {
        left -= 1;
        return <View key={i} style={{ width: 12, height: 5, borderRadius: 3, backgroundColor: left >= 0 ? look.chair : look.open }} />;
      })}
    </View>
  );
  const last = members.length - 1;
  return (
    <View style={{ flexDirection: 'row', gap: PIECE_GAP }}>
      {members.map((m, i) => (
        <View key={m.id} style={{ width: widths[i], gap: 4 }}>
          {chairs(Math.ceil(m.seats / 2))}
          <View style={{ height: 34, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: i ? 4 : 12, borderBottomLeftRadius: i ? 4 : 12, borderTopRightRadius: i === last ? 12 : 4, borderBottomRightRadius: i === last ? 12 : 4, backgroundColor: look.top }}>
            <Txt size={14} weight={600} color={i && look.label === 'text' ? 'joined' : look.label} numberOfLines={1} allowFontScaling={false}>
              {m.label}
            </Txt>
          </View>
          {chairs(Math.floor(m.seats / 2))}
        </View>
      ))}
    </View>
  );
}

// ---- Choosing tables on the plan (boards TableTransfer and TableMerge, Mark 2) ----

//   state  start  the table it is about (ink)     on    chosen (orange, with a tick)
//          can    free, may be chosen (white)     busy  guests sit there, may be chosen
//          small  free but with too few seats: quieter, and still may be chosen
//          off    cannot, or should not, be chosen (faded)
function PickFace({ name, state, note, onPress, said, slim, role = 'checkbox' }) {
  const t = useTheme();
  const look = {
    start: { bg: t.c.ink, edge: t.c.ink, ink: 'onInk', soft: 0.65 },
    on: { bg: t.c.primary, edge: t.c.primary, ink: 'onPrimary', soft: 0.85 },
    can: { bg: t.c.card, edge: t.c.warningLine, ink: 'text', soft: 0.7 },
    busy: { bg: t.c.card, edge: t.c.primaryLine, ink: 'text', soft: 0.7 },
    small: { bg: t.c.card, edge: t.c.cardLine, ink: 'textSecondary', soft: 1 },
    off: { bg: t.c.background, edge: t.c.background, ink: 'switchOff', soft: 1 },
  }[state];
  const chosen = state === 'on' || state === 'start';
  return (
    <Press
      scale={0.96}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={role}
      accessibilityLabel={said ?? `${name}, ${note}`}
      accessibilityState={{ checked: chosen, disabled: !onPress }}
      aria-checked={chosen}
      aria-disabled={!onPress}
      style={[{ flex: 1, justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: slim ? 8 : 12, borderRadius: 16, borderWidth: 1, borderColor: look.edge, backgroundColor: look.bg }, t.outline]}
    >
      <Txt size={slim ? 16 : 18} weight={600} color={look.ink} numberOfLines={1} allowFontScaling={false} style={{ paddingRight: state === 'on' && !slim ? 18 : 0 }}>
        {name}
      </Txt>
      <Txt size={12} weight={500} color={look.ink} tabular numberOfLines={1} allowFontScaling={false} style={{ opacity: look.soft }}>
        {slim && note === 'Occupied' ? 'Taken' : note}
      </Txt>
      {state === 'on' ? (
        <View style={{ position: 'absolute', ...(slim ? { bottom: 36, left: 8 } : { top: 9, right: 9 }), width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.onPrimary }}>
          <Glyph name="check" size={11} color="primary" stroke={3} />
        </View>
      ) : null}
    </Press>
  );
}

function PickTile({ table, card, label, ...face }) {
  const name = label ?? (card.members ? card.members.map((m) => m.label).join(' + ') : table.label);
  return (
    <View style={[placeOf(card), { transform: [{ scale: card.s }] }]}>
      <PickFace name={name} slim={card.w / card.s < 84} {...face} />
    </View>
  );
}

// The plan on a waiter's tablet: as high as the page has room for, and it scrolls when the tables need
// more than that.
export function FillPlan({ style, ...plan }) {
  const [room, setRoom] = useState(0);
  return (
    <View style={[{ flex: 1, minHeight: 0 }, style]} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.height))}>
      {room ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FloorPlan {...plan} fill={Math.max(220, room - 2)} />
        </ScrollView>
      ) : null}
    </View>
  );
}

// The parts of one table on the floor of a tablet, as large as fits: cards like those on the plan, or
// tiles to choose from.
//   parts  tables: { id, label, seats, status, order_guests }
//   pick   part -> { state, note, said, onPress }
export function PartsOnFloor({ parts, pick, style }) {
  const t = useTheme();
  const [size, setSize] = useState(null);
  const across = parts.length <= 4 ? parts.length : Math.min(5, Math.ceil(parts.length / 2));
  const rows = Array.from({ length: Math.ceil(parts.length / across) }, (_, i) => parts.slice(i * across, (i + 1) * across));
  const gap = 14;
  const cards = [];
  if (size) {
    const widthOf = (row) => add(row.map((p) => partWidth(p.seats))) + gap * (row.length - 1);
    const s = Math.min(1.7, (size.w - 48) / Math.max(...rows.map(widthOf)), (size.h - 40) / (rows.length * (TILE_HEIGHT + gap) - gap));
    const top = (size.h - (rows.length * (TILE_HEIGHT + gap) - gap) * s) / 2;
    rows.forEach((row, r) => {
      let left = (size.w - widthOf(row) * s) / 2;
      for (const part of row) {
        const w = partWidth(part.seats) * s;
        cards.push({ part, card: { kind: 'part', x: left + w / 2, y: top + ((TILE_HEIGHT + gap) * r + TILE_HEIGHT / 2) * s, w, h: TILE_HEIGHT * s, s } });
        left += w + gap * s;
      }
    });
  }
  return (
    <View
      onLayout={(e) => setSize({ w: Math.floor(e.nativeEvent.layout.width) - 2, h: Math.floor(e.nativeEvent.layout.height) - 2 })}
      style={[{ flex: 1, minHeight: 0, borderRadius: 22, borderWidth: 1, borderColor: t.c.floorLine, backgroundColor: t.c.inset, overflow: 'hidden' }, t.outline, style]}
    >
      {size ? <FloorDots width={size.w} height={size.h} color={t.c.floorDot} /> : null}
      <Surface.Provider value="card">
        {cards.map(({ part, card }) => (pick ? <PickTile key={part.id} table={part} card={card} {...pick(part)} /> : <UnitCard key={part.id} table={part} card={card} now={Date.now()} brief kind="tablet" />))}
      </Surface.Provider>
    </View>
  );
}

// The same tiles in a row, for the parts of one split table: [{ key, label, state, note, said, onPress }]
export function PickRow({ tiles }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
      {tiles.map(({ key, label, ...face }) => (
        <View key={key} style={{ height: TILE_HEIGHT, flexGrow: 1, flexBasis: 104, maxWidth: 170 }}>
          <PickFace name={label} {...face} />
        </View>
      ))}
    </View>
  );
}

// ---- What was just done, told on the plan ----

// The note for this plan, and whether its line is drawn here: only when the foot of the plan is in view
// (else a message at the edge of the screen says it).
function usePlanNote(ref, tables, on) {
  const note = useFloorNote((s) => (on ? s.note : null));
  const focused = useIsFocused();
  const [here, setHere] = useState(null);
  const mine = note && tables.some((x) => note.tableIds.includes(x.id)) ? note : null;
  const at = focused ? mine?.at : null;
  useEffect(() => {
    if (!at) return undefined;
    const look = setTimeout(() => {
      ref.current?.measureInWindow?.((x, y, w, h) => {
        const foot = Dimensions.get('window').height - (useToastRoom.getState().bottom - 16);
        if (!h || y + h > foot + 6) return;
        useFloorNote.setState({ shown: true });
        setHere({ at, topSeen: y > 100 });
      });
    }, 120);
    return () => clearTimeout(look);
  }, [at, ref]);
  return { note: mine, here: !!mine && here?.at === mine.at, topSeen: !!here?.topSeen };
}

// Where that line stands: at the foot of the plan, in the middle. When it would cover a table there:
// beside it, as wide as its words. Without room for that it may cover a table, only never one it is
// about: then it stands at the top.
//   cards  the plan's tables { x, y, w, h, told }; told: the note is about this one
const NOTE = { most: 460, high: 52, edge: 10 };
function noteSpot(note, cards, w, h, topSeen) {
  const { high, edge } = NOTE;
  const most = Math.min(NOTE.most, w - 2 * edge);
  const width = Math.min(most, Math.round(note.text.length * 7.8) + (note.undo ? 132 : 70));
  const foot = h - high - edge;
  const wide = { left: edge, right: edge, alignItems: 'center' };
  // { x, y, w } where it would stand, and how that is written
  const middle = { x: (w - most) / 2, y: foot, w: most, style: { ...wide, bottom: edge } };
  const sides = [
    { x: edge, y: foot, w: width, style: { left: edge, bottom: edge, width } },
    { x: w - edge - width, y: foot, w: width, style: { right: edge, bottom: edge, width } },
  ];
  if (cards.find((c) => c.told)?.x < w / 2) sides.reverse(); // the side farther from the table first
  const top = topSeen ? [{ x: middle.x, y: edge, w: most, style: { ...wide, top: edge } }] : [];
  const covers = (s, c) => Math.abs(c.x - s.x - s.w / 2) < (c.w + s.w) / 2 + 6 && Math.abs(c.y - s.y - high / 2) < (c.h + high) / 2 + 6;
  const free = [middle, ...sides].find((s) => !cards.some((c) => covers(s, c)));
  return (free ?? [middle, ...sides, ...top].find((s) => !cards.some((c) => c.told && covers(s, c))) ?? middle).style;
}

function PlanNote({ note, place }) {
  const t = useTheme();
  return (
    <Enter key={note.at} from={place.top == null ? 'below' : 'above'} style={{ position: 'absolute', pointerEvents: 'box-none', ...place }}>
      <View accessibilityLiveRegion="polite" role="status" style={[{ width: '100%', maxWidth: NOTE.most, minHeight: NOTE.high, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: note.undo ? 6 : 14, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: t.c.floorLine, backgroundColor: t.c.card, boxShadow: t.name === 'light' ? '0px 6px 18px rgba(24, 24, 27, 0.08)' : undefined }, t.outline]}>
        <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
          <Glyph name="check" size={12} color="onSolid" stroke={2.8} />
        </View>
        <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>
          {note.text}
        </Txt>
        {note.undo ? (
          <Press onPress={takeBack} accessibilityRole="button" accessibilityLabel={`Undo: ${note.text}`} hitSlop={4} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}>
            <Txt size={14} weight={600} color="orangeInk">
              Undo
            </Txt>
          </Press>
        ) : null}
      </View>
    </Enter>
  );
}

// With a keyboard: Enter chooses the table, the arrows move it a step.
const arrowKeys = (table, onMove, onPress) => ({
  tabIndex: 0,
  onKeyDown: (e) => {
    const key = e.nativeEvent?.key ?? e.key;
    const step = { ArrowUp: [0, -0.02], ArrowDown: [0, 0.02], ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0] }[key];
    if (!step && key !== 'Enter' && key !== ' ') return;
    e.preventDefault?.();
    if (step) onMove?.(table.id, clamp(table.pos_x + step[0]), clamp(table.pos_y + step[1]));
    else onPress?.();
  },
});

// A table on the set-up page: its own shape, plain, with grey chairs above and below it.
function SetupArt({ table, width, selected }) {
  const t = useTheme();
  const [, high] = setupSize(table);
  const n = Math.max(1, table.seats || 1);
  const off = table.active === false;
  const above = Math.ceil(n / 2);
  const w = Math.max(5, Math.min(22, (width - 4) / above - 8));
  const row = (count) => (
    <View style={{ height: 6, flexDirection: 'row', justifyContent: 'center', gap: above > 5 ? 4 : 8 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: w, height: 6, borderRadius: 3, backgroundColor: selected ? t.c.seatOpen : t.c.chair }} />
      ))}
    </View>
  );
  return (
    <View style={{ width, gap: 8, opacity: off && !selected ? 0.7 : 1 }}>
      {row(above)}
      <View style={[{ height: high, borderRadius: table.shape === 'round' ? high / 2 : table.shape === 'booth' ? 28 : 16, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: selected ? 2 : off ? 1.5 : 1, borderStyle: off && !selected ? 'dashed' : 'solid', borderColor: selected ? t.c.primary : off ? t.c.dashed : t.name === 'dark' ? t.c.fill2 : t.c.cardLine, backgroundColor: selected ? t.c.primaryWash : t.c.card, boxShadow: t.name === 'light' ? (selected ? '0px 6px 16px rgba(244, 102, 27, 0.16)' : '0px 4px 12px rgba(24, 24, 27, 0.05)') : undefined }, t.outline]}>
        <Txt size={15} weight={600} numberOfLines={1} allowFontScaling={false}>
          {table.label}
        </Txt>
        <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} allowFontScaling={false}>
          {off && table.shape !== 'round' ? `${n} seats · Off` : off ? 'Off' : `${n} seats`}
        </Txt>
      </View>
      {row(n - above)}
    </View>
  );
}

// The colours of the plan, with their names: never colour alone.
export function FloorLegend() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, paddingHorizontal: 6 }}>
      {FLOOR_LEGEND.map((item) => (
        <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Dot tone={item.dot} size={10} />
          <Small>{item.label}</Small>
        </View>
      ))}
    </View>
  );
}
