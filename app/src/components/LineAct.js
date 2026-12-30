import { Pressable } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// A small button under a dish: Edit, Remove, Request cancel, Replace item, Take off. 32 high, 44 to
// the finger. label: what a screen reader says, with the dish's name.
export function LineAct({ title, label, glyph, onPress, disabled, loading, solid }) {
  const t = useTheme();
  const ink = solid ? 'onPrimary' : 'textSecondary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      aria-disabled={!!disabled}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingLeft: glyph ? 8 : 10, paddingRight: 10, borderRadius: 10, opacity: disabled || loading ? 0.5 : 1 },
        solid ? { backgroundColor: pressed ? t.c.primaryPressed : t.c.primary } : [{ backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge],
        t.outline,
      ]}
    >
      {glyph ? <Glyph name={glyph} size={14} color={ink} /> : null}
      <Txt size={12} weight={600} color={ink}>
        {title}
      </Txt>
    </Pressable>
  );
}
