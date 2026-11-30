import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Icon } from './Icon';

export const THEMES = [
  { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
  { value: 'dark', label: 'Dark', icon: 'weather-night' },
  { value: 'contrast', label: 'High contrast', icon: 'contrast-circle' },
];
export const FONT_SIZES = [
  { value: 'S', label: 'Small' },
  { value: 'M', label: 'Medium' },
  { value: 'L', label: 'Large' },
];
export const DENSITIES = [
  { value: 'compact', label: 'Compact' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

// The theme choice as three picture cards. The same on the office's Appearance page and on a
// waiter's or chef's own Settings page, so the two read alike.
export function ThemePicker({ value, onChange }) {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight={600}>
        Theme
      </Txt>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
        {THEMES.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              aria-checked={selected}
              style={({ pressed }) => ({ flex: 1, gap: 6, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, borderRadius: t.radius.control, borderWidth: selected ? 2 : t.borderWidth, borderColor: selected ? t.c.primary : t.c.border, backgroundColor: selected ? t.c.primaryTint : pressed ? t.c.pressed : t.c.card })}
            >
              <Icon name={option.icon} color={selected ? 'primary' : 'textSecondary'} />
              <Txt size={13} weight={600} color={selected ? 'primary' : 'text'} center>
                {option.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
