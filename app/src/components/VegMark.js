import { View } from 'react-native';
import { useTheme } from '../theme';

// The food mark of a menu, drawn as in the design: a rounded square with a green dot for veg, and a
// saffron triangle for non-veg (the shape tells them apart, not only the colour). Always spoken.
export function VegMark({ veg, size = 16, style }) {
  const t = useTheme();
  const k = size / 18; // the design draws it on an 18-unit grid
  const color = veg ? t.c.success : t.c.primary;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={veg ? 'Veg' : 'Non-veg'}
      style={[{ width: size, height: size, borderRadius: 4.5 * k, borderWidth: 2 * k, borderColor: color, backgroundColor: t.c.card, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      {veg ? (
        <View style={{ width: 8 * k, height: 8 * k, borderRadius: 4 * k, backgroundColor: color }} />
      ) : (
        <View
          style={{
            width: 0,
            height: 0,
            marginTop: -1.2 * k,
            borderLeftWidth: 4 * k,
            borderRightWidth: 4 * k,
            borderBottomWidth: 7.2 * k,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: color,
          }}
        />
      )}
    </View>
  );
}
