import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, View, useWindowDimensions } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../src/store/auth';
import { roleInfo, homeFor } from '../../src/lib/roles';
import { useServer, mayBeAsleep, shortAddress } from '../../src/lib/server';
import { codeWanted, useStart } from '../../src/lib/start';
import { toast } from '../../src/store/toast';
import { Screen } from '../../src/components/Screen';
import { GuestHeader } from '../../src/components/AppHeader';
import { Label, Small } from '../../src/components/Txt';
import { Chip } from '../../src/components/Chip';
import { Button } from '../../src/components/Button';
import { TextField } from '../../src/components/TextField';
import { CodeField } from '../../src/components/CodeField';
import { Notice } from '../../src/components/Feedback';
import { ServerLine } from '../../src/components/ServerSheet';
import { isStill } from '../../src/theme/motion';

const countdown = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// S2 Login: ID and password for the role picked on the first screen.
export default function Login() {
  const router = useRouter();
  const role = roleInfo(useLocalSearchParams().role);
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 350 * Math.max(1, fontScale); // the role stands under the title
  const chosen = <Chip tall label={`${role.label} selected`} icon={role.icon} tone="primary" style={{ alignSelf: narrow ? 'flex-start' : 'center' }} />;

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false); // the restaurant asks this role for a one-time code
  const several = useStart(codeWanted);
  const known = useStart((s) => s.known);
  const [code, setCode] = useState(null); // the restaurant's code, once the server has asked for it
  const [codeError, setCodeError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [unreachable, setUnreachable] = useState(false); // no answer from the server: not a wrong ID or password
  const [slow, setSlow] = useState(false); // no answer yet after a few seconds
  const server = useServer((s) => s.url);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const shake = useRef(new Animated.Value(0)).current;

  const lockLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));

  // Tick once a second while locked so the countdown moves.
  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= lockedUntil) setLockedUntil(0);
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  if (!role) return <Redirect href="/role" />;

  const shakeOnce = () => {
    if (isStill()) return;
    const step = (toValue) => Animated.timing(shake, { toValue, duration: 50, useNativeDriver: Platform.OS !== 'web' });
    Animated.sequence([step(8), step(-8), step(6), step(-6), step(0)]).start();
  };

  const submit = async () => {
    if (busy || lockLeft) return;
    if (code !== null && code.length < 6) {
      setCodeError('Type the six digits of your restaurant');
      return shakeOnce();
    }
    if (needOtp && otp.length < 6) {
      setError('Enter the 6-digit code');
      return shakeOnce();
    }
    if (!loginId.trim() || !password) {
      setError('Enter your ID and password');
      return shakeOnce();
    }
    setError(null);
    setCodeError(null);
    setUnreachable(false);
    setBusy(true);
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    try {
      await useAuth.getState().login({ restaurant: code ?? undefined, loginId: loginId.trim(), password, role: role.key, otp: needOtp ? otp : undefined });
      toast(`Signed in as ${useAuth.getState().user.name}`);
      router.replace(homeFor(useAuth.getState().user.role));
    } catch (err) {
      // The same Staff ID is known in two restaurants, or this device's restaurant is gone: what was
      // typed stays, and the code is asked for.
      if (err.code === 'restaurant_needed' || err.code === 'no_restaurant') {
        setCode(code ?? '');
        setCodeError(err.code === 'no_restaurant' && code ? err.message : null);
        return;
      }
      if (err.code === 'otp_required') {
        // Password accepted; this role also needs a code. Keep the password and ask for the code.
        setNeedOtp(true);
        setError(null);
        return;
      }
      if (err.code === 'wrong_otp') {
        setOtp('');
        setError(err.message);
        return shakeOnce();
      }
      if (err.code === 'locked') {
        setNow(Date.now());
        setLockedUntil(Date.now() + (err.data.retryAfter || 60) * 1000);
        setError(null);
      } else if (err.status === 0) {
        setUnreachable(true);
        setError(
          mayBeAsleep(server)
            ? err.message
            : `No answer from the server at ${shortAddress(server)}. Check that this device is on the same Wi-Fi as the server, or change the address below.`
        );
      } else {
        setError(err.message);
      }
      if (err.status !== 0) {
        setPassword('');
        shakeOnce();
      }
    } finally {
      clearTimeout(slowTimer);
      setSlow(false);
      setBusy(false);
    }
  };

  // What is wrong stands under the last field; the fields it may be about have a red ring.
  const message = lockLeft ? `Too many wrong tries. Try again in ${countdown(lockLeft)}` : unreachable ? null : error;
  const codeWrong = needOtp && !lockLeft && !!message;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/role'));

  return (
    <Screen
      narrow
      header={
        <GuestHeader
          title="Welcome back"
          subtitle={several && known ? `Your Staff ID and password for ${known.name}.` : 'Use your team credentials to continue.'}
          right={narrow ? null : chosen}
          back
          onBack={back}
          trail={several ? [{ label: 'Welcome', href: '/start' }, { label: 'Your role', onPress: back }, { label: 'Sign In' }] : [{ label: 'Welcome', icon: 'home', onPress: back }, { label: 'Sign In', icon: 'login' }]}
        />
      }
    >
      {narrow ? <View style={{ paddingHorizontal: 4, paddingBottom: 10 }}>{chosen}</View> : null}
      <Animated.View style={{ gap: 18, paddingTop: 8, transform: [{ translateX: shake }] }}>
        {code !== null ? (
          <View style={{ gap: 6 }}>
            <Label color="text" style={{ paddingHorizontal: 4 }}>
              Restaurant code
            </Label>
            <CodeField value={code} onChange={(digits) => { setCode(digits); setCodeError(null); }} disabled={busy} autoFocus error={codeError} hint="Several restaurants are on this server. Your manager has the six digits of yours." />
          </View>
        ) : null}
        <TextField
          label="Staff ID"
          icon="account-outline"
          value={loginId}
          onChangeText={setLoginId}
          placeholder="e.g. W-104"
          autoCapitalize="characters"
          error={!!message && !codeWrong}
          editable={!busy}
          returnKeyType="next"
        />
        <TextField
          label="Password"
          icon="lock-outline"
          secure
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          error={codeWrong ? undefined : message ?? undefined}
          editable={!busy}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {needOtp ? (
          <TextField
            label="One-time code"
            icon="key-outline"
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/[^0-9]/g, ''))}
            placeholder="6 digits"
            keyboardType="number-pad"
            maxLength={6}
            error={codeWrong ? message : undefined}
            hint="Ask your manager or admin for a code. They make it on their Staff screen; it works once, for 10 minutes."
            editable={!busy}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        ) : null}
      </Animated.View>

      {unreachable && error ? <Notice tone="error" icon="wifi-off" title="Cannot reach the server" text={error} style={{ marginTop: 18 }} /> : null}

      <Button title="Sign In" onPress={submit} loading={busy} disabled={!!lockLeft} style={{ marginTop: 24 }} />

      {slow ? (
        <Small center accessibilityLiveRegion="polite" style={{ marginTop: 12 }}>
          {mayBeAsleep(server) ? 'The server is waking up. The first sign-in of the day can take about a minute.' : `Still trying ${shortAddress(server)}…`}
        </Small>
      ) : null}

      {unreachable ? (
        <ServerLine
          style={{ marginTop: 8 }}
          onSaved={() => {
            setUnreachable(false);
            setError(null);
          }}
        />
      ) : null}

      <View style={{ alignItems: 'center', paddingTop: 10 }}>
        <Button title="Need help signing in?" variant="link" onPress={() => toast(role.key === 'admin' ? 'Another admin can give you a new password. If you are the only one, ask the person who gave you POTKO.' : 'Ask your manager to reset your password', { icon: 'account-question-outline', duration: role.key === 'admin' ? 7000 : 4000 })} />
      </View>
    </Screen>
  );
}
