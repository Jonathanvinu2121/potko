import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../../../src/store/auth';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { Pair, SettingsScreen, useAfterSave } from '../../../../src/components/SettingsScreen';
import { Txt } from '../../../../src/components/Txt';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { Notice } from '../../../../src/components/Feedback';
import { IconTile } from '../../../../src/components/Picture';

const digits = (text) => text.replace(/[^0-9]/g, '');

// Settings > Manager PIN: the PIN typed to approve a discount, cancellation, void or refund.
// Changing it needs the current PIN; someone who forgot it proves who they are with their password.
export default function ManagerPin() {
  const afterSave = useAfterSave();
  const hasPin = useAuth((s) => s.user?.has_pin);
  const [byPassword, setByPassword] = useState(!hasPin);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const mismatch = again.length >= pin.length && again !== pin && again.length > 0;
  const ready = current.length >= (byPassword ? 1 : 4) && pin.length === 4 && again === pin;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/me/pin', { method: 'POST', body: byPassword ? { password: current, pin } : { currentPin: current, pin } });
      await useAuth.getState().refresh();
      toast(hasPin ? 'Manager PIN updated' : 'Manager PIN set', { tone: 'success' });
      setCurrent('');
      setPin('');
      setAgain('');
      setByPassword(false);
      afterSave();
    } catch (err) {
      setError(err.message);
      setCurrent('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsScreen title="Manager PIN" action={{ title: hasPin ? 'Update PIN' : 'Set PIN', disabled: !ready, loading: busy, onPress: save }}>
      <View style={{ gap: 18 }}>
        <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 20 }}>
          <IconTile icon="lock-outline" tone="primary" size={72} />
          <Txt color="textSecondary" center>
            Your Manager PIN is asked for sensitive actions: approving a discount, a cancellation, a void or a refund.
          </Txt>
        </View>

        {error ? <Notice tone="error" icon="alert-outline" text={error} /> : null}
        {!hasPin ? <Notice tone="warning" icon="alert-outline" text="You have no PIN yet, so you cannot approve requests. Enter your account password to set one." /> : null}

        <View style={{ gap: 6 }}>
          {byPassword ? (
            <TextField label="Your account password" icon="lock-outline" secure value={current} onChangeText={setCurrent} placeholder="Password" maxLength={60} />
          ) : (
            <TextField label="Current PIN" icon="lock-outline" secure value={current} onChangeText={(v) => setCurrent(digits(v))} placeholder="Enter current PIN" keyboardType="number-pad" maxLength={6} />
          )}
          {hasPin ? (
            <Button
              title={byPassword ? 'I remember my PIN' : 'Forgot your PIN? Use your password'}
              variant="link"
              onPress={() => { setByPassword(!byPassword); setCurrent(''); setError(null); }}
              style={{ alignSelf: 'center' }}
            />
          ) : null}
        </View>
        <Pair>
          <TextField label="New PIN" icon="shield-key-outline" secure value={pin} onChangeText={(v) => setPin(digits(v))} placeholder="4 digits" keyboardType="number-pad" maxLength={4} />
          <TextField label="Confirm New PIN" icon="shield-key-outline" secure value={again} onChangeText={(v) => setAgain(digits(v))} placeholder="Type it again" keyboardType="number-pad" maxLength={4} error={mismatch ? 'The two PINs are not the same.' : undefined} />
        </Pair>
        <Notice text="Use 4 digits that are easy for you to remember and hard for others to guess. Never share it: every approval is recorded under your name. Five wrong tries lock the PIN for a while." />
      </View>
    </SettingsScreen>
  );
}
