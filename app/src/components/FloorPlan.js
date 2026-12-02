import { memo, useRef, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import { useTheme, Surface } from '../theme';
import { FLOOR_LEGEND, TABLE_STATUS } from '../lib/orders';
import { money, elapsed } from '../lib/format';
import { minutesSince } from '../lib/useNow';
import { Txt, Small } from './Txt';
import { Icon } from './Icon';
import { Dot, WORD } from './Rows';
import { TableArt, TablePieces } from './TableGraphic';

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

// The plan is a scale drawing: places are fractions of its width and height, so the tables are drawn
// to the same scale (sized for the plan on a 390-wide phone), or they would collide on a smaller one.
const PLAN_WIDTH = 358;
const planScale = (width) => (width > 0 ? Math.max(0.75, Math.min(1.3, width / PLAN_WIDTH)) : 1);
const tileWidth = (table, scale) => Math.round(100 * (SIZE[table.size] ?? 1) * scale);
// Room for the words under a table: time and amount; on a tablet the state as well.
const ROOMY = 640;
const captionOf = (width) => (width >= ROOMY ? 38 : 20);

// The plan is as tall as its tables need: rows that stand close together get a taller plan, so a
// table's words never run into the table below it.
function planHeight(width, tables) {
  if (!width) return 416;
  const scale = planScale(width);
  let closest = 1;
  for (const a of tables)
    for (const b of tables) {
      const dy = b.pos_y - a.pos_y;
      if (dy >= 0.09 && dy < closest && Math.abs(a.pos_x - b.pos_x) < 0.28) closest = dy;
    }
  const need = (78 * scale + captionOf(width) + 6) / closest;
  return Math.round(Math.max(Math.min(width * 1.16, 620), Math.min(need, width * 2.4)));
}

// Faint dots, so the plan reads as a floor and tables have something to line up with.
const Dots = memo(function Dots({ width, height, color }) {
  const step = 24;
  const cols = Math.floor(width / step);
  const rows = Math.floor(height / step);
  return (
    <View style={{ pointerEvents: 'none', position: 'absolute', left: 0, top: 0, width, height }}>
      {Array.from({ length: cols * rows }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: ((i % cols) + 0.5) * (width / cols) - 1.5, top: (Math.floor(i / cols) + 0.5) * (height / rows) - 1.5, width: 3, height: 3, borderRadius: 1.5, backgroundColor: color }} />
      ))}
    </View>
  );
});

