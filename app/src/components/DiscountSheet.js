import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useTheme, fonts } from '../theme';
import { useAuth } from '../store/auth';
import { send } from '../lib/ws';
import { toast } from '../store/toast';
import { money } from '../lib/format';
import { itemsOff } from '../lib/orders';
import { ROLE_LABEL } from '../lib/roles';
import { useTablet } from '../lib/tablet';
import { BottomSheet } from './BottomSheet';
import { Txt, Title } from './Txt';
import { Glyph } from './Glyph';
import { Chip } from './Chip';
import { Button } from './Button';
import { Tabs } from './Lists';
import { Pick, MoneyField } from './Kit';
import { Dash } from './Card';
import { NoteField } from './ItemSheet';
import { Slider } from './Slider';

const num = (text) => Number(String(text).replace(/[^0-9.]/g, '')) || 0;
const round2 = (n) => Math.round(n * 100) / 100;
const pctText = (n) => `${Number(Number(n).toFixed(1))}%`;

// The taxes as one line: CGST 2.5% and SGST 2.5% read as GST 5%; several rates read as GST.
export function taxLabel(lines = []) {
  if (lines.length === 0) return 'Tax';
  if (!lines.every((l) => /^[CSI]?GST\b/.test(l.label))) return lines.length === 1 ? lines[0].label : 'Tax';
  const rates = [...new Set(lines.filter((l) => !/^SGST/.test(l.label)).map((l) => (/^CGST/.test(l.label) ? l.rate * 2 : l.rate)))];
  return rates.length === 1 ? `GST ${pctText(rates[0])}` : 'GST';
}

// One line of the sheet's sum: words at the left, the amount at the right.
function Sum({ label, value, tone = 'textSecondary', strong }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={13} weight={strong ? 600 : 500} color={tone} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt size={13} weight={strong ? 600 : 500} color={tone} tabular>
        {value}
      </Txt>
    </View>
  );
}

// Whether the discount needs a manager: a peach pill with a lock, or a green one with a tick.
function Limit({ over }) {
  const t = useTheme();
  const ink = over ? 'orangeInk' : 'successText';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 26, paddingHorizontal: 10, borderRadius: t.radius.pill, backgroundColor: over ? t.c.primaryTint : t.c.successTint }}>
      <Glyph name={over ? 'lock' : 'check'} size={12} color={ink} stroke={2.4} />
      <Txt size={12} weight={600} color={ink}>
        {over ? 'Needs approval' : 'Within limit'}
      </Txt>
    </View>
  );
}

