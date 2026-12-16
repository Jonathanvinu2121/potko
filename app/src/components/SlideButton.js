import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

const KNOB = 48;
const INSET = 4;
const native = Platform.OS !== 'web';

// "Accept order" as the kitchen boards draw it: an orange bar with a white knob at its start. The knob
// has to be slid to the far end, so a sleeve brushing the screen or a wet thumb cannot accept a ticket
// by accident. A tap only nudges the knob, to show which way it goes. A screen reader gets a plain
// button: its double tap does the same as the slide, and so do Enter and Space on the web.
//   label   the words on the bar (Accept order)
//   glyph   the mark before the words
//   onDone  what the slide does; while `busy` the knob waits at the end with a spinner, and it goes
//           back to the start once the action is over (the ticket has usually moved on by then)
export function SlideButton({ label, glyph = 'check', hint = 'Slide right to accept', onDone, busy, disabled, style }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const room = Math.max(0, width - KNOB - INSET * 2); // how far the knob travels
  const live = useRef({});
  live.current = { room, onDone, off: !!disabled || !!busy };

  const home = () => Animated.timing(x, { toValue: 0, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  const finish = () => {
    const { room: end, onDone: done } = live.current;
    Animated.timing(x, { toValue: end, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    Promise.resolve(done?.()).finally(home);
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.off,
      onMoveShouldSetPanResponder: (_, g) => !live.current.off && Math.abs(g.dx) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(0, g.dx), live.current.room)),
      onPanResponderRelease: (_, g) => {
        const end = live.current.room;
        if (end > 0 && g.dx >= end * 0.7) return finishRef.current();
        if (Math.abs(g.dx) < 4) {
          // A tap: the knob makes a small move towards the end and comes back.
          return Animated.sequence([
            Animated.timing(x, { toValue: Math.min(36, end), duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
            Animated.timing(x, { toValue: 0, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }),
          ]).start();
        }
        return home();
      },
      onPanResponderTerminate: () => home(),
    })
  ).current;

  // Offline or blocked by another action: the knob stays at the start.
  useEffect(() => {
    if (disabled && !busy) x.setValue(0);
  }, [disabled, busy, x]);

  const fade = room ? x.interpolate({ inputRange: [0, room * 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) : 1;
  const off = disabled && !busy;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'activate' && !live.current.off ? finishRef.current() : null)}
      onKeyDown={
        native
          ? undefined
          : (e) => {
              // On the web a keyboard user cannot slide: Enter or Space (never pressed by accident) does it.
              if ((e.key === 'Enter' || e.key === ' ') && !live.current.off) {
                e.preventDefault();
                finishRef.current();
              }
            }
      }
      aria-disabled={!!disabled}
      aria-busy={!!busy}
      style={[{ height: 56, borderRadius: 18, justifyContent: 'center', backgroundColor: off ? t.c.fill : t.c.primary, overflow: 'hidden' }, t.outline, style]}
      {...pan.panHandlers}
    >
      <Animated.View style={{ position: 'absolute', left: KNOB / 2, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: fade }}>
        <Glyph name={glyph} size={18} color={off ? 'hint' : 'onPrimary'} />
        <Txt size={16} weight={600} color={off ? 'hint' : 'onPrimary'} numberOfLines={1}>
          {label}
        </Txt>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: INSET,
          top: INSET,
          width: KNOB,
          height: KNOB,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: t.c.knob,
          boxShadow: off ? undefined : '0px 2px 6px rgba(24, 24, 27, 0.18)',
          cursor: off ? undefined : 'grab',
          transform: [{ translateX: x }],
        }}
      >
        {busy ? <ActivityIndicator size="small" color={t.c.primary} /> : <Glyph name="chevrons-right" size={20} color={off ? 'hint' : 'primary'} />}
      </Animated.View>
    </View>
  );
}
