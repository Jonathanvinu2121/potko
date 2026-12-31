import { useEffect } from 'react';
import { Redirect, Stack } from 'expo-router';
import { whileShown } from '../../src/lib/shown';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { useSetup } from '../../src/store/setup';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { ListState } from '../../src/components/Feedback';

// Setting up a restaurant: the page it starts from and its six steps, for the admin. A step's form starts
// from what the server has, so no page opens before that is here.
export default function SetupLayout() {
  const away = useRoleGuard('admin');
  const { data, error, load } = useSetup();
  useEffect(() => {
    if (!away) load();
  }, [away, load]);

  if (away) return <Redirect href={away} />;
  if (!data) {
    return (
      <Screen narrow header={<AppHeader title="Set up" crumbs={[{ label: 'Set up' }]} />}>
        <ListState loading={!error} error={error?.message} onRetry={load} rows={5} />
      </Screen>
    );
  }
  return <Stack screenOptions={{ headerShown: false }} screenLayout={whileShown} />;
}
