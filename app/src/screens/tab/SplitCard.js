// A bill paid in parts on a waiter's tablet (boards TabSplitL, TabSplitCustomL, TabSplit): how much is
// paid, every part with its state, and the one being taken now with its way to pay.
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../theme';
import { Enter, Press } from '../../theme/motion';
import { money } from '../../lib/format';
import { methodLabel } from '../../lib/orders';
import { num, wayName } from '../../lib/useBill';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Pick } from '../../components/Kit';
import { Caret, Keypad, typeAmount } from '../../components/Keypad';
import { CardWait, CashPad, Through, UpiCode, Way } from './PayWays';

// What is paid, being taken and still to come, each piece as long as its amount.
function Pieces({ parts }) {
  const t = useTheme();
  const total = parts.reduce((n, p) => n + p.amount, 0) || 1;
  const paid = parts.filter((p) => p.state === 'paid').reduce((n, p) => n + p.amount, 0);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Paid so far" accessibilityValue={{ min: 0, max: 100, now: Math.round((paid / total) * 100) }} style={{ flexDirection: 'row', gap: 4 }}>
      {parts.map((p) => (
        <View key={p.key} style={[{ flexGrow: Math.max(p.amount, total / 20), flexBasis: 0, height: 8, borderRadius: 999, backgroundColor: t.c[{ paid: 'success', now: 'primary' }[p.state] ?? 'track'] }, p.state === 'later' ? t.outline : null]} />
      ))}
    </View>
  );
}

// The circle before a part: a green tick, its number in orange, or in grey while it waits.
function Dot({ part, size }) {
  const t = useTheme();
  const { state, no } = part;
  if (state === 'paid') {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
        <Glyph name="check" size={14} color="onSolid" stroke={3} />
      </View>
    );
  }
  const now = state === 'now';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: now ? 2 : 1.5, borderColor: now ? t.c.primary : t.c.dashed, backgroundColor: t.c.card }}>
      <Txt size={12} weight={700} color={now ? 'orangeInk' : 'textSecondary'} tabular allowFontScaling={false}>
        {no}
      </Txt>
    </View>
  );
}

const LOOK = { paid: ['successWash', 'line', 'successText', 'textMid'], now: ['primaryWash', 'primary', 'orangeInk', 'text'], later: ['card', 'line', 'textSecondary', 'textSecondary'] };

