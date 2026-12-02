import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { SheetButtons } from './ConfirmSheet';
import { Chip } from './Chip';
import { Button } from './Button';
import { TextField } from './TextField';

// Asks for a reason before a request goes to the manager (cancel a cooking dish, a bigger discount).
//   reasons      quick choices shown as chips
//   onSubmit     receives the reason as one line of text; the sheet shows busy until it settles
//   optional     the request may be sent with no reason at all
//   destructive  the button is red (Reject)
export function ReasonSheet({ visible, title, text, reasons = [], submitLabel = 'Send to manager', optional, destructive, onSubmit, onClose }) {
  const [picked, setPicked] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPicked(null);
    setNote('');
    setBusy(false);
  }, [visible]);

  const reason = [picked, note.trim()].filter(Boolean).join(' — ');

  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(reason);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      title={title}
      subtitle={text}
      footer={
        <SheetButtons onCancel={onClose} disabled={busy}>
          <Button title={submitLabel} variant={destructive ? 'destructive' : 'primary'} disabled={!reason && !optional} loading={busy} onPress={submit} />
        </SheetButtons>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 6 }}>
        {reasons.map((r) => (
          <Chip key={r} label={r} selected={picked === r} onPress={() => setPicked(picked === r ? null : r)} />
        ))}
      </View>
      <TextField icon="note-text-outline" value={note} onChangeText={setNote} placeholder="Add a note (optional)" autoCapitalize="sentences" maxLength={150} editable={!busy} />
    </BottomSheet>
  );
}
