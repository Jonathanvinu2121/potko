import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { plural } from '../lib/format';
import { changesOf } from '../lib/kitchen';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { TextField } from './TextField';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// The reasons the server knows (see server/src/ws/chef.js).
const REASONS = [
  { key: 'out_of_stock', label: 'Out of stock' },
  { key: 'item_unavailable', label: 'Item unavailable' },
  { key: 'kitchen_closing', label: 'Kitchen closing' },
  { key: 'other', label: 'Other' },
];

// A dish to tick: a white card, peach with an orange edge once ticked.
function DishCheck({ item, checked, onPress }) {
  const t = useTheme();
  const changes = changesOf(item);
  const name = `${item.qty}× ${item.name_snapshot}${item.size ? ` (${item.size})` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={name}
      accessibilityState={{ checked }}
      aria-checked={checked}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: 61,
          paddingVertical: 12,
          paddingHorizontal: checked ? 13 : 14,
          borderRadius: 16,
          borderWidth: checked ? 2 : 1,
          borderColor: checked ? t.c.primary : t.c.cardLine,
          backgroundColor: checked ? t.c.primaryTint : pressed ? t.c.fill : t.c.card,
        },
        t.outline,
      ]}
    >
      <View style={{ width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: checked ? 0 : 2, borderColor: t.c.headSoft, backgroundColor: checked ? t.c.primary : t.c.card }}>
        {checked ? <Glyph name="check" size={14} color="onPrimary" stroke={3} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={14} weight={600}>
          {name}
        </Txt>
        <Txt size={12} weight={500} color="textSecondary">
          {changes || 'No customisation'}
        </Txt>
      </View>
    </Pressable>
  );
}

// A reason: a white pill, black once chosen.
function ReasonChip({ label, selected, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      aria-checked={selected}
      style={({ pressed }) => [
        { height: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', borderWidth: selected ? 0 : 1, borderColor: t.c.cardLine, backgroundColor: selected ? t.c.ink : pressed ? t.c.fill : t.c.card },
        t.outline,
      ]}
    >
      <Txt size={13} weight={selected ? 600 : 500} color={selected ? 'onInk' : 'text'}>
        {label}
      </Txt>
    </Pressable>
  );
}

// The chef's "Deny items" sheet, in one step, as the board draws it: tick the dishes that can't be
// made (everything not ticked is accepted), pick one reason for all of them, and deny. "Out of
// stock" is chosen to begin with. A note for the waiter is optional; it opens by itself for Other.
// items: the dishes that can still be denied (new, or accepted and not started).
// onSubmit({ itemIds, reason, note }) does the work; the sheet shows it as busy until it settles.
export function DenySheet({ visible, items, onClose, onSubmit }) {
  const [ticked, setTicked] = useState([]);
  const [reason, setReason] = useState('out_of_stock');
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Start clean every time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setTicked([]);
    setReason('out_of_stock');
    setNoting(false);
    setNote('');
    setBusy(false);
  }, [visible]);

  const all = items.length > 0 && ticked.length === items.length;
  const toggle = (id) => setTicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const ticks = items.filter((i) => ticked.includes(i.id)).reduce((n, i) => n + (Number(i.qty) || 1), 0);

  const deny = async () => {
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
      divided
      title="What can’t you make?"
      subtitle={all ? 'The whole order will be denied' : 'The rest will be accepted'}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 18 }} />
          <Button
            title={ticked.length === 0 ? 'Tick what you can’t make' : all && items.length > 1 ? 'Deny whole order' : `Deny ${plural(ticks, 'item')}`}
            disabled={ticked.length === 0 || !reason}
            loading={busy}
            onPress={deny}
            style={{ flex: 1, minHeight: 52, borderRadius: 16 }}
          />
        </View>
      }
    >
      <View style={{ gap: 8 }}>
        {items.map((item) => (
          <DishCheck key={item.id} item={item} checked={ticked.includes(item.id)} onPress={() => toggle(item.id)} />
        ))}
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Reason" style={{ gap: 8, paddingTop: 6 }}>
        <Txt size={15} weight={600}>
          Reason
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REASONS.map((r) => (
            <ReasonChip key={r.key} label={r.label} selected={reason === r.key} onPress={() => setReason(r.key)} />
          ))}
        </View>
      </View>

      {noting || reason === 'other' ? (
        <TextField
          label="Note for the waiter"
          optional
          value={note}
          onChangeText={setNote}
          placeholder="e.g. back in 20 minutes"
          autoCapitalize="sentences"
          maxLength={200}
          editable={!busy}
        />
      ) : (
        <Pressable onPress={() => setNoting(true)} accessibilityRole="button" hitSlop={4} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
          <Glyph name="plus" size={16} color="orangeInk" stroke={2.4} />
          <Txt size={13} weight={600} color="orangeInk">
            Add a note for the waiter
          </Txt>
        </Pressable>
      )}
    </BottomSheet>
  );
}
