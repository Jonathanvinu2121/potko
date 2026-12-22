import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

const KNOB = 48;
const INSET = 4;
const native = Platform.OS !== 'web';

// The kitchen's Accept bar, as the boards draw it (KitchenOrders, KitchenQuickAccept, KitchenOrderDetail):
// one bar that does two things.
//   Tap      accepts the ticket; "Start preparing" is then a plain button of its own.
//   Slide    the knob to the far end: accepted and cooking in one go. While the knob moves, a green
//            fill follows it and the words already say "Start preparing", so the chef sees where
//            the slide leads before letting go.
// A screen reader gets a button (double tap = accept) with "Accept and start preparing" as an extra
// action; on the web Enter or Space accepts.
//   onTap     what a tap does (accept)
//   onSlide   what a full slide does (start preparing)
//   busy      'tap' or 'slide' while that action runs: the knob shows a spinner
export function SlideButton({ onTap, onSlide, busy, disabled, style }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const room = Math.max(0, width - KNOB - INSET * 2); // how far the knob travels
  const live = useRef({});
  live.current = { room, onTap, onSlide, off: !!disabled || !!busy };

  const home = () => Animated.timing(x, { toValue: 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  const slid = () => {
    const { room: end, onSlide: done } = live.current;
    Animated.timing(x, { toValue: end, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    Promise.resolve(done?.()).finally(home);
  };
  const tapped = () => live.current.onTap?.();
  const acts = useRef({});
  acts.current = { slid, tapped };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.off,
      onMoveShouldSetPanResponder: (_, g) => !live.current.off && Math.abs(g.dx) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => setDragging(true),
      onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(0, g.dx), live.current.room)),
      onPanResponderRelease: (_, g) => {
        setDragging(false);
        const end = live.current.room;
        if (end > 0 && g.dx >= end * 0.85) return acts.current.slid();
        home();
        if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 10) acts.current.tapped();
        return null;
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        home();
      },
    })
  ).current;

  // Offline or blocked by another action: the knob stays at the start.
  useEffect(() => {
    if (disabled && !busy) x.setValue(0);
  }, [disabled, busy, x]);

  const off = disabled && !busy;
  const moving = dragging || busy === 'slide';
  const label = moving ? 'Start preparing' : 'Accept order';
  const look = off ? { track: t.c.fill, words: 'hint', knob: t.c.knob, chevron: 'hint' } : { track: t.c.primary, words: 'onPrimary', knob: t.c.knob, chevron: 'primary' };
  // The green fill runs from the bar's start to just past the knob (a full-width layer slid along, so
  // the move stays on the native driver).
  const fillShift = Animated.add(x, KNOB + INSET - width);
  const fillShow = x.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel="Accept order"
      accessibilityHint="Tap to accept. Slide right to accept and start preparing"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      accessibilityActions={[{ name: 'activate' }, { name: 'slide', label: 'Accept and start preparing' }]}
      onAccessibilityAction={(e) => {
        if (live.current.off) return;
        if (e.nativeEvent.actionName === 'activate') acts.current.tapped();
        if (e.nativeEvent.actionName === 'slide') acts.current.slid();
      }}
      onKeyDown={
        native
          ? undefined
          : (e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !live.current.off) {
                e.preventDefault();
                acts.current.tapped();
              }
            }
      }
      aria-disabled={!!disabled}
      aria-busy={!!busy}
      style={[{ height: 56, borderRadius: 18, justifyContent: 'center', backgroundColor: look.track, overflow: 'hidden', userSelect: 'none', touchAction: 'none' }, t.outline, style]}
      {...pan.panHandlers}
    >
      {width ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, backgroundColor: t.c.made, opacity: fillShow, transform: [{ translateX: fillShift }] }}
        />
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: KNOB, right: 28, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Glyph name={moving ? 'pot' : 'check'} size={18} color={look.words} />
        <Txt size={16} weight={600} color={look.words} numberOfLines={1}>
          {label}
        </Txt>
      </View>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: INSET,
          top: INSET,
          width: KNOB,
          height: KNOB,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: look.knob,
          boxShadow: off ? undefined : '0px 2px 6px rgba(24, 24, 27, 0.18)',
          cursor: off ? undefined : 'grab',
          transform: [{ translateX: x }],
        }}
      >
        {busy ? <ActivityIndicator size="small" color={t.c.primary} /> : <Glyph name="chevrons-right" size={20} color={look.chevron} />}
      </Animated.View>
    </View>
  );
}
