import { useRouter } from 'expo-router';
import { useAuth } from '../src/store/auth';
import { homeFor } from '../src/lib/roles';
import { Screen } from '../src/components/Screen';
import { GuestHeader } from '../src/components/AppHeader';
import { EmptyState } from '../src/components/EmptyState';
import { Button } from '../src/components/Button';

// An address the app does not have: a typing mistake in a browser, or an old link. (Without this file
// Expo Router shows its own page, made for developers.)
export default function NotFound() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  return (
    <Screen header={<GuestHeader trail={[{ label: 'Page not found' }]} />}>
      <EmptyState art="find" title="This page does not exist" text="The address may be mistyped, or the link is an old one.">
        <Button title={user ? 'Go to my start page' : 'Go to the start'} onPress={() => router.replace(user ? homeFor(user.role) : '/role')} />
      </EmptyState>
    </Screen>
  );
}
