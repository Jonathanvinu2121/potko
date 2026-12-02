import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { BottomSheet } from './BottomSheet';
import { Txt, Title, Small } from './Txt';
import { Icon } from './Icon';
import { Button } from './Button';
import { IconTile } from './Picture';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']];

// Manager verification: the PIN pad shown before anything sensitive is approved.
// onSubmit(pin) does the work and may throw: the message is shown here (wrong PIN, tries left,
// locked for a while) and the PIN is cleared so it can be typed again. Nothing is approved
// until the server has checked the PIN.
//   onForgot  optional: shows "Forgot PIN?" and is called when it is tapped
export function PinSheet({ visible, title = 'Manager Verification', text = 'Enter your PIN to approve this request', confirmLabel = 'Verify & Approve', onSubmit, onClose, onForgot }) {
  const t = useTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const short = useWindowDimensions().height < 700; // every key is seen without scrolling

  useEffect(() => {
    if (!visible) return;
    setPin('');
    setError(null);
    setBusy(false);
  }, [visible]);

  const press = (key) => {
    setError(null);
    if (key === 'back') setPin((p) => p.slice(0, -1));
    else if (pin.length < 4) setPin((p) => p + key);
  };

  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(pin);
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
          <IconTile icon="shield-check-outline" tone="primary" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Title accessibilityRole="header">{title}</Title>
            <Small>{text}</Small>
          </View>
          <Pressable
            onPress={onClose}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => ({ width: 44, height: 44, marginTop: -6, marginRight: -10, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}
          >
            <Icon name="close" color="textSecondary" />
          </Pressable>
        </View>
      }
      footer={<Button title={confirmLabel} disabled={pin.length < 4} loading={busy} onPress={submit} />}
    >
      <View style={{ alignItems: 'center' }}>
        <Txt weight={600} center style={{ paddingTop: short ? 0 : 6 }}>
          Enter your 4-digit PIN
        </Txt>
        <View accessible accessibilityLabel={`PIN, ${pin.length} of 4 digits entered`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, paddingTop: short ? 8 : 14, paddingBottom: short ? 2 : 8 }}>
          {[0, 1, 2, 3].map((i) => {
            const on = i < pin.length;
            return <View key={i} style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: error ? t.c.error : on ? t.c.ink : t.c.off, backgroundColor: on ? t.c.ink : 'transparent' }} />;
          })}
        </View>
        {error ? (
          <View style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt weight={600} color="error" center accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Txt>
          </View>
        ) : onForgot ? (
          <Button title="Forgot PIN?" variant="link" quiet onPress={onForgot} />
        ) : (
          <View style={{ height: 14 }} />
        )}

        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: short ? 6 : 10, paddingTop: short ? 0 : 4 }}>
          {ROWS.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 10, width: '100%', maxWidth: 330 }}>
              {row.map((key) =>
                key === '' ? (
                  <View key="none" style={{ flex: 1 }} />
                ) : (
                  <Pressable
                    key={key}
                    onPress={() => press(key)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={key === 'back' ? 'Delete' : key}
                    style={({ pressed }) => [
                      { flex: 1, height: short ? 46 : 60, alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: pressed ? t.c.fill2 : t.c.fill, transform: [{ scale: pressed ? 0.96 : 1 }] },
                      t.outline,
                    ]}
                  >
                    {key === 'back' ? (
                      <Icon name="backspace-outline" />
                    ) : (
                      <Txt size={22} weight={600} tabular>
                        {key}
                      </Txt>
                    )}
                  </Pressable>
                )
              )}
            </View>
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}
