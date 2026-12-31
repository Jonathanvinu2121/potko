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
import { bigTable } from '../lib/bigTable';
import { useTablet } from '../lib/tablet';
import { Enter, Press } from '../theme/motion';
import { Txt, Small } from './Txt';
import { Icon } from './Icon';
import { Glyph, HIDDEN } from './Glyph';
import { Dot } from './Rows';
import { TablePieces } from './TableGraphic';
import { BigTable, bigLook } from './BigTable';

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
//   [most seats, least width, share of the plan's width, and that share while the tablet stands]
const TABLET_WIDTHS = [[2, 68, 0.117, 0.174], [4, 78, 0.146, 0.203], [6, 113, 0.205, 0.29], [Infinity, 137, 0.244, 0.348]];
const TABLET_HEIGHT = [104, 122]; // least, when the page is too low for all the rows, and as drawn
// A table's card is as wide as its chairs need.
//   grow  0 to 1: how far towards the width of a standing tablet (see growth)
function tileWidth(table, kind, planWidth, grow = 0) {
  const seats = table.seats || 2;
  if (kind === 'setup') return setupSize(table)[0];
  if (kind === 'desk') return Math.round((seats <= 6 ? 158 : 190) * (SIZE[table.size] ?? 1));
  if (kind === 'tablet') {
    const [, least, share, standing] = TABLET_WIDTHS.find(([most]) => seats <= most);
    return Math.max(least, Math.round((share + (standing - share) * grow) * Math.min(planWidth, 1100) * (SIZE[table.size] ?? 1)));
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

// On a standing tablet the plan is high and narrow, and its cards are wider: as far as tables that stand
// side by side leave room for it.
function growth(width, tables) {
  const fits = (grow) =>
    tables.every((a, i) =>
      tables.slice(i + 1).every((b) => {
        const dy = Math.abs(a.pos_y - b.pos_y);
        if (dy >= 0.09 && (dy >= 0.2 || Math.abs(a.pos_x - b.pos_x) < 0.3)) return true; // one above the other: planHeight keeps them apart
        const [wa, wb] = [a, b].map((x) => tileWidth(x, 'tablet', width, grow));
        const at = (x, w) => Math.max(w / 2 + 2, Math.min(width - w / 2 - 2, x.pos_x * width));
        return Math.abs(at(a, wa) - at(b, wb)) >= (wa + wb) / 2 + 10;
      })
    );
  return [1, 0.75, 0.5, 0.25].find(fits) ?? 0;
}

// Tables that stand side by side get smaller cards when there is not room for them at full size, so
// they never cover each other.
function fitScale(width, tables, kind, grow) {
  let scale = kind === 'phone' ? planScale(width) : kind === 'desk' ? 1.22 : 1;
  if (!width) return scale;
  for (const a of tables)
    for (const b of tables) {
      if (a === b || Math.abs(a.pos_y - b.pos_y) >= 0.09) continue;
      const room = Math.abs(a.pos_x - b.pos_x) * width;
      const need = (tileWidth(a, kind, width, grow) + tileWidth(b, kind, width, grow)) / 2 + 10;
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
//   spare  how much of a tablet's height stays free floor under the tables, when they can do without
// Gives { height, tile }: the height the tables stand in and that of a card.
function planHeight(width, tables, scale, kind, room, spare = 0) {
  if (!width) return { height: room || 456, tile: TILE_HEIGHT };
  let closest = 1;
  for (const a of tables)
    for (const b of tables) {
      const dy = b.pos_y - a.pos_y;
      if (dy >= 0.09 && dy < closest && Math.abs(a.pos_x - b.pos_x) < 0.3) closest = dy;
    }
  const needs = (tile) => (tile * scale + 12) / closest;
  const least = spare ? Math.round(Math.max(room - spare, Math.min(room, needs(TABLET_HEIGHT[1])))) : room;
  if (kind === 'tablet') {
    const tile = Math.max(TABLET_HEIGHT[0], Math.min(TABLET_HEIGHT[1], Math.floor((least * closest - 12) / scale)));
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
//   kind  on a tablet a table that asked for the bill is tinted, so it is found from across the room, and
//         a ready one needs no glow: a ring there says that something was just done to it
function lookOf(c, state, kind) {
  if (state === 'needs_payment' && kind === 'tablet') return { bg: c.primaryWash, edge: c.primaryLine, edgeWidth: 2, top: c.primaryTint, label: 'orangeInk', chair: c.primary, open: c.seatOpen, word: 'orangeInk' };
  if (state === 'ready') return { bg: c.successTint, edge: c.successLine, edgeWidth: 2, top: c.success, label: 'onSolid', chair: c.success, open: c.successLine, word: 'successText', halo: kind !== 'tablet' };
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
//                 each of its parts, tables joined for one party are one big table (see arrange).
//                 onPress(table) gets the table that was tapped, a part or a joined group's lead,
//                 onLongPress(table) the one that was held. Without room for its parts a split table is
//                 drawn whole, cut into them (onPress gets the whole table).
//                 isTaken(table)  true for a table someone else serves: it carries a lock
//                 busyId          the table being taken right now, drawn faint
//                 dim(table)      true for tables a filter leaves out: drawn faint, still there
//                                 (filtered: there is such a filter now)
//                 notes          the plan tells what was just done to a table (store/floorNote); 'bar': the
//                                page says it, the plan only rings the table and calls
//                                onTold({ top, bottom }), so the page can bring it into sight
//   Choosing      (pick) every table is a plain tile, on a waiter's tablet its own card: pick(table, kind)
//                 says how it looks and what a tap does:
//                 { state: 'start' | 'on' | 'can' | 'busy' | 'small' | 'off', onPress, said, and what is
//                 written: note on a tile; word and line on a card, or nothing: what it always says }
//   Edit view     (editable) tables are plain and can be dragged; onMove(id, x, y) gets the new
//                 place as 0..1 of the plan's width and height.
//   roomy         the least height of a desktop's plan: wider tables, the kitchen pass above them and
//                 the entrance below
//   fill          the height a waiter's tablet has for it: its cards widen with the plan. selectedId is
//                 the table whose order is open beside it, ringed in ink
//   spare         how much of that a bar under the plan takes when it comes: the tables leave it free, so
//                 they stay where they are when the plan gets shorter
//   plain         the plan of the set-up pages: a white floor, the entrance as a tab, no kitchen pass; a
//                 table shows its seats, one that is switched off is dashed, a VIP table says so
//   zoom          1 fits the page; larger scrolls inside the plan
// tables: the area's tables. Parts of a split table are found among them and drawn inside their table.
export function FloorPlan({ tables, now, onPress, onLongPress, editable, onMove, selectedId, showAmount = true, isTaken, busyId, dim, filtered, brief, roomy, fill, spare = 0, plain, zoom = 1, notes, onTold, pick }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const standing = useTablet() === 'tall';
  const whole = tables.filter((x) => !x.parent_table_id);
  const placed = autoPlace(whole);
  const partsOf = (table) => tables.filter((x) => x.parent_table_id === table.id).sort((a, b) => partNumber(a.label) - partNumber(b.label));
  const leadOf = (table) => (table.joined_to_id ? tables.find((x) => x.id === table.joined_to_id) : null);

  // While tables are dragged the plan keeps the height it opened with, so nothing jumps.
  const kind = fill ? 'tablet' : !roomy ? 'phone' : editable ? 'setup' : 'desk';
  const kept = useRef({ width: 0, height: 456, tile: TILE_HEIGHT, scale: 1 });
  if (!editable || kept.current.width !== width || kept.current.zoom !== zoom) {
    const grow = kind === 'tablet' && standing && width ? growth(width, placed) : 0;
    const fit = fitScale(width, placed, kind, grow);
    kept.current = { width, zoom, grow, scale: fit * zoom, ...planHeight(width, placed, fit, kind, fill || roomy, spare) };
  }
  // top and room: where the tables may stand, from top down for `room` points.
  const h = Math.max(kept.current.height, fill || 0);
  const box = { w: width * zoom, h: h * zoom, s: kept.current.scale, grow: kept.current.grow, tile: kept.current.tile, top: roomy ? ROOM_TOP * zoom : 0, room: (kept.current.height - (roomy ? ROOM_TOP + ROOM_END : 0)) * zoom };
  // Setting up and choosing seats show the furniture; service shows who sits together.
  const cards = box.w <= 0 ? [] : editable || plain ? placed.map((table) => ({ key: table.id, kind: 'table', table })) : arrange(placed, partsOf, box, kind);
  const ref = useRef(null);
  const { note, here, topSeen } = usePlanNote(ref, tables, notes);
  // For the note: every card's place, and which of them it is about.
  const stand = !note || zoom !== 1 ? [] : cards.map((c) => ({ ...(c.x == null ? spot(c.table, box, kind) : c), told: note.tableIds.some((id) => id === c.table.id || c.members?.some((m) => m.id === id) || tables.some((x) => x.id === id && x.parent_table_id === c.table.id)) }));
  const toldAt = notes === 'bar' && note && stand.length ? note.at : null;
  useEffect(() => {
    const told = toldAt ? stand.filter((c) => c.told) : [];
    if (told.length) onTold?.({ top: Math.min(...told.map((c) => c.y - c.h / 2)), bottom: Math.max(...told.map((c) => c.y + c.h / 2)) });
  }, [toldAt]); // eslint-disable-line react-hooks/exhaustive-deps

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
          pick && kind === 'tablet' ? (
            <PickCard key={key} table={table} card={{ ...card, ...(card.x == null ? spot(table, box, kind) : null) }} now={now} faded={!!dim?.(table)} sought={!!filtered && !dim?.(table)} {...pick(table, card.kind)} />
          ) : pick ? (
            <PickTile key={key} table={table} card={{ ...card, ...(card.x == null ? spot(table, box, kind) : null) }} {...pick(table, card.kind)} />
          ) : card.kind !== 'table' ? (
            <UnitCard
              key={key}
              table={table}
              card={card}
              now={now}
              brief={brief}
              showAmount={showAmount}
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
  const w = tileWidth(table, kind, box.w, box.grow) * box.s;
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
  const w0 = tileWidth(table, kind, box.w, box.grow);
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
  if (editable || state === 'free') sub = plural(table.seats, 'seat');
  else if (split) sub = `${parts.length} parts`;
  else if (brief) {
    // The manager's plan: what is waiting at the table, else how long it has been going.
    const time = minutes === null ? null : elapsed(minutes);
    if (state === 'needs_payment' && showAmount && shown.order_total > 0) sub = money(shown.order_total);
    else if (state === 'ready' && shown.order_ready > 0) sub = `${shown.order_ready} ready`;
    else sub = guests && w0 >= 138 && time ? `${plural(guests, 'guest')} · ${time}` : time;
  } else if (state === 'occupied' && guests) sub = plural(guests, 'guest');
  else sub = [minutes === null ? null : elapsed(minutes), showAmount && !lead && shown.order_total > 0 ? money(shown.order_total) : null].filter(Boolean).join(' · ') || null;

  if (plain && !editable) {
    // The set-up page: how long, asked for the bill or ready; and always how many it seats.
    if (!split) sub = plural(table.seats, 'seat');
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
    : `${table.label}, ${plural(table.seats, 'seat')}${editable ? '' : `, ${status.short}${told && state !== 'free' ? `, ${told}` : ''}`}${lead ? `, joined to ${lead.label}` : ''}${taken ? ', served by someone else' : ''}`;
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
        {plural(table.seats, 'seat')} · Off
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

const PART_GAP = { tablet: 11, other: 6 };
const partWidth = (seats, kind, planWidth) => {
  const least = seats <= 2 ? 80 : seats <= 4 ? 96 : seats <= 6 ? 120 : 148;
  return kind === 'tablet' ? Math.max(least, Math.round(planWidth * (seats <= 2 ? 0.14 : seats <= 4 ? 0.17 : seats <= 6 ? 0.2 : 0.24))) : least;
};
const partLeast = (seats) => (seats <= 2 ? 60 : seats <= 4 ? 64 : seats <= 6 ? 94 : 124); // beside a close neighbour
// The state in one short word, for a card narrower than 76.
const TINY = { order_placed: 'Placed', needs_payment: 'Bill' };
const add = (list) => list.reduce((a, b) => a + b, 0);

// What stands on the plan in service (boards TableSplitDone, Mark 2, and TableMergeDone, Mark 4): a table
// of its own; a card for each part of a split table, side by side where the table stands; one big table
// for tables joined for one party, on the floor they leave free (see lib/bigTable). A card never covers
// another table: without room for its parts a split table stays whole ('table') and the drawing says it.
//   { key, kind: 'table' | 'part' | 'group', table, x, y, w, h, s, members, upright, small }
function arrange(placed, partsOf, box, kind) {
  const rects = new Map(placed.map((x) => [x.id, [spot(x, box, kind)]]));
  const except = (ids) => [...rects].filter(([id]) => !ids.includes(id)).flatMap(([, list]) => list);
  const floor = { left: 0, right: box.w, top: box.top, bottom: box.top + box.room };
  const cards = new Map();
  const gone = new Set();

  for (const lead of placed) {
    const members = [lead, ...placed.filter((x) => x.joined_to_id === lead.id)];
    if (members.length < 2 || lead.joined_to_id) continue;
    const ids = members.map((m) => m.id);
    const at = bigTable({ spots: ids.map((id) => rects.get(id)[0]), others: except(ids), floor, seats: add(members.map((m) => m.seats)), kind, planWidth: box.w, s: box.s });
    ids.forEach((id) => gone.add(id) && rects.delete(id));
    rects.set(lead.id, [at]);
    cards.set(lead.id, [{ key: `group-${lead.id}`, kind: 'group', table: lead, members, ...at, s: box.s }]);
  }

  for (const table of placed) {
    const parts = partsOf(table);
    if (table.status !== 'split' || parts.length < 2) continue;
    const at = rects.get(table.id)[0];
    const gap = PART_GAP[kind] ?? PART_GAP.other;
    const gaps = gap * (parts.length - 1);
    const least = add(parts.map((p) => partLeast(p.seats)));
    // The free floor in this row, from the nearest table on one side to the nearest on the other. At the
    // plan's edge it keeps room for the ring round a table just split, unless the parts need that too.
    let from = 0;
    let to = box.w;
    for (const o of except([table.id])) {
      if (Math.abs(o.y - at.y) >= (o.h + at.h) / 2 + 4) continue;
      if (o.x < at.x) from = Math.max(from, o.x + o.w / 2 + gap);
      else to = Math.min(to, o.x - o.w / 2 - gap);
    }
    const edge = Math.min(to, box.w - 7) - Math.max(from, 7) >= (least + gaps) * box.s ? 7 : 2;
    from = Math.max(from, edge);
    to = Math.min(to, box.w - edge);
    // Short of room, every part gives up the same share of what it can spare.
    const wide = parts.map((p) => partWidth(p.seats, kind, box.w));
    const wish = add(wide);
    const cut = Math.max(0, Math.min(1, (wish + gaps - (to - from) / box.s) / (wish - least)));
    const widths = parts.map((p, i) => Math.floor(wide[i] - (wide[i] - partLeast(p.seats)) * cut));
    const total = add(widths) + gaps;
    const s = Math.min(box.s, (to - from) / total);
    if (s < Math.min(0.8, box.s)) continue;
    let left = Math.max(from, Math.min(to - total * s, at.x - (total * s) / 2));
    const made = parts.map((p, i) => {
      const w = widths[i] * s;
      const card = { key: `part-${p.id}`, kind: 'part', table: p, x: left + w / 2, y: at.y, w, h: tileHeight(p, kind, box.tile) * s, s };
      left += w + gap * s;
      return card;
    });
    gone.add(table.id);
    rects.set(table.id, made);
    cards.set(table.id, made);
  }

  return placed.flatMap((table) => cards.get(table.id) ?? (gone.has(table.id) ? [] : [{ key: table.id, kind: 'table', table }]));
}

const placeOf = ({ x, y, w, h, s }) => ({ position: 'absolute', left: x - w / s / 2, top: y - h / s / 2, width: w / s, height: h / s });

// A part of a split table, or the big table of tables joined for one party.
function UnitCard({ table, card, now, brief, showAmount, roomy, kind, selected, lit, taken, busy, faded, onPress, onLongPress }) {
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
  const tab = kind === 'tablet';
  const word = (slim && TINY[state]) || (brief ? (BRIEF[state] ?? 'Occupied') : status.short);
  // What a big table says after its state: what is waiting there first, then who sits there and how long.
  const waits = state === 'ready' && table.order_ready > 0 ? `${table.order_ready} ready` : state === 'needs_payment' && showAmount && table.order_total > 0 ? money(table.order_total) : null;
  const facts = free ? [] : [waits, guests ? plural(guests, 'guest') : null, time].filter(Boolean);
  const name = group ? card.members.map((m) => m.label).join(' + ') : table.label;
  const said = [name, group ? 'one table' : 'part of a split table', status.short, guests && !free ? plural(guests, 'guest') : null, plural(seats, 'seat'), group ? waits : null, free ? null : time, taken ? 'served by someone else' : null].filter(Boolean).join(', ');
  const soft = t.name === 'light' ? '0px 6px 16px rgba(24, 24, 27, 0.06)' : undefined;
  const ring = selected ? `0px 0px 0px 5px ${t.c.shadow}` : undefined;
  const opacity = faded ? 0.35 : busy ? 0.6 : 1;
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
      style={({ pressed }) => [placeOf(card), { transform: [{ scale: pressed ? card.s * 0.96 : card.s }] }]}
    >
      {group ? (
        <BigTable
          name={name}
          seats={seats}
          guests={free ? null : guests}
          word={word}
          facts={facts}
          look={{ ...look, ...bigLook(t.c, state) }}
          tab={tab}
          upright={card.upright}
          small={card.small}
          width={card.w / card.s}
          height={card.h / card.s}
          edge={selected ? t.c.ink : undefined}
          style={[{ opacity }, ring ? { boxShadow: ring } : null, t.outline]}
        />
      ) : (
        <View
          style={[
            { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: selected || lit ? 2 : look.edgeWidth, borderColor: selected ? t.c.ink : lit ? t.c.success : look.edge, backgroundColor: look.bg },
            { boxShadow: ring ?? (look.halo || lit ? `0px 0px 0px 5px ${t.c.successHalo}` : soft), opacity },
            t.outline,
          ]}
        >
          <TileArt kind={tab ? 'tablet' : undefined} least={table.seats <= 2 ? 48 : 60} shape="square" seats={table.seats} label={table.label} look={look} guests={free ? null : guests} />
          <Txt size={slim || tab ? 12 : 13} weight={600} color={look.word} numberOfLines={1} adjustsFontSizeToFit={slim} minimumFontScale={0.85} allowFontScaling={false} style={{ marginTop: 6, maxWidth: slim ? '100%' : '94%' }}>
            {word}
          </Txt>
          <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: 2 }}>
            {tab && !free && time && card.w / card.s >= 112 ? `${plural(table.seats, 'seat')} · ${time}` : plural(table.seats, 'seat')}
          </Txt>
        </View>
      )}
      {taken ? (
        <View style={[{ position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card, opacity }, t.edge]}>
          <Glyph name="lock" size={11} color="textSecondary" />
        </View>
      ) : null}
    </Pressable>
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

// A table to choose on a waiter's tablet (boards TabTableTransfer and TabTableMerge): its own card, so the
// room looks as it always does. The one it is about is black, a chosen one is orange, and those that
// cannot be chosen are faded.
//   state       as above
//   word, line  its two lines, when they are not what the plan always says there
//   faded       the filter above the plan leaves it out; sought: a filter is on and it is one of those
function PickCard({ table, card, now, faded, sought, state, word, line, onPress, said, role = 'checkbox' }) {
  const t = useTheme();
  const c = t.c;
  const own = TABLE_STATUS[table.status] ? table.status : 'free';
  const free = own === 'free';
  const time = table.order_created_at ? elapsed(minutesSince(table.order_created_at, now)) : null;
  const name = card.members ? card.members.map((m) => m.label).join(' + ') : table.label;
  const seats = card.members ? add(card.members.map((m) => m.seats)) : table.seats;
  const guests = free ? null : table.order_guests || null;
  const about = state === 'start';
  const on = state === 'on';
  const plainLook = lookOf(c, own, 'tablet');
  const look = about
    ? { ...plainLook, bg: c.ink, edge: c.ink, top: c.moveTile, label: 'onInk', chair: c.moveChair, open: c.moveChair, word: 'onInk', small: 'onInk' }
    : on
      ? { ...plainLook, bg: c.chosenTint, edge: c.primary, top: c.primary, label: 'onPrimary', chair: c.primary, open: c.primary, word: 'orangeInk', small: 'textSecondary' }
      : { ...plainLook, small: 'textSecondary' };
  const first = word ?? BRIEF[own] ?? 'Occupied';
  const second = line ?? (free ? plural(seats, 'seat') : own === 'ready' && table.order_ready > 0 ? `${table.order_ready} ready` : time);
  const shadow = about ? `0px 8px 20px ${c.shadow}` : on ? `0px 0px 0px 5px ${c.primaryHalo}` : plainLook.halo ? `0px 0px 0px 5px ${c.successHalo}` : t.name === 'light' ? '0px 4px 12px rgba(24, 24, 27, 0.05)' : undefined;
  const opacity = about || on ? 1 : faded ? 0.3 : state === 'off' ? (sought ? 0.6 : 0.3) : state === 'small' ? 0.6 : 1;
  const [width, height] = [card.w / card.s, card.h / card.s];
  const slim = width < 76;
  return (
    <Press
      scale={0.97}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={role}
      accessibilityLabel={said ?? `${name}, ${[first, second].filter(Boolean).join(', ')}`}
      accessibilityState={{ checked: about || on, disabled: !onPress }}
      aria-checked={about || on}
      aria-disabled={!onPress}
      style={placeOf(card)}
    >
      <View style={{ width, height, transform: [{ scale: card.s }], opacity }}>
        {card.members ? (
          <BigTable
            name={name}
            seats={seats}
            guests={guests}
            word={first}
            facts={second && second !== plural(seats, 'seat') ? [second] : []}
            look={{ ...look, ...bigLook(c, own), ...(about ? { edge: c.ink, card: c.ink, top: c.moveTile, rule: c.moveChair, ink: 'onInk', quiet: 'onInk', glow: null, halo: null } : on ? { edge: c.primary, card: c.chosenTint, top: c.primary, rule: c.primarySoft, ink: 'onPrimary', quiet: 'onPrimary', word: 'onPrimary', glow: null, halo: c.primaryHalo } : null) }}
            tab
            upright={card.upright}
            small={card.small}
            width={width}
            height={height}
            style={t.outline}
          />
        ) : (
          <View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: about || on ? 2 : look.edgeWidth, borderColor: look.edge, backgroundColor: look.bg, boxShadow: shadow }, t.outline]}>
            <TileArt kind="tablet" shape={card.kind === 'table' ? table.shape : 'square'} seats={table.seats} label={table.label} look={look} guests={about || on ? null : guests} />
            <Txt size={12} weight={600} color={look.word} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} allowFontScaling={false} style={{ marginTop: 6, maxWidth: slim ? '100%' : width - 8 }}>
              {first}
            </Txt>
            {second ? (
              <Txt size={12} weight={500} color={look.small} tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: 3, maxWidth: width - 6, opacity: about ? 0.7 : 1 }}>
                {second}
              </Txt>
            ) : null}
          </View>
        )}
      </View>
    </Press>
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

// The parts of one table on the floor of a tablet, as large as fits: cards like those on the plan.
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
        {cards.map(({ part, card }) => (pick ? <PickCard key={part.id} table={part} card={card} now={Date.now()} {...pick(part)} /> : <UnitCard key={part.id} table={part} card={card} now={Date.now()} brief kind="tablet" />))}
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
function usePlanNote(ref, tables, notes) {
  const note = useFloorNote((s) => (notes ? s.note : null));
  const focused = useIsFocused();
  const [here, setHere] = useState(null);
  const mine = note && tables.some((x) => note.tableIds.includes(x.id)) ? note : null;
  const at = focused && notes !== 'bar' ? mine?.at : null;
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
  const width = Math.min(most, Math.round(Math.max(note.text.length * 7.8, (note.sub?.length ?? 0) * 6.4)) + (note.undo ? 132 : 70));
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
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={14} weight={600} numberOfLines={note.sub ? 1 : 2}>
            {note.text}
          </Txt>
          {note.sub ? (
            <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>
              {note.sub}
            </Txt>
          ) : null}
        </View>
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
          {off && table.shape !== 'round' ? `${plural(n, 'seat')} · Off` : off ? 'Off' : plural(n, 'seat')}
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
