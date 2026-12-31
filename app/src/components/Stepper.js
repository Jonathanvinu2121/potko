import { View } from 'react-native';
import { useTheme } from '../theme';
import { useTablet } from '../lib/tablet';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// Quantity control: [−] 2 [+]. Orange signs on a dish (large, compact), dark ones for guests and in a
// sheet's footer (tall, none).
//   large    the wide one in a sheet: white buttons on a grey groove, the count with its name under it
//   tall     white, beside the main button of a sheet (54), with dark signs
//   compact  the small one on a dish of the order (38)
//   apart    two white buttons with the count between them (the seats of a table)
//   wide     the same on a grey row of a tablet's dialog: larger, the count with `under` below it
//   mini     the smallest (34), on a dish of a tablet's order panel; with a glyph and a name it is 40
//            high and says both between the signs: [−] ☺ 2 guests [+]
//   onRemove at the least there is, the minus becomes a bin that calls this
//   (none)   44 high on a grey groove, on a card (how many guests)
//   name     what is counted ("guests"): read out, and written under the count when large
//   under    other words under a large count ("of 4 seats")
//   of       the most there are: the count reads "1 of 2" (compact: 42 high, as in a cancel)
export function Stepper({ value, onChange, min = 1, max = 99, large, tall, name, compact, apart, wide, mini, glyph, onRemove, what, of, under }) {
  const t = useTheme();
  const big = !!useTablet() && large; // a tablet's dialog has room for a larger one
  const k = wide ? { h: 48, w: 52, icon: 18, size: 20 } : big ? { h: 62, w: 72, icon: 22, size: 24 } : mini ? { h: 32, w: 32, icon: 14, size: glyph ? 13 : 14 } : apart ? { h: 40, w: 40, icon: 16, size: 18 } : large ? { h: 58, w: 60, icon: 18, size: 20 } : tall ? { h: 52, w: 36, icon: 16, size: 16 } : compact ? (of ? { h: 40, w: 40, icon: 14, size: 14 } : { h: 36, w: 30, icon: 14, size: 14 }) : { h: 44, w: 44, icon: 16, size: 16 };
  const dark = tall || (!large && !compact);

  const button = (sign, next, label) => {
    const bin = !!onRemove && next < min;
    const disabled = !bin && (next < min || next > max);
    return (
      <Press
        onPress={bin ? onRemove : () => onChange(next)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={bin ? `Remove ${what ?? 'it'}` : label}
        accessibilityState={{ disabled }}
        aria-disabled={disabled}
        hitSlop={compact || mini ? 7 : apart ? 4 : 0}
        style={({ pressed }) => [
          { width: k.w, height: k.h, alignItems: 'center', justifyContent: 'center' },
          apart ? [{ borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: pressed ? t.c.fill : t.c.card }, t.outline] : large || wide ? [{ borderRadius: wide ? 14 : 18, backgroundColor: pressed ? t.c.fill2 : t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.06)' } : null, t.outline] : { borderRadius: mini ? 9 : undefined, backgroundColor: pressed ? t.c.fill2 : 'transparent' },
        ]}
      >
        <Glyph name={bin ? 'trash' : sign} size={k.icon} color={bin ? 'errorText' : disabled ? 'off' : (mini ? sign === 'minus' : dark) ? 'text' : 'primary'} stroke={bin ? undefined : sign === 'minus' ? 2.6 : 2.8} />
      </Press>
    );
  };

  const count = mini && glyph ? (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }} accessible accessibilityLabel={`${name}: ${value}`}>
      <Glyph name={glyph} size={16} color="text" />
      <Txt size={13} weight={600} tabular>
        {value}
      </Txt>
      <Txt size={12} weight={500} color="textSecondary">
        {value === 1 ? name.replace(/s$/, '') : name}
      </Txt>
    </View>
  ) : (
    <View style={{ minWidth: wide ? 40 : apart ? 28 : compact ? 22 : tall ? 24 : large ? 28 : 16, alignItems: 'center' }} accessible accessibilityLabel={`${name ? `${name}: ` : 'Quantity '}${value}${of ? ` of ${of}` : ''}`}>
      <Txt size={k.size} weight={600} tabular center>
        {value}
        {of ? (
          <Txt size={k.size} weight={500} color="textSecondary">
            {` of ${of}`}
          </Txt>
        ) : null}
      </Txt>
      {(large && (under || name)) || (wide && under) ? (
        <Txt size={wide ? 11 : 12} weight={500} color="textSecondary" center>
          {under || name}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
        mini ? [{ alignSelf: 'flex-start' }, glyph ? { height: 40, minWidth: 164, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1, borderColor: t.c.line, backgroundColor: t.c.inset } : { height: 34, minWidth: 84, paddingHorizontal: 1, justifyContent: 'space-between', borderRadius: 11, backgroundColor: t.c.fill }] : apart ? { gap: 8 } : wide ? { gap: 12, overflow: 'visible' } : large
          ? { alignSelf: 'stretch', justifyContent: 'space-between', height: big ? 80 : 72, padding: big ? 8 : 6, borderRadius: 22, borderWidth: 1, borderColor: t.c.fill2, backgroundColor: t.c.fill }
          : compact
            ? { alignSelf: 'flex-start', height: of ? 42 : 38, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }
            : tall
              ? { alignSelf: 'stretch', height: 54, paddingHorizontal: 2, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }
              : { alignSelf: 'flex-start', height: k.h, borderRadius: 14, backgroundColor: t.c.fill },
        apart || wide ? null : t.outline,
      ]}
    >
      {button('minus', value - 1, name ? `Fewer ${name}` : 'One less')}
      {count}
      {button('plus', value + 1, name ? `More ${name}` : 'One more')}
    </View>
  );
}
