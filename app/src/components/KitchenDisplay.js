import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, tint } from '../theme';
import { useLive } from '../store/live';
import { useMenu } from '../store/menu';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { useNow, useSecond, minutesSince } from '../lib/useNow';
import { useSoundBlocked } from '../lib/chime';
import { api } from '../lib/api';
import { clock, elapsedShort, orderLabel, plural } from '../lib/format';
import {
  useKitchenOrders,
  useMyTerminals,
  useKitchenActions,
  useKitchenLimits,
  kotLabel,
  kotNotes,
  liveItems,
  newItems,
  isWaiting,
  lineTerminals,
  ticketTone,
  cookingTickets,
  waitingTickets,
  changeMarks,
  dishList,
  finished,
} from '../lib/kitchen';
import { PER_WIDE, barPlan, guess, headFacts, isTelevision, nameFits, nextCard, nextLeast, nextRoom, pack, serviceNow, stationCode, unitsOf } from '../lib/kitchenWall';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { Press, Pulse, Ring, useReducedMotion } from '../theme/motion';
import { Logo } from './Logo';
import { VegMark } from './VegMark';

// The kitchen TV, as "Kitchen display · TV · Mark 3" on the design canvas draws it (the final one, the
// handoff of 16 Dec 2026): a 1920 × 1080 screen read from across the kitchen, not touched while cooking.
//   Top bar   the kitchen, what each station still has to make, the late tickets, the average ticket
//             time and the clock
//   Cooking   the tickets on the fire, oldest first, packed into columns: each goes to the highest free
//             place, and a ticket above a gap is stretched down to close it. The header takes the colour
//             of the wait (green, amber, red: the kitchen's own times, see useKitchenLimits) with a bar
//             that is full when the ticket turns late. Finished dishes stay, faded, with a green tick.
//             More than 5 dishes: the ticket is two columns wide; more than 10: it goes on in a second one.
//   Right     To cook (every dish still to make, the largest counts first) and Just done (the last 10
//             minutes, with Recall for a ticket marked ready by mistake)
//   Bottom    Up next (sent or accepted, not started) and what is sold out
// A new order comes in as an orange banner for a few seconds (the "new order" board).
// Every size is the board's, scaled to the screen; upright (a phone, a tablet stood up) it is one page
// that scrolls. The logo goes back to the kitchen board.

const BOARD = { w: 1920, h: 1080 };
const BANNER_MS = 10000;
const JUST_DONE_MS = 10 * 60000;
const COLUMN = 296; // one column of tickets on the board, which has five
const TO_COOK_ROW = 38; // a dish in To cook, with its line
const FITS = [1, 0.9, 0.8]; // how much smaller the tickets may be drawn when there are more than fit

// A television shows the board exactly as drawn: it hangs across the kitchen and nobody scrolls it. But an
// Android one calls itself 960 × 540, whatever it really has, and no letter of the app goes below 11, so
// everything came out half as large again and the last tickets lay below the edge. There the page is laid out
// at the board's size and made smaller as one piece. (EXPO_PUBLIC_SCREEN: a test build that takes the
// emulator for a TV.)
const TV = Platform.OS === 'web' ? isTelevision(globalThis.navigator?.userAgent) : Platform.isTV || process.env.EXPO_PUBLIC_SCREEN === 'tv';

// Any other screen on its side, a tablet or a window: the board scaled to it, but never so small that it
// cannot be read at arm's length (it shows fewer columns then). Upright: sized for the same distance.
function scaleOf(width, height) {
  const side = width >= height;
  const k = side ? clamp(Math.min(width / BOARD.w, height / BOARD.h), 0.72, 1.6) : clamp(width / 520, 0.7, 1);
  return { k, z: zoom(k), side };
}
const zoom = (k) => (n) => Math.round(n * k * 2) / 2;
const drawnIn = (t, z) => (n) => t.text(z(n)).fontSize; // the size a text of the board really has here
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// A TV must not dim or sleep while the page is in front. In the app the device is asked to stay awake,
// through the module Expo brings along itself. A browser keeps the screen on while the page holds a
// wake lock; it lets go when the tab is hidden, so the page asks again when it shows.
const StayAwake = Platform.OS === 'web' ? null : requireOptionalNativeModule('ExpoKeepAwake');
function useScreenOn(on) {
  useEffect(() => {
    if (!on) return undefined;
    if (StayAwake) {
      StayAwake.activate('kitchen-tv').catch(() => {});
      return () => {
        StayAwake.deactivate('kitchen-tv').catch(() => {});
      };
    }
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
  }, [on]);
}

// The big name of a ticket: the table, or who the takeaway or delivery is for.
const ticketName = (order) => (order.type === 'dine_in' ? order.table_label : order.customer_name || order.car_number || `#${order.number}`);
// What kind of order it is: [word, fill, ink].
const SOURCE = { dine_in: ['Dine-in', 'card', 'text'], takeaway: ['Takeaway', 'infoTint', 'info'], delivery: ['Delivery', 'roseTint', 'errorText'] };
// The sign of each kind, for a place too small for its word.
const sourceGlyph = (order) => (order.type === 'dine_in' ? 'dine-in' : order.type === 'delivery' ? 'delivery' : order.car_number ? 'car' : 'bag');
const sourceOf = (order) => (order.type === 'takeaway' && order.car_number ? ['Car', 'infoTint', 'info'] : (SOURCE[order.type] ?? SOURCE.dine_in));
const two = (n) => String(n).padStart(2, '0');

// The letters of a station's tag: a darker step of its colour on the light tint, a lighter one in the
// dark, black in high contrast.
function tagInk(t, hex, k = 0.42) {
  if (t.name === 'contrast') return t.c.text;
  const n = parseInt(hex.slice(1), 16);
  const part = (at) => {
    const c = (n >> at) & 255;
    return Math.round(t.name === 'dark' ? c + (255 - c) * 0.35 : c * (1 - k));
  };
  return `rgb(${part(16)}, ${part(8)}, ${part(0)})`;
}

