import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { money } from '../lib/format';
import { BottomSheet } from './BottomSheet';
import { Txt, Title, Small } from './Txt';
import { Glyph } from './Glyph';
import { Button } from './Button';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']];

// The manager PIN, asked before anything sensitive is approved (board M7, "Enter your PIN").
// onSubmit(pin) does the work and may throw: the message is shown here (wrong PIN, tries left,
// locked for a while) and the PIN is cleared so it can be typed again. Nothing is approved
// until the server has checked the PIN.
//   text      what the PIN approves: "To approve 10% discount on Table 10"
//   summary   optional { glyph, title, from, to }: the bill it changes, ₹861 → ₹775
//   onForgot  optional: shows "Forgot PIN?" and is called when it is tapped
export function PinSheet({ visible, title = 'Enter your PIN', text = 'To approve this request', summary, confirmLabel = 'Approve', onSubmit, onClose, onForgot }) {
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
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Title accessibilityRole="header">{title}</Title>
            <Small>{text}</Small>
          </View>
          {onForgot ? <Button title="Forgot PIN?" variant="link" small disabled={busy} onPress={onForgot} style={{ marginTop: 2 }} /> : null}
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} style={{ flex: 138 }} />
          <Button title={confirmLabel} disabled={pin.length < 4} loading={busy} onPress={submit} style={{ flex: 202 }} />
        </View>
      }
    >
      {summary ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.c.background }}>
          <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
            <Glyph name={summary.glyph ?? 'receipt'} size={16} color="primary" />
          </View>
          <Txt size={14} weight={600} numberOfLines={1} style={{ flex: 1 }}>
            {summary.title}
          </Txt>
          {summary.from != null ? (
            <Txt size={14} weight={500} color="textSecondary" tabular style={{ textDecorationLine: 'line-through' }}>
              {money(summary.from)}
            </Txt>
          ) : null}
          {summary.to != null ? (
            <Txt size={15} weight={600} tabular>
              {money(summary.to)}
            </Txt>
          ) : null}
        </View>
      ) : null}

      <View style={{ alignItems: 'center' }}>
        <View accessible accessibilityLabel={`PIN, ${pin.length} of 4 digits entered`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, paddingTop: short ? 0 : 10, paddingBottom: error ? 4 : short ? 10 : 22 }}>
          {[0, 1, 2, 3].map((i) => {
            const on = i < pin.length;
            return <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: on ? 0 : 2, borderColor: error ? t.c.error : t.c.floorDot, backgroundColor: on ? t.c.primary : t.c.card }} />;
          })}
        </View>
        {error ? (
          <View style={{ minHeight: 40, justifyContent: 'center' }}>
            <Txt weight={600} color="error" center accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Txt>
          </View>
        ) : null}

        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: short ? 6 : 10 }}>
          {ROWS.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 10, width: '100%', maxWidth: 350 }}>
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
                      { flex: 1, height: short ? 46 : 58, alignItems: 'center', justifyContent: 'center', borderRadius: 16, transform: [{ scale: pressed ? 0.96 : 1 }] },
                      key === 'back' ? { backgroundColor: pressed ? t.c.fill : 'transparent' } : [{ backgroundColor: pressed ? t.c.fill2 : t.c.fill }, t.outline],
                    ]}
                  >
                    {key === 'back' ? (
                      <Glyph name="backspace" size={24} color="text" />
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
