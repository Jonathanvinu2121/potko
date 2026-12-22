import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme, tint } from '../theme';
import { useLive } from '../store/live';
import { useMenu } from '../store/menu';
import { useSettings } from '../store/settings';
import { useNow, useSecond, minutesSince } from '../lib/useNow';
import { useSoundBlocked } from '../lib/chime';
import { clock, orderLabel, plural } from '../lib/format';
import { useKitchenOrders, useMyTerminals, kotLabel, cookingItems, liveItems, newItems, servings, ticketTone, cookingTickets, waitingTickets, prepList, changeMarks, dishList } from '../lib/kitchen';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { Ring } from '../theme/motion';
import { Logo } from './Logo';
import { VegMark } from './VegMark';

// The kitchen TV, as "Kitchen display · TV · Mark 4" on the design canvas draws it: made for a
// 1920 × 1080 screen read from across the kitchen, and never touched while cooking (the chef works on
// the tablet). Along the top: the kitchen, how many tickets cook, wait and run late, what is sold out,
// and the time. Below: the tickets on the fire, numbered oldest first and coloured by their wait
// (white, amber from 10 minutes, red from 15), each dish with its changes, an allergy in a red strip,
// the waiter's note in an amber one, the dishes already made folded into one line. At the right: what
// to make now, added up per station, and the tickets still waiting to be started on the tablet.
// A new order comes in as an orange banner for a few seconds (the "new order" board).
// Every size is the board's, scaled to the screen it is on; the logo goes back to the kitchen board.

const BOARD = { w: 1920, h: 1080 };
const BANNER_MS = 10000;
const WAITING_ROWS = 6;

// A TV, or a tablet on its side: the whole board, scaled to fit the screen. Upright (a phone, a tablet
// stood up): sized to read at arm's length, with the lists under the tickets.
function useScale() {
  const { width, height } = useWindowDimensions();
  const side = width >= height;
  const k = side ? clamp(Math.min(width / BOARD.w, height / BOARD.h), 0.5, 1.6) : clamp(width / 520, 0.7, 1);
  return { z: (n) => Math.round(n * k * 2) / 2, side };
}
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// A TV must not dim or sleep. A browser keeps the screen on while the page holds a wake lock; it lets
// go when the tab is hidden, so the page asks again when it shows. (The phone and tablet app keep
// their own screen settings.)
function useScreenOn() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.wakeLock) return undefined;
    let lock = null;
    let gone = false;
    const ask = async () => {
      try {
        if (!gone && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen');
      } catch {
        // refused (battery saver, an old browser): the screen follows its own settings
      }
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      lock?.release?.().catch(() => {});
    };
  }, []);
}

// The big name of a ticket: the table, or who the takeaway or delivery is for (a car's number, too
// long for it, goes on the line below).
const ticketName = (order) => (order.type === 'dine_in' ? order.table_label : order.customer_name || order.car_number || `#${order.number}`);
const typeTag = (order) => (order.type === 'dine_in' ? null : order.type === 'delivery' ? { tone: 'delivery', text: 'Delivery' } : { tone: 'takeaway', text: order.car_number ? 'Car' : 'Takeaway' });

// "12:05" counting up every second ("1:02:09" past the hour).
function TicketTime({ since, size, color }) {
  const now = useSecond();
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const two = (n) => String(n).padStart(2, '0');
  const text = s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
  return (
    <Txt size={size} weight={600} color={color} tabular allowFontScaling={false} style={{ lineHeight: size }}>
      {text}
    </Txt>
  );
}

// The time at the right of the bar, to the minute and never late (it follows the seconds).
function Clock({ size }) {
  const now = useSecond();
  return (
    <Txt size={size} weight={600} color="headText" tabular numberOfLines={1} allowFontScaling={false}>
      {clock(now)}
    </Txt>
  );
}

