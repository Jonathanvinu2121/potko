import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, useIsFocused, useRouter } from 'expo-router';
import { useTheme, Surface } from '../../src/theme';
import { useAuth } from '../../src/store/auth';
import { homeFor } from '../../src/lib/roles';
import { api } from '../../src/lib/api';
import { wakeTimeout } from '../../src/lib/server';
import { useAskServer } from '../../src/lib/useAskServer';
import { toast } from '../../src/store/toast';
import { Screen } from '../../src/components/Screen';
import { GuestHeader } from '../../src/components/AppHeader';
import { Shopfront } from '../../src/components/Shopfront';
import { Small, Title } from '../../src/components/Txt';
import { Button } from '../../src/components/Button';
import { TextField } from '../../src/components/TextField';
import { Notice } from '../../src/components/Feedback';

// Makes a new restaurant and its admin, and signs the admin in; the set-up's steps follow
// (app/(setup)). Who may do it is the server's to say: anybody, whoever has the setup code, or nobody
// once the first restaurant is there.
export default function Setup() {
  const t = useTheme();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const focused = useIsFocused();
  const { server } = useAskServer();
  const [form, setForm] = useState({ restaurantName: '', setupCode: '', adminName: '', loginId: 'A-101', password: '', confirm: '', pin: '' });
  const [busy, setBusy] = useState(false);
  const [wrongCode, setWrongCode] = useState(null);
  const [refused, setRefused] = useState(null); // why the server said no: stays until something is changed
  const set = (changes) => {
    setRefused(null);
    setForm((f) => ({ ...f, ...changes }));
  };

  if (user && focused && !busy) return <Redirect href={homeFor(user.role)} />;

  const needsCode = server?.signup !== 'open';
  const closed = server?.signup === 'closed';
  const notReady = server?.ready === false;
  // What still stops the form, said under its button.
  const problem = !form.restaurantName.trim()
    ? 'Enter the restaurant name'
    : needsCode && !form.setupCode.trim()
      ? 'Enter the setup code'
      : !form.adminName.trim()
        ? 'Enter your name'
        : form.loginId.trim().length < 3
          ? 'Choose a Staff ID (3 or more letters or digits)'
          : form.password.length < 6
            ? 'The password needs at least 6 characters'
            : form.password !== form.confirm
              ? 'The two passwords are not the same'
              : !/^\d{4}$/.test(form.pin)
                ? 'Choose a 4-digit approval PIN'
                : null;

  const submit = async () => {
    if (problem || busy || closed || notReady) return;
    setRefused(null);
    setBusy(true);
    try {
      const data = await api('/auth/setup', {
        method: 'POST',
        timeout: wakeTimeout(),
        body: { setupCode: needsCode ? form.setupCode.trim() : undefined, restaurantName: form.restaurantName.trim(), adminName: form.adminName.trim(), loginId: form.loginId.trim(), password: form.password, pin: form.pin },
      });
      await useAuth.getState().enter(data);
      router.replace('/setting-up/restaurant');
    } catch (err) {
      setBusy(false);
      if (err.code === 'wrong_setup_code') return setWrongCode('This is not the setup code. Check it and type it again.');
      if (err.code !== 'setup_done') return setRefused(err.message);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
      router.replace('/role');
    }
  };

  const card = [{ borderRadius: t.radius.hero, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline];
  return (
    <Screen
      narrow
      header={<GuestHeader title="Set up your restaurant" subtitle="Give it a name and make your own sign-in. The six steps come next." trail={[{ label: 'Welcome', href: '/start' }, { label: 'Set up' }]} />}
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Create restaurant" after="arrow-right" loading={busy} disabled={!!problem || closed || notReady} onPress={submit} />
          <Small center color={refused ? 'error' : 'textSecondary'} accessibilityLiveRegion="polite">
            {closed || notReady ? 'Set-up is switched off on this server' : refused ?? problem ?? 'Next: your tables, menu and staff. You can stop at any time.'}
          </Small>
        </View>
      }
    >
      <View style={{ gap: 14, paddingTop: 4 }}>
        {closed ? (
          <Notice tone="warning" icon="lock-outline" title="This server has its restaurant" text="It is made for one restaurant only. Sign in there, or ask the person who gave you the app for a server of your own.">
            <Button title="Sign in" variant="secondary" small onPress={() => router.replace('/role')} style={{ alignSelf: 'flex-start', marginTop: 10, minWidth: 130 }} />
          </Notice>
        ) : notReady ? (
          <Notice tone="warning" icon="alert-outline" title="Not ready yet" text="This server has no setup code yet. Ask the person who gave you the app to switch set-up on, then open the app again." />
        ) : server?.demo ? (
          <Notice tone="primary" title="You are on the demo" text="Everything works, but what you set up here is deleted when the demo restarts. Use made-up names, not your guests’ or staff’s own." />
        ) : null}

        {/* The board over the door says the name as it is typed. */}
        <View style={card}>
          <Shopfront name={form.restaurantName.trim()} />
          <Surface.Provider value="card">
            <View style={{ gap: 18, padding: 18 }}>
              <TextField label="Restaurant name" icon="storefront-outline" value={form.restaurantName} onChangeText={(restaurantName) => set({ restaurantName })} placeholder="e.g. Spice Route" autoCapitalize="words" maxLength={60} editable={!busy} returnKeyType="next" />
              {needsCode && !closed ? (
                <TextField label="Setup code" icon="key-outline" secure value={form.setupCode} onChangeText={(setupCode) => { set({ setupCode }); setWrongCode(null); }} placeholder="The code you were given" editable={!busy} error={wrongCode} />
              ) : null}
            </View>
          </Surface.Provider>
        </View>

        <View style={card}>
          <Surface.Provider value="card">
            <View style={{ gap: 18, padding: 18 }}>
              <View style={{ gap: 2 }}>
                <Title size={20} accessibilityRole="header">Your own sign-in</Title>
                <Small>You are the admin: you can see and change everything.</Small>
              </View>
              <TextField label="Your name" icon="account-outline" value={form.adminName} onChangeText={(adminName) => set({ adminName })} placeholder="e.g. Priya" autoCapitalize="words" maxLength={60} editable={!busy} />
              <TextField label="Staff ID" icon="badge-account-horizontal-outline" value={form.loginId} onChangeText={(loginId) => set({ loginId: loginId.replace(/\s/g, '') })} placeholder="e.g. A-101" autoCapitalize="characters" maxLength={60} editable={!busy} hint="You sign in with this. Keep it, or type one you remember better." />
              <TextField label="Password" icon="lock-outline" secure value={form.password} onChangeText={(password) => set({ password })} placeholder="At least 6 characters" editable={!busy} />
              <TextField label="Password again" icon="lock-outline" secure value={form.confirm} onChangeText={(confirm) => set({ confirm })} placeholder="Type it once more" editable={!busy} error={form.confirm.length >= form.password.length && form.confirm !== form.password ? 'The two passwords are not the same' : undefined} hint="Nobody else can reset the password of the only admin." />
              <TextField
                label="Approval PIN"
                icon="shield-key-outline"
                secure
                value={form.pin}
                onChangeText={(pin) => set({ pin: pin.replace(/[^0-9]/g, '') })}
                placeholder="4 digits"
                keyboardType="number-pad"
                maxLength={4}
                editable={!busy}
                returnKeyType="go"
                onSubmitEditing={submit}
                hint="You type it to approve discounts, refunds and cancelled dishes."
              />
            </View>
          </Surface.Provider>
        </View>
      </View>
    </Screen>
  );
}
