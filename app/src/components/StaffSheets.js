// Sheets used on the staff list and a person's profile.
import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { api } from '../lib/api';
import { staffId } from '../lib/format';
import { toast } from '../store/toast';
import { BottomSheet } from './BottomSheet';
import { SheetButtons } from './ConfirmSheet';
import { Button } from './Button';
import { TextField } from './TextField';
import { Txt } from './Txt';
import { Notice } from './Feedback';

// A manager sets a new password for someone who forgot theirs. Nothing is sent by SMS or email:
// the manager tells the person. Every device they were signed in on is signed out.
export function ResetPasswordSheet({ person, onClose, onDone }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState(null);
  if ((person?.id ?? null) !== seen) {
    setSeen(person?.id ?? null);
    setPassword('');
  }

  const save = async () => {
    setBusy(true);
    try {
      await api(`/users/${person.id}`, { method: 'PATCH', body: { password } });
      toast(`New password set for ${person.name}`, { tone: 'success' });
      onClose();
      onDone?.();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={!!person}
      onClose={busy ? () => {} : onClose}
      title="Reset Password"
      subtitle={`Set a new password for ${person?.name ?? ''}. Their Staff ID stays ${staffId(person?.login_id)}.`}
      footer={
        <SheetButtons onCancel={onClose} disabled={busy}>
          <Button title="Set Password" disabled={password.length < 6} loading={busy} onPress={save} />
        </SheetButtons>
      }
    >
      <TextField label="New Password" icon="lock-outline" secure value={password} onChangeText={setPassword} placeholder="At least 6 characters" maxLength={60} />
      <Notice text="They are signed out on every device and sign in again with the new password. Tell them the password yourself: it is not sent anywhere." />
    </BottomSheet>
  );
}

// A one-time login code, for restaurants that ask for one at sign-in. Shown once, valid 10 minutes.
export function LoginCodeSheet({ code, onClose }) {
  const t = useTheme();
  const digits = String(code?.code ?? '');
  return (
    <BottomSheet
      visible={!!code}
      onClose={onClose}
      title="One-time login code"
      subtitle={`Read this code to ${code?.name ?? ''}. They type it after their password. It works once, for ${code?.validMinutes ?? ''} minutes.`}
      footer={<Button title="Done" onPress={onClose} />}
    >
      <View style={[{ paddingVertical: 14, borderRadius: t.radius.card, backgroundColor: t.c.fill }, t.outline]}>
        {/* Read out in two halves, so it is written that way: 482 170 */}
        <Txt size={46} weight={700} center tabular selectable numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={digits.split('').join(' ')} style={{ letterSpacing: 4 }}>
          {digits.length === 6 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits}
        </Txt>
      </View>
    </BottomSheet>
  );
}
