// One bill on a desktop, beside the payment queue (boards A3): Items & bill with the way to pay under
// it, Order details, and the kitchen tickets with how long everything took.
import { useEffect, useMemo, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { fonts, useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useCan } from '../../store/auth';
import { useMenu } from '../../store/menu';
import { ItemSheet } from '../../components/ItemSheet';
import { api } from '../../lib/api';
import { send } from '../../lib/ws';
import { toast } from '../../store/toast';
import { clock, duration, money, money2, plural } from '../../lib/format';
import { billOff, cancelRequested, DEAD, ITEM_STATUS, itemCount, lineOff, liveItems, methodLabel, TYPE_LABEL } from '../../lib/orders';
import { orderLabel } from '../../lib/format';
import { Txt } from '../../components/Txt';
import { FieldScroll } from '../../components/FieldScroll';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Notice, ListState } from '../../components/Feedback';
import { taxLabel } from '../../components/DiscountSheet';
import { useTakeOff } from '../../components/TakeOff';
import { extrasOf } from '../../components/OrderLines';
import { DeskButton, Pill } from '../../components/Desk';

const TILE = { dine_in: 'tables', takeaway: 'bag', delivery: 'delivery' };
const round2 = (n) => Math.round(n * 100) / 100;
const lineTotal = (i) => round2(i.qty * i.unit_price);

export function DotLine({ facts, size = 14 }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {facts.filter(Boolean).map((f, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {i ? <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: t.c.floorDot }} /> : null}
          <Txt size={size} weight={500} color="textSecondary" tabular numberOfLines={1}>
            {f}
          </Txt>
        </View>
      ))}
    </View>
  );
}

// Words with an orange line under the chosen one: Items & bill | Order details | KOT (2).
export function PanelTabs({ options, value, onChange, label, height = 44 }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 28, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }} style={{ height, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? t.c.primary : 'transparent', marginBottom: -1 }}>
            {({ hovered }) => (
              <Txt size={height < 36 ? 13 : 15} weight={on ? 600 : 500} color={on ? 'link' : hovered ? 'text' : 'textSecondary'}>
                {o.label}
              </Txt>
            )}
          </Press>
        );
      })}
    </View>
  );
}

// To the bill before or after this one; faded at either end of the queue.
function Turn({ glyph, label, onPress }) {
  const t = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      style={({ hovered }) => ({ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: hovered && onPress ? t.c.chair : t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card, opacity: onPress ? 1 : 0.4 })}
    >
      <Glyph name={glyph} size={18} color="text" />
    </Press>
  );
}

function Sum({ label, value, tone = 'textSecondary' }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={13} weight={500} color={tone}>
        {label}
      </Txt>
      <Txt size={13} weight={600} tabular>
        {value}
      </Txt>
    </View>
  );
}