const TAG = { new: ['primary', 'onPrimary'], takeaway: ['infoTint', 'info'], delivery: ['roseTint', 'errorText'] };
function Tag({ tone, text, z }) {
  const t = useTheme();
  const [bg, fg] = TAG[tone];
  return (
    <View style={{ height: z(20), borderRadius: z(5), paddingHorizontal: z(6), justifyContent: 'center', backgroundColor: t.c[bg] }}>
      <Txt size={z(tone === 'new' ? 10.5 : 11)} weight={600} color={fg} allowFontScaling={false} style={tone === 'new' ? { letterSpacing: z(0.8) } : null}>
        {text}
      </Txt>
    </View>
  );
}

// One count on the dark bar: a dot, the word and the number. `alarm`: the red one (late tickets).
function Stat({ dot, label, value, alarm, z }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label.toLowerCase()}`}
      style={{ height: z(42), borderRadius: z(12), paddingHorizontal: z(14), flexDirection: 'row', alignItems: 'center', gap: z(9), backgroundColor: alarm ? t.c.alarmHead : t.c.headPill }}
    >
      <View style={{ width: z(9), height: z(9), borderRadius: z(5), backgroundColor: t.c[alarm ? 'alarmHeadDot' : dot] }} />
      <Txt size={z(14)} weight={500} color={alarm ? 'alarmHeadText' : 'headSoft'} allowFontScaling={false}>
        {label}
      </Txt>
      <Txt size={z(20)} weight={600} color="headText" tabular allowFontScaling={false}>
        {value}
      </Txt>
    </View>
  );
}

// A browser keeps a page quiet until someone touches it, and nobody touches a TV on the wall: until
// then this asks for one tap, so the next new order rings. It goes at the first touch or key.
function SoundOff({ z }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sound is off. Tap to turn on the sound for new orders"
      style={({ pressed }) => ({ height: z(42), borderRadius: z(12), paddingHorizontal: z(14), flexDirection: 'row', alignItems: 'center', gap: z(8), backgroundColor: t.c.headPill, opacity: pressed ? 0.75 : 1 })}
    >
      <Glyph name="bell-off" size={z(17)} color="headSoft" />
      <Txt size={z(14)} weight={600} color="headText" numberOfLines={1} allowFontScaling={false}>
        Tap to turn on sound
      </Txt>
    </Pressable>
  );
}

function SoldOut({ names, z }) {
  const t = useTheme();
  const shown = names.slice(0, 3);
  return (
    <View
      accessible
      accessibilityLabel={`Sold out: ${names.join(', ')}`}
      style={{ height: z(42), flexShrink: 1, minWidth: 0, borderRadius: z(12), paddingLeft: z(12), paddingRight: z(14), flexDirection: 'row', alignItems: 'center', gap: z(8), backgroundColor: t.c.headPill }}
    >
      <Glyph name="ban" size={z(16)} color="headSoft" />
      <Txt size={z(14)} weight={500} color="headSoft" allowFontScaling={false}>
        Sold out
      </Txt>
      {shown.map((name) => (
        <Txt key={name} size={z(15)} weight={600} color="alarmHeadText" numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1, textDecorationLine: 'line-through' }}>
          {name}
        </Txt>
      ))}
      {names.length > shown.length ? (
        <Txt size={z(15)} weight={600} color="headSoft" allowFontScaling={false}>
          +{names.length - shown.length}
        </Txt>
      ) : null}
    </View>
  );
}

const MARK = { plus: ['successText', '+ '], minus: ['errorText', '− '], how: ['orangeInk', ''] };
function TvDish({ item, first, z }) {
  const t = useTheme();
  const qty = Number(item.qty) || 1;
  const marks = changeMarks(item);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: z(10), paddingVertical: z(9), borderTopWidth: first ? 0 : t.hair, borderColor: t.c.line }}>
      <Txt size={z(22)} weight={600} color={qty > 1 ? 'countInk' : 'text'} tabular allowFontScaling={false} style={{ minWidth: z(34), lineHeight: z(26) }}>
        {qty}×
      </Txt>
      <VegMark veg={item.veg} size={z(14)} style={{ marginTop: z(6) }} />
      <View style={{ flex: 1, minWidth: 0, gap: z(3) }}>
        <Txt size={z(19)} weight={600} allowFontScaling={false} style={{ lineHeight: z(25) }}>
          {item.name_snapshot}
          {item.size ? ` (${item.size})` : ''}
        </Txt>
        {marks.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: z(12), rowGap: z(2) }}>
            {marks.map((m) => (
              <Txt key={`${m.kind}${m.text}`} size={z(15)} weight={600} color={MARK[m.kind][0]} allowFontScaling={false}>
                {MARK[m.kind][1]}
                {m.text}
              </Txt>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// A ticket on the fire. Its header takes the colour of the wait: white (the time in green), amber
// from 10 minutes, red from 15.
const HEAD = {
  fresh: { bg: 'card', name: 'text', time: 'successText', badge: 'ink', number: 'onInk', edge: 'cardLine' },
  slow: { bg: 'amberSolid', name: 'amberTitle', time: 'onAmber', badge: 'onAmber', number: 'onAmber', edge: 'amberSolid', see: 0.12 },
  late: { bg: 'lateHead', name: 'onError', time: 'onError', badge: 'onError', number: 'onError', edge: 'lateHead', see: 0.22 },
};
function TvTicket({ order, place, now, z }) {
  const t = useTheme();
  const minutes = minutesSince(order.created_at, now);
  const tone = ticketTone(minutes);
  const head = HEAD[tone];
  const dishes = cookingItems(order);
  const done = liveItems(order).filter((i) => i.status === 'ready' || i.status === 'delivered');
  const allergies = [...new Set(dishes.map((i) => i.allergy_note).filter(Boolean))];
  const noted = dishes.filter((i) => i.note);
  const tag = typeTag(order);
  const waiter = order.waiter_name?.split(' ')[0];
  const name = ticketName(order);
  return (
    <View
      accessible
      accessibilityLabel={`Ticket ${place}, ${name}, ${minutes} minutes${tone === 'late' ? ', late' : ''}`}
      style={{
        borderRadius: z(18),
        borderWidth: tone === 'fresh' ? t.hair : 2,
        borderColor: t.c[head.edge],
        backgroundColor: t.c.card,
        overflow: 'hidden',
        boxShadow: t.name === 'light' ? `0px 1px 3px ${tint(t.c.ink, 0.06)}` : undefined,
      }}
    >
      <View style={{ backgroundColor: t.c[head.bg], paddingTop: z(12), paddingBottom: z(11), paddingHorizontal: z(14), gap: z(6) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
          <View style={{ minWidth: z(26), height: z(26), borderRadius: z(8), paddingHorizontal: z(6), alignItems: 'center', justifyContent: 'center', backgroundColor: head.see ? tint(t.c[head.badge], head.see) : t.c[head.badge] }}>
            <Txt size={z(14)} weight={600} color={head.number} tabular allowFontScaling={false}>
              {place}
            </Txt>
          </View>
          <Txt size={z(30)} weight={600} color={head.name} numberOfLines={1} allowFontScaling={false} style={{ flex: 1, lineHeight: z(32) }}>
            {name}
          </Txt>
          <TicketTime since={order.created_at} size={z(26)} color={head.time} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}>
          {tag ? <Tag tone={tag.tone} text={tag.text} z={z} /> : null}
          <Txt size={z(13)} weight={600} color={head.name} numberOfLines={1} allowFontScaling={false} style={{ flex: 1 }}>
            {(order.type === 'dine_in' ? [kotLabel(order), waiter] : [order.customer_name ? order.car_number : null, kotLabel(order)]).filter(Boolean).join(' · ')}
          </Txt>
          <Txt size={z(13)} weight={600} color={head.name} tabular allowFontScaling={false}>
            {servings(done)}/{servings(done) + servings(dishes)}
          </Txt>
        </View>
      </View>
      {allergies.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), paddingVertical: z(8), paddingHorizontal: z(14), backgroundColor: t.c.allergyFill }}>
          <Glyph name="alert" size={z(16)} color="onError" />
          <Txt size={z(14)} weight={600} color="onError" allowFontScaling={false} style={{ flex: 1, letterSpacing: z(0.6) }}>
            ALLERGY · {allergies.join(', ')}
          </Txt>
        </View>
      ) : null}
      {noted.map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), paddingVertical: z(8), paddingHorizontal: z(14), backgroundColor: t.c.warningSoft }}>
          <Glyph name="pencil" size={z(15)} color="warningText" />
          <Txt size={z(14)} weight={600} color="warningText" allowFontScaling={false} style={{ flex: 1 }}>
            {dishes.length > 1 ? `${i.name_snapshot}: ${i.note}` : i.note}
          </Txt>
        </View>
      ))}
      <View style={{ paddingHorizontal: z(14), paddingTop: z(1) }}>
        {dishes.map((item, i) => (
          <TvDish key={item.id} item={item} first={i === 0} z={z} />
        ))}
      </View>
      {done.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(7), paddingVertical: z(8), paddingHorizontal: z(14), borderTopWidth: t.hair, borderColor: t.c.line }}>
          <Glyph name="check" size={z(15)} color="successText" stroke={2.6} />
          <Txt size={z(13)} weight={600} color="successText" numberOfLines={1} allowFontScaling={false} style={{ flex: 1 }}>
            Done: {dishList(done)}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

// How tall a ticket will be, in the board's pixels, to send each one to the shortest column.
const heightOf = (order) => {
  const dishes = cookingItems(order);
  const marked = dishes.filter((i) => changeMarks(i).length > 0).length;
  const allergy = dishes.some((i) => i.allergy_note) ? 36 : 0;
  const notes = dishes.filter((i) => i.note).length * 35;
  const done = liveItems(order).some((i) => i.status === 'ready' || i.status === 'delivered') ? 33 : 0;
  return 82 + allergy + notes + dishes.length * 48 + marked * 22 + done + 12;
};

function Panel({ title, note, children, style, z }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.c.card, borderRadius: z(18), paddingTop: z(14), paddingHorizontal: z(16), paddingBottom: z(8) }, t.outline, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: z(8), paddingBottom: z(6) }}>
        <Txt size={z(18)} weight={600} accessibilityRole="header" allowFontScaling={false}>
          {title}
        </Txt>
        <Txt size={z(12)} weight={500} color="textSecondary" numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1 }}>
          {note}
        </Txt>
      </View>
      {children}
    </View>
  );
}

// Everything on the fire, added up per station: the counts of five and more stand out in orange.
function MakeNow({ stations, z, style, scroll }) {
  const t = useTheme();
  // Its own scroll on a TV, where it has a fixed height; on a phone the whole page scrolls instead.
  const Body = scroll ? ScrollView : View;
  return (
    <Panel title="Make now" note="All cooking tickets" z={z} style={style}>
      <Body style={scroll ? { flex: 1 } : null} showsVerticalScrollIndicator={scroll ? false : undefined}>
        {stations.length === 0 ? (
          <Txt size={z(14)} weight={500} color="textSecondary" allowFontScaling={false} style={{ paddingVertical: z(6) }}>
            Nothing on the fire.
          </Txt>
        ) : (
          stations.map((s) => (
            <View key={s.id} accessible accessibilityLabel={`${s.name}: ${s.dishes.map((d) => `${d.qty} ${d.name}`).join(', ')}`} style={{ paddingTop: z(4), paddingBottom: z(6) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), minHeight: z(20) }}>
                <View style={{ width: z(10), height: z(10), borderRadius: z(3), backgroundColor: t.c[`station${(Math.max(0, s.place) % 4) + 1}`] }} />
                <Txt size={z(12)} weight={600} color="textSecondary" numberOfLines={1} allowFontScaling={false} style={{ letterSpacing: z(1.3), flexShrink: 1 }}>
                  {s.name.toUpperCase()}
                </Txt>
                <View style={{ flex: 1, height: t.hair, backgroundColor: t.c.line }} />
                <Txt size={z(13)} weight={600} color="textSecondary" tabular allowFontScaling={false}>
                  {s.total}
                </Txt>
              </View>
              {s.dishes.map((d) => (
                <View key={d.name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: z(10), minHeight: z(26) }}>
                  <Txt size={z(19)} weight={600} color={d.qty >= 5 ? 'countInk' : 'text'} tabular allowFontScaling={false} style={{ width: z(34), textAlign: 'right' }}>
                    {d.qty}
                  </Txt>
                  <Txt size={z(15)} weight={500} numberOfLines={1} allowFontScaling={false} style={{ flex: 1 }}>
                    {d.name}
                  </Txt>
                </View>
              ))}
            </View>
          ))
        )}
      </Body>
    </Panel>
  );
}

// Tickets with dishes not started yet: new ones (orange edge, NEW), and those waiting 10 minutes or
// more (amber edge and time).
// How long an order has waited, as the board writes it: now, 12m, 3h 18m.
const shortAge = (m) => (m < 1 ? 'now' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const spokenAge = (m) =>
  m < 1 ? 'under a minute' : m < 60 ? plural(m, 'minute') : `${plural(Math.floor(m / 60), 'hour')}${m % 60 ? ` ${plural(m % 60, 'minute')}` : ''}`;

function Waiting({ rows, now, z }) {
  const t = useTheme();
  const shown = rows.slice(0, WAITING_ROWS);
  return (
    <Panel title="Waiting" note="Start on chef tablet" z={z}>
      {rows.length === 0 ? (
        <Txt size={z(14)} weight={500} color="textSecondary" allowFontScaling={false} style={{ paddingVertical: z(6) }}>
          Nothing waiting.
        </Txt>
      ) : null}
      {shown.map(({ order, items, since, fresh }, i) => {
        const minutes = Math.max(0, Math.floor((now - since) / 60000));
        // Ten minutes without a start turns the age amber, new or not; the bar stays orange while
        // the order is still to be accepted.
        const slow = minutes >= 10;
        const tag = typeTag(order);
        return (
          <View
            key={order.id}
            accessible
            accessibilityLabel={`${ticketName(order)}${fresh ? ', new' : ''}: ${dishList(items)}, waiting ${spokenAge(minutes)}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: z(10), paddingVertical: z(7), borderTopWidth: i ? t.hair : 0, borderColor: t.c.line }}
          >
            <View style={{ width: z(4), alignSelf: 'stretch', borderRadius: z(2), backgroundColor: t.c[fresh ? 'primary' : slow ? 'amberSolid' : 'dashed'] }} />
            <View style={{ flex: 1, minWidth: 0, gap: z(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(7) }}>
                <Txt size={z(18)} weight={600} numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1 }}>
                  {ticketName(order)}
                </Txt>
                {fresh ? <Tag tone="new" text="NEW" z={z} /> : null}
                {tag ? <Tag tone={tag.tone} text={tag.text} z={z} /> : null}
              </View>
              <Txt size={z(13)} weight={500} color="textSecondary" numberOfLines={1} allowFontScaling={false}>
                {dishList(items)}
              </Txt>
            </View>
            <Txt size={z(15)} weight={600} color={slow ? 'amberInk' : 'textSecondary'} tabular allowFontScaling={false}>
              {shortAge(minutes)}
            </Txt>
          </View>
        );
      })}
      {rows.length > shown.length ? (
        <Txt size={z(13)} weight={600} color="textSecondary" allowFontScaling={false} style={{ paddingVertical: z(6) }}>
          +{rows.length - shown.length} more waiting
        </Txt>
      ) : null}
    </Panel>
  );
}

