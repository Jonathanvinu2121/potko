import { View } from 'react-native';
import { money } from '../lib/format';
import { DEAD, ITEM_STATUS, cancelRequested } from '../lib/orders';
import { usePrices } from '../lib/prices';
import { useTheme } from '../theme';
import { Txt, H, Small } from './Txt';
import { VegMark } from './VegMark';
import { StateWord } from './Rows';

// One dish of an order, as a row of a white block: how many, veg or not, the dish with what explains
// it, what can be done with it, and what it costs. (Group inset for these rows: LINE_INSET.)
//   details   the line under the name (portion, changes)
//   price     written at the right; null leaves it out
//   dead      struck through: removed, cancelled or not made
//   children  anything under the details: a state, the actions
export const LINE_INSET = 80;
export function OrderLine({ qty, veg, name, details, note, allergy, price, dead, children, style }) {
  const t = useTheme();
  const line = t.text(17).lineHeight;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, paddingHorizontal: 16 }, style]}>
      <H tabular color="textSecondary" style={{ minWidth: 24 }}>
        {qty}×
      </H>
      <View style={{ height: line, justifyContent: 'center' }}>
        <VegMark veg={veg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <H color={dead ? 'textSecondary' : 'text'} style={dead ? { textDecorationLine: 'line-through' } : null}>
          {name}
        </H>
        {details ? <Small>{details}</Small> : null}
        {note ? (
          <Txt size={13} italic color="textSecondary">
            “{note}”
          </Txt>
        ) : null}
        {allergy ? (
          <Txt size={13} weight={600} color="error">
            Allergy: {allergy}
          </Txt>
        ) : null}
        {children}
      </View>
      {price === null || price === undefined ? null : (
        <H tabular color={dead ? 'textSecondary' : 'text'} style={dead ? { textDecorationLine: 'line-through' } : null}>
          {price}
        </H>
      )}
    </View>
  );
}

// What a dish is: its portion, add-ons and changes, in one line.
export const detailsOf = (item) => [item.size, ...(item.addons || []).map((a) => a.name), ...(item.customisations || [])].filter(Boolean).join(' · ');

function Line({ order, item, showStatus, showKot, cancel }) {
  const prices = usePrices();
  const dead = DEAD.includes(item.status);
  const status = ITEM_STATUS[item.status];
  const details = [prices.show ? money(item.unit_price) : null, detailsOf(item), showKot && item.kot_number ? `KOT #${item.kot_number}` : null].filter(Boolean).join(' · ');
  return (
    <OrderLine
      qty={item.qty}
      veg={item.veg}
      name={item.name_snapshot}
      details={details}
      note={item.note}
      allergy={item.allergy_note}
      dead={dead}
      price={prices.show ? money(Math.round(item.qty * item.unit_price * 100) / 100) : null}
    >
      {showStatus || dead ? (
        <StateWord tone={status.tone} style={{ marginTop: 4 }}>
          {dead && item.unavailable_reason ? `${status.label} · ${item.unavailable_reason}` : status.label}
        </StateWord>
      ) : null}
      {cancel && cancelRequested(order, item.id) ? (
        <StateWord tone="warning" icon="clock-outline" style={{ marginTop: 4 }}>
          {item.status === 'delivered' ? 'Void requested' : 'Cancel requested'}
        </StateWord>
      ) : null}
    </OrderLine>
  );
}

// The dishes of an order as rows for a <Group inset={LINE_INSET}>: price, portion, add-ons and notes
// under the name, the line's total at the right. With showStatus each dish also carries its kitchen
// state. Dishes that were removed, cancelled or could not be made are struck through and not charged.
export function orderRows({ order, showStatus, showDead = true, showKot, cancel }) {
  return order.items.filter((i) => showDead || !DEAD.includes(i.status)).map((item) => <Line key={item.id} order={order} item={item} showStatus={showStatus} showKot={showKot} cancel={cancel} />);
}

// The dishes on a bill: the dish and its price, and under it the portion and how many at how much.
export function BillItems({ items }) {
  const prices = usePrices();
  return (
    <View style={{ gap: 10 }}>
      {items.map((item) => {
        const details = [detailsOf(item), `${item.qty} × ${money(item.unit_price)}`].filter(Boolean).join(' · ');
        return (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ height: 24, justifyContent: 'center' }}>
              <VegMark veg={item.veg} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <H>{item.name_snapshot}</H>
              <Small tabular>{details}</Small>
            </View>
            {prices.show ? <H tabular>{money(Math.round(item.qty * item.unit_price * 100) / 100)}</H> : null}
          </View>
        );
      })}
    </View>
  );
}
