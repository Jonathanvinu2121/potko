import { memo, useRef, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { useTheme, Surface } from '../theme';
import { FLOOR_LEGEND, TABLE_STATUS } from '../lib/orders';
import { money, elapsed } from '../lib/format';
import { minutesSince } from '../lib/useNow';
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
const planScale = (width) => (width > 0 ? Math.max(0.75, Math.min(1.3, width / PLAN_WIDTH)) : 1);
// A table's card is as wide as its chairs need.
function tileWidth(table) {
  const seats = table.seats || 2;
  const base = (table.shape === 'round' && seats <= 4) || seats <= 2 ? 94 : seats <= 4 ? 110 : seats <= 6 ? 138 : 166;
  return Math.round(base * (SIZE[table.size] ?? 1));
}

// Tables that stand side by side get smaller cards when there is not room for them at full size, so
// they never cover each other.
function fitScale(width, tables) {
  let scale = planScale(width);
  if (!width) return scale;
  for (const a of tables)
    for (const b of tables) {
      if (a === b || Math.abs(a.pos_y - b.pos_y) >= 0.09) continue;
      const room = Math.abs(a.pos_x - b.pos_x) * width;
      const need = (tileWidth(a) + tileWidth(b)) / 2 + 10;
      if (room > 0) scale = Math.min(scale, room / need);
    }
  return Math.max(0.62, scale);
}

// The plan is as tall as its tables need: rows that stand close together get a taller plan, so one
// table's card never runs into the one below it.
function planHeight(width, tables, scale) {
  if (!width) return 456;
  let closest = 1;
  for (const a of tables)
    for (const b of tables) {
      const dy = b.pos_y - a.pos_y;
      if (dy >= 0.09 && dy < closest && Math.abs(a.pos_x - b.pos_x) < 0.3) closest = dy;
    }
  const need = (TILE_HEIGHT * scale + 12) / closest;
  return Math.round(Math.max(Math.min(width * 1.27, 640), Math.min(need, width * 2.6)));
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
function lookOf(c, state) {
  if (state === 'ready') return { bg: c.successTint, edge: c.successLine, edgeWidth: 2, top: c.success, label: 'onPrimary', chair: c.success, open: c.successLine, word: 'successText', halo: true };
  if (state === 'free') return { bg: c.card, edge: c.warningLine, edgeWidth: 1, top: c.warningTint, label: 'warningText', chair: c.warning, open: c.warning, word: 'amberInk' };
  if (state === 'split') return { bg: c.card, edge: c.cardLine, edgeWidth: 1, top: c.fill, label: 'text', chair: c.chair, open: c.chair, word: 'textSecondary' };
  return { bg: c.card, edge: c.primaryLine, edgeWidth: 1, top: c.primaryTint, label: 'text', chair: c.primary, open: c.seatOpen, word: state === 'paid' ? 'successText' : 'link' };
}

// The table seen from above, with its chairs round it. The chairs that guests sit on are filled,
// the rest are pale; guests take the chairs in reading order.
function TileArt({ shape, seats, label, look, guests }) {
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
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      {row(seat.top, 'top')}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {seat.left.map((on, i) => chair(on, true, `left${i}`))}
        <View style={{ width: round ? 40 : Math.max(58, 30 * sides.top - 2), height: round ? 40 : 36, borderRadius: round ? 20 : shape === 'booth' ? 18 : 12, alignItems: 'center', justifyContent: 'center', backgroundColor: look.top }}>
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

// The plan of one dining area: every table where it stands in the room, as a card with its chairs.
//   Service view  tables show what is happening there and can be tapped. A split table is drawn
//                 cut into its parts; tables joined for one party share their lead's state and
//                 carry a link mark. onPress(table) gets the whole table that was tapped,
//                 onLongPress(table) the one that was held.
//                 isTaken(table)  true for a table someone else serves: it carries a lock
//                 busyId          the table being taken right now, drawn faint
//                 dim(table)      true for tables a filter leaves out: drawn faint, still there
//   Edit view     (editable) tables are plain and can be dragged; onMove(id, x, y) gets the new
//                 place as 0..1 of the plan's width and height.
// tables: the area's tables. Parts of a split table are found among them and drawn inside their table.
export function FloorPlan({ tables, now, onPress, onLongPress, editable, onMove, selectedId, showAmount = true, isTaken, busyId, dim, brief }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const whole = tables.filter((x) => !x.parent_table_id);
  const placed = autoPlace(whole);
  const partsOf = (table) => tables.filter((x) => x.parent_table_id === table.id).sort((a, b) => partNumber(a.label) - partNumber(b.label));
  const leadOf = (table) => (table.joined_to_id ? tables.find((x) => x.id === table.joined_to_id) : null);

  // While tables are dragged the plan keeps the height it opened with, so nothing jumps.
  const kept = useRef({ width: 0, height: 456, scale: 1 });
  if (!editable || kept.current.width !== width) {
    const scale = fitScale(width, placed);
    kept.current = { width, scale, height: planHeight(width, placed, scale) };
  }
  const box = { w: width, h: kept.current.height, s: kept.current.scale };

  return (
    <View
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width) - 2)}
      style={[{ height: box.h + 2, borderRadius: 24, borderWidth: 1, borderColor: t.c.floorLine, backgroundColor: t.c.floor, overflow: 'hidden' }, t.outline]}
    >
      {box.w > 0 ? <FloorDots width={box.w} height={box.h} color={t.c.floorDot} /> : null}
      <Surface.Provider value="card">
        {box.w > 0
          ? placed.map((table) => (
              <PlanTable
                key={table.id}
                table={table}
                parts={editable ? [] : partsOf(table)}
                lead={editable ? null : leadOf(table)}
                box={box}
                now={now}
                editable={editable}
                selected={selectedId === table.id}
                showAmount={showAmount}
                brief={brief}
                taken={!editable && !!isTaken?.(table)}
                busy={busyId === table.id}
                faded={!editable && !!dim?.(table)}
                onPress={onPress ? () => onPress(table) : undefined}
                onLongPress={onLongPress ? () => onLongPress(table) : undefined}
                onMove={onMove}
              />
            ))
          : null}
      </Surface.Provider>
    </View>
  );
}

