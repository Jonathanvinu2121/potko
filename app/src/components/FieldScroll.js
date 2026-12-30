import { ScrollView } from 'react-native';
import { useKeepInputVisible } from '../lib/keyboard';

// A panel that scrolls on its own and has fields in it. The field being typed in stays whole above the
// on-screen keyboard (a wide tablet has one too), and a tap on a button counts while it is open.
//   scroller   a ref, for a panel that its owner scrolls as well
export function FieldScroll({ scroller, onScroll, onLayout, ...props }) {
  const keep = useKeepInputVisible({ into: scroller });
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      {...props}
      {...keep}
      onScroll={(e) => {
        keep.onScroll(e);
        onScroll?.(e);
      }}
      onLayout={(e) => {
        keep.onLayout(e);
        onLayout?.(e);
      }}
    />
  );
}
