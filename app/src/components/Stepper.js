import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// Quantity control: [−] 2 [+]. Orange signs on a dish (large, compact), dark ones for guests and in a
// sheet's footer (tall, none).
//   large    the wide one in a sheet: white buttons on a grey groove, the count with its name under it
//   tall     white, beside the main button of a sheet (54), with dark signs
//   compact  the small one on a dish of the order (38)
//   (none)   44 high on a grey groove, on a card (how many guests)
//   name     what is counted ("guests"): read out, and written under the count when large
//   of       the most there are: the count reads "1 of 2" (compact: 42 high, as in a cancel)
export function Stepper({ value, onChange, min = 1, max = 99, large, tall, name, compact, of }) {
  const t = useTheme();
  const k = large ? { h: 58, w: 60, icon: 18, size: 20 } : tall ? { h: 52, w: 36, icon: 16, size: 16 } : compact ? (of ? { h: 40, w: 40, icon: 14, size: 14 } : { h: 36, w: 30, icon: 14, size: 14 }) : { h: 44, w: 44, icon: 16, size: 16 };
  const dark = tall || (!large && !compact);

  const button = (glyph, next, label) => {
    const disabled = next < min || next > max;
    return (
      <Press
        onPress={() => onChange(next)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        aria-disabled={disabled}
        hitSlop={compact ? 7 : 0}
        style={({ pressed }) => [
          { width: k.w, height: k.h, alignItems: 'center', justifyContent: 'center' },
          large ? [{ borderRadius: 18, backgroundColor: pressed ? t.c.fill2 : t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.06)' } : null, t.outline] : { backgroundColor: pressed ? t.c.fill2 : 'transparent' },
        ]}
      >
        <Glyph name={glyph} size={k.icon} color={disabled ? 'off' : dark ? 'text' : 'primary'} stroke={glyph === 'minus' ? 2.6 : 2.8} />
      </Press>
    );
  };

  const count = (
    <View style={{ minWidth: compact ? 22 : tall ? 24 : large ? 28 : 16, alignItems: 'center' }} accessible accessibilityLabel={`${name ? `${name}: ` : 'Quantity '}${value}${of ? ` of ${of}` : ''}`}>
      <Txt size={k.size} weight={600} tabular center>
        {value}
        {of ? (
          <Txt size={k.size} weight={500} color="textSecondary">
            {` of ${of}`}
          </Txt>
        ) : null}
      </Txt>
      {large && name ? (
        <Txt size={12} weight={500} color="textSecondary" center>
          {name}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
        large
          ? { alignSelf: 'stretch', justifyContent: 'space-between', height: 72, padding: 6, borderRadius: 22, borderWidth: 1, borderColor: t.c.fill2, backgroundColor: t.c.fill }
          : compact
            ? { alignSelf: 'flex-start', height: of ? 42 : 38, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }
            : tall
              ? { alignSelf: 'stretch', height: 54, paddingHorizontal: 2, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }
              : { alignSelf: 'flex-start', height: k.h, borderRadius: 14, backgroundColor: t.c.fill },
        t.outline,
      ]}
    >
      {button('minus', value - 1, name ? `Fewer ${name}` : 'One less')}
      {count}
      {button('plus', value + 1, name ? `More ${name}` : 'One more')}
    </View>
  );
}