// A new order, or more dishes on one, over the whole screen for a few seconds. It cannot be touched:
// the chef accepts on the tablet.
function NewOrderBanner({ banner, z }) {
  const t = useTheme();
  const { order, items, more } = banner;
  const one = items.length === 1 ? items[0] : null;
  const what = one ? [`${one.qty}× ${one.name_snapshot}${one.size ? ` (${one.size})` : ''}`, ...changeMarks(one).map((m) => m.text)].join(' · ') : dishList(items);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tint(t.c.ink, 0.35) }} />
      <View style={{ position: 'absolute', top: z(18), left: z(24), right: z(24), alignItems: 'center' }}>
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: z(18),
            maxWidth: '100%',
            paddingVertical: z(14),
            paddingLeft: z(18),
            paddingRight: z(14),
            borderRadius: z(22),
            backgroundColor: t.c.primary,
            boxShadow: `0px ${z(20)}px ${z(50)}px ${tint(t.c.ink, 0.45)}`,
          }}
        >
          <View style={{ width: z(52), height: z(52), borderRadius: z(26), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.onPrimary }}>
            <Ring>
              <Glyph name="bell" size={z(26)} color="primary" />
            </Ring>
          </View>
          <View style={{ flexShrink: 1, gap: z(2) }}>
            <Txt size={z(24)} weight={600} color="onPrimary" numberOfLines={1} allowFontScaling={false}>
              {more ? 'More items' : 'New order'} · {orderLabel(order)}
            </Txt>
            <Txt size={z(15)} weight={500} color="headPeach" numberOfLines={1} allowFontScaling={false}>
              {[kotLabel({ items }), what].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <View style={{ height: z(48), borderRadius: z(14), paddingHorizontal: z(18), justifyContent: 'center', backgroundColor: tint(t.c.ink, 0.22) }}>
            <Txt size={z(15)} weight={600} color="onPrimary" numberOfLines={1} allowFontScaling={false}>
              Accept on chef tablet
            </Txt>
          </View>
        </View>
      </View>
    </View>
  );
}