// The discount being given: what was chosen, what the bill comes to with it, and sending it. Both
// drawings of the sheet, the phone's and the tablet's, work with this.
//   start   a percentage it opens with (a quick pill on the tablet's bill)
//   quiet   the page itself shows that a request went to the manager: no message on top
function useDiscount({ visible, order, itemId, start, startType, quiet, onClose, onApplied }) {
  const settings = useAuth((s) => s.restaurant?.settings);
  const me = useAuth((s) => s.user);
  const ownLimit = me?.discount_limit ?? 0;
  const [type, setType] = useState('pct');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null);
  const [preview, setPreview] = useState(null); // the bill with this discount: { key, total, tax_lines, … }
  const [failed, setFailed] = useState(false);

  // Each time it opens: the discount already on the bill, no reason yet.
  useEffect(() => {
    if (!visible) return;
    const now = itemId == null ? order : order.items.find((i) => i.id === itemId) ?? {};
    setType(startType ?? (start == null && now.discount_type === 'amount' && now.discount_value > 0 ? 'amount' : 'pct'));
    setValue(start != null ? String(start) : now.discount_value > 0 && (!startType || (now.discount_type === 'amount') === (startType === 'amount')) ? String(now.discount_value) : '');
    setReason(null);
    setNote('');
    setBusy(null);
    setPreview(null);
    setFailed(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = num(value);
  const item = itemId == null ? null : order?.items.find((i) => i.id === itemId) ?? null;
  const itemsTotal = Number(order?.subtotal) || 0;
  // What the discount is taken from: the dish, or the bill as the dishes' own discounts leave it.
  const subtotal = item ? round2(item.qty * item.unit_price) : round2(itemsTotal - (order ? itemsOff(order) : 0));
  const amount = type === 'pct' ? round2((subtotal * v) / 100) : v;
  const pct = type === 'pct' ? v : subtotal > 0 ? round2((v / subtotal) * 100) : 0;
  const tooMuch = type === 'pct' ? v > 100 : v > subtotal;
  const key = `${type}:${v}`;

  useEffect(() => {
    if (!visible || !order || tooMuch) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      send('discount.preview', { orderId: order.id, itemId: itemId ?? undefined, type, value: v })
        .then((p) => live && p && (setPreview({ ...p, key }), setFailed(false)))
        .catch(() => live && setFailed(true));
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [visible, key, order?.id, order?.total]); // eslint-disable-line react-hooks/exhaustive-deps

  const exact = preview && preview.key === key ? preview : null;
  const limit = exact?.limit ?? ownLimit;
  const share = exact?.pct ?? (itemsTotal > 0 ? round2((amount / itemsTotal) * 100) : 0); // of all the bill's discounts
  const over = share > limit && !tooMuch; // more than the bill is a mistake, not something to ask a manager for
  const why = [reason, note.trim()].filter(Boolean).join(' — ');
  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
  const presets = settings?.discount_presets ?? [5, 10, 15, 20, 25];
  const reasons = settings?.discount_reasons ?? ['Regular customer', 'Other'];

  const apply = async () => {
    setBusy('apply');
    try {
      if (over) {
        await send('approval.request', { type: 'discount', orderId: order.id, itemId: itemId ?? undefined, payload: { type, value: v, reason: why } });
        if (!quiet) toast('Discount request sent to the manager', { icon: 'shield-account-outline', duration: 4000 });
        onClose();
      } else {
        await send('discount.apply', { orderId: order.id, itemId: itemId ?? undefined, type, value: v, reason: why });
        toast(`Discount of ${money(exact?.off ?? amount)} applied`, { tone: 'success' });
        onClose();
        if (!free) onApplied?.();
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('remove');
    try {
      await send('discount.apply', { orderId: order.id, itemId: itemId ?? undefined, type: 'pct', value: 0 });
      toast('Discount removed', { tone: 'success' });
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const ready = v > 0 && !tooMuch && !!why;
  // Someone who may give any discount (a manager) applies it and stays on the bill (board M4c).
  const free = limit >= 100;
  const pickType = (kind) => {
    setType(kind);
    setValue('');
  };
  // What the bill comes to: null while the server works it out, and for a discount that cannot be given.
  const total = tooMuch ? null : exact ? exact.total : failed ? Math.max(0, subtotal - amount) : null;
  const given = (item ?? order)?.discount_value > 0;
  return { item, given, me, type, pickType, value, setValue, reason, setReason, note, setNote, busy, exact, total, failed, v, subtotal, amount, pct, tooMuch, limit, over, free, presets, reasons, ready, apply, remove };
}

// The new total at the foot of the sheet.
function NewTotal({ discount: { total, tooMuch, exact, failed }, size }) {
  return (
    <>
      <Txt size={13} weight={500} color="textSecondary" style={{ flexGrow: 1, textAlign: 'right' }}>
        {failed && !exact ? 'New items total' : 'New total'}
      </Txt>
      <Txt size={size} weight={600} tabular color={total === null ? 'textSecondary' : 'text'} accessibilityLabel={total !== null ? undefined : tooMuch ? 'No new total' : 'Working out the new total'}>
        {total !== null ? money(total) : tooMuch ? '–' : '…'}
      </Txt>
    </>
  );
}

// The discount sheet: a percentage or a fixed amount, a reason, and what the bill comes to with it
// (worked out by the server, tax included). Within the person's own limit it is applied at once and
// the bill goes on; above it, it goes to a manager and the bill waits for the answer.
//   onApplied  after a discount within the limit is applied (the bill moves on to payment)
//   next       the words on that button: Proceed to payment, or Apply discount
//   start, quiet  see useDiscount
export function DiscountSheet({ visible, order, onClose, onApplied, next = 'Proceed to payment', itemId, start, startType, quiet }) {
  const t = useTheme();
  const tablet = !!useTablet();
  const discount = useDiscount({ visible, order, itemId, start, startType, quiet, onClose, onApplied });
  if (!order) return null;
  if (tablet) return <DiscountDialog visible={visible} order={order} onClose={onClose} discount={discount} />;
  const { me, type, pickType, value, setValue, reason, setReason, note, setNote, busy, exact, v, subtotal, amount, pct, tooMuch, limit, over, free, presets, reasons, ready, apply, remove } = discount;
  return (
    <BottomSheet
      visible={visible}
      divided
      onClose={busy ? () => {} : onClose}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Title accessibilityRole="header">{discount.item ? `Discount on ${discount.item.name_snapshot}` : 'Apply discount'}</Title>
            {free ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, minHeight: 26, paddingHorizontal: 10, borderRadius: t.radius.pill, backgroundColor: t.c.successTint }}>
                <Glyph name="check" size={12} color="successText" stroke={2.4} />
                <Txt size={12} weight={600} color="successText">
                  No approval needed
                </Txt>
              </View>
            ) : (
              <Txt size={13} weight={500} color="textSecondary">
                Max without approval:{' '}
                <Txt size={13} weight={600} tabular>
                  {discount.item ? `${pctText(limit)} of the bill` : `${pctText(limit)} · ${money(round2((order.subtotal * limit) / 100))}`}
                </Txt>
              </Txt>
            )}
          </View>
          <View style={{ alignItems: 'flex-end', paddingTop: 2 }}>
            <Txt size={12} weight={500} color="textSecondary">
              Bill amount
            </Txt>
            <Txt size={22} weight={600} tabular>
              {money(order.total)}
            </Txt>
          </View>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Cancel" variant="secondary" disabled={!!busy} onPress={onClose} style={{ paddingHorizontal: 20 }} />
          {over ? (
            <Button title="Send request" icon="send" loading={busy === 'apply'} disabled={!ready || busy === 'remove'} onPress={apply} style={{ flex: 1 }} />
          ) : free ? (
            <Button title="Apply" icon="check" amount={exact && v > 0 && !tooMuch ? money(exact.total) : undefined} loading={busy === 'apply'} disabled={!ready || busy === 'remove'} onPress={apply} style={{ flex: 1 }} />
          ) : (
            <Button title={next} after={next === 'Proceed to payment' ? 'arrow-right' : undefined} loading={busy === 'apply'} disabled={!ready || busy === 'remove'} onPress={apply} style={{ flex: 1 }} />
          )}
        </View>
      }
    >
      <Tabs
        low
        choice
        options={[
          { value: 'pct', label: 'Percentage' },
          { value: 'amount', label: 'Fixed amount' },
        ]}
        value={type}
        onChange={pickType}
      />

      {type === 'pct' ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Discount" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {presets.map((p) => (
            <Pick key={p} pill label={pctText(p)} selected={v === p} onPress={() => setValue(v === p ? '' : String(p))} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <MoneyField label="Discount amount" placeholder="Discount amount" value={value} onChangeText={setValue} error={tooMuch} />
          {tooMuch ? (
            <Txt size={12} weight={500} color="errorText">
              The discount cannot be more than {money(subtotal)}.
            </Txt>
          ) : null}
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Txt size={15} weight={600}>
          Reason
        </Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel="Reason" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {reasons.map((r) => (
            <Chip key={r} label={r} low selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
          ))}
        </View>
      </View>

      <NoteField icon="note" value={note} onChangeText={setNote} placeholder="Add a note (optional)" label="Note" maxLength={120} low />

      <View style={[{ gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: t.c.background }, t.edge, t.outline]}>
        <Sum label={discount.item ? discount.item.name_snapshot : 'Items total'} value={money(subtotal)} />
        {v > 0 && !tooMuch ? <Sum label={`Discount ${pctText(pct)}`} value={`−${money(exact?.off ?? amount)}`} tone="link" strong /> : null}
        {exact?.service_charge > 0 ? <Sum label="Service charge" value={`+${money(exact.service_charge)}`} /> : null}
        {exact?.tax_total > 0 ? <Sum label={taxLabel(exact.tax_lines)} value={`+${money(exact.tax_total)}`} /> : null}
        <Dash style={{ marginVertical: 4 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {free ? (
            <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
              By {me?.name} · {ROLE_LABEL[me?.role] ?? me?.role}
            </Txt>
          ) : v > 0 && !tooMuch ? (
            <Limit over={over} />
          ) : null}
          <NewTotal discount={discount} size={18} />
        </View>
      </View>

      {discount.given ? <Button title="Remove discount" variant="link" danger disabled={!!busy} loading={busy === 'remove'} onPress={remove} style={{ alignSelf: 'center' }} /> : null}
    </BottomSheet>
  );
}

// Round amounts that suit the bill: ₹50 to ₹250 off a bill of ₹820, ₹500 to ₹2,500 off one of ₹9,000.
function roundAmounts(subtotal) {
  const unit = subtotal > 5000 ? 500 : subtotal > 1500 ? 100 : subtotal > 250 ? 50 : 10;
  const step = unit / 5;
  return { step, max: Math.max(step, Math.min(unit * 6, Math.floor(subtotal / step) * step)), picks: [1, 2, 3, 4, 5].map((n) => n * unit).filter((n) => n <= subtotal) };
}

// The number chosen, in a peach box; a tap types another one.
function ValueBox({ value, onChangeText, before, after, label, wrong }) {
  const t = useTheme();
  const field = useRef(null);
  const ink = wrong ? 'errorText' : 'orangeInk';
  return (
    <Pressable onPress={() => field.current?.focus()} hitSlop={8} accessible={false} style={[{ minWidth: 64, height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, backgroundColor: wrong ? t.c.errorTint : t.c.primaryTint }, t.outline]}>
      {before ? <Txt size={15} weight={700} color={ink}>{before}</Txt> : null}
      <TextInput
        ref={field}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9.]/g, '').replace(/(\..*)\./, '$1').slice(0, 7))}
        placeholder="0"
        placeholderTextColor={t.c[ink]}
        keyboardType="decimal-pad"
        accessibilityLabel={label}
        style={{ width: Math.max(1, value.length) * t.text(15).fontSize * 0.64 + 3, height: 32, padding: 0, textAlign: after ? 'right' : 'left', fontFamily: fonts[700], fontSize: t.text(15).fontSize, color: t.c[ink], ...Platform.select({ web: { outlineStyle: 'none' } }) }}
      />
      {after ? <Txt size={15} weight={700} color={ink}>{after}</Txt> : null}
    </Pressable>
  );
}

// The same on a waiter's tablet (board TabPaymentDiscountL): a dialog with the usual percentages, any
// other one on a slider, and the button already saying what the bill comes to.
function DiscountDialog({ visible, order, onClose, discount }) {
  const t = useTheme();
  const { me, type, pickType, value, setValue, reason, setReason, note, setNote, busy, exact, total, v, subtotal, amount, pct, tooMuch, limit, over, presets, reasons, ready, apply, remove } = discount;
  const share = type === 'pct';
  const rupees = roundAmounts(subtotal);
  const range = share ? { min: 1, max: 30, step: 1 } : { min: rupees.step, max: rupees.max, step: rupees.step };
  const say = share ? pctText : money;
  const chosen = v > 0 && !tooMuch;
  const state = !chosen
    ? { bg: 'fill', ink: 'textSecondary', dot: 'hint', text: limit > 0 ? `Your limit ${pctText(limit)} · ${money(round2((subtotal * limit) / 100))}` : 'A manager approves discounts' }
    : over
      ? { bg: 'warningTint', ink: 'warningText', dot: 'amber', text: 'Needs manager approval' }
      : { bg: 'successTint', ink: 'successText', dot: 'success', text: 'No approval needed' };
  return (
    <BottomSheet
      visible={visible}
      width={572}
      divided
      docked
      crossed={false}
      onClose={busy ? () => {} : onClose}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
            <Glyph name="tag" size={20} color="primary" />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 6, alignItems: 'flex-start' }}>
            <Txt size={18} weight={600} accessibilityRole="header">
              {discount.item ? `Discount on ${discount.item.name_snapshot}` : 'Apply discount'}
            </Txt>
            <View accessibilityLiveRegion="polite" style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24, paddingHorizontal: 9, borderRadius: t.radius.pill, backgroundColor: t.c[state.bg] }, t.outline]}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[state.dot] }} />
              <Txt size={12} weight={600} color={state.ink} tabular>
                {state.text}
              </Txt>
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt size={12} weight={500} color="textSecondary">
              Bill amount
            </Txt>
            <Txt size={20} weight={600} tabular>
              {money(order.total)}
            </Txt>
          </View>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button title="Cancel" variant="secondary" disabled={!!busy} onPress={onClose} style={{ width: 172 }} />
          <Button title={over ? 'Ask manager' : 'Apply'} icon={over ? 'send' : 'check'} amount={chosen && total !== null ? money(total) : undefined} loading={busy === 'apply'} disabled={!ready || busy === 'remove'} onPress={apply} style={{ flex: 1 }} />
        </View>
      }
    >
      <Tabs
        low
        choice
        options={[
          { value: 'pct', label: 'Percentage' },
          { value: 'amount', label: 'Fixed amount' },
        ]}
        value={type}
        onChange={pickType}
      />

      <View accessibilityRole="radiogroup" accessibilityLabel="Discount" style={{ flexDirection: 'row', gap: 8 }}>
        {(share ? presets : rupees.picks).map((p) => (
          <Pick key={p} pill label={say(p)} selected={v === p} onPress={() => setValue(v === p ? '' : String(p))} />
        ))}
      </View>

      <View style={[{ gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 }, t.edge, t.outline]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Txt size={14} weight={600}>
            Custom
          </Txt>
          <ValueBox value={value} onChangeText={setValue} before={share ? null : '₹'} after={share ? '%' : null} label={share ? 'Discount in percent' : 'Discount in rupees'} wrong={tooMuch} />
        </View>
        <Slider label={share ? 'Discount in percent' : 'Discount in rupees'} value={v} onChange={(n) => setValue(String(n))} {...range} marks={[range.min, Math.floor((range.min + range.max) / 2 / range.step) * range.step, range.max]} say={say} />
        {tooMuch ? (
          <Txt size={12} weight={500} color="errorText" accessibilityRole="alert">
            The discount cannot be more than {money(subtotal)}.
          </Txt>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Txt size={14} weight={600}>
            Reason
          </Txt>
          {chosen && !reason ? (
            <Txt size={12} weight={600} color="orangeInk" accessibilityLiveRegion="polite">
              Choose one to go on
            </Txt>
          ) : null}
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Reason" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {reasons.map((r) => (
            <Chip key={r} label={r} low selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
          ))}
        </View>
      </View>
      <NoteField icon="note" value={note} onChangeText={setNote} placeholder="Add a note (optional)" label="Note" maxLength={120} low />

      <View style={[{ gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: t.c.inset }, t.edge, t.outline]}>
        <Sum label={discount.item ? discount.item.name_snapshot : 'Items total'} value={money(subtotal)} />
        {chosen ? <Sum label={`Discount ${pctText(pct)}`} value={`−${money(exact?.off ?? amount)}`} tone="link" strong /> : null}
        {exact?.service_charge > 0 ? <Sum label="Service charge" value={`+${money(exact.service_charge)}`} /> : null}
        {exact?.tax_total > 0 ? <Sum label={taxLabel(exact.tax_lines)} value={`+${money(exact.tax_total)}`} /> : null}
        <Dash style={{ marginVertical: 4 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt size={12} weight={500} color="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
            By {me?.name} · {ROLE_LABEL[me?.role] ?? me?.role}
          </Txt>
          <NewTotal discount={discount} size={22} />
        </View>
      </View>

      {discount.given ? <Button title="Remove discount" variant="link" danger disabled={!!busy} loading={busy === 'remove'} onPress={remove} style={{ alignSelf: 'center' }} /> : null}
    </BottomSheet>
  );
}