// Everything still to make at this kitchen's stations (on the fire, accepted or just sent), per
// station in the restaurant's own order: [{ id, name, code, color, total, dishes: Map of { name, size, n } }].
function stationsOf(orders, terminals, mine, t) {
  const stations = mine
    .map((id) => ({ id, place: terminals.findIndex((k) => k.id === id) }))
    .sort((a, b) => a.place - b.place)
    .map(({ id, place }) => {
      const name = terminals[place]?.name ?? 'Kitchen';
      return { id, name, code: stationCode(name), color: t.c[`station${(Math.max(0, place) % 4) + 1}`], total: 0, dishes: new Map() };
    });
  const byId = new Map(stations.map((s) => [s.id, s]));
  for (const order of orders) {
    for (const item of order.items) {
      if (item.status !== 'preparing' && !isWaiting(item)) continue;
      const station = byId.get(lineTerminals(item).find((id) => byId.has(id)));
      if (!station) continue;
      const key = `${item.name_snapshot}|${item.size ?? ''}`;
      const qty = Number(item.qty) || 1;
      station.total += qty;
      const dish = station.dishes.get(key) ?? { name: item.name_snapshot, size: item.size, n: 0 };
      station.dishes.set(key, { ...dish, n: dish.n + qty });
    }
  }
  return stations;
}

// ---- Pieces of the top bar ----

function Clock({ z }) {
  const now = useSecond();
  const services = useAuth((x) => x.restaurant?.settings?.services);
  const d = new Date(now);
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <View style={{ alignItems: 'flex-end', gap: z(2) }}>
      <Txt size={z(30)} weight={600} color="headText" tabular numberOfLines={1} allowFontScaling={false} style={{ lineHeight: z(30), letterSpacing: -z(0.6) }}>
        {clock(now)}
      </Txt>
      <Txt size={z(12)} weight={500} color="headSoft" numberOfLines={1} allowFontScaling={false}>
        {[day, serviceNow(services, d)].filter(Boolean).join(' · ')}
      </Txt>
    </View>
  );
}

//   gives  it gets narrower when the bar is full (its name is cut, never its number)
//   low    one of two rows
function HeadPill({ z, alarm, gives, low, label, children }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        height: z(low ? 34 : 44),
        minWidth: gives ? z(80) : undefined,
        flexShrink: gives ? 1 : 0,
        borderRadius: z(12),
        paddingHorizontal: z(14),
        flexDirection: 'row',
        alignItems: 'center',
        gap: z(9),
        backgroundColor: alarm ? t.c.alarmHead : t.c.headPill,
      }}
    >
      {children}
    </View>
  );
}

function SoundOff({ z }) {
  const t = useTheme();
  // A browser keeps a page quiet until someone touches it, and nobody touches a TV on the wall: until
  // then this asks for one tap, so the next new order rings.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sound is off. Tap to turn on the sound for new orders"
      style={({ pressed }) => ({ height: z(44), borderRadius: z(12), paddingHorizontal: z(14), flexDirection: 'row', alignItems: 'center', gap: z(8), backgroundColor: t.c.headPill, opacity: pressed ? 0.75 : 1 })}
    >
      <Glyph name="bell-off" size={z(17)} color="headSoft" />
      <Txt size={z(14)} weight={600} color="headText" numberOfLines={1} allowFontScaling={false}>
        Tap to turn on sound
      </Txt>
    </Pressable>
  );
}

function Divider({ z }) {
  const t = useTheme();
  return <View style={{ width: 1, height: z(34), marginHorizontal: z(6), backgroundColor: t.c.headLine }} />;
}

// ---- A ticket ----

const HEAD = {
  fresh: { bg: 'success', fg: 'onSolid', track: ['onSolid', 0.28] },
  slow: { bg: 'amberSolid', fg: 'onAmber', track: ['onAmber', 0.18] },
  late: { bg: 'lateHead', fg: 'onError', track: ['onError', 0.28] },
};
const MARK = { plus: ['successText', '+ '], minus: ['errorText', '− '], how: ['orangeInk', ''] };

// The coloured header: the name and the time counting up, who and what, and the bar for the time used
// of the target. It follows the seconds itself, so the rest of the ticket redraws only on a change.
//   width  of the ticket
function TicketHead({ order, partLabel, limits, width, z }) {
  const t = useTheme();
  const now = useSecond();
  const s = Math.max(0, Math.floor((now - new Date(order.created_at).getTime()) / 1000));
  const head = HEAD[ticketTone(Math.floor(s / 60), limits)];
  const fg = head.fg;
  const time = s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
  const used = Math.min(1, s / 60 / limits.late);
  const [src, srcBg, srcFg] = sourceOf(order);
  const name = ticketName(order);
  const px = drawnIn(t, z);
  const fits = nameFits(name, px(18), width - z(61) - time.length * px(24) * 0.56);
  return (
    <View style={{ paddingTop: z(11), paddingBottom: z(9), paddingHorizontal: z(14), gap: z(7), backgroundColor: t.c[t.name === 'dark' && head.bg === 'success' ? 'successPressed' : head.bg] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: z(8) }}>
        {/* On one line, so every head is equally high; only a very long name takes two. The line is higher
            than the letters (and takes the difference back), else the tails of g, p and y are cut off. */}
        <Txt size={z(fits ? 30 : 18)} weight={600} color={fg} numberOfLines={fits ? 1 : 2} adjustsFontSizeToFit={fits} minimumFontScale={0.6} allowFontScaling={false} style={{ flexShrink: 1, lineHeight: fits ? z(40) : Math.ceil(px(18) * 1.25), marginVertical: fits ? -z(4) : 0, letterSpacing: -z(0.8) }}>
          {name}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(5) }}>
          <Glyph name="clock" size={z(20)} color={fg} />
          <Txt size={z(24)} weight={600} color={fg} tabular allowFontScaling={false} style={{ lineHeight: z(26) }}>
            {time}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}>
        <Txt size={z(12)} weight={600} color={fg} numberOfLines={2} allowFontScaling={false} style={{ flex: 1, opacity: 0.85 }}>
          {headFacts(order)}
        </Txt>
        {partLabel ? (
          <View style={{ height: z(21), borderRadius: z(6), paddingHorizontal: z(7), justifyContent: 'center', backgroundColor: tint(t.c.head, 0.24) }}>
            <Txt size={z(12)} weight={600} color={fg} numberOfLines={1} allowFontScaling={false} style={{ letterSpacing: z(0.4) }}>
              {partLabel}
            </Txt>
          </View>
        ) : null}
        <View style={{ height: z(21), borderRadius: z(6), paddingHorizontal: z(7), justifyContent: 'center', backgroundColor: t.c[srcBg] }}>
          <Txt size={z(12)} weight={600} color={srcFg} numberOfLines={1} allowFontScaling={false}>
            {src}
          </Txt>
        </View>
      </View>
      <View style={{ height: z(4), borderRadius: z(2), overflow: 'hidden', backgroundColor: tint(t.c[head.track[0]], head.track[1]) }}>
        <View style={{ height: '100%', width: `${Math.round(used * 100)}%`, borderRadius: z(2), backgroundColor: t.c[fg] }} />
      </View>
    </View>
  );
}

