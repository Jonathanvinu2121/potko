// A request on a bill that waits for a manager, on the waiter's tablet (board TabDiscountApprovalL): what
// was asked and what the bill comes to with it, and two ways to an answer. A manager standing here types
// their own PIN (the approval is theirs, with this tablet named in the record), or answers on their phone,
// where the request already is.
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../theme';
import { Press, Pulse } from '../../theme/motion';
import { useAuth } from '../../store/auth';
import { send } from '../../lib/ws';
import { useSecond } from '../../lib/useNow';
import { money } from '../../lib/format';
import { ROLE_LABEL } from '../../lib/roles';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Dash } from '../../components/Card';
import { Pick } from '../../components/Kit';
import { StatePill } from '../../components/Tab';
import { Keypad } from '../../components/Keypad';
import { dishName } from '../../components/OrderLines';

const LENGTH = 4;
let lastBy = null; // who approved here last: most likely the one who does it again
const share = (n) => `${Number(Number(n).toFixed(1))}%`;

// Everything about the request that the card, the bill beside it and the buttons under it share.
export function useAsk(order, request) {
  const me = useAuth((s) => s.user);
  const [people, setPeople] = useState(null); // the managers with a PIN: [{ id, name, role, online }]
  const [by, setBy] = useState(null);
  const [mode, setMode] = useState('pin');
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [preview, setPreview] = useState(null); // the bill with the discount that was asked for
  const id = request?.id ?? null;
  const mine = !!request && request.requested_by === me?.id;
  const ask = request?.payload ?? {};
  const discount = request?.type === 'discount';

  useEffect(() => {
    setPin('');
    setError(null);
    setPreview(null);
    if (id === null) return undefined;
    let live = true;
    if (mine) {
      send('approval.deciders')
        .then((r) => {
          if (!live) return;
          setPeople(r.people);
          if (r.people.length === 0) setMode('send');
        })
        .catch(() => live && setPeople([]));
    }
    if (discount) {
      send('discount.preview', { orderId: order.id, type: ask.type === 'amount' ? 'amount' : 'pct', value: ask.value ?? ask.pct })
        .then((p) => live && setPreview(p))
        .catch(() => {}); // the request carries its totals too
    }
    return () => {
      live = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // More than one person could approve: nobody is chosen for them, or the right PIN would be called wrong.
  const who = people?.find((p) => p.id === (by ?? lastBy)) ?? (people?.length === 1 ? people[0] : null);
  const press = (key) => {
    if (busy || !who) return;
    setError(null);
    setPin((p) => (key === 'back' ? p.slice(0, -1) : p.length < LENGTH ? p + key : p));
  };
  const run = async (key, fn) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(err.message);
      setPin('');
      return false;
    } finally {
      setBusy(null);
    }
  };
  const full = pin.length === LENGTH && !!who;
  return {
    mine, discount, people, who, mode, pin, press, error, busy, full,
    preview: preview && { ...preview, discount_type: ask.type },
    total: preview?.total ?? ask.total_after ?? null,
    // Choosing the same again (Enter while it has the focus) keeps the digits typed so far.
    setBy: (next) => {
      if (next === who?.id) return;
      setBy(next);
      setPin('');
      setError(null);
    },
    setMode: (next) => {
      if (next === mode) return;
      setMode(next);
      setPin('');
      setError(null);
    },
    approve: () =>
      full && !busy
        ? run('approve', async () => {
            await send('approval.decide', { approvalId: id, approve: true, pin, by: who.id });
            lastBy = who.id;
          })
        : null,
    withdraw: () => run('withdraw', () => send('approval.withdraw', { approvalId: id })),
  };
}

// Why a manager is needed, in one line.
function whyOf(request, limit) {
  const p = request.payload || {};
  if (request.type === 'discount') {
    const asked = p.type === 'amount' ? money(p.value) : share(p.value ?? p.pct);
    return limit > 0 ? `${asked} is above your ${share(limit)} limit` : 'A manager approves every discount';
  }
  if (request.type === 'void') return 'This dish was already served';
  if (request.type === 'cancel') return 'The kitchen had already started this dish';
  return 'Money back on a paid bill';
}

// A plain line gives its room to the answer; the strong one keeps the amount whole and wraps the dish.
function Fact({ label, value, tone = 'text', strong }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={13} weight={500} color={strong ? tone : 'textSecondary'} style={{ flexShrink: strong ? 1 : 0 }}>
        {label}
      </Txt>
      <Txt size={13} weight={strong ? 600 : 500} color={tone} tabular style={{ flexShrink: strong ? 0 : 1, minWidth: strong ? undefined : 0, textAlign: 'right' }}>
        {value}
      </Txt>
    </View>
  );
}

