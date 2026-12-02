import { View } from 'react-native';
import { useTheme } from '../theme';
import { Txt, Small } from './Txt';

// The bottom bar of a screen that counts something: what has been chosen at the left, a fine line,
// and the button at the right.
//   title  "3 items", or what there is to say when there is nothing yet
//   sub    a line under it: an amount
export function DockBar({ title, sub, quiet, children }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View accessible accessibilityLabel={[title, sub].filter(Boolean).join(', ')} style={{ flex: 1, minWidth: 0, paddingLeft: 4 }}>
        <Txt size={17} weight={quiet ? 500 : 600} tabular>
          {title}
        </Txt>
        {sub ? <Small tabular>{sub}</Small> : null}
      </View>
      <View style={{ width: 1, alignSelf: 'stretch', marginVertical: 4, backgroundColor: t.c.fill2 }} />
      <View style={{ minWidth: 156 }}>{children}</View>
    </View>
  );
}
