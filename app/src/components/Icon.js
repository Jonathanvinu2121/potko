import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '../theme';
import { inkOf } from './Txt';

// One icon set for the whole app. Colour is a token name; orange is drawn dark enough to see.
export function Icon({ name, size = 24, color = 'text', style }) {
  const t = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={t.c[inkOf(color)]} style={style} />;
}
