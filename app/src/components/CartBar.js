// The orange Review order bar under the waiter's menu (boards 1, 2d and 1b "Menu, added feedback in
// cart bar"). At rest, one line: a white box with the number of items, "items · ₹615", and
// "Review order →"; a tap anywhere opens Review order. No table name, and the count is not said twice.
// When a dish is added the feedback happens inside the bar and nowhere else (no toast): the rest
// row slides up and out through the top while "✓ Garlic Naan × 1 added" slides in from the bottom;
// about 1.5 s later it slides out the top and the rest row comes back in from the bottom. The bar
// never changes size. With reduced motion the bar only updates its count and total.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import { useTheme, tint } from '../theme';
import { useReducedMotion } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

const HEIGHT = 60;
const SLIDE = 400; // each slide, ease-out cubic-bezier(.2,.8,.2,1)
const HOLD = 1500; // how long the "added" line stays
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const native = Platform.OS !== 'web';

//   count     items in the order          total   what they come to (null: prices are hidden)
//   added     { key, name, qty }: a dish just added; a new key plays the slide
//   onPress   opens Review order
export function CartBar({ count, total, added, onPress }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  // 0: the rest row is in place; 1: the "added" line is.
  const at = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(null); // the "added" line being shown
  const timer = useRef(null);

  useEffect(() => {
    if (!added || reduced) return undefined;
    setShown(added);
    clearTimeout(timer.current);
    // From the rest row to the "added" line. A dish added while the bar is still sliding: from
    // where it is; once the rest row is on its way back in, start again from the rest row.
    at.stopAnimation((now) => {
      if (now > 1) at.setValue(0);
      Animated.timing(at, { toValue: 1, duration: SLIDE, easing: ease, useNativeDriver: native }).start();
    });
    // … and back after a while. The rest row comes in from the bottom, the line leaves at the top.
    timer.current = setTimeout(() => {
      Animated.timing(at, { toValue: 2, duration: SLIDE, easing: ease, useNativeDriver: native }).start(({ finished }) => {
        if (finished) {
          at.setValue(0);
          setShown(null);
        }
      });
    }, SLIDE + HOLD);
    return undefined;
  }, [added?.key, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);

  // at 0 → 1: rest goes up and out, the line comes up from below.
  // at 1 → 2: the line goes up and out, rest comes up from below.
  const restY = at.interpolate({ inputRange: [0, 1, 1.0001, 2], outputRange: [0, -HEIGHT, HEIGHT, 0] });
  const restFade = at.interpolate({ inputRange: [0, 1, 1.0001, 2], outputRange: [1, 0, 0, 1] });
  const lineY = at.interpolate({ inputRange: [0, 1, 2], outputRange: [HEIGHT, 0, -HEIGHT] });
  const lineFade = at.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] });
  const soft = tint(t.c.onPrimary, 0.88); // "items" and the dot, a little softer than the total

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Review order, ${count} ${count === 1 ? 'item' : 'items'}${total != null ? `, ${total}` : ''}`}
      style={({ pressed }) => [
        { height: HEIGHT, borderRadius: 18, overflow: 'hidden', backgroundColor: pressed ? t.c.primaryPressed : t.c.primary },
        t.name === 'light' ? { boxShadow: '0px 10px 24px rgba(196, 65, 12, 0.28)' } : null,
        t.outline,
      ]}
    >
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, paddingLeft: 10, paddingRight: 18, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: restFade, transform: [{ translateY: restY }] }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.c.knob, alignItems: 'center', justifyContent: 'center' }}>
          <Txt size={17} weight={600} color="primary" tabular allowFontScaling={false}>
            {count}
          </Txt>
        </View>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Txt size={15} weight={500} style={{ color: soft }}>
            {count === 1 ? 'item' : 'items'}
          </Txt>
          {total != null ? (
            <>
              <Txt size={15} style={{ color: soft }}>
                ·
              </Txt>
              <Txt size={17} weight={600} color="onPrimary" tabular numberOfLines={1} style={{ flexShrink: 1 }}>
                {total}
              </Txt>
            </>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt size={16} weight={600} color="onPrimary">
            Review order
          </Txt>
          <Glyph name="arrow-right" size={18} color="onPrimary" stroke={2.2} />
        </View>
      </Animated.View>
      {shown ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          aria-live="polite"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: lineFade, transform: [{ translateY: lineY }] }}
        >
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.c.knob, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name="check" size={16} color="primary" stroke={2.8} />
          </View>
          <Txt size={16} weight={600} color="onPrimary" numberOfLines={1} style={{ flexShrink: 1 }}>
            {shown.name} <Txt size={16} weight={600} color="onPrimary" tabular>{`× ${shown.qty}`}</Txt> added
          </Txt>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

// One soft orange ring on the dish card that was just added to the order (board 1b). Put it last
// inside the card; a new `play` key plays it once. Nothing with reduced motion.
export function AddedRing({ play, radius = 20 }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!play || reduced) return;
    fade.setValue(0.55);
    Animated.timing(fade, { toValue: 0, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [play, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius, borderWidth: 4, borderColor: t.c.primary, opacity: fade }} />;
}
