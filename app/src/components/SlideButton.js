import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { glide } from '../theme/motion';

const KNOB = 48;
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
// The waiter's tablet has the same bar for the end of a visit ("Close table"), round and with words of
// its own: title at rest, sliding while the knob moves, each with a drawing (glyph, slidingGlyph; null
// for none), knob the drawing on the knob, said, hint and slideSaid for a screen reader.
export function SlideButton({
  onTap, onSlide, busy, disabled, style, round,
  title = 'Accept order', sliding = 'Start preparing', glyph = 'check', slidingGlyph = glyph === null ? null : 'pot', knob = 'chevrons-right',
  said = 'Accept order', hint = 'Tap to accept. Slide right to accept and start preparing', slideSaid = glyph === null ? `${title} at once` : 'Accept and start preparing',
}) {
  const t = useTheme();
  const INSET = round ? 6 : 4;
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const room = Math.max(0, width - KNOB - INSET * 2); // how far the knob travels
  const live = useRef({});
  live.current = { room, onTap, onSlide, off: !!disabled || !!busy };

  const home = () => glide(x, 0, { easing: Easing.out(Easing.cubic) }).start();
  const slid = () => {
    const { room: end, onSlide: done } = live.current;
    glide(x, end, { duration: 120, easing: Easing.out(Easing.cubic) }).start();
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
  const label = moving ? sliding : title;
  const drawing = moving ? slidingGlyph : glyph;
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
      accessibilityLabel={said}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      accessibilityActions={[{ name: 'activate' }, { name: 'slide', label: slideSaid }]}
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
      style={[{ height: round ? 60 : 56, borderRadius: round ? 30 : 18, justifyContent: 'center', backgroundColor: look.track, overflow: 'hidden', userSelect: 'none', touchAction: 'none' }, t.outline, style]}
      {...pan.panHandlers}
    >
      {width ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, backgroundColor: t.c.made, opacity: fillShow, transform: [{ translateX: fillShift }] }}
        />
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: round ? KNOB + 12 : KNOB, right: round ? 16 : 28, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {drawing ? <Glyph name={drawing} size={18} color={look.words} /> : null}
        <Txt size={16} weight={600} color={look.words} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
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
          borderRadius: round ? KNOB / 2 : 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: look.knob,
          boxShadow: off ? undefined : '0px 2px 6px rgba(24, 24, 27, 0.18)',
          cursor: off ? undefined : 'grab',
          transform: [{ translateX: x }],
        }}
      >
        {busy ? <ActivityIndicator size="small" color={t.c.primary} /> : <Glyph name={knob} size={20} color={look.chevron} />}
      </Animated.View>
    </View>
  );
}
