// The first page of New order on a tablet (board TabStart): a table in the house, or one of three ways
// to order without one, and beside them the order that was started and not sent yet.
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useDraft, totals } from '../../store/draft';
import { AWAY } from '../../lib/useDetails';
import { useFreeTables } from '../../lib/useWaiterFloor';
import { usePrices } from '../../lib/prices';
import { useTablet } from '../../lib/tablet';
import { money, orderLabel, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { ArrowDot, IconTile } from '../../components/Kit';
import { TabHead } from '../../components/Tab';

export function TabStart() {
  const t = useTheme();
  const router = useRouter();
  const wide = useTablet() === 'wide';
  const draft = useDraft();
  const prices = usePrices();
  const free = useFreeTables();
  const { count, subtotal } = totals(draft.lines);

  // Dine-in starts its order on the floor plan, once a table is chosen.
  const away = ({ key, type }) => {
    draft.start(type, { kind: key });
    router.push({ pathname: '/new-order/details', params: { type, kind: key } });
  };
  const lift = [{ backgroundColor: t.c.card }, t.edge, t.name === 'light' ? { boxShadow: '0px 6px 16px rgba(24, 24, 27, 0.04)' } : null, t.outline];

  const kinds = (
    <View style={{ gap: wide ? 16 : 18, ...(wide ? { flex: 640 } : null) }}>
      <Press
        scale={0.99}
        onPress={() => router.push('/new-order/tables')}
        accessibilityRole="button"
        accessibilityLabel={`Dine-in. Pick a table on the floor, ${plural(free, 'table')} free`}
        style={({ pressed }) => [
          { height: wide ? 156 : 172, flexDirection: 'row', alignItems: 'center', gap: 20, paddingLeft: 26, paddingRight: 22, borderRadius: 24, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: pressed ? t.c.primarySoft : t.c.primaryTint },
          t.outline,
        ]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={24} weight={600}>
            Dine-in
          </Txt>
          <Txt size={14} weight={500} color="textSecondary">
            Pick a table on the floor · {plural(free, 'table')} free
          </Txt>
        </View>
        <View style={{ width: 116, height: 116, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primarySoft }}>
          <Glyph name="dine-in" size={64} color="primary" />
        </View>
        <ArrowDot size={38} />
      </Press>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        {AWAY.map((way) => (
          <Press
            key={way.key}
            scale={0.98}
            onPress={() => away(way)}
            accessibilityRole="button"
            accessibilityLabel={`${way.title}. ${way.text}`}
            style={({ pressed }) => [lift, { flex: 1, minHeight: wide ? 150 : 172, justifyContent: 'space-between', gap: 12, padding: 20, borderRadius: 24 }, pressed ? { backgroundColor: t.c.fill } : null]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <IconTile glyph={way.glyph} glyphSize={30} size={wide ? 56 : 64} radius={18} />
              <ArrowDot size={38} />
            </View>
            <View style={{ gap: 3 }}>
              <Txt size={20} weight={600}>
                {way.title}
              </Txt>
              <Txt size={13} weight={500} color="textSecondary">
                {way.text}
              </Txt>
            </View>
          </Press>
        ))}
      </View>
    </View>
  );

  // The order that was started but not sent can be picked up again, at its review.
  const waiting =
    count > 0 ? (
      <View style={{ gap: 10, ...(wide ? { flex: 380 } : { marginTop: 8 }) }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <Txt size={15} weight={600} accessibilityRole="header">
            Continue an order
          </Txt>
          <Txt size={12} weight={500} color="textSecondary">
            1 not sent yet
          </Txt>
        </View>
        <Press
          scale={0.98}
          onPress={() => router.push('/new-order/preview')}
          accessibilityRole="button"
          accessibilityLabel={`Not sent yet. ${draft.addTo ? 'Adding to ' : ''}${orderLabel(draft)}, ${plural(count, 'item')}. Continue`}
          style={({ pressed }) => [lift, { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 14, paddingRight: 18, paddingVertical: 12, borderRadius: 22 }, pressed ? { backgroundColor: t.c.fill } : null]}
        >
          {draft.table ? (
            <View style={{ minWidth: 52, height: 52, paddingHorizontal: 6, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
              <Txt size={15} weight={600} color="link" numberOfLines={1}>
                {draft.table.label}
              </Txt>
            </View>
          ) : (
            <IconTile glyph={draft.carNumber ? 'car' : draft.type === 'delivery' ? 'scooter' : 'bag-heart'} color="amber" tone="warningTint" size={52} />
          )}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt size={14} weight={600} numberOfLines={1}>
              {draft.addTo ? 'Adding to ' : ''}
              {orderLabel(draft)} · Not sent yet
            </Txt>
            <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} tabular>
              {[plural(count, 'item'), prices.show ? money(subtotal) : null].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <Txt size={14} weight={600} color="link">
            Continue
          </Txt>
          <ArrowDot size={38} />
        </Press>
      </View>
    ) : null;

  return (
    <Screen header={<AppHeader crumbs={[{ label: 'New order' }]} />}>
      <View style={{ padding: 4, gap: 16 }}>
        <TabHead title="How will they order?" sub="Pick an order type to start" />
        <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: 20 } : { gap: 18 }}>
          {kinds}
          {waiting}
        </View>
      </View>
    </Screen>
  );
}
