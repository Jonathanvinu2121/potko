// One order in a waiter's list: whose it is, how long it has been going, and where its dishes are. The
// phone's Orders page and the tablet's draw it.
//   short   only the number (#1016) beside the name, where two cards share the width
//   chosen  it is the one open beside the list
import { Pressable, View } from 'react-native';
import { usePlaceNames } from '../lib/places';
import { useTheme } from '../theme';
import { orderLabel, plural } from '../lib/format';
import { isOpen, itemCount, readyItems, TYPE_LABEL } from '../lib/orders';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { ArrowDot } from './Kit';
import { Age } from './TimerChip';
import { OrderTags } from './OrderTags';
import { EmptyState } from './EmptyState';

// The drawing on the card: a dine-in table, a delivery, a takeaway.
const TILE = { dine_in: ['cutlery', 'primary', 'primaryTint'], delivery: ['scooter', 'rose', 'roseTint'], takeaway: ['bag-heart', 'amber', 'warningTint'] };

//   none       there is no open order at all
//   searching  the search left none
export function NoOrders({ none, searching }) {
  return (
    <EmptyState
      art="slip"
      title={none ? 'No open orders' : searching ? 'No order matches' : 'Nothing here right now'}
      text={none ? 'Orders you send to the kitchen are listed here until the table is closed.' : searching ? 'Try a table, a dish or an order number.' : 'Choose another stage to see the rest.'}
    />
  );
}

export function OrderCard({ order, now, short, chosen, onPress, style }) {
  const t = useTheme();
  const placeOf = usePlaceNames();
  const paid = !isOpen(order);
  const ready = !paid && readyItems(order).length > 0;
  const away = short && order.type !== 'dine_in'; // its name is long, and says what kind of order it is
  const age = <Age since={order.created_at} now={now} plain={paid} />;
  const [glyph, color, tone] = paid ? [TILE[order.type]?.[0] ?? 'cutlery', 'textSecondary', 'track'] : TILE[order.type] ?? TILE.dine_in;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${orderLabel(order)}, order ${order.number}, ${plural(itemCount(order), 'item')}`}
      accessibilityState={chosen === undefined ? undefined : { selected: chosen }}
      {...(chosen === undefined ? null : { 'aria-pressed': chosen })}
      style={({ pressed }) => [
        { gap: 12, padding: 16, borderRadius: 20, backgroundColor: pressed ? t.c.fill : t.c.card },
        ready || chosen ? { borderWidth: 2, borderColor: ready ? t.c.success : t.c.primary, padding: 15 } : t.edge,
        t.name === 'light' ? { boxShadow: ready ? '0px 6px 18px rgba(31, 157, 85, 0.12)' : '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null,
        t.outline,
        chosen ? t.picked : null,
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tone] }}>
          <Glyph name={glyph} size={glyph === 'scooter' ? 26 : 22} color={color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {/* A narrow card: the second line has the whole width, under the clock. */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}>
              <Txt size={16} weight={600} numberOfLines={2} style={{ flexShrink: 1 }}>
                {orderLabel(order)}
              </Txt>
              {away ? null : (
                <Txt size={13} weight={600} color="textSecondary" tabular>
                  {short ? '' : 'Order '}#{order.number}
                </Txt>
              )}
            </View>
            {short ? age : null}
          </View>
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: short ? 0 : 2 }}>
            {[away ? `#${order.number}` : null, plural(itemCount(order), 'item'), order.type === 'dine_in' ? placeOf(order.area_id) : away ? null : TYPE_LABEL[order.type]].filter(Boolean).join(' · ')}
          </Txt>
        </View>
        {short ? null : age}
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <OrderTags order={order} pills max={3} />
          {paid ? (
            <Txt size={13} weight={600} color="successText">
              {order.type === 'dine_in' ? 'Close the table when the guests leave.' : 'Complete the order.'}
            </Txt>
          ) : null}
        </View>
        <ArrowDot size={32} on={chosen} />
      </View>
    </Pressable>
  );
}
