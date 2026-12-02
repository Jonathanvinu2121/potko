// Tables drawn from above, with their chairs. One drawing serves every state of a table; as many
// chairs are coloured as there are guests, and the state is always written out beside the drawing.
import { View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { Txt } from './Txt';

// The colour of the top, of the words on it and of the chairs. No top: white on the page, grey on white.
const LOOK = {
  free: { word: 'text', chair: 'chair' },
  occupied: { word: 'text', chair: 'primary' },
  order_placed: { top: 'primaryTint', word: 'text', chair: 'primary' },
  all_delivered: { top: 'primaryTint', word: 'text', chair: 'primary' },
  preparing: { top: 'warningTint', word: 'text', chair: 'warning' },
  ready: { top: 'success', word: 'onSolid', chair: 'success' },
  needs_payment: { top: 'ink', word: 'onInk', chair: 'ink' },
  paid: { word: 'text', chair: 'success' },
  taken: { top: 'fill2', word: 'hint', chair: 'chair' }, // another waiter has it
  chosen: { top: 'ink', word: 'onInk', chair: 'ink' }, // picked as the place to move to
};

export function useTableLook(status) {
  const t = useTheme();
  const surface = useSurface();
  const look = LOOK[status] ?? LOOK.free;
  return {
    top: t.c[look.top ?? (surface === 'card' ? 'fill' : 'card')],
    word: look.word,
    chair: t.c[look.chair],
    quiet: t.c.chair,
    line: t.name === 'contrast' ? { borderWidth: 2, borderColor: t.c.ink } : null,
    lift: !look.top && surface !== 'card' ? t.lift : null,
    chairLine: t.name === 'contrast' ? { borderWidth: 1, borderColor: t.c.ink } : null,
  };
}

// The largest of the text sizes a name fits in. (Bold digits are about 0.6 of their size wide.)
const fit = (label, room, most = 22) => [22, 17, 15, 13].filter((s) => s <= most).find((s) => String(label).length * s * 0.6 <= room) ?? 13;

// Every chair of a table, in a drawing 100 wide and 78 high, in the order guests take them.
function chairsOf(shape, seats) {
  const n = Math.max(0, Math.min(seats, 16));
  if (shape === 'round') {
    const wide = n <= 6 ? 22 : n <= 8 ? 17 : n <= 10 ? 13 : 9;
    const spot = (deg) => ({ x: 50 + 33.5 * Math.cos((deg * Math.PI) / 180), y: 39 + 33.5 * Math.sin((deg * Math.PI) / 180), w: wide, turn: deg + 90 });
    if (n === 2) return [spot(180), spot(0)];
    const at = Array.from({ length: n }, (_, i) => spot(-90 + (360 * i) / n));
    // Guests sit opposite each other: first the two ends of one line, then of the next.
    const half = Math.floor(n / 2);
    return n % 2 ? at : at.slice(0, half).flatMap((c, i) => [c, at[i + half]]);
  }
  const top = Math.ceil(n / 2);
  const slot = top <= 2 ? 30 : top === 3 ? 26.5 : 94 / top;
  const wide = top <= 2 ? 22 : top === 3 ? 19 : slot - 4;
  const row = (count, y) => Array.from({ length: count }, (_, i) => ({ x: 50 + (i - (count - 1) / 2) * slot, y, w: wide, turn: 0 }));
  return [...row(top, 7.5), ...row(n - top, 70.5)].sort((a, b) => a.x - b.x || a.y - b.y);
}

function topOf(shape, seats) {
  if (shape === 'round') return { w: 52, h: 52, r: 26 };
  const side = Math.ceil(seats / 2);
  const w = side >= 4 ? 100 : shape === 'rectangle' || side === 3 ? 92 : side <= 1 && shape !== 'booth' ? 64 : 80;
  return { w, h: 48, r: shape === 'booth' ? 23 : 17 };
}

// One table.
//   status    a table's state, or 'taken' or 'chosen'
//   guests    how many sit there (all chairs are coloured when it is not known)
//   width     of the drawing; its height is 0.78 of that
//   outlined  a black line around the top (being dragged)
export function TableArt({ label, seats = 4, shape = 'square', status = 'free', guests, width = 100, outlined, dim }) {
  const t = useTheme();
  const look = useTableLook(status);
  const k = width / 100;
  const top = topOf(shape, seats);
  const used = status === 'free' || status === 'taken' ? 0 : guests ?? seats;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden style={{ width, height: 78 * k, opacity: dim ? 0.55 : 1 }}>
      {chairsOf(shape, seats).map((c, i) => (
        <View
          key={i}
          style={[
            { position: 'absolute', left: (c.x - c.w / 2) * k, top: (c.y - 4.5) * k, width: c.w * k, height: 9 * k, borderRadius: 4.5 * k, backgroundColor: i < used ? look.chair : look.quiet },
            c.turn ? { transform: [{ rotate: `${c.turn}deg` }] } : null,
            look.chairLine,
          ]}
        />
      ))}
      <View
        style={[
          { position: 'absolute', left: (50 - top.w / 2) * k, top: (39 - top.h / 2) * k, width: top.w * k, height: top.h * k, borderRadius: top.r * k, alignItems: 'center', justifyContent: 'center', backgroundColor: look.top },
          look.lift,
          look.line,
          outlined ? { borderWidth: 2.5, borderColor: t.c.ink } : null,
        ]}
      >
        <Txt size={fit(label, top.w * k - 8, k < 0.75 ? 17 : 22)} weight={700} color={look.word} numberOfLines={1} allowFontScaling={false}>
          {label}
        </Txt>
      </View>
    </View>
  );
}