// The manager's plan names a table's state in one word (brief): every stage of an order is Occupied.
const BRIEF = { free: 'Free', ready: 'Ready', needs_payment: 'Bill asked', paid: 'Paid', split: 'Split' };

function PlanTable({ table, parts, lead, box, now, editable, selected, showAmount, brief, taken, busy, faded, onPress, onLongPress, onMove }) {
  const t = useTheme();
  const scale = box.s;
  const w0 = tileWidth(table);
  const size = { w: w0 * scale, h: TILE_HEIGHT * scale }; // as it is seen on the plan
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
        const y = clamp((tb.pos_y * bx.h + g.dy) / bx.h);
        const minX = sz.w / 2 / bx.w;
        const minY = sz.h / 2 / bx.h;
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
  const look = lookOf(t.c, TABLE_STATUS[state] ? state : 'free');
  const minutes = editable || split || !shown.order_created_at ? null : minutesSince(shown.order_created_at, now);
  const guests = lead ? null : shown.order_guests || null;
  const word = editable ? null : brief ? (BRIEF[state] ?? 'Occupied') : status.short;
  let sub;
  if (editable || state === 'free') sub = `${table.seats} seats`;
  else if (split) sub = `${parts.length} parts`;
  else if (brief) {
    // The manager's plan: what is waiting at the table, else how long it has been going.
    const time = minutes === null ? null : elapsed(minutes);
    if (state === 'needs_payment' && shown.order_total > 0) sub = money(shown.order_total);
    else if (state === 'ready' && shown.order_ready > 0) sub = `${shown.order_ready} ready`;
    else sub = guests && w0 >= 138 && time ? `${guests} guests · ${time}` : time;
  } else if (state === 'occupied' && guests) sub = `${guests} guests`;
  else sub = [minutes === null ? null : elapsed(minutes), showAmount && !lead && shown.order_total > 0 ? money(shown.order_total) : null].filter(Boolean).join(' · ') || null;

  // The card is laid out at its own size and scaled about its middle, which stays on its place.
  const cx = Math.max(size.w / 2 + 2, Math.min(box.w - size.w / 2 - 2, table.pos_x * box.w)) + (drag?.dx ?? 0);
  const cy = Math.max(size.h / 2 + 2, Math.min(box.h - size.h / 2 - 2, table.pos_y * box.h)) + (drag?.dy ?? 0);
  const place = { position: 'absolute', left: cx - w0 / 2, top: cy - TILE_HEIGHT / 2 };
  const said = split
    ? `${table.label}, split into ${parts.map((p) => `${p.label} ${(TABLE_STATUS[p.status] ?? TABLE_STATUS.free).label}`).join(', ')}`
    : `${table.label}, ${table.seats} seats${editable ? '' : `, ${status.label}${sub && state !== 'free' ? `, ${sub}` : ''}`}${lead ? `, joined to ${lead.label}` : ''}${taken ? ', served by someone else' : ''}`;
  const shadow = look.halo ? `0px 0px 0px 5px ${t.c.successHalo}` : t.name === 'light' ? '0px 4px 12px rgba(24, 24, 27, 0.05)' : undefined;
  const mark = (child) => (
    <View style={[{ position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>{child}</View>
  );

  const body = (
    <View
      style={[
        { width: w0, height: TILE_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: look.edgeWidth, borderColor: selected || drag ? t.c.primary : look.edge, backgroundColor: look.bg, boxShadow: shadow },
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
        <TileArt shape={table.shape} seats={table.seats} label={table.label} look={look} guests={editable || state === 'free' ? null : lead ? null : shown.order_guests || null} />
      )}
      {word ? (
        <Txt size={13} weight={600} color={look.word} numberOfLines={1} allowFontScaling={false} style={{ marginTop: table.shape === 'round' && !split ? 8 : 6, maxWidth: w0 - 8 }}>
          {word}
        </Txt>
      ) : null}
      {sub ? (
        <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: word ? 2 : 6, maxWidth: w0 - 8 }}>
          {sub}
        </Txt>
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
      accessibilityRole="button"
      accessibilityLabel={said}
      accessibilityHint={onLongPress ? 'Hold for more options' : undefined}
      style={({ pressed }) => [place, { transform: [{ scale: pressed ? scale * 0.96 : scale }] }]}
    >
      {body}
    </Pressable>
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
