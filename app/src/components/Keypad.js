// The numbers to tap for an amount or a PIN on a tablet (boards TabPaymentL, TabSplitL,
// TabDiscountApprovalL): white keys, three to a row, that fill the space they are given.
import { View } from 'react-native';
import { useNumberKeys } from '../lib/useNumberKeys';
import { useTheme } from '../theme';
import { Press, Pulse } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// The digits of a whole amount after one more key: no zero in front, six at the most.
export const typeAmount = (typed, key) => (key === 'back' ? typed.slice(0, -1) : `${typed}${key}`.replace(/^0+/, '').slice(0, 6));

//   last   the keys of the last row; '' leaves a gap
//   onKey  gets '0' to '9', '00' or 'back'. In a browser the keys of a keyboard do the same, unless
//          something is being written in a field
//   onDone what Enter does there (a PIN), unless a button that does something else has the focus
//   off    nothing can be pressed (a dialog is open, or it is being sent)
export function Keypad({ last = ['00', '0', 'back'], onKey, onDone, off, size = 24, radius = 16, gap = 8, label = 'Numbers', style }) {
  const t = useTheme();
  useNumberKeys({ on: !off, onKey, onEnter: onDone });
  return (
    <View accessibilityLabel={label} style={[{ flex: 1, minHeight: 44 * 4 + gap * 3, gap }, style]}>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], last].map((row, r) => (
        <View key={r} style={{ flex: 1, minHeight: 44, maxHeight: 132, flexDirection: 'row', gap }}>
          {row.map((key, i) =>
            key === '' ? (
              <View key={`gap${i}`} style={{ flex: 1 }} />
            ) : (
              <Press
                key={key}
                onPress={() => onKey(key)}
                disabled={off}
                dataSet={{ press: '', key }}
                accessibilityRole="button"
                accessibilityLabel={{ back: 'Delete', '00': 'Double zero' }[key] ?? key}
                style={({ pressed }) => [
                  { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: pressed ? t.c.floor : t.c.card },
                  t.name === 'light' ? { boxShadow: `0px 1px 0px ${t.c.floorLine}` } : null,
                  t.outline,
                ]}
              >
                {key === 'back' ? <Glyph name="backspace" size={size} color="textMid" /> : <Txt size={size} weight={500} tabular>{key}</Txt>}
              </Press>
            )
          )}
        </View>
      ))}
    </View>
  );
}

// The orange line that blinks after what was typed.
export function Caret({ height = 18 }) {
  const t = useTheme();
  return <Pulse blink duration={1100} style={{ width: 2, height, borderRadius: 1, backgroundColor: t.c.primary }} />;
}
