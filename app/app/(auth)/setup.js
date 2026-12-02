import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/store/auth';
import { homeFor } from '../../src/lib/roles';
import { api } from '../../src/lib/api';
import { toast } from '../../src/store/toast';
import { Screen } from '../../src/components/Screen';
import { GuestHeader } from '../../src/components/AppHeader';
import { Small } from '../../src/components/Txt';
import { Button } from '../../src/components/Button';
import { TextField } from '../../src/components/TextField';
import { Notice } from '../../src/components/Feedback';

// First-run set-up: shown instead of sign-in while the server has no restaurant yet. The client
// creates the restaurant and their own admin account (with the setup code they were given), is
// signed in, and sets up everything else in the app. Once done, this screen never shows again.
export default function Setup() {
  const router = useRouter();
  const [state, setState] = useState(null); // { needed, ready } from the server
  const [form, setForm] = useState({ restaurantName: '', setupCode: '', adminName: '', loginId: '', password: '', confirm: '', pin: '' });
  const [busy, setBusy] = useState(false);
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));

  useEffect(() => {
    let current = true;
    // A sleeping free server can take about a minute to answer the first request.
    api('/auth/setup', { timeout: 75000 })
      .then((r) => {
        if (!current) return;
        if (!r.needed) router.replace('/role'); // already set up: sign in instead
        else setState(r);
      })
      .catch(() => current && setState({ needed: true, ready: true }));
    return () => {
      current = false;
    };
  }, [router]);

  // What still stops the form, shown on the button's line.
  const problem = !form.restaurantName.trim()
    ? 'Enter the restaurant name'
    : !form.setupCode.trim()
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
    if (problem || busy) return;
    setBusy(true);
    try {
      const data = await api('/auth/setup', {
        method: 'POST',
        timeout: 75000,
        body: { setupCode: form.setupCode.trim(), restaurantName: form.restaurantName.trim(), adminName: form.adminName.trim(), loginId: form.loginId.trim(), password: form.password, pin: form.pin },
      });
      await useAuth.getState().enter(data);
      toast(`${data.restaurant.name} is ready. Welcome, ${data.user.name}`, { tone: 'success', duration: 4000 });
      router.replace(homeFor(data.user.role));
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      if (err.code === 'setup_done') router.replace('/role');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      narrow
      header={<GuestHeader title="Set up your restaurant" subtitle="Create your restaurant and your admin account. You do this once." trail={[{ label: 'Set up', icon: 'storefront-outline' }]} />}
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Create Restaurant" icon="check" loading={busy} disabled={!!problem || state?.ready === false} onPress={submit} />
          <Small center accessibilityLiveRegion="polite">
            {problem ?? 'You become the admin. Everything else is set up inside the app.'}
          </Small>
        </View>
      }
    >
      <View style={{ gap: 18, paddingTop: 8 }}>
        {state?.ready === false ? (
          <Notice tone="warning" icon="alert-outline" title="Not ready yet" text="This server has no setup code yet. Ask the person who gave you the app to switch set-up on, then open the app again." />
        ) : null}
        <TextField label="Restaurant Name" icon="storefront-outline" value={form.restaurantName} onChangeText={(restaurantName) => set({ restaurantName })} placeholder="e.g. Spice Route" autoCapitalize="words" maxLength={80} editable={!busy} />
        <TextField label="Setup Code" icon="key-outline" secure value={form.setupCode} onChangeText={(setupCode) => set({ setupCode })} placeholder="Code you were given" editable={!busy} />
        <TextField label="Your Name" icon="account-outline" value={form.adminName} onChangeText={(adminName) => set({ adminName })} placeholder="e.g. Priya" autoCapitalize="words" maxLength={60} editable={!busy} />
        <TextField label="Staff ID" optional="you sign in with this" icon="badge-account-horizontal-outline" value={form.loginId} onChangeText={(loginId) => set({ loginId: loginId.replace(/\s/g, '') })} placeholder="e.g. A-101" autoCapitalize="characters" maxLength={60} editable={!busy} />
        <TextField label="Password" icon="lock-outline" secure value={form.password} onChangeText={(password) => set({ password })} placeholder="At least 6 characters" editable={!busy} />
        <TextField label="Confirm Password" icon="lock-outline" secure value={form.confirm} onChangeText={(confirm) => set({ confirm })} placeholder="Type it again" editable={!busy} />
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
    </Screen>
  );
}
