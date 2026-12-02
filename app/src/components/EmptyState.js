import { View } from 'react-native';
import { Txt, Title } from './Txt';
import { Art } from './Art';

// Shown wherever a list has nothing in it yet, e.g. "Nothing ready yet": a drawing, what is so, and
// what to do about it.
//   art       plate, pot, slip, table, find, people, dome or broken
//   compact   less air around it (inside a block)
//   children  a button under the words
export function EmptyState({ art = 'plate', title, text, compact, children }) {
  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: compact ? 'flex-start' : 'center', paddingHorizontal: 28, paddingTop: compact ? 12 : 24, paddingBottom: compact ? 16 : 56 }}>
      <Art name={art} />
      <Title center accessibilityRole="header" style={{ marginTop: 18 }}>
        {title}
      </Title>
      {text ? (
        <Txt color="textSecondary" center style={{ maxWidth: 320, marginTop: 6 }}>
          {text}
        </Txt>
      ) : null}
      {children ? <View style={{ marginTop: 18, alignSelf: 'stretch', alignItems: 'center' }}>{children}</View> : null}
    </View>
  );
}