// PIN | Send, each with its drawing.
function Ways({ value, onChange }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel="How the manager answers" style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: t.c.track }}>
      {[
        ['pin', 'PIN', 'key'],
        ['send', 'Send', 'phoneset'],
      ].map(([key, label, glyph]) => {
        const on = key === value;
        return (
          <Press
            key={key}
            onPress={() => onChange(key)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="tab"
            accessibilityLabel={key === 'pin' ? 'The manager enters their PIN here' : 'The manager answers on their phone'}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            style={[
              { flex: 1, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 11 },
              on ? [{ backgroundColor: t.c.card }, t.name === 'light' ? { boxShadow: `0px 1px 3px ${t.c.shadowNear}` } : null, t.outline] : null,
            ]}
          >
            <Glyph name={glyph} size={16} color={on ? 'text' : 'textSecondary'} />
            <Txt size={14} weight={600} color={on ? 'text' : 'textSecondary'}>
              {label}
            </Txt>
          </Press>
        );
      })}
    </View>
  );
}

// The PIN: who types it (when more than one could), four dots, and the numbers.
function PinPad({ ask }) {
  const t = useTheme();
  const { people, who, setBy, pin, press, error, busy, approve } = ask;
  return (
    <View style={{ flex: 1, minHeight: 300, gap: 10 }}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Txt size={13} weight={600} color="textSecondary" center>
          {who ? `${who.name} enters the 4-digit PIN` : people ? 'Who approves?' : 'Manager enters 4-digit PIN'}
        </Txt>
        {people?.length > 1 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Who approves" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {people.map((p) => (
              <Pick key={p.id} hug label={p.name} selected={p.id === who?.id} onPress={() => setBy(p.id)} />
            ))}
          </View>
        ) : null}
        <View accessible accessibilityLabel={`PIN, ${pin.length} of ${LENGTH} digits entered`} style={{ flexDirection: 'row', gap: 14 }}>
          {Array.from({ length: LENGTH }, (_, i) => {
            const on = i < pin.length;
            return <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: error ? t.c.error : on ? t.c.ink : t.c.floorDot, backgroundColor: on ? t.c.ink : 'transparent' }} />;
          })}
        </View>
        {error ? (
          <Txt size={13} weight={600} color="errorText" center accessibilityRole="alert" accessibilityLiveRegion="assertive">
            {error}
          </Txt>
        ) : null}
      </View>
      <Keypad last={['', '0', 'back']} size={22} radius={14} onKey={press} onDone={approve} off={!!busy || !who} label="PIN" style={who ? null : { opacity: 0.45 }} />
    </View>
  );
}

// The request is on the managers' phones since it was made: who can answer, and for how long it waits.
function OnTheirPhone({ ask, since }) {
  const t = useTheme();
  const second = useSecond();
  const seconds = Math.max(0, Math.floor((second - new Date(since).getTime()) / 1000));
  const clock = seconds < 3600 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
  const here = (ask.people ?? []).filter((p) => p.online);
  const names = here.length === 1 ? `${here[0].name} · ${ROLE_LABEL[here[0].role] ?? here[0].role}` : here.length === 2 ? `${here[0].name} and ${here[1].name}` : `${here.length} managers`;
  return (
    <View style={{ flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12 }}>
      <View style={[{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.warningTint }, t.outline]}>
        <Glyph name="phoneset" size={26} color="warningText" />
      </View>
      <Txt size={16} weight={600} center style={{ marginTop: 4 }}>
        {here.length ? `Sent to ${names}` : 'Sent to the manager app'}
      </Txt>
      <Txt size={13} weight={500} color="textSecondary" center>
        {here.length ? 'They can approve from their phone' : 'Nobody who can approve is online right now'}
      </Txt>
      <Waiting text={`Waiting · ${clock}`} />
    </View>
  );
}

