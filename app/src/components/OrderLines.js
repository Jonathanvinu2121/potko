import { View } from 'react-native';
import { money } from '../lib/format';
import { DEAD, ITEM_STATUS, cancelRequested } from '../lib/orders';
import { usePrices } from '../lib/prices';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { VegMark } from './VegMark';
import { Glyph } from './Glyph';
import { StateWord } from './Rows';
import { LineAct } from './LineAct';

// One dish of an order, as a row of a white block: how many, veg or not, the dish and what it costs,
// and under it what explains it and what can be done with it. (Group inset for these rows: LINE_INSET.)
//   details   the line under the name (portion, changes)
//   price     written at the right; null leaves it out
//   dead      struck through: removed, cancelled or not made
//   children  anything under the details: a state, the actions
export const LINE_INSET = 78;
export function OrderLine({ qty, veg, name, details, note, allergy, price, dead, children, style }) {
  const t = useTheme();
  const line = t.text(14).lineHeight;
  const strike = dead ? { textDecorationLine: 'line-through' } : null;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingHorizontal: 16 }, style]}>
      <Txt size={14} weight={600} tabular color="textSecondary" style={{ minWidth: 26 }}>
        {qty}×
      </Txt>
      <View style={{ height: line, justifyContent: 'center' }}>
        <VegMark veg={veg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Txt size={14} weight={600} color={dead ? 'textSecondary' : 'text'} style={[{ flex: 1 }, strike]}>
            {name}
          </Txt>
          {price === null || price === undefined ? null : (
            <Txt size={16} weight={600} tabular color={dead ? 'textSecondary' : 'text'} style={strike}>
              {price}
            </Txt>
          )}
        </View>
        {details ? (
          <Txt size={12} weight={500} color="textSecondary" style={{ marginTop: 4 }}>
            {details}
          </Txt>
        ) : null}
        {note ? (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
            <Glyph name="note" size={12} color="textSecondary" style={{ marginTop: 2 }} />
            <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
              {note}
            </Txt>
          </View>
        ) : null}
        {allergy ? (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
            <Glyph name="alert" size={12} color="errorText" stroke={2.4} style={{ marginTop: 2 }} />
            <Txt size={12} weight={600} color="errorText" style={{ flex: 1 }}>
              Allergy: {allergy}
            </Txt>
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

// A dish's name with its portion, as the order boards write it: Butter Chicken (Full).
export const dishName = (item) => `${item.name_snapshot}${item.size ? ` (${item.size})` : ''}`;
// Its add-ons and changes, without the portion: Extra Butter · Less spicy.
export const extrasOf = (item) => [...(item.addons || []).map((a) => a.name), ...(item.customisations || [])].filter(Boolean).join(' · ');

// What a dish is: its portion, add-ons and changes, in one line.
export const detailsOf = (item) => [item.size, ...(item.addons || []).map((a) => a.name), ...(item.customisations || [])].filter(Boolean).join(' · ');

function Line({ order, item, showStatus, showKot, cancel, onTake }) {
  const prices = usePrices();
  const dead = DEAD.includes(item.status);
  const asked = !!cancel && cancelRequested(order, item.id);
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
      {asked ? (
        <StateWord tone="warning" icon="clock-outline" style={{ marginTop: 4 }}>
          {item.status === 'delivered' ? 'Void requested' : 'Cancel requested'}
        </StateWord>
      ) : null}
      {onTake && !dead && !asked ? (
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <LineAct title="Take off" label={`Take ${item.name_snapshot} off the order`} glyph="close" onPress={() => onTake(item)} />
        </View>
      ) : null}
    </OrderLine>
  );
}

// The dishes of an order as rows for a <Group inset={LINE_INSET}>: price, portion, add-ons and notes
// under the name, the line's total at the right. With showStatus each dish also carries its kitchen
// state. Dishes that were removed, cancelled or could not be made are struck through and not charged.
//   onTake  (item) takes a dish off the order: a small button under each one that is still on it
export function orderRows({ order, showStatus, showDead = true, showKot, cancel, onTake }) {
  return order.items.filter((i) => showDead || !DEAD.includes(i.status)).map((item) => <Line key={item.id} order={order} item={item} showStatus={showStatus} showKot={showKot} cancel={cancel} onTake={onTake} />);
}

// The dishes on a bill: the dish with its portion and what the line comes to, and under it any
// choices and how many at how much (1 × ₹380).
export function BillItems({ items }) {
  const prices = usePrices();
  return (
    <View style={{ gap: 12 }}>
      {items.map((item) => {
        const details = [extrasOf(item), prices.show ? `${item.qty} × ${money(item.unit_price)}` : `${item.qty} ×`].filter(Boolean).join(' · ');
        return (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ height: 18, justifyContent: 'center' }}>
              <VegMark veg={item.veg} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={14} weight={600}>
                {dishName(item)}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" tabular>
                {details}
              </Txt>
            </View>
            {prices.show ? (
              <Txt size={14} weight={600} tabular>
                {money(Math.round(item.qty * item.unit_price * 100) / 100)}
              </Txt>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
