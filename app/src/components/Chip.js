import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Icon } from './Icon';

const TONES = {
  neutral: { bg: 'fill', fg: 'textSecondary' },
  primary: { bg: 'primaryTint', fg: 'orangeInk' },
  success: { bg: 'successTint', fg: 'successText' },
  warning: { bg: 'warningTint', fg: 'warningText' },
  error: { bg: 'errorTint', fg: 'errorText' },
  ink: { bg: 'ink', fg: 'onInk' },
};

// With onPress: a choice, 44 px high; the chosen one is black.
// Without: a small label that says a state. It always carries words, never colour alone.
//   tall   a label 28 px high (beside larger words)
//   fixed  the label ignores the phone's font setting (tight rows)
//   note   a second, lighter piece of a choice: Main Hall  5 free
//   left   an element before the words
//   after  an icon after the words
//   tone   'primary' with onPress: the one that leads the row, in peach
export function Chip({ label, note, left, after, tone = 'neutral', icon, selected, onPress, tall, style, fixed, disabled }) {
  const t = useTheme();
  const lead = onPress && tone === 'primary' && !selected;
  if (!onPress) {
    const look = TONES[selected ? 'ink' : tone] ?? TONES.neutral;
    return (
      <View
        style={[
          { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: t.c[look.bg], borderRadius: t.radius.pill, minHeight: tall ? 28 : 24, paddingHorizontal: 10, paddingVertical: 2 },
          t.outline,
          style,
        ]}
      >
        {icon ? <Icon name={icon} size={t.size(16)} color={look.fg} /> : null}
        <Txt size={13} weight={600} color={look.fg} allowFontScaling={!fixed}>
          {label}
        </Txt>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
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
          minHeight: 44,
          minWidth: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          backgroundColor: selected ? t.c.ink : pressed ? t.c.fill2 : lead ? t.c.primaryTint : t.c.fill,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: disabled ? 0.5 : 1,
        },
        t.outline,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={selected ? 'onInk' : 'text'} /> : null}
      {left}
      <Txt size={15} weight={lead ? 700 : selected ? 600 : 500} color={selected ? 'onInk' : lead ? 'orangeInk' : 'text'} allowFontScaling={!fixed}>
        {label}
      </Txt>
      {note ? (
        <Txt size={15} weight={500} color={selected ? 'onInk' : 'textSecondary'} tabular allowFontScaling={!fixed} style={selected ? { opacity: 0.8 } : null}>
          {note}
        </Txt>
      ) : null}
      {after ? <Icon name={after} size={18} color={selected ? 'onInk' : 'text'} /> : null}
    </Pressable>
  );
}