// An amber pill whose dot breathes: something outside this tablet is awaited.
export function Waiting({ text, small }) {
  const t = useTheme();
  return (
    <View style={[{ minHeight: small ? 28 : 32, flexDirection: 'row', alignItems: 'center', gap: small ? 7 : 8, paddingHorizontal: small ? 10 : 12, borderRadius: 999, backgroundColor: t.c.warningTint }, t.outline]}>
      <Pulse style={{ width: small ? 7 : 8, height: small ? 7 : 8, borderRadius: 4, backgroundColor: t.c.amber }} />
      <Txt size={small ? 12 : 13} weight={600} color="warningText" tabular>
        {text}
      </Txt>
    </View>
  );
}

export function ApprovalCard({ ask, order, request, tall }) {
  const t = useTheme();
  const limit = useAuth((s) => s.user?.discount_limit ?? 0);
  const p = request.payload || {};
  const item = order.items.find((i) => i.id === request.order_item_id);
  const qty = p.qty ?? item?.qty ?? 1;
  const off = ask.preview?.discount_amount ?? p.amount;
  const what = request.type === 'discount' ? `Discount${p.type === 'amount' ? '' : ` ${share(p.value ?? p.pct)}`}` : request.type === 'refund' ? 'Refund' : `${request.type === 'void' ? 'Void' : 'Cancel'} ${qty} × ${item ? dishName(item) : 'dish'}`;
  const box = (
    <View style={[{ gap: 9, padding: 14, borderRadius: 16, backgroundColor: t.c.inset }, t.edge, t.outline]}>
      <Fact strong tone="link" label={what} value={off != null ? `−${money(off)}` : ''} />
      {p.reason ? <Fact label="Reason" value={p.reason} /> : null}
      <Fact label="Requested by" value={`${request.requested_by_name} · ${ROLE_LABEL[request.requested_by_role] ?? request.requested_by_role}`} />
      {ask.total !== null ? (
        <>
          <Dash style={{ marginVertical: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
              New total
            </Txt>
            <Txt size={13} weight={500} color="textSecondary" tabular style={{ textDecorationLine: 'line-through' }}>
              {money(order.total)}
            </Txt>
            <Txt size={24} weight={600} tabular style={{ letterSpacing: -0.6, lineHeight: Math.round(t.text(24).fontSize * 1.2) }}>
              {money(ask.total)}
            </Txt>
          </View>
        </>
      ) : null}
    </View>
  );
  const pinHere = ask.mine && ask.mode === 'pin' && ask.people?.length !== 0;
  const answer = pinHere ? <PinPad ask={ask} /> : <OnTheirPhone ask={ask} since={request.requested_at} />;
  const ways = ask.mine && ask.people?.length !== 0 ? <Ways value={ask.mode} onChange={ask.setMode} /> : null;
  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
        <View style={[{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.warningTint }, t.outline]}>
          <Glyph name="lock" size={19} color="warningText" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Txt size={18} weight={600} accessibilityRole="header">
            Manager approval
          </Txt>
          <Txt size={13} weight={500} color="textSecondary">
            {whyOf(request, limit)}
          </Txt>
        </View>
        <StatePill label="Pending" tone="warning" />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 18, gap: 16, ...(tall ? null : { flexDirection: 'row' }) }}>
        <View style={{ gap: 14, ...(tall ? null : { width: 250 }) }}>
          {box}
          {ways}
        </View>
        {answer}
      </ScrollView>
    </View>
  );
}
