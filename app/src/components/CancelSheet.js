import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { money } from '../lib/format';
import { usePrices } from '../lib/prices';
import { useTablet } from '../lib/tablet';
import { useLive } from '../store/live';
import { send } from '../lib/ws';
import { BottomSheet, useSheetTyping } from './BottomSheet';
import { Txt, Title } from './Txt';
import { Glyph } from './Glyph';
import { Chip } from './Chip';
import { Button } from './Button';
import { Stepper } from './Stepper';
import { VegMark } from './VegMark';
import { SheetField, SheetSummary, NotWhileTyping } from './TypingField';
import { Dash } from './Card';
import { dishName, extrasOf } from './OrderLines';

const REASONS = ['Guest changed mind', 'Wrong item ordered', 'Taking too long', 'Quality issue', 'Other'];
// Where the dish is, in the pill beside it: words, background, words' colour, dot.
const STATE = {
  preparing: ['Cooking · Preparing', 'primaryTint', 'link', 'primary'],
  ready: ['Cooked · Ready', 'successTint', 'successText', 'success'],
  delivered: ['Served', 'fill', 'textSecondary', 'quiet'],
};

// Asking a manager to take off a dish the kitchen has started (a cancel) or that was already served
// (a void): how many of it, why, and what the bill comes to without it.
//   item     the order's dish (null keeps the sheet closed)
//   order    its order, for the totals
//   onSend   ({ qty, reason }) sends the request
export function CancelSheet({ item, order, busy, onClose, onSend }) {
  const t = useTheme();
  const prices = usePrices();
  const tablet = !!useTablet();
  const kitchen = useLive((s) => s.terminals?.find((k) => k.id === item?.terminal_id)?.name);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  // The bill after the cancel, worked out by the server (tax, service charge and discount included).
  const [preview, setPreview] = useState(null); // { qty, amount, total_before, total_after }
  const [failed, setFailed] = useState(false);

  // Each time it opens: all of the dish, no reason yet.
  useEffect(() => {
    if (!item) return;
    setQty(item.qty);
    setReason(null);
    setNote('');
    setPreview(null);
    setFailed(false);
  }, [item]);

  useEffect(() => {
    if (!item || !order || !prices.show) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      send('approval.preview', { orderId: order.id, itemId: item.id, qty })
        .then((p) => live && p && setPreview({ ...p, qty }))
        .catch(() => live && setFailed(true));
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [item, order?.id, order?.total, qty, prices.show]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item || !order) return null;
  const voiding = item.status === 'delivered';
  const amount = Math.round(qty * (Number(item.unit_price) || 0) * 100) / 100;
  // The new total comes from the server. Without it (no connection) the items total is shown
  // instead, which is exact without tax and service charge.
  const exact = preview && preview.qty === qty && preview.total_after != null ? preview : null;
  const before = failed ? Number(order.subtotal) : exact ? exact.total_before : Number(order.total);
  const [stateLabel, stateBg, stateFg, stateDot] = STATE[item.status] ?? STATE.preparing;
  const total = failed ? money(Math.max(0, before - amount)) : exact ? money(exact.total_after) : '…';
  const known = !!exact || failed;
  const place = item.status === 'delivered' || !kitchen ? null : `${item.status === 'ready' ? 'Ready' : 'Preparing'} in ${kitchen}`;
  const state = (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: tablet ? 26 : 24, paddingHorizontal: 9, borderRadius: 999, backgroundColor: t.c[stateBg] }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[stateDot] }} />
      <Txt size={12} weight={600} color={stateFg}>
        {(tablet && place) || stateLabel}
      </Txt>
    </View>
  );
  const said = reason === 'Other' ? note.trim() || 'Other' : note.trim() ? `${reason}: ${note.trim()}` : reason;

  return (
    <BottomSheet
      visible
      divided
      width={520}
      onClose={onClose}
      // While the keyboard is up (board 7b2): the dish, the reason and the new total in one row.
      summary={
        <SheetSummary
          lead={<VegMark veg={item.veg} />}
          title={`${dishName(item)} × ${qty}`}
          line={[reason, prices.show && (exact || failed) ? `New total ${failed ? money(Math.max(0, before - amount)) : money(exact.total_after)}` : null].filter(Boolean).join(' · ') || 'No reason picked yet'}
        />
      }
      title={
        <CancelTitle voiding={voiding}>
          {tablet ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Txt size={22} weight={600} accessibilityRole="header" numberOfLines={1} style={{ flex: 1, letterSpacing: -0.3 }}>
                {voiding ? 'Request void' : 'Request cancel'}
              </Txt>
              <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.warningTint }, t.outline]}>
                <Glyph name="shield-check" size={14} color="warningText" stroke={2} />
                <Txt size={12} weight={600} color="warningText">
                  Needs manager approval
                </Txt>
              </View>
            </View>
          ) : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Title accessibilityRole="header">{voiding ? 'Request void' : 'Request cancel'}</Title>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 9, borderRadius: 999, backgroundColor: t.c.primaryTint }}>
                <Glyph name="lock" size={12} color="orangeInk" stroke={2.2} />
                <Txt size={12} weight={600} color="orangeInk">
                  Needs manager approval
                </Txt>
              </View>
            </View>
            {prices.show ? (
              <View style={{ alignItems: 'flex-end', paddingTop: 2 }}>
                <Txt size={12} weight={500} color="textSecondary">
                  Order total
                </Txt>
                <Txt size={22} weight={600} tabular>
                  {money(order.total)}
                </Txt>
              </View>
            ) : null}
          </View>
          )}
        </CancelTitle>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Keep item" variant="secondary" disabled={busy} onPress={onClose} style={tablet ? { flex: 0.83, borderRadius: 18 } : { paddingHorizontal: 18 }} />
          <Button title="Send request" icon="send" loading={busy} disabled={!reason} onPress={() => onSend({ qty, reason: said })} style={[{ flex: 1 }, tablet ? { borderRadius: 18 } : null]} />
        </View>
      }
    >
      <NotWhileTyping>
        {tablet ? (
          <View style={[plate(t), { flexDirection: 'row', gap: 12 }]}>
            <VegMark veg={item.veg} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Txt size={16} weight={600}>
                {dishName(item)}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" style={{ marginBottom: 2 }}>
                {extrasOf(item) || 'No customisation'}
              </Txt>
              {state}
            </View>
            {prices.show ? (
              <Txt size={16} weight={600} tabular>
                {money(item.qty * item.unit_price)}
              </Txt>
            ) : null}
          </View>
        ) : (
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 }, t.edge, t.outline]}>
          <VegMark veg={item.veg} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={14} weight={600}>
              {dishName(item)}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary">
              {[extrasOf(item), prices.show ? `${money(item.unit_price)} each` : null].filter(Boolean).join(' · ') || 'No customisation'}
            </Txt>
          </View>
          {state}
        </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Txt size={15} weight={600} style={{ flexShrink: 1 }}>
            {voiding ? 'Quantity to void' : 'Quantity to cancel'}
          </Txt>
          <Stepper {...(tablet ? { apart: true } : { compact: true })} name={voiding ? 'to void' : 'to cancel'} value={qty} of={item.qty} min={1} max={item.qty} onChange={setQty} />
        </View>

        <View style={{ gap: 10 }}>
          <Txt size={15} weight={600}>
            Reason
          </Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((r) => (
              <Chip key={r} label={r} low={!tablet} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
        </View>
      </NotWhileTyping>

      <SheetField
        icon="note"
        value={note}
        onChangeText={setNote}
        placeholder={reason === 'Other' ? 'Say what happened' : 'Add a note (optional)'}
        label="Note for manager"
        maxLength={120}
        hint={reason === 'Other' ? 'Say what happened. The manager sees this with the request.' : 'Optional. The manager sees this with the request.'}
        picks={['Guest left', 'Ordered twice', 'Wrong table']}
      />

      <NotWhileTyping>
        {prices.show && tablet ? (
          <View style={[plate(t), { paddingVertical: 4 }]}>
            {[[failed ? 'Items total' : 'Order total', money(before), 'text'], [`${item.name_snapshot} × ${qty}`, `−${money(amount)}`, 'errorText']].map(([words, value, ink]) => (
              <View key={ink} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
                <Txt size={14} weight={500} color={ink} style={{ flexShrink: 1 }}>
                  {words}
                </Txt>
                <Txt size={14} weight={500} color={ink} tabular>
                  {value}
                </Txt>
              </View>
            ))}
            <View style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={15} weight={600}>
                {failed ? 'New items total' : 'New total'}
              </Txt>
              <Txt size={24} weight={600} tabular color={known ? 'text' : 'textSecondary'} accessibilityLabel={known ? undefined : 'Working out the new total'} style={{ letterSpacing: -0.4 }}>
                {total}
              </Txt>
            </View>
          </View>
        ) : prices.show ? (
          <View style={[{ gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: t.c.background }, t.edge, t.outline]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={13} weight={500} color="textSecondary">
                {failed ? 'Items total' : 'Order total'}
              </Txt>
              <Txt size={13} weight={500} color="textSecondary" tabular>
                {money(before)}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={13} weight={600} color="errorText" style={{ flexShrink: 1 }}>
                {item.name_snapshot} × {qty}
              </Txt>
              <Txt size={13} weight={600} color="errorText" tabular>
                −{money(amount)}
              </Txt>
            </View>
            <Dash style={{ marginVertical: 4 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Txt size={13} weight={500} color="textSecondary">
                {failed ? 'New items total' : 'New total'}
              </Txt>
              <Txt size={18} weight={600} tabular color={known ? 'text' : 'textSecondary'} accessibilityLabel={known ? undefined : 'Working out the new total'}>
                {total}
              </Txt>
            </View>
          </View>
        ) : null}
      </NotWhileTyping>
    </BottomSheet>
  );
}

// A pale card inside a tablet's white dialog.
const plate = (t) => [{ paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset }, t.outline];

// The title. While the keyboard is up it is one short row (board 7b2): the words and a small
// "Needs approval" tag, without the order total.
function CancelTitle({ voiding, children }) {
  const t = useTheme();
  if (!useSheetTyping()) return children;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Title accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
        {voiding ? 'Request void' : 'Request cancel'}
      </Title>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 24, paddingHorizontal: 9, borderRadius: 999, backgroundColor: t.c.primaryTint }}>
        <Glyph name="lock" size={12} color="orangeInk" stroke={2.2} />
        <Txt size={12} weight={600} color="orangeInk">
          Needs approval
        </Txt>
      </View>
    </View>
  );
}