function TvDish({ item, line, station, z }) {
  const t = useTheme();
  const qty = Number(item.qty) || 1;
  const done = item.status === 'ready' || item.status === 'delivered';
  const marks = changeMarks(item);
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: z(9), paddingVertical: z(6), borderTopWidth: line ? 1 : 0, borderColor: t.c.line, opacity: done ? 0.42 : 1 }}>
      <View style={{ minWidth: z(32), height: z(28), borderRadius: z(8), paddingHorizontal: z(6), alignItems: 'center', justifyContent: 'center', backgroundColor: qty > 1 ? t.c.primary : t.c.fill }}>
        <Txt size={z(17)} weight={600} color={qty > 1 ? 'onPrimary' : 'text'} tabular allowFontScaling={false}>
          {qty}×
        </Txt>
      </View>
      <VegMark veg={item.veg} size={z(15)} style={{ marginTop: z(7) }} />
      <View style={{ flex: 1, minWidth: 0, gap: z(3) }}>
        <Txt size={z(18)} weight={600} allowFontScaling={false} style={{ lineHeight: z(23), textDecorationLine: done ? 'line-through' : 'none' }}>
          {item.name_snapshot}
          {item.size ? ` (${item.size})` : ''}
        </Txt>
        {marks.map((m) => (
          <Txt key={`${m.kind}${m.text}`} size={z(14)} weight={600} color={MARK[m.kind][0]} allowFontScaling={false} style={{ lineHeight: z(18) }}>
            {MARK[m.kind][1]}
            {m.text}
          </Txt>
        ))}
      </View>
      {done ? (
        <View accessibilityLabel="ready" style={{ width: z(24), height: z(24), marginTop: z(2), borderRadius: z(12), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
          <Glyph name="check" size={z(14)} color="onSolid" stroke={3} />
        </View>
      ) : station ? (
        <View accessibilityLabel={station.name} style={{ height: z(22), marginTop: z(3), borderRadius: z(6), paddingHorizontal: z(7), justifyContent: 'center', backgroundColor: tint(station.color, 0.16) }}>
          <Txt size={z(11)} weight={600} allowFontScaling={false} style={{ color: tagInk(t, station.color), letterSpacing: z(0.6) }}>
            {station.code}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

// One ticket, or one part of a split one. `height`: set when it is stretched to close a gap below
// it; `onSize` reports its own height (header, dishes and footer, never the stretch).
function TvTicket({ unit, stationOf, limits, width, left, top, height, onSize, still, z }) {
  const t = useTheme();
  const { order, items, all, part, parts, wide } = unit;
  const minutes = minutesSince(order.created_at);
  const tone = ticketTone(minutes, limits);
  const allergies = part === 0 ? [...new Set(all.map((i) => i.allergy_note).filter(Boolean))] : [];
  const done = all.filter((i) => i.status === 'ready' || i.status === 'delivered');
  const last = part === parts - 1;
  // What the waiter wrote: for the whole order first, then dish by dish.
  const notes = last ? [...kotNotes(all), ...all.filter((i) => i.note).map((i) => (all.length > 1 ? `${i.name_snapshot}: ${i.note}` : i.note))] : [];
  const sizes = useRef({ body: 0, foot: 0 });
  const report = (key) => (e) => {
    sizes.current[key] = e.nativeEvent.layout.height;
    if (sizes.current.body && sizes.current.foot) onSize(unit.key, sizes.current.body + sizes.current.foot + 2);
  };
  const rows = [];
  for (let i = 0; i < items.length; i += wide ? 2 : 1) rows.push(items.slice(i, i + (wide ? 2 : 1)));
  const spoken = `${ticketName(order)}${parts > 1 ? `, part ${part + 1} of ${parts}` : ''}, cooking, ${plural(minutes, 'minute')}${tone === 'late' ? ', late' : ''}`;
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={{
        position: 'absolute',
        left,
        top,
        width,
        height,
        borderRadius: z(20),
        borderWidth: t.outline ? 1.5 : 1,
        borderColor: t.c.cardLine,
        backgroundColor: t.c.card,
        overflow: 'hidden',
        boxShadow: t.name === 'light' ? `0px ${z(2)}px ${z(10)}px ${tint(t.c.ink, 0.06)}` : undefined,
        // A ticket that moves up when another is finished slides to its new place.
        ...(still || Platform.OS !== 'web' ? null : { transitionProperty: 'left, top', transitionDuration: '260ms', transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)' }),
      }}
    >
      <View onLayout={report('body')}>
        <TicketHead order={order} limits={limits} width={width} partLabel={parts > 1 ? `${part + 1}/${parts}${wide ? ` · ${last ? 'continued' : 'continues'}` : ''}` : null} z={z} />
        {allergies.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(7), paddingVertical: z(7), paddingHorizontal: z(14), backgroundColor: t.c.allergyFill }}>
            <Glyph name="alert" size={z(15)} color="onError" />
            <Txt size={z(12)} weight={600} color="onError" allowFontScaling={false} style={{ flex: 1, letterSpacing: z(0.8) }}>
              ALLERGY · {allergies.join(', ').toUpperCase()}
            </Txt>
          </View>
        ) : null}
        <View style={{ paddingHorizontal: z(14), paddingBottom: z(2) }}>
          {rows.map((row, r) => (
            <View key={row[0].id} style={{ flexDirection: 'row', gap: z(20) }}>
              {row.map((item) => (
                <TvDish key={item.id} item={item} line={r > 0} station={stationOf(item)} z={z} />
              ))}
              {wide && row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
        {notes.length ? (
          <View style={{ marginTop: z(2), marginHorizontal: z(14), marginBottom: z(10), paddingVertical: z(8), paddingHorizontal: z(10), borderRadius: z(10), gap: z(4), backgroundColor: t.c.warningSoft }}>
            {notes.map((note) => (
              <View key={note} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: z(7) }}>
                <Glyph name="pencil" size={z(14)} color="warningText" style={{ marginTop: z(2) }} />
                <Txt size={z(14)} weight={600} color="warningText" allowFontScaling={false} style={{ flex: 1, lineHeight: z(18) }}>
                  {note}
                </Txt>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }} />
      <View onLayout={report('foot')}>
        {last ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10), paddingTop: z(9), paddingBottom: z(12), paddingHorizontal: z(14), borderTopWidth: 1, borderColor: t.c.line }}>
            <View style={{ flex: 1, flexDirection: 'row', gap: z(4) }}>
              {all.map((i) => (
                <View
                  key={i.id}
                  style={[
                    { flex: 1, height: z(6), borderRadius: z(3) },
                    i.status === 'ready' || i.status === 'delivered' ? { backgroundColor: t.c.success } : t.outline ? { borderWidth: 1, borderColor: t.c.ink } : { backgroundColor: t.c.cardLine },
                  ]}
                />
              ))}
            </View>
            <Txt size={z(12)} weight={600} color="textSecondary" numberOfLines={1} allowFontScaling={false}>
              {done.length}/{all.length} done
            </Txt>
          </View>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: z(8),
              paddingVertical: z(10),
              paddingHorizontal: z(14),
              borderTopWidth: 1,
              borderStyle: 'dashed',
              borderColor: t.c.dashed,
              backgroundColor: t.c.background,
            }}
          >
            <Txt size={z(13)} weight={600} color="textSecondary" numberOfLines={1} allowFontScaling={false}>
              Rest on ticket {part + 2}/{parts} · {plural(all.length - (part + 1) * PER_WIDE, 'more dish', 'more dishes')}
            </Txt>
            <Glyph name="arrow-right" size={z(15)} color="textSecondary" />
          </View>
        )}
      </View>
    </View>
  );
}

