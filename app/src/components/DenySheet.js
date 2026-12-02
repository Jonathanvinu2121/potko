import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { BottomSheet } from './BottomSheet';
import { SheetButtons } from './ConfirmSheet';
import { Chip } from './Chip';
import { Button } from './Button';
import { TextField } from './TextField';
import { Check } from './Lists';

const REASONS = [
  { key: 'out_of_stock', label: 'Out of stock' },
  { key: 'too_busy', label: 'Kitchen too busy' },
  { key: 'other', label: 'Other' },
];

// The chef's "Deny items" sheet, in two steps.
//   Step 1  "What can't you make?"  tick the dishes. Everything not ticked is accepted.
//   Step 2  "Why?"                  one reason for all ticked dishes, plus an optional note.
// items: the dishes that can still be denied (new, or accepted and not started).
// onSubmit({ itemIds, reason, note }) does the work; the sheet shows it as busy until it settles.
export function DenySheet({ visible, items, onClose, onSubmit }) {
  const t = useTheme();
  const [step, setStep] = useState(1);
  const [ticked, setTicked] = useState([]);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Start clean every time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setStep(1);
    setTicked([]);
    setReason(null);
    setNote('');
    setBusy(false);
  }, [visible]);

  const all = items.length > 0 && ticked.length === items.length;
  const toggle = (id) => setTicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const share = async () => {
    setBusy(true);
    try {
      await onSubmit({ itemIds: ticked, reason, note: note.trim() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      flush={step === 1}
      title={step === 2 ? 'Why?' : all ? 'Can’t take this order' : 'What can’t you make?'}
      subtitle={step === 1 ? 'Tick what you can’t make. Everything else is accepted.' : `One reason for ${ticked.length === 1 ? 'this item' : `all ${ticked.length} items`}. The waiter sees it straight away.`}
      footer={
        step === 1 ? (
          <SheetButtons onCancel={onClose}>
            <Button title={all ? 'Deny Whole Order' : `Next (${ticked.length})`} disabled={ticked.length === 0} onPress={() => setStep(2)} />
          </SheetButtons>
        ) : (
          <SheetButtons cancel="Back" onCancel={() => setStep(1)} disabled={busy}>
            <Button title="Share with Waiter" disabled={!reason} loading={busy} onPress={share} />
          </SheetButtons>
        )
      }
    >
      {step === 1 ? (
        <View style={{ paddingHorizontal: 4 }}>
          {items.map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <View style={{ height: t.hair, marginLeft: 56, marginRight: 16, backgroundColor: t.c.line }} /> : null}
              <Check label={`${item.qty}× ${item.name_snapshot}`} sub={item.size || undefined} checked={ticked.includes(item.id)} onChange={() => toggle(item.id)} />
            </View>
          ))}
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((r) => (
              <Chip key={r.key} label={r.label} selected={reason === r.key} onPress={() => setReason(r.key)} />
            ))}
          </View>
          <TextField
            label="Note for the waiter"
            optional
            icon="note-text-outline"
            value={note}
            onChangeText={setNote}
            placeholder="e.g. back in 20 minutes"
            autoCapitalize="sentences"
            maxLength={200}
            editable={!busy}
          />
        </>
      )}
    </BottomSheet>
  );
}
