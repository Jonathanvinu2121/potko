// What stands beside each way to pay on a waiter's tablet (boards TabPaymentL and TabSplitL): counting the
// cash, the code to scan, the card machine, a bill to be paid another day, and anything else. They only
// draw and take what is typed; recording the payment is lib/useBill's.
import { Platform, Share, View } from 'react-native';
import { useTheme } from '../../theme';
import { Enter, Press } from '../../theme/motion';
import { toast } from '../../store/toast';
import { money } from '../../lib/format';
import { num, quickCash, round2, shares, wayName, GLYPH } from '../../lib/useBill';
import { upiLink } from '../../lib/qr';
import { Txt } from '../../components/Txt';
import { FieldScroll } from '../../components/FieldScroll';
import { Glyph } from '../../components/Glyph';
import { Pick } from '../../components/Kit';
import { Notice } from '../../components/Feedback';
import { TextField } from '../../components/TextField';
import { Caret, Keypad, typeAmount } from '../../components/Keypad';
import { QrCode } from '../../components/QrCode';
import { CardMachine } from '../../components/CardMachine';
import { Waiting } from './ApprovalCard';

// One way to pay: a drawing on a tile and its name. The chosen one is orange.
//   shape  'row' (beside the bill on a lying tablet), 'tile' (three to a row on a standing one), or
//          'low' (the ways a part of the bill is paid), and 'slim' for more than three of those
export function Way({ way, label = wayName(way), shape = 'row', selected, disabled, height, onPress, style }) {
  const t = useTheme();
  const strong = t.name === 'contrast';
  const slim = shape === 'slim'; // no tile: four names fit side by side
  const low = slim || shape === 'low';
  const tile = low ? 30 : 34;
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!selected, disabled: !!disabled }}
      aria-checked={!!selected}
      hitSlop={low ? { top: 2, bottom: 2 } : undefined}
      style={({ pressed }) => [
        {
          minWidth: 0,
          height,
          flexDirection: shape === 'tile' ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: shape === 'row' ? 'flex-start' : 'center',
          gap: shape === 'tile' || slim ? 6 : 10,
          paddingHorizontal: shape === 'row' ? 12 : slim ? 2 : 6,
          borderRadius: low ? 14 : 16,
          borderWidth: selected ? (strong ? 3 : 2) : strong ? 1.5 : 1,
          borderColor: strong ? t.c.ink : selected ? t.c.primary : t.c.cardLine,
          backgroundColor: selected ? t.c.primaryWash : pressed ? t.c.fill : t.c.card,
          opacity: disabled && !selected ? 0.5 : 1,
        },
        selected && t.name === 'light' ? { boxShadow: '0px 6px 16px rgba(244, 102, 27, 0.14)' } : null,
        style,
      ]}
    >
      {slim ? (
        <Glyph name={GLYPH[way] ?? 'dots'} size={16} color={selected ? 'primary' : 'textMid'} />
      ) : (
        <View style={[{ width: tile, height: tile, borderRadius: low ? 9 : 10, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? t.c.primary : t.c.fill }, t.outline]}>
          <Glyph name={GLYPH[way] ?? 'dots'} size={low ? 15 : 17} color={selected ? 'onPrimary' : 'textMid'} />
        </View>
      )}
      <Txt size={slim ? 13 : 14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
    </Press>
  );
}

// Round choices sharing the width: Exact | ₹900 | ₹1,000 | ₹2,000.
function Pills({ options, label, height, gap = 8 }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap }}>
      {options.map((o) => (
        <Pick key={o.label} pill label={o.label} disabled={o.disabled} selected={o.on} onPress={o.press} style={{ minHeight: height, flexBasis: 40, paddingHorizontal: 4 }} />
      ))}
    </View>
  );
}