const Col = ({ width, flex, align = 'center', children }) => <View style={{ width, flex, minWidth: 0, alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>{children}</View>;

function Items({ order, tools, locked, noDiscount, onDiscount, onTake, onEdit }) {
  const t = useTheme();
  const head = (words) => (
    <Txt size={11} weight={600} color="textSecondary">
      {words}
    </Txt>
  );
  return (
    <View role="table" aria-label="Dishes on the bill">
      <View role="row" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 }}>
        <Col flex={1} align="left">{head('Item')}</Col>
        <Col width={44}>{head('Qty')}</Col>
        <Col width={56}>{head('Price')}</Col>
        <Col width={92}>{head('Discount')}</Col>
        <Col width={64} align="right">{head('Amount')}</Col>
        {tools ? <View style={{ width: 68 }} /> : null}
      </View>
      {liveItems(order).map((i) => {
        const asked = cancelRequested(order, i.id);
        const more = extrasOf(i);
        return (
          <View key={i.id} role="row" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingVertical: 1, borderTopWidth: 1, borderTopColor: t.c.line }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <VegMark veg={i.veg} size={14} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={13} weight={600}>
                  {i.name_snapshot}
                  {i.size ? <Txt size={12} weight={500} color="textSecondary">{` ${i.size}`}</Txt> : null}
                </Txt>
                {more || asked ? (
                  <Txt size={12} weight={500} color={asked ? 'warningText' : 'textSecondary'}>
                    {asked ? (i.status === 'delivered' ? 'Void requested' : 'Cancel requested') : more}
                  </Txt>
                ) : null}
              </View>
            </View>
            <Col width={44}>
              <View style={{ minWidth: 30, height: 26, paddingHorizontal: 8, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }}>
                <Txt size={13} weight={600} tabular>
                  {i.qty}
                </Txt>
              </View>
            </Col>
            <Col width={56}>
              <Txt size={13} weight={500} color="textSecondary" tabular>
                {money(i.unit_price)}
              </Txt>
            </Col>
            <Col width={92}>
              <DiscountBox item={i} disabled={noDiscount} onOpen={onDiscount} />
            </Col>
            <Col width={64} align="right">
              <Txt size={13} weight={600} tabular>
                {money(round2(lineTotal(i) - lineOff(i)))}
              </Txt>
              {lineOff(i) > 0 ? (
                <Txt size={11} weight={500} color="textSecondary" tabular style={{ textDecorationLine: 'line-through' }}>
                  {money(lineTotal(i))}
                </Txt>
              ) : null}
            </Col>
            {tools ? (
              <View style={{ width: 68, flexDirection: 'row', gap: 4 }}>
                <RowButton glyph="pencil" label={`Change ${i.name_snapshot}`} disabled={locked || asked || !['sent', 'accepted'].includes(i.status)} onPress={() => onEdit(i)} />
                <RowButton glyph="trash" danger label={`Take ${i.name_snapshot} off the bill`} disabled={locked || asked} onPress={() => onTake(i)} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// A small button on a dish's row of the bill.
function RowButton({ glyph, label, danger, disabled, onPress }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} hitSlop={2} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={({ hovered }) => ({ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered && !disabled ? (danger ? t.c.errorTint : t.c.fill) : 'transparent', opacity: disabled ? 0.35 : 1 })}>
      <Glyph name={glyph} size={16} color={danger ? 'errorText' : 'textSecondary'} />
    </Press>
  );
}

// A discount in one box (boards A3): the figure, then percent or rupees; for a dish (item) or, with
// its name before it, for the whole bill (order). Enter, or one of the two, opens the discount sheet
// with them filled in, where the reason is chosen and the limit applies.
function DiscountBox({ order, item, disabled, onOpen }) {
  const t = useTheme();
  const on = item ?? order;
  const given = on.discount_value > 0 ? String(on.discount_value) : '';
  const [text, setText] = useState(given);
  useEffect(() => setText(given), [on.id, given]);
  const kind = on.discount_type === 'amount' && given ? 'amount' : 'pct';
  const about = item ? `Discount on ${item.name_snapshot}` : 'Bill discount';
  const open = (type) => {
    const value = text.replace(/[^0-9.]/g, '');
    onOpen({ itemId: item?.id, type, value: value && (value !== given || type === kind) ? value : undefined });
    setText(given);
  };
  const height = item ? 26 : 30;
  const edge = { height: '100%', alignItems: 'center', justifyContent: 'center' };
  const line = { borderLeftWidth: 1, borderLeftColor: t.c.cardLine };
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'center', borderRadius: 9, borderWidth: 1, borderColor: t.c.cardLine, overflow: 'hidden', opacity: disabled ? 0.45 : 1 }}>
      {item ? null : (
        <Press onPress={() => onOpen()} disabled={disabled} accessibilityRole="button" accessibilityLabel={about} style={{ height: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, borderRightWidth: 1, borderRightColor: t.c.cardLine }}>
          <Glyph name="tag" size={14} color="text" />
          <Txt size={12} weight={600}>{about}</Txt>
        </Press>
      )}
      <TextInput value={text} onChangeText={setText} onSubmitEditing={() => open(kind)} editable={!disabled} placeholder="0" placeholderTextColor={t.c.textSecondary} keyboardType="decimal-pad" maxLength={7} accessibilityLabel={`${about}, figure`} style={[edge, { width: item ? 36 : 40, padding: 0, textAlign: 'center', fontFamily: fonts[600], fontSize: t.text(12).fontSize, color: t.c.text, ...Platform.select({ web: { outlineStyle: 'none' } }) }]} />
      {[['pct', '%', 'percent'], ['amount', '₹', 'rupees']].map(([type, mark, said]) => {
        const chosen = type === kind;
        return (
          <Press key={type} onPress={() => open(type)} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${about} in ${said}`} accessibilityState={{ selected: chosen }} style={[edge, line, { width: item ? 27 : 30, backgroundColor: chosen ? t.c.primary : 'transparent' }]}>
            <Txt size={12} weight={600} color={chosen ? 'onPrimary' : 'textSecondary'}>{mark}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

// The bin at the end of a dish's row.
function TakeButton({ label, disabled, onPress }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} hitSlop={2} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.errorTint : 'transparent', opacity: disabled ? 0.35 : 1 })}>
      <Glyph name="trash" size={17} color="errorText" />
    </Press>
  );
}

//   onTake  (item) takes a dish off; null when that is not possible (any more)
export function OrderDetails({ order, data, onTake }) {
  const t = useTheme();
  const names = (list, word) =>
    list?.length ? (
      <Txt size={12} weight={500} color="textSecondary">
        {word} <Txt size={12} weight={600}>{list.join(', ')}</Txt>
      </Txt>
    ) : null;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Txt size={15} weight={600}>
          Ordered items <Txt size={15} weight={500} color="textSecondary">· {order.items.length}</Txt>
        </Txt>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {names(data?.cooked_by, 'Cooked by')}
          {names(data?.served_by, 'Served by')}
        </View>
      </View>
      {order.items.map((i) => {
        const dead = DEAD.includes(i.status);
        const state = ITEM_STATUS[i.status];
        return (
          <View key={i.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, opacity: dead ? 0.6 : 1 }, t.edge]}>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <VegMark veg={i.veg} size={14} />
                <Txt size={15} weight={600} style={{ flexShrink: 1, minWidth: 0, textDecorationLine: dead ? 'line-through' : 'none' }}>
                  {i.name_snapshot}
                </Txt>
                <Txt size={12} weight={500} color="textSecondary" tabular style={{ flexShrink: 0 }}>
                  {money(i.unit_price)} each
                </Txt>
                <Pill label={state?.label ?? i.status} tone={dead ? 'error' : i.status === 'delivered' ? 'neutral' : 'primary'} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <View style={{ minHeight: 24, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 7, backgroundColor: t.c.fill }}>
                  <Txt size={12} weight={600} tabular>
                    Qty {i.qty}
                  </Txt>
                </View>
                {i.size ? <Txt size={12} weight={500} color="textSecondary">{i.size}</Txt> : null}
                {[...(i.customisations ?? []), ...(i.addons ?? []).map((a) => `+ ${a.name}`)].map((x) => (
                  <Txt key={x} size={12} weight={500} color="link">{x}</Txt>
                ))}
              </View>
              {i.note ? (
                <Txt size={12} weight={500} color="textSecondary">
                  <Txt size={12} weight={600}>Note</Txt> · {i.note}
                </Txt>
              ) : null}
              {i.allergy_note ? <Txt size={12} weight={600} color="errorText">Allergy: {i.allergy_note}</Txt> : null}
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Txt size={16} weight={600} tabular>
                {money(dead ? 0 : lineTotal(i))}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" tabular>
                {i.qty} × {money(i.unit_price)}
              </Txt>
            </View>
            {onTake && !dead ? (
              cancelRequested(order, i.id) ? <Pill tone="warning" label={i.status === 'delivered' ? 'Void requested' : 'Cancel requested'} /> : <TakeButton label={`Take ${i.name_snapshot} off the order`} onPress={() => onTake(i)} />
            ) : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: 14, borderTopWidth: 1, borderTopColor: t.c.line }}>
        <Txt size={15} weight={600}>Items total</Txt>
        <Txt size={22} weight={600} tabular>{money(order.subtotal)}</Txt>
      </View>
    </View>
  );
}

const stamp = (list, pick) => {
  const times = list.map((i) => i[pick]).filter(Boolean).map((x) => new Date(x).getTime());
  return times.length ? times : null;
};
const minutes = (a, b) => (a != null && b != null ? Math.max(0, Math.round((b - a) / 60000)) : null);

// What happened to the order, one step under another: a green tick for what is done, a dashed ring
// for what is still to come; and how long the cooking and the serving took.
export function Lifecycle({ order, data }) {
  const t = useTheme();
  if (!data) return <ListState loading rows={4} rowHeight={56} />;
  const list = liveItems(order);
  const all = (pick) => list.length > 0 && list.every((i) => i[pick]);
  const min = (x) => (x ? Math.min(...x) : null);
  const max = (x) => (x ? Math.max(...x) : null);
  const sent = data.kots.length ? new Date(data.kots[0].sent_at).getTime() : null;
  const start = min(stamp(list, 'started_at'));
  const ready = all('ready_at') ? max(stamp(list, 'ready_at')) : null;
  const served = all('delivered_at') ? max(stamp(list, 'delivered_at')) : null;
  const cook = minutes(start ?? sent, ready);
  const serve = minutes(ready, served);
  const total = minutes(sent, served);
  const chefs = data.cooked_by?.length ? `By ${data.cooked_by.join(', ')}` : null;
  const steps = [
    { glyph: 'clipboard', title: 'Order taken', sub: `By ${data.kots[0]?.sent_by_name ?? order.waiter_name}`, at: order.created_at },
    ...data.kots.map((k) => ({ glyph: 'receipt', title: `KOT #${k.number} sent`, sub: [k.terminal_name, k.note].filter(Boolean).join(' · '), at: k.sent_at })),
    { glyph: 'chef-hat', title: 'Cooking started', sub: chefs ?? 'By the kitchen', at: start },
    { glyph: 'pot', title: 'Cooking done', sub: ready ? 'Ready at the pass' : 'Not ready yet', at: ready, took: cook },
    { glyph: 'bell', title: 'Served', sub: served ? (data.served_by?.length ? `By ${data.served_by.join(', ')}` : 'At the table') : 'Not served yet', at: served, took: serve },
    ...(order.bill_requested_at ? [{ glyph: 'receipt', title: 'Bill asked for', sub: orderLabel(order), at: order.bill_requested_at }] : []),
    ...(order.paid_at ? [{ glyph: 'payments', title: 'Paid', sub: methodLabel(order.payment_method), at: order.paid_at }] : []),
  ];
  const facts = [
    ['chef-hat', 'Cooking time', cook],
    ['bell', 'Serving time', serve],
    ['clock', 'Total', total],
    ['bars', 'Avg cooking time', data.usual?.cook],
    ['bars', 'Avg serving time', data.usual?.serve],
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 18 }}>
      <View style={{ flexGrow: 1, flexBasis: 300, minWidth: 0 }}>
        <Txt size={18} weight={600} accessibilityRole="header" style={{ marginBottom: 16 }}>
          Order lifecycle
        </Txt>
        {steps.map((s, i) => {
          const done = s.at != null;
          const next = steps[i + 1]?.at != null;
          return (
            <View key={`${s.title}${i}`} accessible accessibilityLabel={`${s.title}${done ? `, ${clock(s.at)}` : ''}, ${s.sub}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingBottom: 20 }}>
              {i < steps.length - 1 ? <View style={{ position: 'absolute', left: 91, top: 30, bottom: -4, width: 2, backgroundColor: next ? t.c.success : t.c.line }} /> : null}
              <Txt size={13} weight={500} color="textSecondary" tabular style={{ width: 64, textAlign: 'right', paddingTop: 5 }}>
                {done ? clock(s.at) : '–'}
              </Txt>
              {done ? (
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
                  <Glyph name="check" size={14} color="onSolid" stroke={2.6} />
                </View>
              ) : (
                <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: t.c.off, backgroundColor: t.c.card }} />
              )}
              <View style={{ width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.background }}>
                <Glyph name={s.glyph} size={18} color={done ? 'text' : 'hint'} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Txt size={15} weight={600} color={done ? 'text' : 'textSecondary'}>{s.title}</Txt>
                <Txt size={13} weight={500} color="textSecondary">{s.sub}</Txt>
                {s.took != null ? <Pill label={duration(s.took)} tone="strong" style={{ marginTop: 6 }} /> : null}
              </View>
            </View>
          );
        })}
      </View>
      <View style={[{ width: 270, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18 }, t.edge]}>
        <Txt size={16} weight={600} style={{ marginBottom: 6 }}>
          Order time insights
        </Txt>
        {facts.map(([glyph, label, value], i) => (
          <View key={label} style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
            <Glyph name={glyph} size={17} color="textSecondary" />
            <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>{label}</Txt>
            <Txt size={15} weight={600} tabular>{value == null ? '–' : duration(value)}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

// tiles, chosen, onMethod   the ways to pay; onPay goes on to take the money
// onReopen  null when this person may not put the table back (or it is not closed)
// queue     { at, of, before, after } while the queue is folded away: the bill's place in it and the way to
//           the ones beside it. The bill is wider then: its sums stand beside the amount and the ways to pay.
export function DeskBill({ order, due, paid, blocked, closed, taken, waitingDiscount, tiles, chosen, onMethod, onPay, onDiscount, onReopen, onEdit, onPrint, printing, queue }) {
  const t = useTheme();
  const router = useRouter();
  const manages = useCan('orders.manage');
  const collects = useCan('payments.collect');
  const [tab, setTab] = useState('bill');
  const [data, setData] = useState(null);
  const off = useTakeOff(order);
  const [busy, setBusy] = useState(false);
  const [width, setWidth] = useState(0); // of the panel: wide enough, the sums stand beside the ways to pay
  const [editing, setEditing] = useState(null); // the dish open in the item sheet
  const menuItems = useMenu((s) => s.items);
  const loadMenu = useMenu((s) => s.load);
  useEffect(() => {
    loadMenu();
  }, [loadMenu]);
  const saveEdit = async (chosen) => {
    try {
      await send('item.edit', { itemId: editing.id, size: chosen.size, qty: chosen.qty, customisations: chosen.customisations, note: chosen.note, allergyNote: chosen.allergyNote });
      toast(`${editing.name_snapshot} updated`, { tone: 'success' });
      setEditing(null);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
  };
  // The saved dish, shaped like a draft line so the item sheet opens filled in.
  const line = useMemo(() => editing && { key: String(editing.id), size: editing.size, qty: editing.qty, customisations: editing.customisations, addons: editing.addons || [], addonsTotal: (editing.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0), note: editing.note || '', allergyNote: editing.allergy_note || '' }, [editing]);
  const print = order.items.map((i) => i.status).join() + order.paid_total;
  useEffect(() => {
    let on = true;
    api(`/orders/${order.id}`)
      .then((d) => on && setData(d))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [order.id, print]);
  const clearDiscount = async () => {
    setBusy(true);
    try {
      await send('discount.apply', { orderId: order.id, type: 'pct', value: 0, all: true });
      toast('Discounts taken off', { tone: 'success' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };
  const canChange = !order.paid_total;
  const plain = round2(order.subtotal ? (order.total / Math.max(1, order.subtotal - order.discount_amount)) * order.subtotal : 0);
  const tax = (order.tax_lines ?? []).reduce((n, l) => n + Number(l.amount), 0);

  const sums = (
    <>
      <Sum label={`Items total (${itemCount(order)})`} value={money2(order.subtotal)} />
      {order.discount_amount > billOff(order) ? <Sum label="Item discounts" value={`−${money2(order.discount_amount - billOff(order))}`} tone="text" /> : null}
      {billOff(order) > 0 ? <Sum label={`Bill discount${order.discount_type !== 'amount' && order.discount_value ? ` (${order.discount_value}%)` : ''}${order.discount_reason ? ` · ${order.discount_reason}` : ''}`} value={`−${money2(billOff(order))}`} tone="text" /> : null}
      {order.service_charge > 0 ? <Sum label="Service charge" value={`+${money2(order.service_charge)}`} /> : null}
      {tax > 0 ? <Sum label={taxLabel(order.tax_lines)} value={`+${money2(tax)}`} /> : null}
      {order.round_off ? <Sum label="Round off" value={`${order.round_off > 0 ? '+' : '−'}${money2(Math.abs(order.round_off))}`} /> : null}
      {paid.map((p) => (
        <Sum key={p.id} label={`Paid · ${methodLabel(p.method)} · ${clock(p.created_at)}`} value={`${p.kind === 'refund' ? '+' : '−'}${money2(p.amount)}`} tone="successText" />
      ))}
    </>
  );
  const notes = (
    <>
      {waitingDiscount ? <Notice tone="warning" icon="clock-outline" title="Discount waiting for approval" text="It is not on the bill until a manager approves it." /> : null}
      {blocked && !waitingDiscount ? <Notice tone="warning" icon="lock-outline" text={blocked} /> : null}
    </>
  );
  const beside = !!queue; // only when the panel is expanded; otherwise one under the other
  const amount = (
    <View accessible accessibilityLabel={`Amount due ${money(due)}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: t.c.primaryLine, backgroundColor: t.c.primaryTint }}>
      <Txt size={15} weight={600}>Amount due</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {order.discount_amount > 0 && canChange ? (
          <>
            <Txt size={16} weight={500} color="textSecondary" tabular style={{ textDecorationLine: 'line-through' }}>{money(Math.round(plain))}</Txt>
            <Glyph name="arrow-right" size={18} color="textSecondary" />
          </>
        ) : null}
        <Txt size={24} weight={600} tabular>{money(due)}</Txt>
      </View>
    </View>
  );
  const ways = collects ? (
    <View style={{ gap: 6 }}>
      <Txt size={12} weight={600}>Payment method</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Payment method" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {tiles.map((m) => {
          const on = m.value === chosen;
          return (
            <Press key={m.value} onPress={() => onMethod(m.value)} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={m.label} style={({ hovered }) => ({ flexGrow: 1, flexBasis: beside ? '30%' : 130, height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, borderWidth: on ? 2 : 1, borderColor: on ? t.c.primary : t.c.cardLine, backgroundColor: on ? t.c.primaryTint : hovered ? t.c.background : t.c.card })}>
              {width >= 720 ? <Glyph name={m.glyph} size={17} color={on ? 'primary' : 'text'} /> : null}
              <Txt size={12} weight={600}>{m.label}</Txt>
            </Press>
          );
        })}
      </View>
    </View>
  ) : null;

  return (
    <>
      <FieldScroll style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 6, paddingHorizontal: 16, gap: 5 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: t.c.primaryLine, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
            <Glyph name={TILE[order.type] ?? 'tables'} size={20} color="primary" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={22} weight={600} numberOfLines={1} accessibilityRole="header">
              {orderLabel(order)}
            </Txt>
            <DotLine size={12} facts={[`Bill #${order.number}`, order.guests ? plural(order.guests, 'guest') : null, order.area_name ?? TYPE_LABEL[order.type], order.waiter_name]} />
          </View>
          {queue?.of > 1 && queue.at ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 4 }}>
              <Txt size={13} weight={600} color="textSecondary" tabular style={{ marginRight: 4 }}>
                {queue.at} of {queue.of}
              </Txt>
              <Turn glyph="chevron-left" label="Previous bill" onPress={queue.before} />
              <Turn glyph="chevron-right" label="Next bill" onPress={queue.after} />
            </View>
          ) : null}
          {onReopen ? <DeskButton glyph="restore" title={order.type === 'dine_in' ? 'Reopen table' : 'Reopen order'} disabled={taken} onPress={onReopen} /> : !closed ? <DeskButton glyph="pencil" title="Edit order" onPress={onEdit} /> : null}
        </View>
        <PanelTabs
          height={30}
          label="Bill views"
          value={tab}
          onChange={setTab}
          options={[{ value: 'bill', label: 'Items & bill' }, { value: 'order', label: 'Order details' }, { value: 'kot', label: `KOT${data ? ` (${data.kots.length})` : ''}` }]}
        />

        {tab === 'order' ? <OrderDetails order={order} data={data} /> : null}
        {tab === 'kot' ? <Lifecycle order={order} data={data} /> : null}
        {tab === 'bill' ? (
          <>
            {closed ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: taken ? t.c.warningTint : t.c.successTint }}>
                <Glyph name={taken ? 'users' : 'check'} size={14} color={taken ? 'warningText' : 'successText'} />
                <Txt size={12} weight={500} color={taken ? 'warningText' : 'successText'} style={{ flex: 1 }}>
                  {taken ? `${orderLabel(order)} has new guests now, so this order cannot be reopened.` : `${order.waiter_name} closed ${orderLabel(order)} at ${clock(order.handed_over_at)}. Take the payment here${onReopen ? ', or reopen it to change dishes' : ''}.`}
                </Txt>
              </View>
            ) : null}
            <Items order={order} tools={manages && canChange} locked={closed} noDiscount={!!waitingDiscount || !canChange} onDiscount={onDiscount} onTake={off.take} onEdit={setEditing} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: t.c.line }}>
              {manages && canChange ? <DeskButton small glyph="plus" title="Add item" disabled={closed} onPress={() => router.push(`/orders/add/${order.id}`)} /> : null}
              <View style={{ flex: 1 }} />
              <DiscountBox order={order} disabled={!!waitingDiscount || !canChange} onOpen={onDiscount} />
              <DeskButton small glyph="trash" variant="danger" title="Clear discounts" busy={busy} disabled={!(order.discount_amount > 0) || !canChange || !!waitingDiscount} onPress={clearDiscount} />
            </View>
            {notes}
            <View style={{ flexDirection: beside ? 'row' : 'column', alignItems: 'stretch', gap: beside ? 16 : 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: t.c.line }}>
              <View style={{ flex: beside ? 1 : undefined, minWidth: 0, gap: 3 }}>{sums}</View>
              <View style={{ flex: beside ? 1.15 : undefined, minWidth: 0, gap: 6 }}>
                {amount}
                {ways}
              </View>
            </View>
          </>
        ) : null}
      </FieldScroll>
      <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 6, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: t.c.line }}>
        <DeskButton small glyph="printer" title="Print bill" busy={printing} onPress={onPrint} style={{ flex: 1, minHeight: 38 }} />
        {collects ? <DeskButton small variant="primary" title={`Proceed to payment · ${money(due)}`} after="arrow-right" disabled={!!blocked || due <= 0} onPress={onPay} style={{ flex: 2, minHeight: 38 }} /> : null}
      </View>

      {off.sheets}
      <ItemSheet item={editing ? menuItems.find((m) => m.id === editing.menu_item_id) ?? null : null} line={line} onClose={() => setEditing(null)} onSubmit={saveEdit} />
    </>
  );
}
