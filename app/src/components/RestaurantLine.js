import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { codeWanted, showCode, useStart } from '../lib/start';
import { IconTile } from './Kit';
import { Small, Txt } from './Txt';

// The restaurant this device belongs to, over the pages to sign in, and the way to another one. It shows
// only where one server holds several restaurants.
export function RestaurantLine({ style }) {
  const t = useTheme();
  const router = useRouter();
  const known = useStart((s) => s.known);
  if (!useStart(codeWanted)) return null;
  return (
    <Press
      scale={0.99}
      onPress={() => router.navigate('/start')}
      accessibilityRole="button"
      accessibilityLabel={known ? `${known.name}, code ${showCode(known.code)}. Change restaurant` : 'Choose your restaurant'}
      style={({ pressed, hovered }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 12, borderRadius: t.radius.list, backgroundColor: pressed || hovered ? t.c.fill : t.c.card, borderWidth: 1, borderColor: t.c.cardLine },
        t.outline,
        style,
      ]}
    >
      <IconTile glyph="store" size={40} radius={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={15} weight={600} numberOfLines={1}>
          {known ? known.name : 'Choose your restaurant'}
        </Txt>
        <Small numberOfLines={1} tabular>
          {known ? `Code ${showCode(known.code)}` : 'Type its six-digit code'}
        </Small>
      </View>
      <Txt size={13} weight={600} color="link">
        {known ? 'Change' : 'Open'}
      </Txt>
    </Press>
  );
}
