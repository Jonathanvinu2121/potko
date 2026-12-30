import { Stack } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { whileShown } from '../../../src/lib/shown';

// A bill opened from another tab keeps the list underneath, so Back always leads somewhere sensible.
export const unstable_settings = { anchor: 'index' };

// The "Bills" tab of a tablet: the bills beside each other, and taking the payment.
export default function BillsLayout() {
  const t = useTheme();
  return <Stack screenLayout={whileShown} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.panel } }} />;
}