// ---- The panels at the right ----

function Panel({ title, note, children, style, onLayout, z }) {
  const t = useTheme();
  return (
    <View
      onLayout={onLayout}
      style={[{ backgroundColor: t.c.card, borderWidth: 1, borderColor: t.c.cardLine, borderRadius: z(16), paddingTop: z(12), paddingHorizontal: z(16), paddingBottom: z(6), overflow: 'hidden' }, t.outline, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: z(8), marginBottom: z(2) }}>
        <Txt size={z(13)} weight={600} accessibilityRole="header" allowFontScaling={false} style={{ letterSpacing: z(1.4) }}>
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

// Every dish still to make, on the fire or waiting, the largest counts first. On a TV it shows as many
// as its panel has room for (nobody scrolls there); on a page that scrolls, all of them.
function ToCook({ stations, style, fit, z }) {
  const t = useTheme();
  const [room, setRoom] = useState(0);
  const rows = stations.flatMap((s) => [...s.dishes.values()].map((d) => ({ ...d, s, said: d.size ? `${d.name} (${d.size})` : d.name }))).sort((a, b) => b.n - a.n || a.said.localeCompare(b.said));
  const places = Math.floor((room - z(42)) / z(TO_COOK_ROW)); // under the title
  const shown = !fit ? rows : rows.length <= places ? rows : rows.slice(0, Math.max(1, places - 1)); // the last place says how many more
  return (
    <Panel title="TO COOK" note="All open tickets" style={style} onLayout={fit ? (e) => setRoom(e.nativeEvent.layout.height) : undefined} z={z}>
      {rows.length === 0 ? (
        <Txt size={z(14)} weight={500} color="textSecondary" allowFontScaling={false} style={{ paddingVertical: z(6) }}>
          Nothing to cook.
        </Txt>
      ) : null}
      {shown.map((r, i) => (
        <View
          key={`${r.s.id}:${r.said}`}
          accessible
          accessibilityLabel={`${r.n} ${r.said}, ${r.s.name}`}
          style={{ height: z(TO_COOK_ROW), flexDirection: 'row', alignItems: 'center', gap: z(12), borderTopWidth: i ? 1 : 0, borderColor: t.c.line }}
        >
          <Txt size={z(21)} weight={600} color="countInk" tabular allowFontScaling={false} style={{ width: z(30) }}>
            {r.n}
          </Txt>
          {/* A long name is cut before its size: only that tells half and full portions apart. */}
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row' }}>
            <Txt size={z(16)} weight={500} numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1 }}>
              {r.name}
            </Txt>
            {r.size ? (
              <Txt size={z(16)} weight={500} numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 0 }}>
                {`\u00a0(${r.size})`}
              </Txt>
            ) : null}
          </View>
          {stations.length > 1 ? <View style={{ width: z(9), height: z(9), borderRadius: z(3), backgroundColor: r.s.color }} /> : null}
        </View>
      ))}
      {rows.length > shown.length ? (
        <Txt size={z(12)} weight={600} color="textSecondary" allowFontScaling={false} style={{ paddingTop: z(6), paddingBottom: z(4) }}>
          + {plural(rows.length - shown.length, 'more dish', 'more dishes')}
        </Txt>
      ) : null}
    </Panel>
  );
}