// A banner for every dish that reaches the kitchen while the TV is on (not for those already waiting
// when it opened). Several at once: the latest order's.
function useArrivals(orders, synced) {
  const [banner, setBanner] = useState(null);
  const seen = useRef(null);
  useEffect(() => {
    if (!synced) return;
    const sent = orders.flatMap((order) => newItems(order).map((item) => ({ order, item })));
    const ids = new Set(sent.map((s) => s.item.id));
    if (seen.current === null) {
      seen.current = ids;
      return;
    }
    const arrived = sent.filter((s) => !seen.current.has(s.item.id));
    seen.current = ids;
    if (!arrived.length) return;
    const order = arrived[arrived.length - 1].order;
    const items = arrived.filter((s) => s.order.id === order.id).map((s) => s.item);
    const more = liveItems(order).some((i) => !items.includes(i));
    setBanner({ order, items, more, at: Date.now() });
  }, [orders, synced]);
  // Each banner stays BANNER_MS; a newer one starts its own time.
  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner]);
  return banner;
}

export function KitchenDisplay() {
  const t = useTheme();
  const router = useRouter();
  const { z, side } = useScale();
  const now = useNow(15000);
  const orders = useKitchenOrders();
  const synced = useLive((s) => s.synced);
  const terminals = useLive((s) => s.terminals);
  const mine = useMyTerminals();
  const menu = useMenu((s) => s.items);
  const loadMenu = useMenu((s) => s.load);
  const [gridWidth, setGridWidth] = useState(0);
  const banner = useArrivals(orders, synced);
  const soundOn = useSettings((s) => s.sound);
  const quiet = useSoundBlocked() && soundOn;
  useScreenOn();

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const cooking = useMemo(() => cookingTickets(orders), [orders]);
  const waiting = useMemo(() => waitingTickets(orders), [orders]);
  const stations = useMemo(() => prepList(orders, terminals, mine), [orders, terminals, mine]);
  const late = cooking.filter((o) => ticketTone(minutesSince(o.created_at, now)) === 'late').length;
  const soldOut = menu.filter((i) => !i.available).map((i) => i.name);
  const names = terminals.filter((k) => mine.includes(k.id)).map((k) => k.name);
  const kitchen = names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' · ') || 'Kitchen';

  const gap = z(12);
  const columns = Math.max(1, Math.floor((gridWidth + gap) / (z(290) + gap)));
  const stacks = Array.from({ length: columns }, () => ({ height: 0, tickets: [] }));
  cooking.forEach((order, i) => {
    const shortest = stacks.reduce((best, s) => (s.height < best.height ? s : best), stacks[0]);
    shortest.tickets.push({ order, place: i + 1 });
    shortest.height += heightOf(order);
  });

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/board'));

  const stats = (
    <>
      <Stat dot="primary" label="Cooking" value={cooking.length} z={z} />
      <Stat dot="headSoft" label="Waiting" value={waiting.length} z={z} />
      <Stat dot="headSoft" label="Late" value={late} alarm={late > 0} z={z} />
      {soldOut.length ? <SoldOut names={soldOut} z={z} /> : null}
    </>
  );
  const grid = !synced ? null : cooking.length === 0 ? (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: z(10), paddingVertical: z(60) }}>
      <Glyph name="pot" size={z(44)} color="hint" />
      <Txt size={z(22)} weight={600} allowFontScaling={false}>
        Nothing on the fire
      </Txt>
      <Txt size={z(15)} weight={500} color="textSecondary" center allowFontScaling={false}>
        Tickets show here once they are started on the chef’s tablet.
      </Txt>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      {stacks.map((stack, i) => (
        <View key={i} style={{ flex: 1, gap }}>
          {stack.tickets.map(({ order, place }) => (
            <TvTicket key={order.id} order={order} place={place} now={now} z={z} />
          ))}
        </View>
      ))}
    </View>
  );
  const lists = (
    <View style={{ width: side ? z(312) : undefined, gap: z(12) }}>
      <MakeNow stations={stations} z={z} scroll={side} style={side ? { flex: 1 } : null} />
      <Waiting rows={waiting} now={now} z={z} />
    </View>
  );
  const measure = (e) => setGridWidth(e.nativeEvent.layout.width);

  return (
    <View style={{ flex: 1, backgroundColor: t.c.head }}>
      <View style={{ height: z(68), flexDirection: 'row', alignItems: 'center', gap: z(10), paddingHorizontal: z(24) }}>
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="Back to the kitchen board" hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
          <Logo size={z(40)} glyph={z(22)} radius={z(11)} label="" />
        </Pressable>
        <Txt size={z(19)} weight={600} color="headText" numberOfLines={1} allowFontScaling={false} accessibilityRole="header" style={{ marginLeft: z(4), marginRight: z(8), flexShrink: 1 }}>
          {kitchen}
        </Txt>
        {side ? stats : null}
        <View style={{ flex: 1 }} />
        {quiet ? <SoundOff z={z} /> : null}
        <Clock size={z(30)} />
      </View>
      {/* Upright, the counts take a row of their own (it slides sideways when they do not fit). */}
      {side ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: z(10), paddingHorizontal: z(24), paddingBottom: z(12) }}>
          {stats}
        </ScrollView>
      )}

      <View style={{ flex: 1, flexDirection: 'row', gap: z(14), padding: z(14), marginHorizontal: z(10), marginBottom: z(10), borderRadius: z(24), backgroundColor: t.c.track }}>
        {side ? (
          <>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} onLayout={measure}>
              {grid}
            </ScrollView>
            {lists}
          </>
        ) : (
          // Upright: one page that scrolls, the tickets first and the lists under them.
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: z(14) }} showsVerticalScrollIndicator={false}>
            <View onLayout={measure}>{grid}</View>
            {lists}
          </ScrollView>
        )}
      </View>

      {banner ? <NewOrderBanner banner={banner} z={z} /> : null}
    </View>
  );
}
