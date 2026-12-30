// Phone-sized charts drawn with plain views: columns for a trend, bars behind a ranking, bars for
// the shares of a whole. One colour means size; the numbers are written in ink.
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../theme';
import { H, Small, Txt } from './Txt';

const LABEL = 18;
const VALUE = 20;

// Columns standing on a line. data: [{ label, value, hint? }]. It scrolls sideways when there are
// more columns than fit. The largest value and the latest one are written above their columns.
//   quiet  grey columns: a second chart on the same page
export function Bars({ data, format = (v) => String(v), height = 104, quiet }) {
  const t = useTheme();
  const scroller = useRef(null);
  const [room, setRoom] = useState(0);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? -1) ? i : best), 0);
  const last = data.reduce((best, d, i) => (d.value > 0 ? i : best), -1);
  const wide = data.length > 12;
  const slot = wide ? 30 : room / Math.max(1, data.length);
  const bar = Math.min(28, Math.max(8, slot - 8));
  const color = quiet ? t.c.textSecondary : t.c.bar;
  const tall = data.map((d) => (d.value > 0 ? Math.max(3, Math.round((d.value / max) * height)) : 0));

  // Two amounts are written out: the highest and the latest. One may be wider than its column, so it is
  // centred on its bar, kept inside the chart, and lifted over any taller bar it would cross. When the
  // two would touch, only the highest is written.
  const written = (i) => {
    const width = Math.ceil(format(data[i].value).length * 7.8) + 6;
    const left = Math.max(0, Math.min(slot * (i + 0.5) - width / 2, slot * data.length - width));
    const crossed = tall.filter((_, k) => slot * (k + 0.5) - bar / 2 < left + width && slot * (k + 0.5) + bar / 2 > left);
    return { i, left, width, bottom: Math.max(...crossed, tall[i]) };
  };
  const top = slot > 0 && data[peak]?.value > 0 ? written(peak) : null;
  const late = slot > 0 && last >= 0 && last !== peak ? written(last) : null;
  const touch = top && late && late.left < top.left + top.width && top.left < late.left + late.width && Math.abs(late.bottom - top.bottom) < VALUE;
  const amounts = [top, touch ? null : late].filter(Boolean);

  const body = (
    <View style={{ width: wide ? slot * data.length : '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: height + VALUE, borderBottomWidth: 1.5, borderBottomColor: t.c.line }}>
        {data.map((d, i) => {
          return (
            <View key={`${d.label}-${i}`} accessible accessibilityLabel={`${d.hint ?? d.label}: ${format(d.value)}`} style={{ width: slot || undefined, flex: slot ? undefined : 1, alignItems: 'center' }}>
              <View style={{ width: bar, height: tall[i], borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: color }} />
            </View>
          );
        })}
        {amounts.map((a) => (
          <View key={a.i} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ position: 'absolute', left: a.left, bottom: a.bottom, width: a.width, height: VALUE, alignItems: 'center' }}>
            <Txt size={13} weight={600} tabular numberOfLines={1} allowFontScaling={false}>
              {format(data[a.i].value)}
            </Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', paddingTop: 6, height: LABEL + 6 }}>
        {data.map((d, i) => (
          <View key={`${d.label}-${i}`} importantForAccessibility="no-hide-descendants" aria-hidden style={{ width: slot || undefined, flex: slot ? undefined : 1, alignItems: 'center' }}>
            <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false} style={{ lineHeight: LABEL }}>
              {d.label}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
  return (
    <View onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
      {wide ? (
        // Opens at the latest bar (this hour, today): the newest numbers are the ones looked for, and
        // a late-night service would otherwise sit out of sight at the far end.
        <ScrollView keyboardShouldPersistTaps="handled" ref={scroller} horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </View>
  );
}

// A ranked list with a bar behind each line. data: [{ label, sub?, value }]
export function RankBars({ data, format = (v) => String(v), numbered = true }) {
  const t = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: 6 }}>
      {data.map((d, i) => (
        <View key={`${d.label}-${i}`} style={{ minHeight: 52, justifyContent: 'center', borderRadius: t.radius.small, overflow: 'hidden', backgroundColor: t.c.fill }}>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(2, (d.value / max) * 100)}%`, backgroundColor: t.c.primaryTint }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 12 }}>
            {numbered ? (
              <Txt weight={700} tabular style={{ minWidth: 18 }}>
                {i + 1}
              </Txt>
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight={600} numberOfLines={2}>
                {d.label}
              </Txt>
              {d.sub ? <Small numberOfLines={2}>{d.sub}</Small> : null}
            </View>
            <H tabular>{format(d.value)}</H>
          </View>
        </View>
      ))}
    </View>
  );
}

// One share out of a whole, as a labelled bar: payment methods, order types.
export function ShareBars({ data, format = (v) => String(v) }) {
  const t = useTheme();
  const total = data.reduce((sum, d) => sum + d.value, 0) || 1;
  return (
    <View style={{ gap: 16, paddingVertical: 6 }}>
      {data.map((d) => {
        const pct = Math.round((d.value / total) * 100);
        return (
          <View key={d.label} style={{ gap: 7 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                <Txt weight={600}>{d.label}</Txt>
                {d.sub ? <Small>{d.sub}</Small> : null}
              </View>
              <Txt weight={600} tabular>
                {format(d.value)}
              </Txt>
              <Small tabular style={{ minWidth: 38, textAlign: 'right' }}>
                {pct}%
              </Small>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: t.c.fill, overflow: 'hidden' }}>
              <View style={{ width: `${(d.value / total) * 100}%`, height: 8, borderRadius: 4, backgroundColor: t.c.bar }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
