import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Mark } from './Glyph';

const TONES = {
  neutral: { bg: 'track', fg: 'textSecondary' },
  primary: { bg: 'primaryTint', fg: 'orangeInk' },
  info: { bg: 'infoTint', fg: 'info' },
  success: { bg: 'successTint', fg: 'successText' },
  warning: { bg: 'warningTint', fg: 'warningText' },
  error: { bg: 'errorTint', fg: 'errorText' },
  ink: { bg: 'ink', fg: 'onInk' },
};

// With onPress: a choice, a white pill 40 high (44 to the finger); the chosen one is black.
// Without: a small label that says a state, on its own tint. It always carries words, never colour
// alone.
//   tall   a label 30 high, 13 px words (a state beside a title)
//   low    a choice 36 high (the reasons of a cancel), still 44 to the finger
//   fixed  the label ignores the phone's font setting (tight rows)
//   note   a second, lighter piece of a choice: Main Hall  5 free
//   left   an element before the words
//   icon   a drawing before the words; after  one after them
//   tone   'primary' with onPress: the one that leads the row, in peach
export function Chip({ label, note, left, after, tone = 'neutral', icon, selected, onPress, tall, low, style, fixed, disabled }) {
  const t = useTheme();
  const lead = onPress && tone === 'primary' && !selected;
  if (!onPress) {
    const look = TONES[selected ? 'ink' : tone] ?? TONES.neutral;
    return (
      <View
        style={[
          { flexDirection: 'row', alignItems: 'center', gap: tall ? 6 : 5, alignSelf: 'flex-start', backgroundColor: t.c[look.bg], borderRadius: t.radius.pill, minHeight: tall ? 30 : 24, paddingHorizontal: tall ? 12 : 10, paddingVertical: 2 },
          t.outline,
          style,
        ]}
      >
        {icon ? <Mark name={icon} size={tall ? 15 : 13} color={look.fg} /> : null}
        <Txt size={tall ? 13 : 12} weight={600} color={look.fg} allowFontScaling={!fixed}>
          {label}
        </Txt>
      </View>
    );
  }
  const ink = selected ? 'onInk' : lead ? 'orangeInk' : 'text';
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: low ? 4 : 2, bottom: low ? 4 : 2 }}
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}, ${note}` : label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      aria-pressed={selected === undefined ? undefined : !!selected}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          minHeight: low ? 36 : 40,
          minWidth: 44,
          paddingHorizontal: low ? 12 : 14,
          borderRadius: t.radius.pill,
          borderWidth: 1,
          borderColor: selected ? t.c.ink : lead ? t.c.primaryLine : t.c.cardLine,
          backgroundColor: selected ? t.c.ink : pressed ? t.c.fill2 : lead ? t.c.primaryTint : t.c.card,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: disabled ? 0.5 : 1,
        },
        t.outline,
        style,
      ]}
    >
      {icon ? <Mark name={icon} size={16} color={ink} /> : null}
      {left}
      <Txt size={13} weight={selected || lead ? 600 : 500} color={ink} allowFontScaling={!fixed}>
        {label}
      </Txt>
      {note ? (
        <Txt size={13} weight={500} color={selected ? 'onInk' : 'textSecondary'} tabular allowFontScaling={!fixed} style={selected ? { opacity: 0.75 } : null}>
          {note}
        </Txt>
      ) : null}
      {after ? <Mark name={after} size={16} color={ink} /> : null}
    </Press>
  );
}