//   card  a small card beside the others (a standing tablet) in place of a row
function Part({ part, name, card }) {
  const t = useTheme();
  const { state, no, amount, by } = part;
  const [bg, edge, ink, sum] = LOOK[state];
  const said = state === 'paid' ? `Paid · ${by}` : state === 'now' ? 'Collect now' : 'Waiting';
  const box = [
    { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: state === 'now' ? 1.5 : 1, borderColor: t.c[edge], backgroundColor: t.c[bg] },
    t.outline,
  ];
  if (card) {
    return (
      <View accessible accessibilityLabel={`${name} ${no}, ${said}, ${money(amount)}`} style={[...box, { flexGrow: 1, minWidth: 112, maxWidth: 188, minHeight: 60, gap: 10, paddingHorizontal: 11 }]}>
        <Dot part={part} size={28} />
        <View style={{ minWidth: 0, flexShrink: 1 }}>
          <Txt size={16} weight={600} color={sum} tabular numberOfLines={1}>
            {money(amount)}
          </Txt>
          <Txt size={11} weight={600} color={ink} numberOfLines={1}>
            {state === 'paid' ? by : state === 'now' ? 'Now' : 'Waiting'}
          </Txt>
        </View>
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={`${name} ${no}, ${said}, ${money(amount)}`} style={[...box, { minHeight: 56, gap: 12, paddingHorizontal: 12, paddingVertical: 6 }]}>
      <Dot part={part} size={30} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={14} weight={600} color={state === 'later' ? 'textSecondary' : 'text'}>
          {name} {no}
        </Txt>
        <Txt size={12} weight={600} color={ink} numberOfLines={1}>
          {said}
        </Txt>
      </View>
      <Txt size={16} weight={600} color={sum} tabular>
        {money(amount)}
      </Txt>
    </View>
  );
}

// Every part of the bill: the paid ones, the one being taken, and those still to come. With typed
// amounts nobody knows what comes after the next one, only how much would be left.
export function piecesOf({ equal, parts, current, takings, due, amount }) {
  if (equal) return parts.map((p, i) => ({ key: i, no: i + 1, amount: p.amount, by: p.payment && methodLabel(p.payment.method), state: p.payment ? 'paid' : i === current ? 'now' : 'later' }));
  const next = Math.min(Math.max(amount, 0), due);
  const rows = takings.map((p, i) => ({ key: p.id, no: i + 1, amount: p.amount, by: methodLabel(p.method), state: 'paid' }));
  if (due > 0) rows.push({ key: 'now', no: rows.length + 1, amount: next, state: 'now' });
  return rows;
}

//   got, onGot   the cash handed over for the part being taken ({ pill, typed })
//   own, onOwn   a typed amount as digits; '' means everything that is left
//   onChange     back to choosing how the bill is split
export function SplitCard({ bill, got, onGot, own, onOwn, onChange, off, tall }) {
  const t = useTheme();
  const { order, equal, due, current, kinds, pm, setPartMethod, amount, splitProblem } = bill;
  const pieces = piecesOf(bill);
  const paidCount = pieces.filter((p) => p.state === 'paid').length;
  const bar = equal || due - amount <= 0 ? pieces : [...pieces, { key: 'left', amount: due - Math.min(Math.max(amount, 0), due), state: 'later' }];
  const name = equal ? 'Part' : 'Payment';
  const rounds = [100, 200, 500, 1000, 2000].filter((v) => v < due).slice(0, 3);
  const strong = t.name === 'contrast';

  const ways = (
    <View accessibilityRole="radiogroup" accessibilityLabel="Pay by" style={{ flexDirection: 'row', gap: 8 }}>
      {kinds.map((m) => (
        <Way key={m} way={m} label={wayName(m)} shape={kinds.length > 3 ? 'slim' : 'low'} height={equal ? (tall ? 56 : 48) : 44} selected={pm === m} disabled={off} onPress={() => setPartMethod(m)} style={{ flex: 1 }} />
      ))}
    </View>
  );

  const how =
    pm === 'cash' ? (
      <CashPad small due={amount} got={got} onGot={onGot} off={off} />
    ) : pm === 'upi' ? (
      <UpiCode small bill={bill} amount={amount} />
    ) : pm === 'card' ? (
      <CardWait small amount={amount} />
    ) : (
      <Through bill={bill} />
    );

  const collecting = equal ? (
    <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={15} weight={600} accessibilityRole="header" accessibilityLiveRegion="polite" tabular>
          Collecting Part {current + 1} of {pieces.length}
        </Txt>
        <Txt size={12} weight={600} color="textSecondary">
          Pay by
        </Txt>
      </View>
      {ways}
      <Enter key={`${current}-${pm}`} from="below" duration={160} style={{ flexGrow: 1 }}>
        {how}
      </Enter>
    </View>
  ) : (
    <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View accessible accessibilityLabel={`${name} ${paidCount + 1}, ${money(num(own || due))}`}>
          <Txt size={12} weight={600} color="textSecondary" tabular style={{ letterSpacing: 0.4 }}>
            PAYMENT {paidCount + 1}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Txt size={28} weight={600} tabular color={amount > due ? 'errorText' : 'text'} style={{ letterSpacing: -0.8, lineHeight: Math.round(t.text(28).fontSize * 1.15) }}>
              {money(amount)}
            </Txt>
            <Caret height={26} />
          </View>
        </View>
        <Txt size={12} weight={amount > due ? 600 : 500} color={amount > due ? 'errorText' : 'textSecondary'} accessibilityLiveRegion="polite" tabular style={{ paddingBottom: 6 }}>
          {amount > due ? splitProblem : `Max ${money(due)}`}
        </Txt>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Amount" style={{ flexDirection: 'row', gap: 8 }}>
        <Pick pill label="Rest" selected={amount === due} disabled={off} onPress={() => onOwn('')} />
        {rounds.map((v) => (
          <Pick key={v} pill label={money(v)} selected={amount === v} disabled={off} onPress={() => onOwn(String(v))} />
        ))}
      </View>
      {ways}
      {pm === 'other' ? <Through bill={bill} /> : null}
      <Keypad size={22} radius={14} gap={6} off={off} label="Amount" onKey={(key) => onOwn(typeAmount(own, key))} />
    </View>
  );

  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <View style={{ gap: 10, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Txt size={26} weight={600} tabular style={{ letterSpacing: -0.6, lineHeight: Math.round(t.text(26).fontSize * 1.2) }}>
              {money(order.paid_total)}
            </Txt>
            <Txt size={13} weight={500} color="textSecondary" tabular>
              of {money(order.total)} paid
            </Txt>
          </View>
          <View accessibilityLiveRegion="polite" style={[{ minHeight: 28, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 999, backgroundColor: t.c.primaryTint }, t.outline]}>
            <Txt size={13} weight={600} color="orangeInk" tabular>
              {money(due)} left
            </Txt>
          </View>
        </View>
        <Pieces parts={bar} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[{ minHeight: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: t.c.fill }, t.outline]}>
            <Txt size={13} weight={600} tabular>
              {equal ? `Equal split · ${pieces.length} parts` : 'Custom amounts'}
            </Txt>
          </View>
          <Press onPress={onChange} disabled={off} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change how the bill is split">
            <Txt size={13} weight={600} color="orangeInk">
              Change
            </Txt>
          </Press>
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, ...(tall ? null : { flexDirection: 'row' }) }}>
        {tall ? (
          // one typed amount on its own is already written large below
          pieces.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 14, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
              {pieces.map((p) => (
                <Part key={p.key} part={p} name={name} card />
              ))}
            </View>
          ) : null
        ) : (
          <View style={{ width: equal ? 300 : 262, gap: 8, paddingVertical: 14, paddingLeft: 18, paddingRight: 16, borderRightWidth: 1, borderRightColor: strong ? t.c.ink : t.c.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <Txt size={14} weight={600} accessibilityRole="header">
                {equal ? 'Parts' : 'Payments'}
              </Txt>
              <Txt size={12} weight={600} color="textSecondary" tabular>
                {paidCount} paid
              </Txt>
            </View>
            {pieces.map((p) => (
              <Part key={p.key} part={p} name={name} />
            ))}
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: tall ? 18 : 16 }}>{collecting}</View>
      </ScrollView>
    </View>
  );
}