// The plan of one dining area: every table where it stands in the room, drawn with its chairs.
//   Service view  tables are coloured by what is happening there and can be tapped. A split
//                 table is drawn cut into its parts; tables joined for one party share a colour
//                 and carry a link mark. onPress(table) gets the whole table that was tapped,
//                 onLongPress(table) the one that was held.
//   Edit view     (editable) tables are plain and can be dragged; onMove(id, x, y) gets the new
//                 place as 0..1 of the plan's width and height.
// tables: the area's tables. Parts of a split table are found among them and drawn inside their table.
export function FloorPlan({ tables, now, onPress, onLongPress, editable, onMove, selectedId, showAmount = true }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const whole = tables.filter((x) => !x.parent_table_id);
  const placed = autoPlace(whole);
  const partsOf = (table) => tables.filter((x) => x.parent_table_id === table.id).sort((a, b) => partNumber(a.label) - partNumber(b.label));
  const leadOf = (table) => (table.joined_to_id ? tables.find((x) => x.id === table.joined_to_id) : null);

  // While tables are dragged the plan keeps the height it opened with, so nothing jumps.
  const kept = useRef({ width: 0, height: 0 });
  if (!editable || kept.current.width !== width) kept.current = { width, height: planHeight(width, placed) };
  const box = { w: width, h: kept.current.height };

  return (
    <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={[{ height: box.h, borderRadius: t.radius.big, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      {editable && box.w > 0 ? <Dots width={box.w} height={box.h} color={t.c.fill2} /> : null}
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

function PlanTable({ table, parts, lead, box, now, editable, selected, showAmount, onPress, onLongPress, onMove }) {
  const t = useTheme();
  const width = tileWidth(table, planScale(box.w));
  const size = { w: width, h: width * 0.78 };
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
  const status = TABLE_STATUS[shown.status] ?? TABLE_STATUS.free;
  const split = parts.length > 0;
  const linked = !!lead || (table.joined || []).length > 0;
  const minutes = !split && shown.order_created_at ? minutesSince(shown.order_created_at, now) : null;
  const seated = !split && shown.status === 'occupied';
  const roomy = box.w >= ROOMY;
  const word = editable || split || !roomy || shown.status === 'free' ? null : status.short;
  const facts = editable || split ? null : minutes === null ? (seated ? (roomy ? (shown.order_guests ? `${shown.order_guests} guests` : null) : 'Seated') : null) : [elapsed(minutes), showAmount && !lead && shown.order_total > 0 ? money(shown.order_total) : null].filter(Boolean).join(' · ');
  const left = Math.max(0, Math.min(box.w - size.w, table.pos_x * box.w - size.w / 2)) + (drag?.dx ?? 0);
  const top = Math.max(2, Math.min(box.h - size.h - (editable ? 2 : captionOf(box.w)), table.pos_y * box.h - size.h / 2)) + (drag?.dy ?? 0);
  const said = split
    ? `${table.label}, split into ${parts.map((p) => `${p.label} ${(TABLE_STATUS[p.status] ?? TABLE_STATUS.free).label}`).join(', ')}`
    : `${table.label}, ${table.seats} seats${editable ? '' : `, ${status.label}`}${lead ? `, joined to ${lead.label}` : ''}`;

  const body = (
    <View style={[{ width: size.w, height: size.h, alignItems: 'center', justifyContent: 'center', opacity: table.active ? 1 : 0.45 }, drag ? { transform: [{ scale: 1.06 }] } : null]}>
      {split ? (
        <TablePieces
          pieces={parts.map((p) => ({ key: p.id, seats: p.seats, status: p.status, guests: p.order_guests || undefined, label: p.label, short: `.${partNumber(p.label)}` }))}
          width={size.w - 2}
          height={Math.round(size.w * 0.48)}
        />
      ) : (
        <TableArt label={table.label} seats={table.seats} shape={table.shape} status={editable ? 'free' : shown.status} guests={lead ? undefined : shown.order_guests || undefined} width={size.w} outlined={editable && (selected || !!drag)} />
      )}
      {linked && !editable ? (
        <View style={[{ position: 'absolute', right: 2, top: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.float]}>
          <Icon name="link-variant" size={14} color="text" />
        </View>
      ) : null}
      {/* The words stand under the table. Their box is wider than the table, so "52 min · ₹777" is
          never cut on a small phone, where the tables are drawn smaller. */}
      {facts || word ? (
        <View style={{ pointerEvents: 'none', position: 'absolute', top: size.h, left: -30, right: -30, alignItems: 'center' }}>
          {word ? (
            <Txt size={13} weight={600} color={WORD[status.tone]} numberOfLines={1} allowFontScaling={false} style={{ lineHeight: 17 }}>
              {word}
            </Txt>
          ) : null}
          {facts ? (
            <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ lineHeight: 17, backgroundColor: t.c.card, borderRadius: 4, paddingHorizontal: 3 }}>
              {facts}
            </Txt>
          ) : null}
        </View>
      ) : null}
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
        style={[{ position: 'absolute', left, top, zIndex: drag ? 5 : 1, borderRadius: 24 }, drag ? { filter: t.name === 'contrast' ? undefined : `drop-shadow(0px 8px 10px ${t.c.shadow})` } : null]}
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
      hitSlop={4}
      style={({ pressed }) => ({ position: 'absolute', left, top, opacity: pressed ? 0.7 : 1 })}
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