// Tickets finished in the last 10 minutes. Recall puts a ticket marked ready by mistake back on the
// fire (only the dishes the waiter has not picked up yet). watching: the office only looks.
function JustDone({ rows, now, watching, z }) {
  const t = useTheme();
  const actions = useKitchenActions();
  return (
    <Panel title="JUST DONE" note="Last 10 min" z={z} style={{ paddingTop: z(10), paddingHorizontal: z(14), paddingBottom: z(4) }}>
      {rows.length === 0 ? (
        <Txt size={z(14)} weight={500} color="textSecondary" allowFontScaling={false} style={{ paddingVertical: z(8) }}>
          Nothing finished yet.
        </Txt>
      ) : null}
      {rows.map(({ order, at }, i) => {
        const ago = Math.max(0, Math.floor((now - at) / 60000));
        const live = liveItems(order);
        const canRecall = !watching && live.some((x) => x.status === 'ready');
        const busy = actions.busy === `${order.id}:recall`;
        return (
          <View key={order.id} style={{ flexDirection: 'row', alignItems: 'center', gap: z(10), paddingVertical: z(9), borderTopWidth: i ? 1 : 0, borderColor: t.c.line }}>
            <View style={{ width: z(26), height: z(26), borderRadius: z(13), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.successTint }}>
              <Glyph name="check" size={z(14)} color="success" stroke={3} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: z(1) }}>
              <Txt size={z(16)} weight={600} numberOfLines={2} allowFontScaling={false}>
                {ticketName(order)} · {kotLabel(order)}
              </Txt>
              <Txt size={z(12)} weight={500} color="textSecondary" numberOfLines={1} allowFontScaling={false}>
                {plural(live.length, 'item')} · {ago < 1 ? 'just now' : `${ago} min ago`}
              </Txt>
            </View>
            {canRecall ? (
              <Pressable
                onPress={() => actions.recall(order)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Recall ${ticketName(order)} to cooking`}
                hitSlop={8}
                style={({ pressed }) => ({
                  height: z(28),
                  borderRadius: z(8),
                  paddingHorizontal: z(10),
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: z(5),
                  borderWidth: 1,
                  borderColor: t.c.cardLine,
                  opacity: busy ? 0.5 : pressed ? 0.7 : 1,
                })}
              >
                <Glyph name="undo" size={z(13)} color="text" />
                <Txt size={z(12)} weight={600} allowFontScaling={false}>
                  Recall
                </Txt>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </Panel>
  );
}

// ---- The strip at the bottom ----

const nextSource = (order) => (order.type === 'dine_in' ? ['Dine-in', 'fill', 'text'] : sourceOf(order));
const waitedFor = (row, now) => Math.max(0, Math.floor((now - row.since) / 60000));

const waitWord = (minutes) => (minutes < 1 ? 'now' : elapsedShort(minutes));

// Whether every card in Up next can say its kind in words and still show the whole name. If one cannot,
// all of them show the sign instead: who the food is for comes first.
const roomForWords = (rows, card, now, z, px) =>
  rows.every((row) => String(ticketName(row.order)).length * px(19) * 0.53 <= nextRoom(card, { kind: nextSource(row.order)[0], fresh: row.fresh, time: waitWord(waitedFor(row, now)) }, z, px));

//   words  the kind of order in words; else its sign
//   card   how wide it is; fixed: on an upright screen it is exactly that wide, on a TV it may give a little
function UpNextCard({ row, now, limits, z, words, card, fixed }) {
  const t = useTheme();
  const { order, items, fresh } = row;
  const minutes = waitedFor(row, now);
  const slow = minutes >= limits.slow;
  const [src, srcBg, srcFg] = nextSource(order);
  const px = drawnIn(t, z);
  const fits = nameFits(ticketName(order), px(14), nextRoom(card, { kind: words ? src : null, fresh, time: waitWord(minutes) }, z, px));
  return (
    <View
      accessible
      accessibilityLabel={`${ticketName(order)}${fresh ? ', new' : ''}: ${dishList(items)}, waiting ${plural(minutes, 'minute')}`}
      style={{
        ...(fixed ? { width: card } : { flex: 1, minWidth: z(190), maxWidth: z(300) }),
        borderRadius: z(14),
        borderWidth: 1,
        borderLeftWidth: z(6),
        borderColor: fresh ? tint(t.c.primary, 0.45) : t.c.cardLine,
        borderLeftColor: t.c[fresh ? 'primary' : slow ? 'amberSolid' : 'switchOff'],
        backgroundColor: t.c.card,
        paddingVertical: z(7),
        paddingHorizontal: z(12),
        gap: z(3),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}>
        <Txt size={z(fits ? 19 : 14)} weight={600} numberOfLines={fits ? 1 : 2} adjustsFontSizeToFit={fits} minimumFontScale={0.75} allowFontScaling={false} style={{ flexShrink: 1, lineHeight: fits ? z(25) : Math.ceil(px(14) * 1.25), marginVertical: fits ? -z(2) : 0, letterSpacing: -z(0.3) }}>
          {ticketName(order)}
        </Txt>
        <View style={{ flexShrink: 0, height: z(20), borderRadius: z(6), paddingHorizontal: z(words ? 7 : 4), justifyContent: 'center', backgroundColor: t.c[srcBg] }}>
          {words ? (
            <Txt size={z(11)} weight={600} color={srcFg} allowFontScaling={false}>
              {src}
            </Txt>
          ) : (
            <Glyph name={sourceGlyph(order)} size={z(14)} color={srcFg} />
          )}
        </View>
        {fresh ? (
          <Pulse duration={1400} low={0.45}>
            <View style={{ height: z(20), borderRadius: z(6), paddingHorizontal: z(7), justifyContent: 'center', backgroundColor: t.c.primary }}>
              <Txt size={z(10)} weight={600} color="onPrimary" allowFontScaling={false} style={{ letterSpacing: z(0.8) }}>
                NEW
              </Txt>
            </View>
          </Pulse>
        ) : null}
        <View style={{ flex: 1 }} />
        <Glyph name="clock" size={z(14)} color={slow ? 'amberInk' : 'textSecondary'} style={{ flexShrink: 0 }} />
        <Txt size={z(15)} weight={600} color={slow ? 'amberInk' : 'textSecondary'} tabular numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 0 }}>
          {waitWord(minutes)}
        </Txt>
      </View>
      <Txt size={z(13)} weight={500} numberOfLines={1} allowFontScaling={false} style={{ lineHeight: z(18) }}>
        {items.map((i) => `${i.qty}× ${i.name_snapshot}${i.size ? ` (${i.size})` : ''}`).join(' · ')}
      </Txt>
    </View>
  );
}

function SoldOut({ names, z }) {
  const t = useTheme();
  const shown = names.slice(0, 3);
  return (
    <View accessible accessibilityLabel={`Sold out: ${names.join(', ')}`} style={{ gap: z(6) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(6) }}>
        <Glyph name="ban" size={z(13)} color="errorText" />
        <Txt size={z(11)} weight={600} color="errorText" allowFontScaling={false} style={{ letterSpacing: z(1.4) }}>
          SOLD OUT
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: z(6) }}>
        {shown.map((name) => (
          <View key={name} style={{ height: z(30), borderRadius: z(8), paddingHorizontal: z(10), justifyContent: 'center', backgroundColor: t.c.errorTint }}>
            <Txt size={z(13)} weight={600} color="errorText" numberOfLines={1} allowFontScaling={false} style={{ textDecorationLine: 'line-through' }}>
              {name}
            </Txt>
          </View>
        ))}
        {names.length > shown.length ? (
          <View style={{ height: z(30), justifyContent: 'center' }}>
            <Txt size={z(13)} weight={600} color="errorText" allowFontScaling={false}>
              +{names.length - shown.length}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ---- A new order ----

// A new order, or more dishes on one, over the whole screen for a few seconds. It cannot be touched:
// the chef accepts on the tablet.
function NewOrderBanner({ banner, z }) {
  const t = useTheme();
  const { order, items, more } = banner;
  const one = items.length === 1 ? items[0] : null;
  const what = one ? [`${one.qty}× ${one.name_snapshot}${one.size ? ` (${one.size})` : ''}`, ...changeMarks(one).map((m) => m.text)].join(' · ') : dishList(items);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tint(t.c.head, 0.4) }} />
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
            boxShadow: `0px ${z(20)}px ${z(50)}px ${tint(t.c.head, 0.45)}`,
          }}
        >
          <View style={{ width: z(52), height: z(52), borderRadius: z(26), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.onPrimary }}>
            <Ring>
              <Glyph name="bell" size={z(26)} color="primary" />
            </Ring>
          </View>
          <View style={{ flexShrink: 1, gap: z(2) }}>
            <Txt size={z(24)} weight={600} color="onPrimary" numberOfLines={1} allowFontScaling={false}>
              {more ? 'More items' : 'New order'} · {order.type === 'dine_in' ? orderLabel(order) : `${sourceOf(order)[0]} · ${ticketName(order)}`}
            </Txt>
            <Txt size={z(15)} weight={500} color="onPrimary" numberOfLines={2} allowFontScaling={false} style={{ opacity: t.outline ? 1 : 0.9 }}>
              {[kotLabel({ items }), order.customer_name && order.car_number, what].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <View style={{ height: z(48), borderRadius: z(14), paddingHorizontal: z(18), justifyContent: 'center', backgroundColor: t.outline ? t.c.head : tint(t.c.head, 0.24) }}>
            <Txt size={z(15)} weight={600} color={t.outline ? 'headText' : 'onPrimary'} numberOfLines={1} allowFontScaling={false}>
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
  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner]);
  return banner;
}

// ---- The screen ----

// The average time of a ticket today at these kitchens, and how that compares with yesterday by this
// time. Asked again whenever a dish is finished; a server without the numbers leaves them out.
function usePace(ids, made) {
  const [pace, setPace] = useState(null);
  const key = ids.join(',');
  useEffect(() => {
    if (!key) return undefined;
    let gone = false;
    api(`/terminals/pace?ids=${key}`)
      .then((r) => !gone && setPace(r))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [key, made]);
  return pace;
}

//   at, onLeave   the kitchens to show and where Back goes, when the office opens it (Kitchens > Open
//                 kitchen screen); a chef sees their own and goes back to the board
export function KitchenDisplay(props) {
  const { width, height } = useWindowDimensions();
  const shrink = TV && width >= height ? Math.min(1, width / BOARD.w, height / BOARD.h) : 1;
  const size = { width: width / shrink, height: height / shrink };
  const wall = <Wall {...props} {...size} shrink={shrink} />;
  if (shrink === 1) return wall;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <View style={{ ...size, transform: [{ scale: shrink }], transformOrigin: 'top left' }}>{wall}</View>
    </View>
  );
}

function Wall({ at, onLeave, width, height, shrink }) {
  const t = useTheme();
  const router = useRouter();
  const still = useReducedMotion();
  const { k, z, side } = scaleOf(width, height);
  const now = useNow(15000);
  const orders = useKitchenOrders(at);
  const synced = useLive((s) => s.synced);
  const terminals = useLive((s) => s.terminals);
  const own = useMyTerminals();
  const mine = at ?? own;
  const limits = useKitchenLimits(at);
  const menu = useMenu((s) => s.items);
  const loadMenu = useMenu((s) => s.load);
  const [space, setSpace] = useState({ width: 0, height: 0 }); // where the tickets go
  const [seenTo, setSeenTo] = useState(0); // how far that has been scrolled
  const [strip, setStrip] = useState(0); // the width for Up next
  const [bar, setBar] = useState(0); // the width for the kitchens' counters
  const [measured, setMeasured] = useState({});
  const banner = useArrivals(orders, synced);
  const soundOn = useSettings((s) => s.sound);
  const quiet = useSoundBlocked() && soundOn;
  const inFront = useIsFocused(); // the page stays loaded behind the others
  useScreenOn(inFront);
  // On a tablet the page takes the whole screen; what the device keeps for itself (a camera hole, the
  // bar for gestures) stays free.
  const edge = useSafeAreaInsets();
  const frame = { flex: 1, paddingTop: edge.top / shrink, paddingRight: edge.right / shrink, paddingBottom: edge.bottom / shrink, paddingLeft: edge.left / shrink, backgroundColor: t.c.head };

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const cooking = useMemo(() => cookingTickets(orders), [orders]);
  const waiting = useMemo(() => waitingTickets(orders), [orders]);
  const stations = useMemo(() => stationsOf(orders, terminals, mine, t), [orders, terminals, mine, t]);
  const ended = useMemo(
    () =>
      orders
        .map((order) => ({ order, end: finished(order) }))
        .filter((r) => r.end)
        .map(({ order, end }) => ({ order, at: new Date(end.at).getTime(), minutes: end.minutes })),
    [orders],
  );
  const justDone = ended
    .filter((r) => now - r.at <= JUST_DONE_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, 3);
  const pace = usePace(
    mine,
    orders.reduce((n, o) => n + o.items.filter((i) => i.ready_at).length, 0),
  );
  const faster = pace?.minutes != null && pace.before != null ? pace.before - pace.minutes : 0; // than yesterday
  const late = cooking.filter((o) => ticketTone(minutesSince(o.created_at, now), limits) === 'late').length;
  const soldOut = menu.filter((i) => !i.available).map((i) => i.name);
  const names = stations.map((s) => s.name);
  const kitchen = names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' · ') || 'Kitchen';
  const stationOf = useMemo(() => {
    if (stations.length < 2) return () => null;
    const byId = new Map(stations.map((s) => [s.id, s]));
    return (item) => byId.get(lineTerminals(item).find((id) => byId.has(id))) ?? null;
  }, [stations]);

  // Nobody scrolls a TV: when the tickets are more than it holds, they are drawn a little smaller. The
  // choice goes by the estimated heights; the measured ones change with the size, and it would jump.
  const plan = useMemo(() => {
    const at = (fit) => {
      const zf = zoom(k * fit);
      const gap = zf(12);
      const fits = (space.width + gap) / (zf(COLUMN) + gap);
      const columns = Math.max(1, Math.floor(side ? fits + 0.3 : fits));
      const colWidth = Math.max(0, (space.width - gap * (columns - 1)) / columns);
      return { fit, z: zf, gap, columns, colWidth, groups: unitsOf(cooking, columns, side) };
    };
    const holds = (p) => pack(p.groups, p.columns, p.colWidth, p.gap, (unit) => p.z(guess(unit))).height <= space.height;
    const plans = (side && space.width > 0 ? FITS : [1]).map(at);
    return plans.find(holds) ?? plans[plans.length - 1];
  }, [cooking, k, side, space.width, space.height]);
  const keyOf = (unit) => `${unit.key}@${plan.fit}`;
  const layout = pack(plan.groups, plan.columns, plan.colWidth, plan.gap, (unit) => measured[keyOf(unit)] ?? plan.z(guess(unit)));
  const onSize = (key, h) => setMeasured((m) => (Math.abs((m[key] ?? 0) - h) < 1 ? m : { ...m, [key]: h }));
  // What still does not fit is counted beside the title.
  const below = side ? new Set(layout.placed.filter((p) => p.top + p.height > seenTo + space.height + plan.z(24)).map((p) => p.unit.order.id)).size : 0;

  const leave = () => (onLeave ? onLeave() : router.canGoBack() ? router.back() : router.replace('/board'));
  const measure = (e) => {
    const { width, height } = e.nativeEvent.layout;
    setSpace((was) => (was.width === width && was.height === height ? was : { width, height }));
  };

  const logo = <Logo size={z(side ? 46 : 42)} glyph={z(side ? 24 : 22)} radius={z(13)} label="" />;
  const way = onLeave ? (
    <>
      <Press
        onPress={leave}
        accessibilityRole="button"
        accessibilityLabel="Back to Kitchens"
        hitSlop={6}
        style={({ hovered }) => ({ width: z(44), height: z(44), borderRadius: z(12), alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.headLine : t.c.headPill })}
      >
        <Glyph name="chevron-left" size={z(20)} color="headText" />
      </Press>
      {logo}
    </>
  ) : (
    <Press onPress={leave} accessibilityRole="button" accessibilityLabel="Back to the kitchen board" hitSlop={8}>
      {logo}
    </Press>
  );
  const px = drawnIn(t, z);
  const counters = stations.length > 1 ? stations : stations.map((s) => ({ ...s, name: 'To cook' }));
  const counts = side ? barPlan(counters, bar, z, px) : { short: false, rows: 1 };
  const pills = counters.map((s) => (
    <HeadPill key={s.id} z={z} gives={!counts.short} low={counts.rows > 1} label={`${s.name}: ${s.total}${stations.length > 1 ? ' to cook' : ''}`}>
      <View style={{ width: z(10), height: z(10), borderRadius: z(3), backgroundColor: s.color }} />
      <Txt size={z(14)} weight={500} color="headText" numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1, opacity: 0.85 }}>
        {counts.short ? s.code : s.name}
      </Txt>
      <Txt size={z(19)} weight={600} color="headText" tabular allowFontScaling={false}>
        {s.total}
      </Txt>
    </HeadPill>
  ));
  const alarmDot = <View style={{ width: z(10), height: z(10), borderRadius: z(5), backgroundColor: t.c.alarmHeadDot }} />;
  const status = (
    <>
      {quiet ? <SoundOff z={z} /> : null}
      <HeadPill z={z} alarm={late > 0} label={`${late} late`}>
        {late > 0 ? (
          <Pulse duration={1400} low={0.45}>
            {alarmDot}
          </Pulse>
        ) : (
          <View style={{ width: z(10), height: z(10), borderRadius: z(5), backgroundColor: t.c.headSoft }} />
        )}
        <Txt size={z(14)} weight={500} color={late > 0 ? 'alarmHeadText' : 'headSoft'} allowFontScaling={false}>
          Late
        </Txt>
        <Txt size={z(19)} weight={600} color="headText" tabular allowFontScaling={false}>
          {late}
        </Txt>
      </HeadPill>
      {pace?.minutes != null ? (
        <HeadPill z={z} label={`Average ticket time today ${plural(pace.minutes, 'minute')}${faster ? `, ${plural(Math.abs(faster), 'minute')} ${faster > 0 ? 'faster' : 'slower'} than yesterday` : ''}`}>
          <Txt size={z(14)} weight={500} color="headSoft" allowFontScaling={false}>
            Avg
          </Txt>
          <Txt size={z(19)} weight={600} color="headText" tabular allowFontScaling={false}>
            {pace.minutes}m
          </Txt>
          {faster ? (
            <Txt size={z(12)} weight={600} color={faster > 0 ? 'headOnline' : 'alarmHeadText'} tabular allowFontScaling={false}>
              {faster > 0 ? '−' : '+'}
              {Math.abs(faster)}m
            </Txt>
          ) : null}
        </HeadPill>
      ) : null}
    </>
  );

  const count = (n, fill, ink) => (
    <View style={{ minWidth: z(24), height: z(22), borderRadius: z(11), paddingHorizontal: z(7), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[fill] }}>
      <Txt size={z(12)} weight={600} color={ink} tabular allowFontScaling={false}>
        {n}
      </Txt>
    </View>
  );
  const heading = (
    <View style={{ minHeight: z(26), flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: z(26), rowGap: z(6) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
        <Glyph name="flame" size={z(17)} color="primary" />
        <Txt size={z(13)} weight={600} accessibilityRole="header" allowFontScaling={false} style={{ letterSpacing: z(1.4) }}>
          COOKING
        </Txt>
        {count(cooking.length, 'primary', 'onPrimary')}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(13) }}>
        {[
          ['success', 'On time'],
          ['amberSolid', `Over ${limits.slow}m`],
          ['lateHead', `Over ${limits.late}m`],
        ].map(([c, label]) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: z(5) }}>
            <View style={{ width: z(10), height: z(10), borderRadius: z(3), backgroundColor: t.c[c] }} />
            <Txt size={z(12)} weight={500} color="textSecondary" allowFontScaling={false}>
              {label}
            </Txt>
          </View>
        ))}
        {side ? (
          <Txt size={z(12)} weight={500} color="textSecondary" allowFontScaling={false}>
            Bar = time used of target
          </Txt>
        ) : null}
      </View>
      {below ? (
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: z(5) }}>
          <Txt size={z(14)} weight={600} allowFontScaling={false}>
            {plural(below, 'ticket')} {below === 1 ? 'goes' : 'go'} on below
          </Txt>
          <Glyph name="chevron-down" size={z(16)} color="text" />
        </View>
      ) : null}
    </View>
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
    <View style={{ height: layout.height + z(8) }}>
      {space.width > 0
        ? layout.placed.map((p) => (
            <TvTicket
              key={p.unit.key}
              unit={p.unit}
              stationOf={stationOf}
              limits={limits}
              left={p.left}
              top={p.top}
              width={p.width}
              height={p.stretched ? p.height : undefined}
              onSize={(_, h) => onSize(keyOf(p.unit), h)}
              still={still}
              z={plan.z}
            />
          ))
        : null}
    </View>
  );
  // On a TV as many cards as stand side by side, upright all of them in rows of as many.
  const across = side ? strip : space.width;
  const abreast = Math.max(1, Math.floor((across + z(10)) / (nextLeast(z, px) + z(10))));
  const next = side ? Math.min(waiting.length, abreast) : waiting.length;
  const card = side ? nextCard(strip, next, z) : Math.floor((across + z(10)) / abreast - z(10));
  const words = roomForWords(waiting.slice(0, next), card, now, z, px);
  const upNext = waiting.slice(0, next).map((row) => <UpNextCard key={row.order.id} row={row} now={now} limits={limits} z={z} words={words} card={card} fixed={!side} />);
  const ground = t.name === 'light' ? t.c.fill : t.c.background;

  if (!side) {
    // Upright: one page that scrolls: the counts, the tickets, then the lists.
    return (
      <View style={frame}>
        {inFront ? <StatusBar hidden /> : null}
        <View style={{ height: z(68), flexDirection: 'row', alignItems: 'center', gap: z(10), paddingHorizontal: z(20) }}>
          {way}
          <Txt size={z(19)} weight={600} color="headText" numberOfLines={1} allowFontScaling={false} accessibilityRole="header" style={{ flex: 1 }}>
            {kitchen}
          </Txt>
          <Clock z={z} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: z(10), paddingHorizontal: z(20), paddingBottom: z(12) }}>
          {status}
          {pills}
        </View>
        <ScrollView
          style={{ flex: 1, marginHorizontal: z(10), borderTopLeftRadius: z(24), borderTopRightRadius: z(24), backgroundColor: ground }}
          contentContainerStyle={{ gap: z(14), padding: z(14) }}
          showsVerticalScrollIndicator={false}
        >
          {heading}
          <View onLayout={measure}>{grid}</View>
          {waiting.length ? (
            <View style={{ gap: z(10) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
                <Txt size={z(13)} weight={600} accessibilityRole="header" allowFontScaling={false} style={{ letterSpacing: z(1.4) }}>
                  UP NEXT
                </Txt>
                {count(waiting.length, 'textSecondary', 'card')}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: z(10) }}>{upNext}</View>
            </View>
          ) : null}
          <ToCook stations={stations} z={z} />
          <JustDone rows={justDone} now={now} watching={!!at} z={z} />
          {soldOut.length ? <SoldOut names={soldOut} z={z} /> : null}
        </ScrollView>
        {banner ? <NewOrderBanner banner={banner} z={z} /> : null}
      </View>
    );
  }

  return (
    <View style={frame}>
      {inFront ? <StatusBar hidden /> : null}
      <View style={{ height: z(80), flexDirection: 'row', alignItems: 'center', gap: z(12), paddingHorizontal: z(28) }}>
        {way}
        <View style={{ gap: z(3), marginRight: z(8), flexShrink: 1 }}>
          <Txt size={z(20)} weight={600} color="headText" numberOfLines={1} allowFontScaling={false} accessibilityRole="header" style={{ letterSpacing: -z(0.3) }}>
            {kitchen}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(7) }}>
            <View style={{ width: z(8), height: z(8), borderRadius: z(4), backgroundColor: t.c[synced ? 'headOnline' : 'headOffline'] }} />
            <Txt size={z(13)} weight={500} color="headSoft" numberOfLines={1} allowFontScaling={false}>
              {stations.length > 1 ? 'All stations · ' : ''}
              {synced ? 'Live' : 'Connecting…'}
            </Txt>
          </View>
        </View>
        <Divider z={z} />
        <View
          onLayout={(e) => setBar(e.nativeEvent.layout.width)}
          style={{ flex: 1, minWidth: 0, maxHeight: z(76), flexDirection: 'row', flexWrap: counts.rows > 1 ? 'wrap' : 'nowrap', gap: z(counts.rows > 1 ? 7 : 12), overflow: 'hidden' }}
        >
          {bar > 0 ? pills : null}
        </View>
        {status}
        <Divider z={z} />
        <Clock z={z} />
      </View>

      <View
        style={{
          flex: 1,
          minHeight: 0,
          flexDirection: 'row',
          gap: z(18),
          marginHorizontal: z(12),
          paddingTop: z(16),
          paddingHorizontal: z(18),
          paddingBottom: z(12),
          borderTopLeftRadius: z(28),
          borderTopRightRadius: z(28),
          backgroundColor: ground,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: z(12) }}>
          {heading}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            onLayout={measure}
            onScroll={(e) => setSeenTo(e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={120}
          >
            {grid}
          </ScrollView>
        </View>
        <View style={{ width: z(316), gap: z(10), minHeight: 0 }}>
          <ToCook stations={stations} fit z={z} style={{ flex: 1, minHeight: 0 }} />
          <JustDone rows={justDone} now={now} watching={!!at} z={z} />
        </View>
      </View>

      <View
        style={{
          minHeight: z(80),
          flexDirection: 'row',
          alignItems: 'center',
          gap: z(12),
          marginHorizontal: z(12),
          marginBottom: z(12),
          paddingHorizontal: z(16),
          borderBottomLeftRadius: z(28),
          borderBottomRightRadius: z(28),
          borderTopWidth: t.hair,
          borderColor: t.c.cardLine,
          backgroundColor: t.c.card,
        }}
      >
        <View accessible accessibilityLabel={`Up next: ${waiting.length}`} style={{ width: z(60), alignItems: 'center', gap: z(3) }}>
          <Txt size={z(11)} weight={600} color="textSecondary" center allowFontScaling={false} style={{ letterSpacing: z(1.3), lineHeight: z(13) }}>
            {'UP\nNEXT'}
          </Txt>
          {count(waiting.length, 'textSecondary', 'card')}
        </View>
        <View onLayout={(e) => setStrip(e.nativeEvent.layout.width)} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: z(10), overflow: 'hidden' }}>
          {waiting.length ? (
            upNext
          ) : (
            <Txt size={z(14)} weight={500} color="textSecondary" allowFontScaling={false}>
              Nothing waiting to start.
            </Txt>
          )}
          {waiting.length > next ? (
            <Txt size={z(14)} weight={600} color="textSecondary" allowFontScaling={false}>
              +{waiting.length - next}
            </Txt>
          ) : null}
        </View>
        {soldOut.length ? (
          <>
            <View style={{ width: t.hair, height: z(48), backgroundColor: t.c.cardLine }} />
            <SoldOut names={soldOut} z={z} />
          </>
        ) : null}
      </View>

      {banner ? <NewOrderBanner banner={banner} z={z} /> : null}
    </View>
  );
}