// A dotted line from top to bottom: where a table is cut.
export function CutLine({ color }) {
  const t = useTheme();
  return (
    <View style={{ width: 2, overflow: 'hidden' }}>
      <View style={{ flex: 1, width: 8, marginVertical: -3, borderWidth: 2, borderStyle: 'dotted', borderColor: color ?? t.c.hint }} />
    </View>
  );
}

// One part of a table that is cut into parts, or one of several tables pushed together: its piece of
// the top with the chairs along it. It fills the width it is given.
//   first, last  the ends are round
//   linked       the pieces touch
//   note         a small line under the name ("2 guests")
//   loose        a little table of its own (all corners round)
export function TablePiece({ label, seats, status = 'free', guests, first, last, linked, loose, height = 58, note, big = true, room = 96 }) {
  const t = useTheme();
  const look = useTableLook(status);
  const n = Math.max(0, Math.min(seats, 12));
  const top = Math.ceil(n / 2);
  const used = status === 'free' || status === 'taken' ? 0 : guests ?? seats;
  // Chairs are counted column by column, so guests fill the piece from its left end.
  const chair = (i, bottom) => {
    const order = i * 2 + (bottom ? 1 : 0);
    return <View key={i} style={[{ flexShrink: 1, flexBasis: big ? 30 : 18, minWidth: 4, height: big ? 10 : 8, borderRadius: 5, backgroundColor: order < used ? look.chair : look.quiet }, look.chairLine]} />;
  };
  const row = (count, bottom) => (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: big ? 8 : 4, height: big ? 10 : 8, paddingHorizontal: 6 }}>{Array.from({ length: count }, (_, i) => chair(i, bottom))}</View>
  );
  const r = big ? 20 : 15;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden style={{ alignSelf: 'stretch', gap: big ? 5 : 3 }}>
      {row(top, false)}
      <View
        style={[
          {
            height,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: look.top,
            borderTopLeftRadius: loose || first ? r : linked ? 0 : 5,
            borderBottomLeftRadius: loose || first ? r : linked ? 0 : 5,
            borderTopRightRadius: loose || last ? r : linked ? 0 : 5,
            borderBottomRightRadius: loose || last ? r : linked ? 0 : 5,
          },
          look.line,
        ]}
      >
        {linked && !first ? <View style={{ position: 'absolute', left: 0, top: 9, bottom: 9, width: 1.5, backgroundColor: status === 'ready' || status === 'needs_payment' ? t.c[look.word] : look.chair, opacity: 0.5 }} /> : null}
        <Txt size={fit(label, room - 12, big ? 22 : 15)} weight={700} color={look.word} numberOfLines={1} allowFontScaling={false}>
          {label}
        </Txt>
        {note ? (
          <Txt size={13} weight={500} color={look.word === 'text' ? 'textSecondary' : look.word} numberOfLines={1} allowFontScaling={false}>
            {note}
          </Txt>
        ) : null}
      </View>
      {row(n - top, true)}
    </View>
  );
}

// Several pieces in a row, drawn small or large, with nothing to tap.
// pieces: [{ key, label, short, seats, status, guests }]
//   cut  a dotted line between the pieces (a split table)
export function TablePieces({ pieces, linked, width, big, height }) {
  const total = pieces.reduce((n, p) => n + Math.max(1, p.seats), 0);
  const gap = linked ? 0 : big ? 8 : 4;
  const inner = width - gap * (pieces.length - 1);
  let guestsLeft = linked ? pieces[0]?.guests ?? null : null; // the guests of joined tables fill the chairs from the left
  return (
    <View style={{ flexDirection: 'row', width, gap }}>
      {pieces.map((p, i) => {
        const w = (inner * Math.max(1, p.seats)) / total;
        let guests = p.guests;
        if (linked) {
          guests = guestsLeft === null ? undefined : Math.min(guestsLeft, p.seats);
          if (guestsLeft !== null) guestsLeft -= guests;
        }
        return (
          <View key={p.key} style={{ width: w }}>
            <TablePiece label={w < 46 ? p.short ?? p.label : p.label} seats={p.seats} status={p.status} guests={guests} first={i === 0} last={i === pieces.length - 1} linked={linked} big={big} height={height ?? (big ? 58 : 44)} room={w} />
          </View>
        );
      })}
    </View>
  );
}
