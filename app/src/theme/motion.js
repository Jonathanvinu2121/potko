import { createElement, forwardRef, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable } from 'react-native';

// The motion the design boards carry in their own <style> and <script>, built once so every page
// (waiter, chef, manager, admin, tablet) moves the same way. Board names in brackets.
//   press     a tap shrinks a button to 97% (a wide card or row to 98%), colours fade over 0.15 s
//             (the admin "polish pass": a,button:active{transform:scale(.97)})
//   focus     a 2 px orange ring, 2 px out, for keyboard focus on the web
//   pulse     a live dot / LED / waiting light fades to 35% and back (pz, pulse)
//   nudge     a "more this way" chevron fades 25% ↔ 100% (chv)
//   ring      a new-order bell wobbles −12°, 12°, −8°, 0 every 1.6 s (ring)
//   turn      a chevron turns over 0.2 s when its part opens (transform 0.2s)
//   enter     a new row slides in 10 px from the left (qin, 0.2 s); a toast rises 8 px (tin, 0.22 s)
// Everything stops when the phone or browser asks for less motion, as each board's
// @media (prefers-reduced-motion: reduce) does.

const native = Platform.OS !== 'web';

let reduced = false;
const listeners = new Set();
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((on) => {
    reduced = !!on;
    listeners.forEach((f) => f(reduced));
  })
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on) => {
  reduced = !!on;
  listeners.forEach((f) => f(reduced));
});

// True when the person has asked their phone or browser for less motion.
export function useReducedMotion() {
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    listeners.add(setOn);
    setOn(reduced);
    return () => listeners.delete(setOn);
  }, []);
  return on;
}

// The same, asked at the moment something is about to move.
export const isStill = () => reduced;

// Moves an Animated value to where it belongs: over `duration`, or at once when less motion is asked for.
export const glide = (value, toValue, { duration = 200, easing } = {}) => Animated.timing(value, { toValue, duration: reduced ? 0 : duration, easing, useNativeDriver: native });

// A Pressable that shrinks a little while pressed. `scale` 0.97 for buttons and chips, 0.98 for wide
// cards and rows. Style may be a function of { pressed, hovered } as with Pressable.
export const Press = forwardRef(function Press({ scale = 0.97, style, disabled, ...rest }, ref) {
  const still = useReducedMotion();
  return (
    <Pressable
      ref={ref}
      disabled={disabled}
      dataSet={{ press: '' }}
      style={(state) => {
        const own = typeof style === 'function' ? style(state) : style;
        return [own, state.pressed && !disabled && !still ? { transform: [{ scale }] } : null];
      }}
      {...rest}
    />
  );
});

// A looping value 0 → 1 → 0 for as long as the part is on screen (and motion is allowed).
function useLoop(duration, { steps = false } = {}) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      v.setValue(0);
      return undefined;
    }
    const half = (toValue) =>
      Animated.timing(v, { toValue, duration: steps ? 0 : duration / 2, delay: steps ? duration / 2 : 0, easing: Easing.inOut(Easing.ease), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([half(1), half(0)]));
    loop.start();
    return () => loop.stop();
  }, [still, v, duration, steps]);
  return v;
}

// A live dot, an LED or a waiting light that breathes (pz: 1 → 0.35 → 1). `low` is the dimmest
// opacity; `blink` switches hard instead of fading (a typing caret).
export function Pulse({ duration = 1600, low = 0.35, blink = false, style, children }) {
  const v = useLoop(duration, { steps: blink });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [1, low] });
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

// The new-order bell: a short wobble, then still, every 1.6 s (ring).
export function Ring({ style, children }) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      v.setValue(0);
      return undefined;
    }
    // 0–40% of the cycle wobbles, the rest rests.
    const to = (toValue, ms) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([to(-12, 160), to(12, 160), to(-8, 160), to(0, 160), Animated.delay(960)]));
    loop.start();
    return () => loop.stop();
  }, [still, v]);
  const rotate = v.interpolate({ inputRange: [-12, 12], outputRange: ['-12deg', '12deg'] });
  return <Animated.View style={[style, { transform: [{ rotate }] }]}>{children}</Animated.View>;
}

// A chevron (or any mark) that turns to `deg` when `on`, over 0.2 s.
export function Turn({ on, deg = 180, duration = 200, style, children }) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (still) v.setValue(on ? 1 : 0);
    else Animated.timing(v, { toValue: on ? 1 : 0, duration, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [on, still, v, duration]);
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${deg}deg`] });
  return <Animated.View style={[style, { transform: [{ rotate }] }]}>{children}</Animated.View>;
}

// Plays once when the part first appears: `from="left"` slides 10 px in (a new row in a list, qin),
// `from="right"` the same from the other side (a panel beside a list), `from="below"` rises 8 px (a toast, tin). `delay` staggers a few rows.
export function Enter({ from = 'left', duration, delay = 0, style, children, ...rest }) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.timing(v, { toValue: 1, duration: duration ?? (from === 'left' || from === 'right' ? 200 : 220), delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    // Only the first appearance moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shift = v.interpolate({ inputRange: [0, 1], outputRange: [{ below: 8, above: -8, right: 10 }[from] ?? -10, 0] });
  const transform = from === 'left' || from === 'right' ? [{ translateX: shift }] : [{ translateY: shift }];
  return (
    <Animated.View style={[style, { opacity: v, transform }]} {...rest}>
      {children}
    </Animated.View>
  );
}

// The web's share of the polish pass: colour fades on everything tappable, the press shrink eased,
// a focus ring for the keyboard, and no motion at all when the browser asks for less. Native apps
// get the same through Press and the parts above.
//   over, edge  the fill of a row, and the edge of a card, that the mouse is on. For the ones that are not
//               a button as a whole (they hold a switch or a handle): dataSet={{ row: '' }}, {{ lift: '' }}
export function WebPolish({ primary, over, edge }) {
  if (native) return null;
  const css = `
[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[role="menuitem"],a{transition:background-color .15s ease,border-color .15s ease,color .15s ease,box-shadow .15s ease;-webkit-tap-highlight-color:transparent}
[data-press]{transition:background-color .15s ease,border-color .15s ease,color .15s ease,box-shadow .15s ease,transform .12s ease-out}
:focus-visible{outline:2px solid ${primary}!important;outline-offset:2px}
input:focus-visible,textarea:focus-visible,[tabindex="-1"]:focus-visible{outline:none!important}
@media (hover:hover){[data-row]:hover{background-color:${over}!important}[data-lift]:hover{border-color:${edge}!important}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;
  return createElement('style', { id: 'potko-polish', dangerouslySetInnerHTML: { __html: css } });
}
