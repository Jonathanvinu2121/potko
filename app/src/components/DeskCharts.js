// The charts and cards of the desktop's reports (boards A9): a trend with the period before as a dashed
// line, columns, a small line beside a number, a whole split into its parts.
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { DeskLink } from './Desk';

// The smallest round number above m; whole: a number whose quarters are whole (orders, dishes).
export function niceTop(m, whole) {
  const power = 10 ** Math.floor(Math.log10(Math.max(m, 1)));
  const top = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((f) => f * power).find((n) => n >= m) ?? 10 * power;
  return whole ? Math.max(4, Math.ceil(top / 4) * 4) : top;
}
// A soft line through the points. It never swings out of the drawing between two of them: a quiet day
// beside a busy one must not look like less than nothing.
function curve(pts, height) {
  const p = ([x, y]) => `${x.toFixed(1)} ${Math.min(height, Math.max(0, y)).toFixed(1)}`;
  if (pts.length < 3) return pts.map((q, i) => `${i ? 'L' : 'M'}${p(q)}`).join(' ');
  let d = `M${p(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [a, b, c, e] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    d += ` C${p([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${p([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${p(c)}`;
  }
  return d;
}

// A card of a report: its title over a fine line, what it shows, and a line under it.
// In a narrow card the switch on the right goes under the title instead of squeezing it.
export function ReportCard({ title, sub, right, foot, children, style }) {
  const t = useTheme();
  return (
    <View style={[{ minWidth: 0, borderRadius: t.radius.tile, backgroundColor: t.c.card }, t.lift, t.outline, style]}>
      <View style={{ minHeight: 60, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 10, paddingVertical: 12, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: t.size(110), minWidth: 0, gap: 2 }}>
          <Txt size={15} weight={600} accessibilityRole="header">{title}</Txt>
          {sub ? <Txt size={12} weight={500} color="textSecondary">{sub}</Txt> : null}
        </View>
        {right}
      </View>
      {children}
      {foot ? <View style={{ marginTop: 'auto', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: t.c.line }}>{foot}</View> : null}
    </View>
  );
}
// stay: the link changes this card instead of opening another page (no arrow).
export const FootText = ({ children, link, onLink, stay }) => (
  <>
    <Txt size={12} weight={500} color="textSecondary" tabular style={{ flex: 1 }}>{children}</Txt>
    {link ? <DeskLink title={link} onPress={onLink} arrow={!stay} /> : null}
  </>
);
// Three facts along the bottom of a chart's card.
export function FootFacts({ facts }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: 'auto', flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.c.line }}>
      {facts.map(([label, value], i) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, minWidth: 0, gap: 2, paddingVertical: 12, paddingHorizontal: 18, borderLeftWidth: i ? 1 : 0, borderLeftColor: t.c.line }}>
          <Txt size={12} weight={500} color="textSecondary">{label}</Txt>
          <Txt size={14} weight={600} tabular numberOfLines={2}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}
export const NoData = ({ children = 'Nothing in this period yet.' }) => (
  <View style={{ flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', padding: 18 }}>
    <Txt size={13} weight={500} color="textSecondary" center>{children}</Txt>
  </View>
);

// A small line of how a number went; nothing when there is nothing to show.
export function Spark({ values, width = 56, height = 28 }) {
  const t = useTheme();
  let v = (values ?? []).filter((x) => x != null).map(Number);
  if (v.length > 12) {
    const all = v;
    v = Array.from({ length: 12 }, (_, i) => {
      const part = all.slice(Math.floor((i * all.length) / 12), Math.floor(((i + 1) * all.length) / 12));
      return part.reduce((a, b) => a + b, 0) / part.length;
    });
  }
  const [low, high] = [Math.min(...v), Math.max(...v)];
  if (v.length < 2 || high === low) return null;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Path d={curve(v.map((x, i) => [1 + (i / (v.length - 1)) * (width - 2), height - 2 - ((x - low) / (high - low)) * (height - 4)]), height)} stroke={t.c.primary} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

// The numbers of a report in one card. cells: [{ label, value, spark?, move? { text, good }, note }]
export function Numbers({ cells, cols = 4 }) {
  const t = useTheme();
  const rows = [];
  for (let i = 0; i < cells.length; i += cols) rows.push(cells.slice(i, i + cols));
  return (
    <View style={[{ borderRadius: t.radius.tile, backgroundColor: t.c.card }, t.lift, t.outline]}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', borderTopWidth: r ? 1 : 0, borderTopColor: t.c.line }}>
          {row.map((c, i) => (
            <View key={c.label} accessible accessibilityLabel={`${c.label}: ${c.value}. ${c.move ? `${c.move.text.replace('+', 'up ').replace('−', 'down ')} ` : ''}${c.note ?? ''}`} style={{ flex: 1, minWidth: 0, gap: 8, paddingVertical: 16, paddingHorizontal: 20, borderLeftWidth: i ? 1 : 0, borderLeftColor: t.c.line }}>
              <Txt size={13} weight={500} color="textSecondary">{c.label}</Txt>
              <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                <Txt size={26} weight={600} tabular numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, minWidth: 0, letterSpacing: -0.5 }}>{c.value}</Txt>
                <Spark values={c.spark} />
              </View>
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
                {c.move ? <Txt size={12} weight={600} color={c.move.good === null ? 'textSecondary' : c.move.good ? 'successText' : 'errorText'} tabular>{c.move.text} </Txt> : null}
                {c.note}
              </Txt>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// Which line is which.
export function Legend({ kind = 'line', past }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={kind === 'line' ? { width: 14, height: 2, borderRadius: 2, backgroundColor: t.c.bar } : { width: 10, height: 10, borderRadius: 3, backgroundColor: t.c.barSoft }} />
        <Txt size={12} weight={500} color="textMid">This period</Txt>
      </View>
      {past ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: t.c.barPast }} />
          <Txt size={12} weight={500} color="textMid">Previous</Txt>
        </View>
      ) : null}
    </View>
  );
}

// The words over the step that is pointed at.
function Tip({ name, rows, left, bottom }) {
  const t = useTheme();
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left, bottom, width: 172, gap: 5, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, backgroundColor: t.c.toast, zIndex: 5 }}>
      <Txt size={12} weight={600} color="onToast">{name}</Txt>
      {rows.map(([label, value, mark]) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {mark}
          <Txt size={12} weight={500} color="onToast" style={{ flex: 1, opacity: 0.75 }}>{label}</Txt>
          <Txt size={12} weight={600} color="onToast" tabular>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

// A chart over time, or over the hours of the day, on an axis that starts at nothing.
//   kind    'line' (with a soft colour under it) or 'bars'; the best step is marked
//   steps   [{ key, label, name, value, past }]  value null: not reached yet; past: the period before
//   format  a value in words;  short: the same for the axis;  whole: only whole numbers on the axis
//   said    the chart in a sentence, for a screen reader; with the arrow keys each step is read
export function Plot({ kind = 'line', steps, format, short, whole, height = 220, said }) {
  const t = useTheme();
  const [room, setRoom] = useState(0);
  const [at, setAt] = useState(null);
  const n = steps.length;
  const top = niceTop(Math.max(1, ...steps.map((s) => Math.max(s.value ?? 0, s.past ?? 0))) * 1.05, whole);
  const line = kind === 'line';
  const x = (i) => (line ? (n === 1 ? room / 2 : (i / (n - 1)) * room) : ((i + 0.5) / n) * room);
  const y = (v) => height - (v / top) * height;
  const now = steps.map((s, i) => [x(i), y(s.value ?? 0)]).filter((_, i) => steps[i].value != null);
  const past = steps.some((s) => s.past != null) ? steps.map((s, i) => [x(i), y(s.past ?? 0)]).filter((_, i) => steps[i].past != null) : null;
  const best = steps.reduce((b, s, i) => ((s.value ?? 0) > (steps[b]?.value ?? 0) ? i : b), 0);
  const every = Math.max(1, Math.ceil((n * (Math.max(...steps.map((s) => s.label.length)) * 6.5 + 14)) / Math.max(room, 1)));
  const slot = room / Math.max(1, line ? n - 1 : n);
  const bar = Math.min(44, Math.max(3, slot - (n <= 8 ? 28 : n <= 14 ? 14 : 6)));
  const point = at == null ? null : steps[at];
  const key = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.nativeEvent.key];
    if (e.nativeEvent.key === 'Escape') setAt(null);
    if (!step) return;
    e.preventDefault?.();
    setAt((i) => (i == null ? (step > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, i + step))));
  };
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 12 }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: 42, height }}>
        {[4, 3, 2, 1, 0].map((j) => (
          <Txt key={j} size={11} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ position: 'absolute', right: 0, top: height - (j / 4) * height - 8, lineHeight: 16 }}>{j ? short((top * j) / 4) : '0'}</Txt>
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 10 }} onLayout={(e) => setRoom(Math.round(e.nativeEvent.layout.width))}>
        <View tabIndex={0} focusable accessible accessibilityRole="image" accessibilityLabel={`${said} Use the left and right arrow keys to read each step.`} onKeyDown={key} onBlur={() => setAt(null)} style={{ height, borderRadius: 4 }}>
          {[4, 3, 2, 1, 0].map((j) => <View key={j} style={{ position: 'absolute', left: 0, right: 0, top: height - (j / 4) * height, borderTopWidth: 1, borderStyle: j ? 'dashed' : 'solid', borderColor: j ? t.c.line : t.c.cardLine }} />)}
          {!line && room ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
              {steps.map((s, i) => (s.value > 0 ? <View key={s.key} style={{ position: 'absolute', bottom: 0, left: x(i) - bar / 2, width: bar, height: Math.max(3, (s.value / top) * height), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: t.c[i === best ? 'bar' : 'barSoft'], opacity: at == null || at === i ? 1 : 0.55 }} /> : null))}
            </View>
          ) : null}
          {room ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
              <Svg width={room} height={height} style={{ overflow: 'visible' }}>
                <Defs>
                  <LinearGradient id="under" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={t.c.bar} stopOpacity={0.16} />
                    <Stop offset="1" stopColor={t.c.bar} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                {line && now.length > 1 ? <Path d={`${curve(now, height)} L${now[now.length - 1][0].toFixed(1)} ${height} L${now[0][0].toFixed(1)} ${height} Z`} fill="url(#under)" /> : null}
                {past ? <Path d={curve(past, height)} stroke={t.c.barPast} strokeWidth={1.8} strokeDasharray="4 5" fill="none" strokeLinecap="round" /> : null}
                {line ? <Path d={curve(now, height)} stroke={t.c.bar} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
              </Svg>
            </View>
          ) : null}
          {line && room && steps[best]?.value > 0 ? <View pointerEvents="none" style={{ position: 'absolute', left: x(best) - 5, top: y(steps[best].value) - 5, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: t.c.bar, backgroundColor: t.c.card }} /> : null}
          {point && line ? <View pointerEvents="none" style={{ position: 'absolute', left: x(at), top: 0, bottom: 0, width: 1, backgroundColor: t.c.chair }} /> : null}
          {point && line && point.value != null ? <View pointerEvents="none" style={{ position: 'absolute', left: x(at) - 5, top: y(point.value) - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: t.c.bar, borderWidth: 2, borderColor: t.c.card }} /> : null}
          {room ? steps.map((s, i) => <Press key={s.key} scale={1} tabIndex={-1} focusable={false} aria-hidden onHoverIn={() => setAt(i)} onHoverOut={() => setAt((v) => (v === i ? null : v))} onPress={() => setAt(i)} style={{ position: 'absolute', top: 0, bottom: 0, left: x(i) - slot / 2, width: slot }} />) : null}
          {point ? (
            <Tip
              name={point.name}
              left={Math.max(0, Math.min(room - 172, x(at) - 86))}
              bottom={Math.min(height - 40, (Math.max(point.value ?? 0, line ? point.past ?? 0 : 0) / top) * height + 12)}
              rows={[
                ['This period', point.value == null ? 'Not yet' : format(point.value), <View key="a" style={line ? { width: 10, height: 2, backgroundColor: t.c.bar } : { width: 10, height: 10, borderRadius: 3, backgroundColor: t.c[at === best ? 'bar' : 'barSoft'] }} />],
                ...(past ? [['Previous', format(point.past ?? 0), <View key="b" style={{ width: 10, borderTopWidth: 2, borderStyle: 'dashed', borderColor: t.c.barPast }} />]] : []),
              ]}
            />
          ) : null}
        </View>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ height: 16 }}>
          {room ? steps.map((s, i) => (i % every === 0 ? <Txt key={s.key} size={11} weight={500} color="textSecondary" numberOfLines={1} allowFontScaling={false} style={{ position: 'absolute', left: x(i) - 40, width: 80, textAlign: 'center' }}>{s.label}</Txt> : null)) : null}
        </View>
      </View>
    </View>
  );
}

// A whole and its parts: one bar in their colours, and each with its amount and share.
//   parts  [{ key, label, sub?, value, color }]
export function Mix({ parts, format }) {
  const t = useTheme();
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0);
  if (!(total > 0)) return <NoData />;
  return (
    <View style={{ gap: 20, paddingVertical: 22, paddingHorizontal: 18 }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 2, height: 10 }}>
        {parts.filter((p) => p.value > 0).map((p) => <View key={p.key} style={{ flex: p.value / total, minWidth: 4, borderRadius: 3, backgroundColor: t.c[p.color] }} />)}
      </View>
      <View style={{ gap: 16 }}>
        {parts.map((p) => (
          <View key={p.key} accessible accessibilityLabel={`${p.label}: ${format(p.value)}, ${Math.round((p.value / total) * 100)}%${p.sub ? `, ${p.sub}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: t.c[p.color] }} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={14} weight={p.sub ? 600 : 500} color={p.sub ? 'text' : 'textMid'} numberOfLines={1}>{p.label}</Txt>
              {p.sub ? <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>{p.sub}</Txt> : null}
            </View>
            <Txt size={14} weight={600} tabular>{format(p.value)}</Txt>
            <Txt size={13} weight={500} color="textSecondary" tabular style={{ width: 40, textAlign: 'right' }}>{Math.round((p.value / total) * 100)}%</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}
