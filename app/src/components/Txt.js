import { Text } from 'react-native';
import { useTheme, fonts } from '../theme';

// Orange words are drawn in the dark orange that can be read on white.
const INK = { primary: 'orangeInk', success: 'successText', warning: 'warningText', error: 'errorText' };
export const inkOf = (color) => INK[color] ?? color;

// All text in the app. Size is one of the six of the design (anything else becomes the nearest) and
// follows the user's font-size setting; colour is a token name.
// `tabular` keeps digits the same width: use it for quantities, prices, timers and table numbers.
export function Txt({ size = 15, weight = 400, color = 'text', italic, tabular, center, style, ...rest }) {
  const t = useTheme();
  const w = weight === 400 && size <= 13 ? 500 : weight; // small print is drawn a little heavier
  return (
    <Text
      {...rest}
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
export const Big = (p) => <Txt size={30} weight={700} accessibilityRole="header" {...p} />; // a page's title
export const Title = (p) => <Txt size={22} weight={700} {...p} />; // a title inside a page or a sheet
export const H = (p) => <Txt size={17} weight={600} {...p} />; // the name of a row
export const Small = (p) => <Txt size={13} weight={500} color="textSecondary" {...p} />; // what explains it
export const Label = (p) => <Txt size={13} weight={600} color="textSecondary" {...p} />; // above a group or a field
