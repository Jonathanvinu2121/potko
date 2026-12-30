// The bill being paid, at the left of every step on a waiter's tablet (boards TabPaymentL, TabSplitL,
// TabDiscountApprovalL): its dishes as a table, a discount in one tap, the taxes and what it comes to.
// The dishes scroll on their own, so the total always stays in sight.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useTablet } from '../../lib/tablet';
import { usePrices } from '../../lib/prices';
import { useNow, minutesSince } from '../../lib/useNow';
import { clock, duration, money, money2, orderLabel } from '../../lib/format';
import { goodPayments, liveItems, methodLabel, TYPE_LABEL } from '../../lib/orders';
import { billState, sumsOf } from '../../lib/billState';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Dash } from '../../components/Card';
import { VegMark } from '../../components/VegMark';
import { SheetScroll } from '../../components/BottomSheet';
import { StatePill } from '../../components/Tab';
import { dishName, extrasOf } from '../../components/OrderLines';

const round2 = (n) => Math.round(n * 100) / 100;
const share = (n) => `${Number(Number(n).toFixed(1))}%`;
// A column is as wide as its longest amount, and never narrower than on the board.
const widthOf = (words, least, letter) => Math.max(least, Math.ceil(Math.max(0, ...words.map((w) => w.length)) * letter));

function Sum({ label, value, tone = 'textMid', strong, right }) {
  return (
    <View style={{ minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Txt size={13} weight={strong ? 600 : 500} color={tone} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      {right}
      <Txt size={13} weight={strong ? 600 : 500} color={tone} tabular style={{ flexGrow: 1, textAlign: 'right' }}>
        {value}
      </Txt>
    </View>
  );
}

// None | 5% | 10% | 15% | More: a tap on a percentage opens the discount with it chosen, only the reason
// is left to say. None takes the discount off again.
//   discount  { presets, note, off, busy, onPick(percent or null), onClear }
function QuickDiscount({ order, discount, tall }) {
  const t = useTheme();
  const { presets, note, off, onPick, onClear } = discount;
  const now = order.discount_amount > 0 ? (order.discount_type === 'amount' ? 'amount' : Number(order.discount_value)) : null;
  const picks = presets.slice(0, 3);
  const other = now !== null && !picks.includes(now);
  const pills = [
    { key: 'none', label: 'None', on: now === null, said: 'No discount', press: () => (now === null ? null : onClear()) },
    ...picks.map((p) => ({ key: p, label: share(p), on: now === p, said: `${share(p)} discount`, press: () => onPick(p) })),
    { key: 'more', label: other ? (now === 'amount' ? money(order.discount_value) : share(now)) : 'More', on: other, said: other ? 'Change the discount' : 'Another discount', press: () => onPick(null) },
  ];
  const name = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, ...(tall ? { flex: 1 } : null) }}>
      <Glyph name="tag" size={15} color="primary" />
      <Txt size={13} weight={600}>
        Discount
      </Txt>
    </View>
  );
  const row = (
    <View accessibilityRole="radiogroup" accessibilityLabel="Discount" style={{ flex: tall ? undefined : 1, flexDirection: 'row', gap: 6 }}>
      {pills.map((p) => (
        <Press
          key={p.key}
          onPress={p.press}
          disabled={off}
          hitSlop={{ top: 5, bottom: 5 }}
          accessibilityRole="radio"
          accessibilityLabel={p.said}
          accessibilityState={{ checked: p.on, disabled: !!off }}
          aria-checked={p.on}
          style={({ pressed }) => [
            { flex: 1, minWidth: 0, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: p.on ? 2 : 1, borderColor: p.on ? t.c.primary : t.c.cardLine, backgroundColor: p.on ? t.c.primaryTint : pressed ? t.c.fill : t.c.card, opacity: off && !p.on ? 0.5 : 1 },
            t.name === 'contrast' ? { borderColor: t.c.ink, borderWidth: p.on ? 3 : 1.5 } : null,
          ]}
        >
          <Txt size={12} weight={p.on ? 600 : 500} color={p.on ? 'orangeInk' : 'text'} tabular numberOfLines={1}>
            {p.label}
          </Txt>
        </Press>
      ))}
    </View>
  );
  if (!tall) return <View style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10 }}>{name}{row}</View>;
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {name}
        {note ? (
          <Txt size={12} weight={500} color={now === null ? 'textSecondary' : 'orangeInk'} tabular numberOfLines={1}>
            {note}
          </Txt>
        ) : null}
      </View>
      {row}
    </View>
  );
}

