import { useEffect, useLayoutEffect, useRef } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { useTheme, fonts } from '../theme';

// Orange words are drawn in the dark orange that can be read on white.
const INK = { primary: 'orangeInk', success: 'successText', warning: 'warningText', error: 'errorText' };
export const inkOf = (color) => INK[color] ?? color;

// A browser cannot make a line smaller until it fits its box, as a phone does (adjustsFontSizeToFit):
// here it is measured, again whenever its words or its box change.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
function FitText({ minimumFontScale = 0.5, style, ...rest }) {
  const box = useRef(null);
  const size = StyleSheet.flatten(style).fontSize;
  useBeforePaint(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => {
      el.style.fontSize = `${size}px`;
      const [room, need] = [el.clientWidth, el.scrollWidth];
      if (room > 0 && need > room) el.style.fontSize = `${Math.max(minimumFontScale, (room / need) * 0.98) * size}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [size, minimumFontScale, rest.children]);
  return <Text ref={box} {...rest} style={style} />;
}

// All text in the app. Size is one of the design's (anything else becomes the nearest) and follows
// the user's font-size setting; colour is a token name.
// `tabular` keeps digits the same width: use it for quantities, prices, timers and table numbers.
export function Txt({ size = 15, weight = 400, color = 'text', italic, tabular, center, adjustsFontSizeToFit, style, ...rest }) {
  const t = useTheme();
  const w = weight === 400 && size <= 13 ? 500 : weight; // small print is drawn a little heavier
  const Line = adjustsFontSizeToFit && Platform.OS === 'web' ? FitText : Text;
  return (
    <Line
      {...rest}
      {...(adjustsFontSizeToFit && Platform.OS !== 'web' ? { adjustsFontSizeToFit } : null)}
      style={[
        { fontFamily: italic ? fonts.italic : fonts[w], color: t.c[inkOf(color)], ...t.text(size) },
        tabular && { fontVariant: ['tabular-nums'] },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}

// The names the design uses for its texts.
export const Big = (p) => <Txt size={24} weight={600} accessibilityRole="header" {...p} />; // a page's title
export const Title = (p) => <Txt size={22} weight={600} {...p} />; // a title inside a page or a sheet
export const H = (p) => <Txt size={16} weight={600} {...p} />; // the name of a row
export const Small = (p) => <Txt size={13} weight={500} color="textSecondary" {...p} />; // what explains it
export const Label = (p) => <Txt size={13} weight={600} color="textSecondary" {...p} />; // above a group or a field
