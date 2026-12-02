import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useDraft, totals } from '../../../src/store/draft';
import { orderLabel, plural } from '../../../src/lib/format';
import { fitSize } from '../../../src/lib/fit';
import { TYPE_ICON } from '../../../src/lib/orders';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Big, Small } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Group } from '../../../src/components/Card';
import { ListRow, Tile } from '../../../src/components/Rows';
import { TablePlate, BagArt, CarArt } from '../../../src/components/OrderArt';

// How will they order? One large card for a table, and two for orders that leave the house.
export default function OrderType() {
  const t = useTheme();
  const router = useRouter();
  const draft = useDraft();
  const { count } = totals(draft.lines);
  const [width, setWidth] = useState(0);
  const row = width >= 640; // a tablet: the three cards stand in one row
  const { fontScale } = useWindowDimensions();
  const size = row || !width ? 22 : fitSize('Takeaway', (width - 12) / 2 - 40, [22, 17], (s) => t.text(s).fontSize * fontScale);

  // Dine-in starts its order on the Tables screen, once a table is locked.
  const choose = (type) => {
    if (type === 'dine_in') return router.push('/new-order/tables');
    draft.start(type);
    router.push({ pathname: '/new-order/details', params: { type } });
  };

  const press = ({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] });
  const small = (type, title, text, art) => (
    <Pressable
      onPress={() => choose(type)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      style={(state) => [
        { flex: 1, minHeight: 178, justifyContent: 'space-between', gap: 16, padding: 20, borderRadius: t.radius.hero, backgroundColor: state.pressed ? t.c.fill : t.c.card },
        t.lift,
        t.outline,
        press(state),
      ]}
    >
      {art}
      <View>
        <Txt size={size} weight={700}>
          {title}
        </Txt>
        <Small>{text}</Small>
      </View>
    </Pressable>
  );

  return (
    <Screen header={<AppHeader />}>
      <Big color="ink" style={{ paddingHorizontal: 4, paddingBottom: 20 }}>
        How will they order?
      </Big>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: row ? 'row' : 'column', gap: 12 }}>
        <Pressable
          onPress={() => choose('dine_in')}
          accessibilityRole="button"
          accessibilityLabel="Dine-in. Choose a table"
          style={(state) => [
            { minHeight: 232, justifyContent: 'flex-end', padding: 22, borderRadius: t.radius.hero, overflow: 'hidden', backgroundColor: state.pressed ? t.c.primaryPressed : t.c.primary },
            row ? { flex: 1.4 } : null,
            t.outline,
            press(state),
          ]}
        >
          <TablePlate style={{ position: 'absolute', right: -14, top: -14 }} />
          <Txt size={30} weight={700} color="onPrimary">
            Dine-in
          </Txt>
          <Txt weight={500} color="onPrimary">
            Choose a table
          </Txt>
        </Pressable>
        <View style={[{ flexDirection: 'row', gap: 12 }, row ? { flex: 1.6 } : null]}>
          {small('delivery', 'Delivery', 'Customer details', <BagArt />)}
          {small('takeaway', 'Takeaway', 'In-car', <CarArt />)}
        </View>
      </View>

      {/* An order that was started but not sent can be picked up again. */}
      {count > 0 ? (
        <Group style={{ marginTop: 16 }}>
          <ListRow
            left={<Tile text={draft.table?.label} icon={draft.table ? undefined : TYPE_ICON[draft.type]} tone="primary" size={44} />}
            title="Not sent yet"
            sub={`${draft.addTo ? 'Adding to ' : ''}${orderLabel(draft)} · ${plural(count, 'item')}`}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Txt weight={600} color="primary">
                  Continue
                </Txt>
                <Icon name="chevron-right" size={18} color="primary" />
              </View>
            }
            label={`Not sent yet. ${draft.addTo ? 'Adding to ' : ''}${orderLabel(draft)}, ${plural(count, 'item')}. Continue`}
            onPress={() => router.push('/new-order/menu')}
          />
        </Group>
      ) : null}
    </Screen>
  );
}