// The cash handed over: a round amount in one tap or typed on the keys, and what to give back. Nothing
// tapped means the exact amount.
//   got    { pill, typed }; onGot gets the same
//   small  for one part of a bill (board TabSplitL)
export function CashPad({ due, got, onGot, off, small, tall }) {
  const t = useTheme();
  const { pill, typed } = got;
  const received = pill ?? (typed !== '' ? num(typed) : due);
  const back = round2(received - due);
  const short = back < 0;
  const [bg, edge, ink] = short ? ['warningTint', 'warningLine', 'warningText'] : ['successTint', 'successLine', 'successText'];
  return (
    <View style={{ flex: 1, gap: small ? 8 : 12 }}>
      <View style={[{ minHeight: small ? 46 : tall ? 56 : 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: small ? 12 : 16, paddingRight: small ? 5 : 7, borderRadius: small ? 13 : 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: small ? t.c.inset : t.c.card }, t.outline]}>
        <Txt size={13} weight={500} color="textSecondary">
          Received
        </Txt>
        <View accessible accessibilityLabel={`Received ${money(received)}`} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Txt size={small ? 18 : 20} weight={600} tabular numberOfLines={1} style={{ letterSpacing: -0.4 }}>
            {money(received)}
          </Txt>
          <Caret />
        </View>
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={short ? `Still due ${money(-back)}` : `Give back ${money(back)}`}
          style={[{ minHeight: small ? 36 : 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: small ? 11 : 14, borderRadius: small ? 10 : 12, borderWidth: 1, borderColor: t.c[edge], backgroundColor: t.c[bg] }, t.outline]}
        >
          <Txt size={small ? 12 : 13} weight={600} color={ink}>
            {short ? 'Still due' : 'Give back'}
          </Txt>
          <Txt size={small ? 16 : 18} weight={600} color={ink} tabular>
            {money(Math.abs(back))}
          </Txt>
        </View>
      </View>
      <Pills
        label="Cash received"
        height={small ? 36 : tall ? 52 : 44}
        options={quickCash(due).map((v, i) => ({
          label: i === 0 ? 'Exact' : money(v),
          on: typed === '' && received === v,
          disabled: off,
          press: () => onGot({ pill: v, typed: '' }),
        }))}
      />
      <Keypad size={small ? 21 : 24} radius={small ? 13 : 16} gap={small ? 6 : tall ? 10 : 8} label="Cash received" off={off} onKey={(key) => onGot({ pill: null, typed: typeAmount(typed, key) })} />
    </View>
  );
}

// UPI, Paytm and PhonePe, when the restaurant takes more than one of them: which one it came through.
function UpiApps({ bill, small }) {
  if (bill.apps.length < 2) return null;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="UPI app" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
      {bill.apps.map((a) => (
        <Pick key={a} hug label={a === 'upi' ? 'Any UPI app' : wayName(a)} selected={bill.appOf('upi') === a} onPress={() => bill.setApp(a)} style={{ minHeight: small ? 36 : 40 }} />
      ))}
    </View>
  );
}

