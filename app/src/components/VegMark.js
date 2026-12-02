import { View } from 'react-native';
import { useTheme } from '../theme';

// The small square-and-dot food mark used on menus: green for veg, red for non-veg.
// It always carries a spoken label.
export function VegMark({ veg, size = 16, style }) {
  const t = useTheme();
  const color = veg ? t.c.successText : t.c.errorText;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={veg ? 'Veg' : 'Non-veg'}
      style={[{ width: size, height: size, borderRadius: size / 4, borderWidth: 1.6, borderColor: color, backgroundColor: t.c.card, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <View style={{ width: size * 0.44, height: size * 0.44, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}
