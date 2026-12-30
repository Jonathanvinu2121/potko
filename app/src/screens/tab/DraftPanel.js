// The order being put together, beside the menu on a tablet (board TabMenu): who it is for, its dishes
// with a counter each, what the bill will come to, and the two ways on: Review, or straight to the kitchen.
import { useEffect, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePlaceNames } from '../../lib/places';
import { useTheme, Surface } from '../../theme';
import { Press } from '../../theme/motion';
import { useAuth } from '../../store/auth';
import { useDraft, lineTotal, takeOff, totals } from '../../store/draft';
import { useLive } from '../../store/live';
import { useEstimate } from '../../lib/useEstimate';
import { usePrices, useSeesBills } from '../../lib/prices';
import { TYPE_LABEL } from '../../lib/orders';
import { money, orderLabel, plural } from '../../lib/format';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Stepper } from '../../components/Stepper';
import { Button } from '../../components/Button';
import { AddedRing } from '../../components/CartBar';
import { taxLabel } from '../../components/DiscountSheet';
import { Dash } from '../../components/Card';
import { StatePill } from '../../components/Tab';

//   wide    the tablet lies on its side: there is less height, so the sums take one line
//   sender  the page's useSendOrder()
//   added   the dish just added: its line comes into view and rings once
//   onEdit  a line was tapped, to change it
export function DraftPanel({ width, wide, sender, added, onEdit }) {
  const t = useTheme();
  const router = useRouter();
  const prices = usePrices();
  const seesBills = useSeesBills();
  const me = useAuth((s) => s.user?.name);
  const draft = useDraft();
  const { bill, fresh } = useEstimate();
  const { count, subtotal } = totals(draft.lines);
  const table = useLive((s) => s.tables.find((x) => x.id === draft.table?.id));
  const place = usePlaceNames()(table?.area_id);
  const order = useLive((s) => (draft.addTo ? s.orders.find((o) => o.id === draft.addTo.orderId) : null));
  const { sent, sending, locked, online, sendOrder } = sender;
  const adding = !!draft.addTo;
  const dineIn = draft.type === 'dine_in';
  const guests = (adding ? order?.guests : draft.guests) ?? 1;

  // The line just added comes into view, wherever in the list it is.
  const list = useRef(null);
  const at = useRef({});
  const ring = added ? [...draft.lines].reverse().find((l) => l.itemId === added.itemId)?.key : null;
  useEffect(() => {
    if (!ring) return undefined;
    const timer = setTimeout(() => list.current?.scrollTo({ y: Math.max(0, (at.current[ring] ?? 0) - 8), animated: true }), 80);
    return () => clearTimeout(timer);
  }, [added?.key, ring]);

  // Dine-in: Ground Floor · Dine-in · Maya. Without a table: how it goes out, and to whom.
  const sub = dineIn ? [place, TYPE_LABEL.dine_in, me] : [draft.customerPhone, draft.deliveryAddress || (draft.carNumber ? draft.customerName : null), me];
  const state = sent ? ['Sent to kitchen', 'success'] : count ? ['Not sent yet', 'warning'] : ['Empty', 'neutral'];

  // What stands above the total: the items, and what the bill adds to them. A tax that is already in
  // the prices is said, not added.
  const inside = bill ? bill.subtotal - bill.discount_amount - (bill.taxable - bill.service_charge) : 0;
  const onTop = bill ? Math.round((bill.tax_total - inside) * 100) / 100 : 0;
  const tax = bill?.tax_total > 0 ? taxLabel(bill.tax_lines) : null;
  const total = adding ? 'Bill with these' : 'Estimated bill';

  const line = (l) => {
    const choices = [...(l.addons || []).map((a) => a.name), ...l.customisations];
    const name = `${l.name}${l.size ? ` (${l.size})` : ''}`;
    return (
      <View key={l.key} onLayout={(e) => { at.current[l.key] = e.nativeEvent.layout.y; }}>
        <View style={[{ gap: 8, paddingTop: 17, paddingBottom: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, overflow: 'hidden' }, t.name === 'light' ? { boxShadow: '0px 2px 8px rgba(24, 24, 27, 0.04)' } : null, t.outline]}>
          <Press
            onPress={() => onEdit(l)}
            disabled={locked}
            scale={1}
            accessibilityRole={locked ? undefined : 'button'}
            accessibilityLabel={`${l.qty} ${name}${prices.show ? `, ${money(lineTotal(l))}` : ''}`}
            accessibilityHint={locked ? undefined : 'Opens the dish to change it'}
            style={({ pressed }) => ({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: pressed && !locked ? t.c.fill : t.c.card })}
          />
          <View style={{ pointerEvents: 'none', flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <VegMark veg={l.veg} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={15} weight={600} numberOfLines={2}>
                {name}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" tabular>
                {prices.show ? `${l.qty} × ${money(l.unitPrice)}` : `× ${l.qty}`}
              </Txt>
            </View>
            {prices.show ? (
              <Txt size={15} weight={600} tabular style={{ marginRight: 12 }}>
                {money(lineTotal(l))}
              </Txt>
            ) : null}
          </View>
          <View style={{ pointerEvents: 'box-none', flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 34 }}>
            <View style={{ pointerEvents: 'none', flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingLeft: 26, minHeight: 34 }}>
              {choices.map((c) => (
                <Tag key={c} text={c} />
              ))}
              {l.note ? <Tag text={l.note} glyph="note" /> : null}
              {l.allergyNote ? <Tag text={l.allergyNote} glyph="alert" danger said={`Allergy: ${l.allergyNote}`} /> : null}
              {!choices.length && !l.note && !l.allergyNote ? (
                <Txt size={12} weight={500} color="textSecondary">
                  No notes
                </Txt>
              ) : null}
            </View>
            {locked ? null : <Stepper mini value={l.qty} name={name} onChange={(qty) => useDraft.getState().updateLine(l.key, { qty })} />}
          </View>
          <AddedRing radius={15} play={ring === l.key ? added.key : null} />
        </View>
        {locked ? null : (
          <Press
            onPress={() => takeOff(l)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${name}`}
            style={({ pressed }) => [
              { position: 'absolute', top: -4, right: -5, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.error, opacity: pressed ? 0.8 : 1 },
              { boxShadow: t.name === 'light' ? `0px 0px 0px 2px ${t.c.card}, 0px 2px 6px rgba(214, 69, 65, 0.35)` : `0px 0px 0px 2px ${t.c.card}` },
            ]}
          >
            <Glyph name="close" size={10} color="onSolid" stroke={3.2} />
          </Press>
        )}
      </View>
    );
  };

  const row = (label, value, strong) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={13} weight={500} color="textSecondary">
        {label}
      </Txt>
      <Txt size={13} weight={strong ? 600 : 500} color={strong ? 'text' : 'textSecondary'} tabular>
        {value}
      </Txt>
    </View>
  );

  // The sums. Somebody who sees no prices gets none; somebody who sees no bills, the items only.
  const oneLine = adding
    ? `New items ${money(subtotal)}`
    : [`Items ${money(subtotal)}`, bill?.service_charge > 0 ? `service ${money(bill.service_charge)}` : null, onTop > 0 ? `${tax.replace(/ .*/, '')} ${money(onTop)}` : null].filter(Boolean).join(' + ') + (tax && !(onTop > 0) ? `, ${tax} included` : '');
  const sums = !prices.show ? null : (
    <View style={{ gap: 6 }}>
      {wide || !bill ? null : (
        <>
          {row(adding ? 'New items' : 'Items total', money(subtotal), true)}
          {!adding && bill.service_charge > 0 ? row('Service charge', `+${money(bill.service_charge)}`) : null}
          {!adding && tax ? row(onTop > 0 ? `${tax} (on the bill)` : tax, onTop > 0 ? `+${money(onTop)}` : 'In the prices') : null}
          <Dash style={{ marginTop: 2 }} />
        </>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Txt size={14} weight={600}>
            {bill ? total : 'Items total'}
          </Txt>
          {wide || !bill ? (
            <Txt size={11} weight={500} color="textSecondary" tabular numberOfLines={1}>
              {bill ? oneLine : count ? (seesBills && !online ? 'Not connected: the tax is not known' : 'Taxes are added on the bill') : 'Nothing chosen yet'}
            </Txt>
          ) : null}
        </View>
        <Txt size={22} weight={600} tabular accessibilityLiveRegion="polite" style={{ letterSpacing: -0.4, opacity: bill && !fresh ? 0.5 : 1 }}>
          {money(bill ? bill.total : subtotal)}
        </Txt>
      </View>
      {bill && dineIn && guests > 1 && !wide ? (
        <Txt size={11} weight={500} color="textSecondary" tabular style={{ alignSelf: 'flex-end', marginTop: -4 }}>
          About {money(Math.round(bill.total / guests))} per guest
        </Txt>
      ) : null}
    </View>
  );

  return (
    <View
      accessibilityLabel="The order"
      style={[{ width, minHeight: 0, borderRadius: 22, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, overflow: 'hidden' }, t.name === 'light' ? { boxShadow: '0px 12px 32px rgba(24, 24, 27, 0.10)' } : null, t.outline]}
    >
      <Surface.Provider value="card">
        <View style={{ gap: 12, paddingTop: 17, paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Txt size={22} weight={600} numberOfLines={1} style={{ flexShrink: 1, lineHeight: Math.round(t.text(22).fontSize * 1.25), letterSpacing: -0.4 }}>
                  {sent ? orderLabel(sent) : orderLabel(draft)}
                </Txt>
                {sent || order ? (
                  <Txt size={13} weight={600} color="textSecondary" tabular>
                    #{(sent ?? order).number}
                  </Txt>
                ) : null}
              </View>
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
                {sub.filter(Boolean).join(' · ')}
              </Txt>
            </View>
            <StatePill label={state[0]} tone={state[1]} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            {dineIn && !adding && !locked ? (
              <Stepper mini glyph="users" name="guests" value={guests} onChange={(n) => useDraft.setState({ guests: n })} />
            ) : (
              <Txt size={12} weight={600} color="textSecondary" tabular style={{ flex: 1 }}>
                {adding && order ? `${plural(order.items.filter((i) => !['removed', 'cancelled', 'unavailable'].includes(i.status)).reduce((n, i) => n + i.qty, 0), 'item')} already sent` : dineIn ? plural(guests, 'guest') : ''}
              </Txt>
            )}
            <Txt size={12} weight={600} color="textSecondary" tabular accessibilityLiveRegion="polite">
              {plural(draft.lines.length, 'item')} · {count} qty
            </Txt>
          </View>
        </View>

        <ScrollView ref={list} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: t.c.inset }} contentContainerStyle={{ gap: 16, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 16 }}>
          {draft.lines.length ? (
            draft.lines.map(line)
          ) : (
            <View style={{ alignItems: 'center', gap: 8, paddingVertical: 30, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
                <Glyph name="cutlery" size={20} color="primary" />
              </View>
              <Txt size={14} weight={600}>
                No dishes yet
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" center>
                Tap + on any dish to add it here
              </Txt>
            </View>
          )}
        </ScrollView>

        <View style={{ gap: 12, paddingTop: 14, paddingHorizontal: 18, paddingBottom: 18, borderTopWidth: 1, borderTopColor: t.c.line }}>
          {sums}
          {sent ? (
            <View accessibilityRole="alert" style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 18, backgroundColor: t.c.success }}>
              <Glyph name="check" size={20} color="onSolid" stroke={2.6} />
              <Txt size={16} weight={600} color="onSolid">
                Sent to kitchen
              </Txt>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Press
                onPress={() => router.push('/new-order/preview')}
                disabled={!count || sending}
                accessibilityRole="button"
                accessibilityLabel="Review order"
                accessibilityState={{ disabled: !count || sending }}
                aria-disabled={!count || sending}
                style={({ pressed }) => [{ width: 56, height: 56, borderRadius: 18, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.outline]}
              >
                <Glyph name="receipt" size={20} color={count ? 'text' : 'off'} />
              </Press>
              <Button
                title="Send to Kitchen"
                amount={prices.show && count > 0 ? money(subtotal) : undefined}
                icon="send"
                loading={sending}
                disabled={!online || !count}
                onPress={sendOrder}
                style={[{ flex: 1, borderRadius: 18, paddingHorizontal: 10 }, count && online && t.name === 'light' ? { boxShadow: '0px 10px 24px rgba(244, 102, 27, 0.26)' } : null]}
              />
            </View>
          )}
        </View>
      </Surface.Provider>
    </View>
  );
}

// A choice, a note or an allergy of a dish, 22 high.
function Tag({ text, glyph, danger, said }) {
  const t = useTheme();
  const ink = danger ? 'errorText' : 'textSecondary';
  return (
    <View accessible={!!said} accessibilityLabel={said} style={[{ maxWidth: '100%', minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: danger ? t.c.errorTint : t.c.fill }, t.outline]}>
      {glyph ? <Glyph name={glyph} size={11} color={ink} stroke={2.2} /> : null}
      <Txt size={11} weight={600} color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </Txt>
    </View>
  );
}