// The restaurant's own UPI code with the amount in it: the guest scans it and only has to agree. The
// bank tells the restaurant, not this app, so the waiter looks and then says it is paid.
export function UpiCode({ bill, amount, small }) {
  const t = useTheme();
  const { restaurant, order } = bill;
  const id = restaurant?.settings?.devices?.upi_id;
  const link = id ? upiLink({ id, name: restaurant.name, amount, note: `Bill ${order.number}` }) : null;
  const words = `${restaurant?.name}: ${money(amount)} for bill #${order.number}. Pay by UPI to ${id}`;
  // The guest's own phone: through whatever this tablet has for messages. A browser without that copies it.
  const sendIt = async () => {
    try {
      if (Platform.OS === 'web' && !navigator.share) {
        await navigator.clipboard.writeText(`${words}\n${link}`);
        toast('Payment details copied', { tone: 'success' });
      } else await Share.share({ message: `${words}\n${link}` });
    } catch {
      // closed again without sending
    }
  };
  const copyId = async () => {
    await navigator.clipboard.writeText(id);
    toast('UPI ID copied', { tone: 'success' });
  };
  const line = (
    <Txt size={12} weight={600} color="textSecondary" tabular style={{ letterSpacing: 0.4 }}>
      SCAN TO PAY{small ? ' · ' : ''}
      {small ? <Txt size={12} weight={600} tabular>{money(amount)}</Txt> : null}
    </Txt>
  );
  if (!id) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
        <Txt size={30} weight={600} center tabular style={{ letterSpacing: -0.8 }}>
          {money(amount)}
        </Txt>
        <Notice icon="qrcode-scan" title="No UPI ID is set" text="Use the code on the counter. An admin can add the restaurant’s UPI ID under Settings, POS & devices; the code then shows here with the amount in it." />
        <UpiApps bill={bill} small={small} />
      </View>
    );
  }
  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: small ? 9 : 12 }}>
      {small ? null : line}
      {small ? null : (
        <Txt size={30} weight={600} tabular style={{ letterSpacing: -0.8, lineHeight: Math.round(t.text(30).fontSize * 1.1), marginTop: -6 }}>
          {money(amount)}
        </Txt>
      )}
      <QrCode text={link} label={`UPI code for ${money(amount)} to ${id}`} size={small ? 128 : 176} pad={small ? 10 : 14} logo={small ? 30 : 40} radius={small ? 18 : 22} />
      {small ? line : null}
      <View style={[{ minHeight: 36, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: Platform.OS === 'web' ? 5 : 14, borderRadius: 999, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.inset }, t.outline]}>
        <Txt size={13} weight={600} selectable numberOfLines={1} style={{ flexShrink: 1 }}>
          {id}
        </Txt>
        {Platform.OS === 'web' ? (
          <Press onPress={copyId} hitSlop={9} accessibilityRole="button" accessibilityLabel="Copy the UPI ID" style={({ pressed }) => [{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}>
            <Glyph name="copy" size={13} color="textMid" />
          </Press>
        ) : null}
      </View>
      <Waiting text="Waiting for payment" small={small} />
      <Press
        onPress={sendIt}
        hitSlop={{ top: 4, bottom: 4 }}
        accessibilityRole="button"
        style={({ pressed }) => [{ minHeight: small ? 36 : 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: small ? 10 : 12, backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}
      >
        <Glyph name="send" size={15} color="textMid" />
        <Txt size={13} weight={600}>
          Send link
        </Txt>
      </Press>
      <UpiApps bill={bill} small={small} />
    </View>
  );
}

// The restaurant's card machine is not joined to the app: the amount is typed there, and here the waiter
// says how it went.
export function CardWait({ amount, small }) {
  const t = useTheme();
  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: small ? 8 : 10 }}>
      <CardMachine size={small ? 170 : 210} amount={amount} />
      <Txt size={12} weight={600} color="textSecondary" tabular style={{ letterSpacing: 0.4 }}>
        ON THE CARD MACHINE{small ? ' · ' : ''}
        {small ? <Txt size={12} weight={600} tabular>{money(amount)}</Txt> : null}
      </Txt>
      {small ? null : (
        <Txt size={30} weight={600} tabular style={{ letterSpacing: -0.8, lineHeight: Math.round(t.text(30).fontSize * 1.1), marginTop: -4 }}>
          {money(amount)}
        </Txt>
      )}
      <Txt size={13} weight={500} color="textSecondary" center style={{ maxWidth: 300 }}>
        Type the amount on the machine. Confirm here once it says approved.
      </Txt>
      <Waiting text="Waiting for card" small={small} />
    </View>
  );
}

