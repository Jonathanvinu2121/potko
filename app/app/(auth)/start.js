import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme, Surface } from '../../src/theme';
import { useAuth } from '../../src/store/auth';
import { homeFor } from '../../src/lib/roles';
import { asksCode, findRestaurant, remember, showCode, useStart } from '../../src/lib/start';
import { useAskServer } from '../../src/lib/useAskServer';
import { mayBeAsleep, shortAddress, useServer } from '../../src/lib/server';
import { Screen } from '../../src/components/Screen';
import { GuestHeader } from '../../src/components/AppHeader';
import { ServerLine } from '../../src/components/ServerSheet';
import { Shopfront } from '../../src/components/Shopfront';
import { CodeField } from '../../src/components/CodeField';
import { Small, Title, Txt } from '../../src/components/Txt';
import { IconTile, ListCard } from '../../src/components/Kit';
import { ListRow } from '../../src/components/Rows';
import { Button } from '../../src/components/Button';
import { Notice } from '../../src/components/Feedback';
import { Skeleton } from '../../src/components/Skeleton';

// S0 The first page where one server holds several restaurants, or none yet: set up a new one, or say
// which one you work in. A device that knows its restaurant goes straight to the roles (lib/start.js).
export default function Start() {
  const t = useTheme();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 900;
  const user = useAuth((s) => s.user);
  const focused = useIsFocused();
  const known = useStart((s) => s.known);
  const address = useServer((s) => s.url);
  const { gone } = useLocalSearchParams(); // the restaurant this device remembered, when the server has it no more
  const { server, slow, failed, again } = useAskServer();
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user && focused) return <Redirect href={homeFor(user.role)} />;
  // One restaurant and no way to add another: there is nothing to choose.
  if (server?.restaurants && !asksCode(server)) return <Redirect href="/role" />;

  const type = async (digits) => {
    setCode(digits);
    setWrong(null);
    if (digits.length < 6 || busy) return;
    setBusy(true);
    try {
      await remember(await findRestaurant(digits));
      router.push('/role');
      setCode('');
    } catch (err) {
      setWrong(err.code === 'locked' ? 'Too many wrong codes. Wait a few minutes, then try again.' : err.message);
    } finally {
      setBusy(false);
    }
  };
  const lookAround = async () => {
    await remember(server.sample);
    router.push('/role');
  };

  const card = [{ borderRadius: t.radius.hero, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline];
  const pad = wide ? 28 : 18;
  const signUp = !server || server.signup === 'closed' ? null : (
    <View style={[card, wide ? { flex: 1.35 } : null]}>
      <Shopfront sign="Opening soon" tall={wide} opens />
      <View style={{ gap: 16, padding: pad }}>
        <View style={{ gap: 4 }}>
          <Title accessibilityRole="header">Set up a new restaurant</Title>
          <Txt color="textSecondary">
            Your details, tables, menu, kitchens, staff and bills, in six short steps. Stop whenever you like and carry on later.
            {server.signup === 'code' ? ' You need the setup code you were given.' : ''}
          </Txt>
        </View>
        <Button title="Set up a restaurant" after="arrow-right" onPress={() => router.push('/setup')} />
      </View>
    </View>
  );
  const signIn = !server?.restaurants ? null : (
    <View style={card}>
      <Surface.Provider value="card">
        <View style={{ gap: 16, padding: pad }}>
          <View style={{ gap: 4 }}>
            <Title accessibilityRole="header">Sign in to your restaurant</Title>
            <Txt color="textSecondary">Type its six-digit code. Your manager has it.</Txt>
          </View>
          <CodeField value={code} onChange={type} disabled={busy} error={wrong} hint={busy ? 'Looking for your restaurant…' : null} />
        </View>
        {known ? (
          <View style={{ borderTopWidth: 1, borderTopColor: t.c.line }}>
            <ListRow left={<IconTile glyph="store" size={44} />} title={known.name} sub={`Code ${showCode(known.code)}, last used here`} chevron label={`Go on with ${known.name}`} onPress={() => router.push('/role')} style={{ paddingHorizontal: pad }} />
          </View>
        ) : null}
      </Surface.Provider>
    </View>
  );
  const sample = !server?.sample ? null : (
    <ListCard style={{ borderRadius: t.radius.hero }}>
      <ListRow left={<IconTile glyph="eye" size={44} />} title="Look around first" sub={`Open the sample restaurant, ${server.sample.name}, and sign in as anybody there with one tap`} chevron onPress={lookAround} style={{ paddingHorizontal: pad, paddingVertical: 16 }} />
    </ListCard>
  );

  return (
    <Screen
      narrow={!wide}
      header={<GuestHeader title="Your restaurant on POTKO" subtitle="Set up a new one, or sign in to the one you work in." trail={[{ label: 'Welcome' }]} />}
    >
      <View style={{ gap: 14, paddingTop: 4 }}>
        {gone ? (
          <Notice
            tone="warning"
            icon="storefront-outline"
            title={`${gone} is not here any more`}
            text={server?.demo ? 'The demo deletes what was set up in it when it restarts. You can set up a restaurant again, or look around the sample one.' : 'Type the code of your restaurant again, or ask your manager for it.'}
          />
        ) : null}
        {failed ? (
          <Notice tone="error" icon="wifi-off" title="Cannot reach the server" text={mayBeAsleep(address) ? 'Check your connection and try again.' : `No answer from ${shortAddress(address)}. Check that this device is on the same Wi-Fi as the server, or change the address below.`}>
            <Button title="Try again" variant="secondary" small onPress={again} style={{ alignSelf: 'flex-start', marginTop: 10, minWidth: 130 }} />
          </Notice>
        ) : null}
        {server ? (
          <View style={{ gap: 14, ...(wide ? { flexDirection: 'row', alignItems: 'flex-start' } : null) }}>
            {signUp}
            {signIn || sample ? (
              <View style={{ gap: 14, ...(wide ? { flex: 1 } : null) }}>
                {signIn}
                {sample}
              </View>
            ) : null}
          </View>
        ) : failed ? null : (
          <View accessibilityLabel="Loading" style={{ gap: 14 }}>
            <Skeleton height={wide ? 460 : 330} radius={t.radius.hero} />
            {wide ? null : <Skeleton height={170} radius={t.radius.hero} />}
          </View>
        )}
        {slow ? (
          <Small center accessibilityLiveRegion="polite">
            {mayBeAsleep(address) ? 'The server is waking up. This can take about a minute.' : `Still trying ${shortAddress(address)}…`}
          </Small>
        ) : null}
        <ServerLine />
      </View>
    </Screen>
  );
}
