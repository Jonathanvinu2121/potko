import { View } from 'react-native';
import { orderTags } from '../lib/orders';
import { Chip } from './Chip';
import { StateWord } from './Rows';

// The state of an order in a row of words (see orderTags). Each has words of its own, so the colour
// is never the only signal.
//   chips  as labels (the top of an order's page); without: a dot and words (a row in a list)
//   max    show at most this many, then "+2"
export function OrderTags({ order, max = 6, chips, style }) {
  const tags = orderTags(order);
  const shown = tags.slice(0, max);
  const rest = tags.length - shown.length;
  return (
    <View accessible accessibilityLabel={`Status: ${tags.map((x) => x.label).join(', ')}`} style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: chips ? 8 : 14, rowGap: chips ? 8 : 2 }, style]}>
      {shown.map((tag) =>
        chips ? (
          <Chip key={tag.key} label={tag.label} tone={tag.tone} tall />
        ) : (
          <StateWord key={tag.key} tone={tag.tone}>
            {tag.label}
          </StateWord>
        )
      )}
      {rest > 0 ? chips ? <Chip label={`+${rest}`} tall /> : <StateWord>{`+${rest}`}</StateWord> : null}
    </View>
  );
}
