import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../../src/store/auth';
import { homeFor } from '../../../src/lib/roles';
import { findRestaurant, readCode, remember, showCode } from '../../../src/lib/start';
import { wakeTimeout } from '../../../src/lib/server';
import { Screen } from '../../../src/components/Screen';
import { GuestHeader } from '../../../src/components/AppHeader';
import { ListState, Notice } from '../../../src/components/Feedback';
import { Button } from '../../../src/components/Button';

// The link (or the QR code) a manager sends to new staff: it opens the app at their restaurant, so nobody
// has to type the code.
export default function Join() {
  const router = useRouter();
  const code = readCode(useLocalSearchParams().code);
  const user = useAuth((s) => s.user);
  const here = useAuth((s) => s.restaurant);
  const [error, setError] = useState(null);
  const [round, setRound] = useState(0);
  const elsewhere = !!user && here?.code !== code;

  useEffect(() => {
    if (user) return undefined;
    let current = true;
    setError(null);
    findRestaurant(code, wakeTimeout())
      .then(async (found) => {
        await remember(found);
        if (current) router.replace('/role');
      })
      .catch((err) => current && setError(err));
    return () => {
      current = false;
    };
  }, [code, user, round, router]);

  if (user && !elsewhere) return <Redirect href={homeFor(user.role)} />;
  const gone = error?.code === 'no_restaurant';
  return (
    <Screen narrow header={<GuestHeader title="Join your restaurant" subtitle={`Restaurant code ${showCode(code)}`} trail={[{ label: 'Welcome', href: '/start' }, { label: 'Join' }]} />}>
      {elsewhere ? (
        <Notice icon="account-outline" title={`You are signed in at ${here?.name}`} text="This link is for another restaurant. Sign out to open it.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
            <Button title="Sign out and open it" small onPress={() => useAuth.getState().logout()} />
            <Button title={`Stay at ${here?.name}`} variant="secondary" small onPress={() => router.replace(homeFor(user.role))} />
          </View>
        </Notice>
      ) : error ? (
        <Notice tone={gone ? 'warning' : 'error'} icon={gone ? 'storefront-outline' : 'wifi-off'} title={gone ? 'This link does not open a restaurant' : 'Cannot reach the server'} text={gone ? 'Ask your manager for a new link, or for the six-digit code.' : error.message}>
          <Button title={gone ? 'Type the code' : 'Try again'} variant="secondary" small onPress={() => (gone ? router.replace('/start') : setRound((n) => n + 1))} style={{ alignSelf: 'flex-start', marginTop: 10, minWidth: 130 }} />
        </Notice>
      ) : (
        <ListState loading rows={2} />
      )}
    </Screen>
  );
}
