import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useDraft, totals } from '../../../src/store/draft';
import { orderLabel, plural } from '../../../src/lib/format';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { ArrowDot, IconTile, Rule } from '../../../src/components/Kit';
import { useTablet } from '../../../src/lib/tablet';
import { TabStart } from '../../../src/screens/tab/Start';

const TYPE_GLYPH = { delivery: ['scooter', 'rose', 'roseTint'], takeaway: ['bag-heart', 'amber', 'warningTint'] };

export default function OrderType() {
  return useTablet() ? <TabStart /> : <PhoneStart />;
}

// How will they order? A peach card for a table, two white cards for orders that leave the house,
// and the order that was started and not sent yet.
function PhoneStart() {
  const t = useTheme();
  const router = useRouter();
  const draft = useDraft();
  const { count } = totals(draft.lines);

  // Dine-in starts its order on the floor plan, once a table is chosen.
  const choose = (type) => {
    if (type === 'dine_in') return router.push('/new-order/tables');
    draft.start(type);
    router.push({ pathname: '/new-order/details', params: { type } });
  };
  const press = (pressed, tint) => (pressed ? { transform: [{ scale: 0.98 }], backgroundColor: tint } : null);

  const away = (type, title, text) => {
    const [glyph, color, tone] = TYPE_GLYPH[type];
    return (
      <Pressable
        onPress={() => choose(type)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${text}`}
        style={({ pressed }) => [
          { flex: 1, minHeight: 136, justifyContent: 'space-between', gap: 12, padding: 16, borderRadius: 24, backgroundColor: t.c.card },
          t.lift,
          t.outline,
          press(pressed, t.c.fill),
        ]}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <IconTile glyph={glyph} glyphSize={type === 'delivery' ? 28 : 26} color={color} tone={tone} />
          <ArrowDot />
        </View>
        <View style={{ gap: 3 }}>
          <Txt size={16} weight={600}>
            {title}
          </Txt>
          <Txt size={13} weight={500} color="textSecondary">
            {text}
          </Txt>
        </View>
      </Pressable>
    );
  };

  return (
    <Screen narrow header={<AppHeader />} gap={15}>
      <Txt size={24} weight={600} accessibilityRole="header" style={{ marginBottom: 6 }}>
        How will they order?
      </Txt>

      <Pressable
        onPress={() => choose('dine_in')}
        accessibilityRole="button"
        accessibilityLabel="Dine-in. Choose a table"
        style={({ pressed }) => [
          { minHeight: 120, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 20, paddingRight: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: t.c.primaryTint },
          t.outline,
          press(pressed, t.c.primarySoft),
        ]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={20} weight={600}>
            Dine-in
          </Txt>
          <Txt size={13} weight={500} color="textSecondary">
            Choose a table
          </Txt>
        </View>
        <View style={{ width: 80, height: 80, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primarySoft }}>
          <Glyph name="dine-in" size={48} color="primary" />
        </View>
        <ArrowDot />
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 13 }}>
        {away('delivery', 'Delivery', 'Customer details')}
        {away('takeaway', 'Takeaway', 'In-car')}
      </View>

      {/* An order that was started but not sent can be picked up again, at its review. */}
      {count > 0 ? (
        <Pressable
          onPress={() => router.push('/new-order/preview')}
          accessibilityRole="button"
          accessibilityLabel={`Not sent yet. ${draft.addTo ? 'Adding to ' : ''}${orderLabel(draft)}, ${plural(count, 'item')}. Continue`}
          style={({ pressed }) => [
            { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 18, paddingVertical: 12, borderRadius: 22, backgroundColor: t.c.card },
            t.lift,
            t.outline,
            press(pressed, t.c.fill),
          ]}
        >
          {draft.table ? (
            <IconTile text={draft.table.label} size={52} />
          ) : (
            <IconTile glyph={TYPE_GLYPH[draft.type]?.[0] ?? 'receipt'} color={TYPE_GLYPH[draft.type]?.[1] ?? 'primary'} tone={TYPE_GLYPH[draft.type]?.[2] ?? 'primaryTint'} size={52} />
          )}
          <Rule />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt size={14} weight={600}>
              Not sent yet
            </Txt>
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={2}>
              {`${draft.addTo ? 'Adding to ' : ''}${orderLabel(draft)} · ${plural(count, 'item')}`}
            </Txt>
          </View>
          <Txt size={14} weight={600} color="orangeInk">
            Continue
          </Txt>
          <ArrowDot />
        </Pressable>
      ) : null}
    </Screen>
  );
}
