import { View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';

// The two buttons at the end of a sheet: a quiet one that closes it and the one that does it.
//   children  the main button (or more than one)
export function SheetButtons({ cancel = 'Cancel', onCancel, disabled, children }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10 }}>
      <Button title={cancel} variant="secondary" disabled={disabled} onPress={onCancel} style={{ paddingHorizontal: 24 }} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

// Asks "are you sure?" before something that cannot be undone (remove a sent dish, close a table).
// Routine actions never use this: they just happen and say so in a toast.
//   blocked  it cannot be done; the text says why
export function ConfirmSheet({ visible, title, text, confirmLabel, destructive, blocked, busy, onConfirm, onClose, children }) {
  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => {} : onClose}
      title={title}
      subtitle={text}
      footer={
        <SheetButtons onCancel={onClose} disabled={busy}>
          <Button title={confirmLabel} variant={destructive ? 'destructive' : 'primary'} disabled={blocked} loading={busy} onPress={onConfirm} />
        </SheetButtons>
      }
    >
      {children}
    </BottomSheet>
  );
}
