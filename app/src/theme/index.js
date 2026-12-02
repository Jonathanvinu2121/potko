import { createContext, useContext, useMemo } from 'react';
import { useSettings } from '../store/settings';
import { palettes, fontScales, TYPE, typeScale, densities, radius, space, fonts, breakpoints } from './tokens';

export { fonts, breakpoints };

// The nearest of the six text sizes; a tie goes to the larger one (14 is drawn as 15).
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
    hair: strong ? 1.5 : 1, // dividers between rows
    size: (px) => Math.round(px * scale),
    // Size, line height and letter spacing of one of the six text sizes.
    text: (px) => {
      const [size, line, track] = snap(px);
      const fontSizePx = Math.round(size * scale);
      return { fontSize: fontSizePx, lineHeight: Math.round(line * scale), letterSpacing: Math.round(fontSizePx * track * 100) / 100 };
    },
    type: Object.fromEntries(Object.entries(typeScale).map(([k, px]) => [k, Math.round(px * scale)])),
    shadow: null,
    // White blocks stand a hair above the page.
    lift: strong || name === 'dark' ? null : { boxShadow: `0px 1px 2px ${c.liftNear}, 0px 4px 14px ${c.lift}` },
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