//   totals    the sums to show when they are not the order's own (a discount that waits for a manager)
//   pending   that discount is only asked for: "Discount 15% · pending"; onDrop takes the request back
//   onEdit    "Edit order"
//   discount  the quick discount (see QuickDiscount)
//   due       a part is paid already: what came in is listed, and this is what is left
export function BillCard({ order, totals = order, pending, onDrop, dropping, onEdit, discount, due = null, width }) {
  const t = useTheme();
  const tall = useTablet() === 'tall';
  const prices = usePrices();
  const now = useNow();
  const [height, setHeight] = useState(0);
  const low = height > 0 && height < 400; // the keyboard is up, or a low tablet: the whole card scrolls
  const items = liveItems(order);
  const rate = items.map((i) => money(i.unit_price));
  const line = items.map((i) => money(round2(i.qty * i.unit_price)));
  const priceWidth = widthOf(rate, 46, 7.7);
  const lineWidth = widthOf(line, 58, 8.6);
  const head = (label, w, align = 'right') => (
    <Txt size={11} weight={600} color="textSecondary" style={{ letterSpacing: 0.4, textAlign: align, ...(w ? { width: w } : { flex: 1 }) }}>
      {label}
    </Txt>
  );

  const dishes = items.map((item, i) => {
    const extras = [extrasOf(item), item.note].filter(Boolean).join(' · ');
    return (
      <View key={item.id} style={{ minHeight: tall ? 48 : 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, borderTopWidth: 1, borderTopColor: t.c.line }}>
        <VegMark veg={item.veg} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={14} weight={600} numberOfLines={2} style={{ lineHeight: Math.round(t.text(14).fontSize * 1.25) }}>
            {dishName(item)}
          </Txt>
          {extras ? (
            <Txt size={11} weight={500} color="textSecondary" numberOfLines={1}>
              {extras}
            </Txt>
          ) : null}
        </View>
        <View style={{ width: 32, alignItems: 'center' }}>
          <View style={[{ minWidth: 28, height: 24, paddingHorizontal: 6, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }, t.outline]}>
            <Txt size={12} weight={600} tabular accessibilityLabel={`Quantity ${item.qty}`}>
              {item.qty}
            </Txt>
          </View>
        </View>
        {prices.show ? (
          <>
            <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1} style={{ width: priceWidth, textAlign: 'right' }}>
              {rate[i]}
            </Txt>
            <Txt size={14} weight={600} tabular numberOfLines={1} style={{ width: lineWidth, textAlign: 'right' }}>
              {line[i]}
            </Txt>
          </>
        ) : null}
      </View>
    );
  });

  const body = (
    <>
      <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
        <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>
          {clock(order.created_at)} · {duration(minutesSince(order.created_at, now))} · {order.waiter_name}
        </Txt>
        <View style={{ flexDirection: 'row', gap: 6, paddingTop: 6, paddingBottom: 4 }}>
          {head('ITEM', null, 'left')}
          {head('QTY', 32, 'center')}
          {prices.show ? head('PRICE', priceWidth) : null}
          {prices.show ? head('AMOUNT', lineWidth) : null}
        </View>
      </View>
      {low ? <View style={{ paddingHorizontal: 14 }}>{dishes}</View> : <SheetScroll fill contentContainerStyle={{ paddingHorizontal: 14 }}>{dishes}</SheetScroll>}
      <View style={{ paddingHorizontal: 14 }}>
        {onEdit ? (
          <Press
            onPress={onEdit}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            style={({ pressed }) => ({ height: tall ? 40 : 36, marginTop: 8, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed, backgroundColor: pressed ? t.c.fill : t.c.inset })}
          >
            <Glyph name="pencil" size={14} color="text" />
            <Txt size={13} weight={600}>
              Edit order
            </Txt>
          </Press>
        ) : null}
        {discount ? (
          <>
            <Dash style={{ marginVertical: 0 }} />
            <QuickDiscount order={order} discount={discount} tall={tall} />
          </>
        ) : null}
        <View style={{ borderTopWidth: 1, borderTopColor: t.c.line, paddingVertical: 6 }}>
          {sumsOf(totals, { order, asked: pending }).map((l) => (
            <Sum
              key={l.key}
              tone={l.tone}
              strong={l.key === 'discount' && !!pending}
              label={l.key === 'discount' && pending ? `${l.label} · pending` : l.label}
              value={l.value}
              right={
                l.key === 'discount' && onDrop ? (
                  <Press onPress={onDrop} disabled={dropping} hitSlop={12} accessibilityRole="button" accessibilityLabel="Take the request back" style={({ pressed }) => ({ width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.primaryLine : t.c.primaryTint })}>
                    <Glyph name="close" size={9} color="orangeInk" stroke={3} />
                  </Press>
                ) : null
              }
            />
          ))}
          {due === null ? null : <Sum strong tone="text" label="Total amount" value={money2(totals.total)} />}
          {due === null
            ? null
            : goodPayments(order).map((p) => <Sum key={p.id} strong tone={p.kind === 'refund' ? 'errorText' : 'successText'} label={`${p.kind === 'refund' ? 'Refund' : 'Paid'} · ${methodLabel(p.method)} · ${clock(p.created_at)}`} value={`${p.kind === 'refund' ? '+' : '−'}${money2(p.amount)}`} />)}
        </View>
        <Dash style={{ marginVertical: 0 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 10, paddingBottom: 12 }}>
          <Txt size={14} weight={600}>
            {due === null ? 'Total amount' : 'Still to pay'}
          </Txt>
          <Txt size={tall ? 28 : 24} weight={600} tabular numberOfLines={1} style={{ letterSpacing: -0.6, lineHeight: Math.round(t.text(tall ? 28 : 24).fontSize * 1.25) }}>
            {money(due ?? totals.total)}
          </Txt>
        </View>
      </View>
    </>
  );

  const state = billState(order, now);
  const box = { borderRadius: 16, borderWidth: 1, borderColor: t.c.line };
  return (
    <View
      accessibilityLabel="Bill"
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={[{ width, borderRadius: 20, backgroundColor: t.c.card, paddingHorizontal: 12, paddingTop: 15, paddingBottom: 12 }, t.lift, t.outline]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 4, paddingBottom: 11 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Txt size={18} weight={600} accessibilityRole="header">
            Bill
          </Txt>
          <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>
            {[orderLabel(order), `#${order.number}`, order.type === 'dine_in' ? TYPE_LABEL.dine_in : null].filter(Boolean).join(' · ')}
          </Txt>
        </View>
        <StatePill label={state.label} tone={state.tone} />
      </View>
      {low ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={[{ flex: 1 }, box, t.outline]}>
          {body}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, minHeight: 0, overflow: 'hidden' }, box, t.outline]}>{body}</View>
      )}
    </View>
  );
}