// Equal parts, or amounts typed one by one.
export function SplitInto({ bill }) {
  const t = useTheme();
  const { n, setWays, due } = bill;
  const each = shares(due, n);
  const last = each[each.length - 1];
  return (
    <View style={{ gap: 14 }}>
      <Txt size={15} weight={600} accessibilityRole="header">
        Split into
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Split into" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[2, 3, 4, 0].map((k) => (
          <Pick key={k} hug label={k ? `${k} ways` : 'Custom amounts'} selected={n === k} onPress={() => setWays(k)} style={{ minHeight: 48 }} />
        ))}
      </View>
      <View style={[{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 18, backgroundColor: t.c.inset }, t.edge, t.outline]}>
        <Txt size={13} weight={500} color="textSecondary" style={{ flexShrink: 1 }}>
          {n ? `${n} payments of` : 'Any amount, any way, one after another'}
        </Txt>
        <Txt size={n ? 24 : 20} weight={600} tabular style={{ letterSpacing: -0.5 }}>
          {n ? `${money(each[0])} each` : money(due)}
        </Txt>
      </View>
      {n > 0 && last !== each[0] ? (
        <Txt size={12} weight={500} color="textSecondary" tabular style={{ paddingHorizontal: 4 }}>
          The last one is {money(last)}, so that they add up to {money(due)}.
        </Txt>
      ) : null}
    </View>
  );
}

// The guest pays another day: whose bill it is, and what happens to it.
//   who  { customerName, customerPhone }
export function Later({ bill, who, onWho }) {
  const t = useTheme();
  const { name, dineIn, due } = bill;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TextField plain label="Guest name" optional value={who.customerName} onChangeText={(customerName) => onWho({ ...who, customerName })} placeholder="Name" maxLength={60} autoCapitalize="words" style={{ flex: 1, minWidth: 0 }} />
        <TextField
          plain
          label="Phone number"
          optional
          prefix="+91"
          value={who.customerPhone}
          onChangeText={(text) => onWho({ ...who, customerPhone: text.replace(/[^0-9 ]/g, '') })}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          maxLength={14}
          style={{ flex: 1.15, minWidth: 0 }}
        />
      </View>
      <View style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: t.c.warningTint }, t.outline]}>
        <Glyph name="later" size={17} color="warningText" />
        <Txt size={13} weight={600} color="warningText" style={{ flex: 1 }}>
          {dineIn ? `${name} is free for new guests at once. ` : ''}The bill of {money(due)} waits unpaid at the counter until the guest pays it.
        </Txt>
      </View>
    </View>
  );
}

// Money that came another way. The name goes on the payment, so the counter can find it again.
const THROUGH = ['Zomato Pay', 'Swiggy Dineout', 'Gift voucher'];
export function Through({ bill }) {
  const { through, setThrough } = bill;
  return (
    <View style={{ gap: 12 }}>
      <Txt size={15} weight={600} accessibilityRole="header">
        Paid through
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Paid through" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {THROUGH.map((name) => (
          <Pick key={name} hug label={name} selected={through === name} onPress={() => setThrough(through === name ? null : name)} style={{ minHeight: 48 }} />
        ))}
      </View>
    </View>
  );
}

// What belongs to the chosen way, in its own white card.
//   bare  no card round it (inside the card of a split bill)
export function WayBox({ way, bill, who, onWho, off, tall }) {
  const t = useTheme();
  const { due } = bill;
  const body =
    way === 'cash' ? (
      <CashPad due={due} got={{ pill: bill.pill, typed: bill.typed }} onGot={({ pill, typed }) => { bill.setPill(pill); bill.setTyped(typed); }} off={off} tall={tall} />
    ) : way === 'upi' ? (
      <UpiCode bill={bill} amount={due} />
    ) : way === 'card' ? (
      <CardWait amount={due} />
    ) : way === 'split' ? (
      <SplitInto bill={bill} />
    ) : way === 'later' ? (
      <Later bill={bill} who={who} onWho={onWho} />
    ) : (
      <Through bill={bill} />
    );
  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
      <FieldScroll showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 16 }}>
        <Enter key={way} from="below" duration={160} style={{ flexGrow: 1 }}>
          {body}
        </Enter>
      </FieldScroll>
    </View>
  );
}
