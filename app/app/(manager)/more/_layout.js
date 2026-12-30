import { Stack } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { whileShown } from '../../../src/lib/shown';

// Opening a screen of this section from another tab keeps its first screen underneath, so Back
// and the tab itself always lead somewhere sensible.
export const unstable_settings = { anchor: 'index' };

// More: Tables, Kitchens, Menu, Staff, Reports and Settings, each with its own screens.
export default function MoreLayout() {
  const t = useTheme();
  return <Stack screenLayout={whileShown} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.background } }} />;
}
