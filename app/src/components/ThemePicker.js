import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { palettes } from '../theme/tokens';
import { Txt, Label, H, Small } from './Txt';
import { Card } from './Card';
import { Chip } from './Chip';
import { Glyph } from './Glyph';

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

// A page of the app in a theme's own colours, very small.
function Sample({ theme }) {
  const c = palettes[theme];
  return (
    <View style={{ height: 92, alignSelf: 'stretch', borderRadius: 11, overflow: 'hidden', backgroundColor: c.background, borderWidth: theme === 'contrast' ? 1.5 : 1, borderColor: theme === 'contrast' ? c.ink : c.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 24, paddingHorizontal: 8, backgroundColor: c.head }}>
        <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: c.primary }} />
        <View style={{ width: 26, height: 5, borderRadius: 3, backgroundColor: c.headText }} />
      </View>
      <View style={{ flex: 1, padding: 8, gap: 5 }}>
        <View style={{ flex: 1, borderRadius: 6, backgroundColor: c.card, borderWidth: theme === 'contrast' ? 1.5 : 1, borderColor: theme === 'contrast' ? c.ink : c.line }} />
        <View style={{ height: 14, borderRadius: 5, backgroundColor: c.primary }} />
      </View>
    </View>
  );
}

// The theme choice as three small pictures of the app. The same on the office's Appearance page and
// on a waiter's or chef's own Settings page, so the two read alike.
export function ThemePicker({ value, onChange }) {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Label style={{ paddingHorizontal: 4 }}>Theme</Label>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
        {THEMES.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              style={({ pressed }) => [
                { flex: 1, gap: 10, alignItems: 'center', paddingTop: 8, paddingHorizontal: 8, paddingBottom: 12, borderRadius: t.radius.card, backgroundColor: selected ? t.c.primaryTint : pressed ? t.c.fill : t.c.card },
                t.lift ?? t.outline,
                // the ring takes the place of the hairline and its padding, so the picture does not move
                selected ? (t.picked ?? { borderWidth: 2, borderColor: t.c.primary, paddingTop: 7, paddingHorizontal: 7, paddingBottom: 11 }) : null,
              ]}
            >
              <Sample theme={option.value} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                {selected ? <Glyph name="check" size={14} color={t.name === 'contrast' ? 'text' : 'orangeInk'} stroke={2.6} /> : null}
                <Txt size={13} weight={600} color={selected && t.name !== 'contrast' ? 'orangeInk' : 'text'} center>
                  {option.label}
                </Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// What the choices look like, on a piece of a real screen.
//   children  a button, or nothing
export function AppearancePreview({ detail, children }) {
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Label>Preview</Label>
        <Chip label="Table 8" tone="primary" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <H>2 × Paneer tikka</H>
          {detail ? <Small>{detail}</Small> : null}
        </View>
        <Chip label="Ready" tone="success" tall />
      </View>
      {children}
    </Card>
  );
}
