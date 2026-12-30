import { useRef, useState } from 'react';
import { PanResponder, Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

const web = Platform.OS === 'web';

// A number picked along a line (board TabPaymentDiscountL, "Custom"): drag the knob, tap the line, or take
// one step with − and +. On a keyboard the arrow keys move it.
//   say    how a value reads: (10) => '10%'
//   marks  the values written under the line, from its start to its end
export function Slider({ value, onChange, min, max, step = 1, say = String, marks = [min, max], label }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const at = Math.max(min, Math.min(max, value || min));
  const part = max > min ? (at - min) / (max - min) : 0;
  const live = useRef({});
  live.current = { width, min, max, step, value, onChange };
  const near = (v) => {
    const { min: lo, max: hi, step: by } = live.current;
    return Math.max(lo, Math.min(hi, Math.round(v / by) * by));
  };
  const put = (v) => {
    const next = near(v);
    if (next !== live.current.value) live.current.onChange(next);
  };
  const from = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        from.current = e.nativeEvent.locationX;
        const { width: w, min: lo, max: hi } = live.current;
        if (w) put(lo + (from.current / w) * (hi - lo));
      },
      onPanResponderMove: (_, g) => {
        const { width: w, min: lo, max: hi } = live.current;
        if (w) put(lo + ((from.current + g.dx) / w) * (hi - lo));
      },
    })
  ).current;
  const nudge = (by) => put((value || 0) + by);
  const button = (glyph, by, said) => (
    <Press onPress={() => nudge(by)} disabled={by < 0 ? at <= min : at >= max} hitSlop={4} accessibilityRole="button" accessibilityLabel={said} style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card, opacity: (by < 0 ? at <= min : at >= max) ? 0.4 : 1 }, t.edge, t.outline]}>
      <Glyph name={glyph} size={15} color="text" stroke={2.2} />
    </Press>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {button('minus', -step, `Less: ${say(near((value || 0) - step))}`)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View
          {...pan.panHandlers}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: at, text: say(at) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? step : -step)}
          {...(web
            ? {
                tabIndex: 0,
                onKeyDown: (e) => {
                  const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.nativeEvent.key];
                  if (!by) return;
                  e.preventDefault();
                  nudge(by);
                },
              }
            : null)}
          style={[{ height: 36, justifyContent: 'center' }, web ? { touchAction: 'none', cursor: 'pointer' } : null]}
        >
          <View pointerEvents="none" style={[{ height: 6, borderRadius: 3, backgroundColor: t.c.track, overflow: 'hidden' }, t.outline]}>
            <View style={{ width: `${part * 100}%`, height: 6, backgroundColor: t.c.primary }} />
          </View>
          <View pointerEvents="none" style={[{ position: 'absolute', left: `${part * 100}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: t.c.primary, backgroundColor: t.c.knob }, t.name === 'light' ? { boxShadow: `0px 2px 6px ${t.c.shadow}` } : null]} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {marks.map((m) => (
            <Txt key={m} size={11} weight={500} color="textSecondary" tabular>
              {say(m)}
            </Txt>
          ))}
        </View>
      </View>
      {button('plus', step, `More: ${say(near((value || 0) + step))}`)}
    </View>
  );
}
