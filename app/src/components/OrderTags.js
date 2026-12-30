import { View } from 'react-native';
import { useTheme } from '../theme';
import { orderTags } from '../lib/orders';
import { Chip } from './Chip';
import { StateWord } from './Rows';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// The pills on an order's card: background, words and drawing for each tag (see orderTags).
const PILL = {
  ready: ['successTint', 'successText', 'check-circle'],
  paid: ['successTint', 'successText', 'check-circle'],
  preparing: ['primaryTint', 'link', 'bowl'],
  discount: ['primaryTint', 'link', 'tag'],
  unavailable: ['errorTint', 'errorText', 'alert'],
  'part-paid': ['warningTint', 'warningText', 'cash'],
  bill: ['track', 'text', 'receipt'],
  sent: ['fill', 'textSecondary', 'send'],
  accepted: ['fill', 'textSecondary', 'check'],
  served: ['fill', 'textSecondary', 'check-double'],
  closed: ['fill', 'textSecondary', 'check'],
};
const pillOf = (tag) => PILL[tag.key] ?? (tag.key.startsWith('wait-') ? ['warningTint', 'warningText', 'clock'] : ['fill', 'textSecondary', 'cancel-circle']);

// The state of an order in a row of words (see orderTags). Each has words of its own, so the colour
// is never the only signal.
//   chips  as labels (the top of an order's page); without: a dot and words (a row in a list)
//   pills  as round pills with a drawing (an order's card in the list)
//   max    show at most this many, then "+2"
export function OrderTags({ order, max = 6, chips, pills, style }) {
  const t = useTheme();
  const tags = orderTags(order);
  const shown = tags.slice(0, max);
  const rest = tags.length - shown.length;
  if (pills) {
    const pill = (key, [bg, fg, glyph], label) => (
      <View key={key} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, paddingHorizontal: 12, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline]}>
        {glyph ? <Glyph name={glyph} size={14} color={fg} stroke={2.2} /> : null}
        <Txt size={13} weight={600} color={fg} tabular>
          {label}
        </Txt>
      </View>
    );
    return (
      <View accessible accessibilityLabel={`Status: ${tags.map((x) => x.label).join(', ')}`} style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, style]}>
        {shown.map((tag) => pill(tag.key, pillOf(tag), tag.label))}
        {rest > 0 ? pill('rest', ['fill', 'textSecondary', null], `+${rest}`) : null}
      </View>
    );
  }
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
