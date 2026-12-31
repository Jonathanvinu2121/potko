import { View } from 'react-native';
import { useTheme } from '../theme';
import { bigChairs } from '../lib/bigTable';
import { Txt } from './Txt';

// The colours of a big table: the edge of its card and the table in the middle of it. The small words
// stand on the table, so it is pale in every state. (chair, open and word are those of any table.)
export function bigLook(c, state) {
  if (state === 'ready') return { edge: c.success, top: c.successTint, rule: c.successLine, halo: c.successHalo };
  if (state === 'free') return { edge: c.warning, top: c.warningTint, rule: c.warningLine };
  return { edge: c.primary, top: c.primaryTint, rule: c.primaryRule, glow: c.primaryGlow };
}

const wide = (words, px) => words.length * px * 0.53; // about how wide words are

// One table for everybody: the card of tables joined for one party (boards TableMergeDone Mark 4 and
// TabTableMergeDone). Its chairs stand all round it, the guests' own filled first; in the middle are its
// name, all its seats, and what is happening there.
//   name     "T4 + T1 + T2"; facts: what else to say, the most important first: as much as fits is written
//   look     of any table in its state (see lookOf in FloorPlan), with that of a big one (bigLook). On the
//            plan where tables are chosen also card, ink and quiet: its card, its name, its small words
//   tab      on a waiter's tablet: larger words
//   upright  standing up, its chairs at its sides; else they are above and below it
//   small    on a floor without room for a big one it has the size of a single table's card
//   width, height  the card's own, before the plan is scaled
export function BigTable({ name, seats, guests, word, facts = [], look, tab, upright, small, width, height, edge, style }) {
  const t = useTheme();
  const [first, second] = bigChairs(seats, guests);
  const slim = upright && width < 146; // in a narrow column of a phone's floor
  const pad = upright ? { v: tab ? 18 : 14, h: slim ? 8 : 12 } : { v: small ? 8 : tab ? 12 : 10, h: small ? 8 : 12 };
  const gap = upright ? (tab ? 10 : slim ? 6 : 8) : small ? 5 : tab ? 8 : 7;
  // A chair is as long as on the board, shorter when there are many.
  const side = (upright ? height - pad.v * 2 : width - pad.h * 2) - 4;
  const long = Math.max(4, Math.min(tab ? 16 : 14, side / first.length - (first.length > 8 ? 3 : 5)));
  const chairs = (list) => (
    <View style={{ flexDirection: upright ? 'column' : 'row', justifyContent: 'space-evenly', ...(upright ? { width: 5 } : { height: 5 }) }}>
      {list.map((on, i) => (
        <View key={i} style={{ width: upright ? 5 : long, height: upright ? long : 5, borderRadius: 3, backgroundColor: on ? look.chair : look.open }} />
      ))}
    </View>
  );

  // The room for words, and how many lines the name takes of it.
  const inner = { w: width - 4 - pad.h * 2 - (upright ? (5 + gap) * 2 + (tab ? 8 : slim ? 12 : 4) : small ? 4 : 10), h: height - 4 - pad.v * 2 - (upright ? 0 : (5 + gap) * 2) };
  const px = small ? 14 : tab ? 18 : upright ? 17 : 16;
  const [title, line, body] = [t.text(px), t.text(12).lineHeight, t.text(13).lineHeight];
  const lines = Math.max(1, Math.min(4, Math.ceil(wide(name, title.fontSize) / inner.w)));
  // Standing up it says everything on a line of its own (name, seats, state, guests and time), with a
  // fine rule in the middle; in a slim one a long state takes two lines, and so do guests and time. Lying
  // down, or short of room, the state and the rest share one line.
  const states = Math.min(2, Math.max(1, Math.ceil(wide(word, t.text(13).fontSize) / inner.w)));
  const needs = lines * title.lineHeight + body * (1 + states) + line;
  const tall = upright && inner.h >= needs + 18;
  const ruled = tall && inner.h >= needs + (tab ? 37 : 33);
  const more = tall && inner.h >= needs + line + (ruled ? (tab ? 43 : 39) : 24);
  const small12 = t.text(12).fontSize;
  const rows = [[]];
  for (const fact of facts) {
    const row = rows[rows.length - 1];
    if (wide([...(tall ? [] : [word]), ...row, fact].join(' · '), small12) <= inner.w) row.push(fact);
    else if (more && row.length && rows.length < 2 && wide(fact, small12) <= inner.w) rows.push([fact]);
  }
  const roomy = inner.h >= lines * title.lineHeight + line * 2 + 2; // for the seats under the name
  // "+ T7" stays together when the name takes two lines.
  const written = name.replace(/ \+ /g, ' +\u00A0');

  return (
    <View
      style={[
        { width, height, flexDirection: upright ? 'row' : 'column', alignItems: 'stretch', gap, paddingVertical: pad.v, paddingHorizontal: pad.h, borderRadius: small ? 18 : tab ? 22 : 20, borderWidth: 2, borderColor: edge ?? look.edge, backgroundColor: look.card ?? t.c.card },
        { boxShadow: look.halo ? `0px 0px 0px 5px ${look.halo}` : look.glow ? `0px 10px 24px ${look.glow}` : undefined },
        style,
      ]}
    >
      {chairs(first)}
      <View style={{ flex: 1, minHeight: 0, borderRadius: small ? 11 : tab ? 16 : 14, alignItems: 'center', justifyContent: 'center', gap: tall ? 6 : 1, paddingHorizontal: slim ? 6 : 2, backgroundColor: look.top }}>
        <Txt size={px} weight={600} color={look.ink ?? 'text'} center numberOfLines={lines} allowFontScaling={false} style={{ letterSpacing: -0.2 }}>
          {written}
        </Txt>
        {tall || roomy ? (
          <Txt size={tall ? 13 : 12} weight={600} color={look.quiet ?? 'textSecondary'} tabular numberOfLines={1} allowFontScaling={false}>
            {seats} seats
          </Txt>
        ) : null}
        {ruled ? <View style={{ width: 28, height: 1, marginVertical: tab ? 6 : 4, backgroundColor: look.rule }} /> : null}
        {tall ? (
          <>
            <Txt size={13} weight={600} color={look.word} center numberOfLines={states} allowFontScaling={false}>
              {word}
            </Txt>
            {rows[0].length ? (
              <Txt size={12} weight={500} color={look.quiet ?? 'textSecondary'} tabular center numberOfLines={rows.length} allowFontScaling={false}>
                {rows.map((row) => row.join(' · ')).join('\n')}
              </Txt>
            ) : null}
          </>
        ) : (
          <Txt size={12} weight={500} color={look.quiet ?? 'textSecondary'} tabular numberOfLines={1} allowFontScaling={false} style={{ marginTop: roomy ? 2 : 0 }}>
            <Txt size={12} weight={600} color={look.word} allowFontScaling={false}>
              {word}
            </Txt>
            {rows[0].map((f) => ` · ${f}`).join('')}
          </Txt>
        )}
      </View>
      {chairs(second)}
    </View>
  );
}
