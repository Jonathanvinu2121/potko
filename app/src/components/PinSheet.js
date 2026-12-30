import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { money } from '../lib/format';
import { useDesk } from '../lib/desk';
import { useNumberKeys } from '../lib/useNumberKeys';
import { BottomSheet, Dialog } from './BottomSheet';
import { Txt, Title, Small } from './Txt';
import { Glyph } from './Glyph';
import { Button } from './Button';
import { DeskButton, DeskLink, PeachTile } from './Desk';

const LENGTH = 4;
const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'back']];
const DESK_ROWS = [...ROWS.slice(0, 3), ['clear', '0', 'back']];
const NAMES = { back: 'Delete', clear: 'Clear' };

// The PIN as it is typed, what is wrong with it, and sending it. A wrong PIN is cleared so it can be
// typed again.
function usePin(visible, onSubmit) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPin('');
    setError(null);
    setBusy(false);
  }, [visible]);

  const press = (key) => {
    if (busy) return;
    setError(null);
    if (key === 'clear') setPin('');
    else if (key === 'back') setPin((p) => p.slice(0, -1));
    else setPin((p) => (p.length < LENGTH ? p + key : p));
  };
  const submit = async () => {
    if (busy || pin.length < LENGTH) return;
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

  useNumberKeys({ on: visible, onKey: press, onEnter: submit });

  return { pin, error, busy, press, submit };
}

function Dots({ count, wrong, gap }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`PIN, ${count} of ${LENGTH} digits entered`} style={{ flexDirection: 'row', justifyContent: 'center', gap }}>
      {Array.from({ length: LENGTH }, (_, i) => {
        const on = i < count;
        return <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: on ? 0 : 2, borderColor: wrong ? t.c.error : t.c.floorDot, backgroundColor: on ? t.c.primary : t.c.card }} />;
      })}
    </View>
  );
}

// The manager PIN, asked before anything sensitive is approved (board M7, "Enter your PIN"; on a
// desktop the board Admin approvals PIN).
// onSubmit(pin) does the work and may throw: the message is shown here (wrong PIN, tries left,
// locked for a while). Nothing is approved until the server has checked the PIN.
//   text      what the PIN approves: "To approve 10% discount on Table 10"
//   summary   optional { glyph, title, from, to }: the bill it changes, ₹861 → ₹775
//   onForgot  optional: shows "Forgot PIN?" and is called when it is tapped
export function PinSheet(props) {
  const { visible, title = 'Enter your PIN', text = 'To approve this request', summary, confirmLabel = 'Approve', onSubmit, onClose, onForgot } = props;
  const desk = useDesk();
  const t = useTheme();
  const entry = usePin(visible, onSubmit);
  const { pin, error, busy, press, submit } = entry;
  const short = useWindowDimensions().height < 700; // every key is seen without scrolling
  if (desk) return <DeskPin {...props} {...entry} text={text} confirmLabel={confirmLabel} />;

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
          <Button title={confirmLabel} disabled={pin.length < LENGTH} loading={busy} onPress={submit} style={{ flex: 202 }} />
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
        <View style={{ paddingTop: short ? 0 : 10, paddingBottom: error ? 4 : short ? 10 : 22 }}>
          <Dots count={pin.length} wrong={!!error} gap={16} />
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
                    dataSet={{ key }}
                    accessibilityRole="button"
                    accessibilityLabel={NAMES[key] ?? key}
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

// On a desktop: a card of its own in the middle, with what is approved in a box above the numbers.
function DeskPin({ visible, title = 'Enter manager PIN', text, summary, confirmLabel, onClose, onForgot, pin, error, busy, press, submit }) {
  const t = useTheme();
  const low = useWindowDimensions().height < 760; // the whole card is seen without scrolling
  const key = low ? 50 : 60;
  return (
    <Dialog visible={visible} onClose={busy ? () => {} : onClose} label={title} style={{ paddingTop: low ? 22 : 28, paddingHorizontal: 28, paddingBottom: 24, gap: low ? 14 : 18, alignItems: 'center' }}>
      {low ? null : <PeachTile glyph="shield-check" size={60} radius={18} mark={28} />}
      <View style={{ gap: 6, alignItems: 'center' }}>
        <Txt size={24} weight={600} center accessibilityRole="header">{title}</Txt>
        <Txt size={14} weight={500} color="textMid" center>{text}</Txt>
      </View>
      {summary ? (
        <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: t.c.line, backgroundColor: t.c.background }}>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Txt size={15} weight={600} numberOfLines={1}>{summary.title}</Txt>
            {summary.from != null ? <Txt size={13} weight={500} color="textSecondary" tabular>{summary.to != null ? `Now ${money(summary.from)}` : money(summary.from)}</Txt> : null}
          </View>
          {summary.to != null ? <Txt size={20} weight={600} tabular>{money(summary.to)}</Txt> : null}
        </View>
      ) : null}
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Dots count={pin.length} wrong={!!error} gap={14} />
        <View style={{ minHeight: 18, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {error ? (
            <Txt size={12} weight={600} color="errorText" center accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Txt>
          ) : (
            <>
              <Txt size={12} weight={500} color="textSecondary">{LENGTH}-digit PIN</Txt>
              {onForgot ? <DeskLink title="Forgot it?" size={12} onPress={onForgot} /> : null}
            </>
          )}
        </View>
      </View>
      <View style={{ alignSelf: 'stretch', gap: low ? 8 : 10 }}>
        {DESK_ROWS.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 10 }}>
            {row.map((k) => (
              <Pressable
                key={k}
                onPress={() => press(k)}
                disabled={busy}
                dataSet={{ key: k }}
                accessibilityRole="button"
                accessibilityLabel={NAMES[k] ?? k}
                style={({ pressed, hovered }) => ({ flex: 1, height: key, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: t.name === 'contrast' ? t.c.border : t.c.line, backgroundColor: pressed ? t.c.fill2 : hovered ? t.c.fill : t.c.background, transform: [{ scale: pressed ? 0.97 : 1 }] })}
              >
                {k === 'back' ? <Glyph name="backspace" size={22} color="text" /> : <Txt size={k === 'clear' ? 15 : 22} weight={600} tabular>{NAMES[k] ?? k}</Txt>}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <View style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 12, marginTop: 4 }}>
        <DeskButton tall title="Cancel" disabled={busy} onPress={onClose} style={{ flex: 1 }} />
        <DeskButton tall variant="primary" title={confirmLabel === 'Approve' ? 'Confirm approval' : confirmLabel} disabled={pin.length < LENGTH} busy={busy} onPress={submit} style={{ flex: 1.4 }} />
      </View>
    </Dialog>
  );
}
