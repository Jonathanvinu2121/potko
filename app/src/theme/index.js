import { createContext, useContext, useMemo } from 'react';
import { useSettings } from '../store/settings';
import { palettes, fontScales, TYPE, typeScale, densities, radius, space, fonts, breakpoints } from './tokens';

export { fonts, breakpoints };

// A token colour made see-through: tint(t.c.ink, 0.22) gives 'rgba(24, 24, 27, 0.22)'. Hex tokens only.
export const tint = (hex, a) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

// The nearest of the design's text sizes; a tie goes to the larger one (19 is drawn as 20).
export const snap = (px) => TYPE.reduce((best, row) => (Math.abs(row[0] - px) <= Math.abs(best[0] - px) ? row : best));

// Builds the theme for one combination of font size, colour theme and density. The colours
// themselves are the brand's and are not a choice.
export function makeTheme({ fontSize, theme, density }) {
  const scale = fontScales[fontSize] ?? 1;
  const name = palettes[theme] ? theme : 'light';
  const c = palettes[name];
  const strong = name === 'contrast';
  return {
    name,
    c,
    d: densities[density] ?? densities.medium,
    radius,
    space,
    // Groups, fields and chips have no outline, except in the high contrast theme.
    borderWidth: strong ? 1.5 : 0,
    outline: strong ? { borderWidth: 1.5, borderColor: c.ink } : null,
    // The chosen card of a list there, written after the outline (elsewhere its edge is orange).
    picked: strong ? { borderWidth: 3, borderColor: c.ink } : null,
    hair: strong ? 1.5 : 1, // dividers between rows
    size: (px) => Math.round(px * scale),
    // Size, line height and letter spacing of one of the design's text sizes.
    text: (px) => {
      const [size, line, track] = snap(px);
      const fontSizePx = Math.round(size * scale * 2) / 2;
      return { fontSize: fontSizePx, lineHeight: Math.round(line * scale), letterSpacing: Math.round(fontSizePx * track * 100) / 100 };
    },
    type: Object.fromEntries(Object.entries(typeScale).map(([k, px]) => [k, Math.round(px * scale)])),
    shadow: null,
    // White blocks on the page: a fine grey edge and a soft shadow under it (the edge alone in the
    // dark; the black outline of the contrast theme instead).
    lift: strong ? { borderWidth: 1.5, borderColor: c.ink } : name === 'dark' ? { borderWidth: 1, borderColor: c.cardLine } : { borderWidth: 1, borderColor: c.cardLine, boxShadow: `0px 4px 12px ${c.lift}` },
    // The same edge without the shadow: fields, and blocks inside a card or a sheet.
    edge: strong ? { borderWidth: 1.5, borderColor: c.ink } : { borderWidth: 1, borderColor: c.cardLine },
    // Things that float over the page: the main button, a toast, a table being dragged.
    float: strong ? { borderWidth: 1.5, borderColor: c.ink } : { boxShadow: `0px 10px 30px ${c.shadow}, 0px 2px 6px ${c.shadowNear}` },
  };
}

// The current theme. Re-renders the caller the moment the user changes an Appearance option.
export function useTheme() {
  const fontSize = useSettings((s) => s.fontSize);
  const theme = useSettings((s) => s.theme);
  const density = useSettings((s) => s.density);
  return useMemo(() => makeTheme({ fontSize, theme, density }), [fontSize, theme, density]);
}

// What the things inside stand on: 'page' (warm grey) or 'card' (a white group or a sheet).
// Chips, fields and steppers are white on the page and grey on white.
export const Surface = createContext('page');
export function useSurface() {
  return useContext(Surface);
}
