import { View } from 'react-native';
import { useTheme } from '../theme';
import { Glyph } from './Glyph';

// The POTKO mark: a white cloche on a saffron tile.
//   size   the tile, 44 in the header
//   glyph  the cloche inside it (24 in the open header, 20 in the compact one)
export function Logo({ size = 44, glyph = 24, radius = 12, label = 'POTKO' }) {
  const t = useTheme();
  return (
    <View
      accessible={!!label}
      accessibilityRole="image"
      accessibilityLabel={label || undefined}
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: t.c.primary, alignItems: 'center', justifyContent: 'center' }}
    >
      <Glyph name="cloche" size={glyph} color="onPrimary" stroke={glyph <= 20 ? 2 : 1.8} />
    </View>
  );
}
