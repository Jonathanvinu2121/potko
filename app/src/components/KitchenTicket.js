import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme, Surface } from '../theme';
import { minutesSince } from '../lib/useNow';
import { plural, orderLabel, elapsed, ago } from '../lib/format';
import { kotLabel, isWaiting, newItems, acceptedItems, cookingItems, liveItems, progress, servings, kitchenStage, ticketTone, finished, changesOf } from '../lib/kitchen';
import { TYPE_LABEL } from '../lib/orders';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { VegMark } from './VegMark';
import { Button } from './Button';
import { SlideButton } from './SlideButton';

// The pill at the right of a ticket: how long it has waited, green, then amber, then red.
const TONE = { fresh: ['madeTint', 'made'], slow: ['amberTint', 'amberText'], late: ['errorTint', 'errorText'], quiet: ['line', 'textSecondary'] };
export function KitchenTimer({ since, now }) {
  const minutes = minutesSince(since, now);
  return <Pill tone={ticketTone(minutes)} text={elapsed(minutes)} said={`Waiting ${elapsed(minutes)}`} />;
}
export function Pill({ tone, text, said }) {
  const t = useTheme();
  const [bg, fg] = TONE[tone];
  return (
    <View accessible accessibilityLabel={said ?? text} style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline]}>
      <Glyph name="clock" size={14} color={fg} stroke={2.2} />
      <Txt size={12} weight={600} color={fg} tabular numberOfLines={1} allowFontScaling={false}>
        {text}
      </Txt>
    </View>
  );
}

// The square at the left of a ticket: the table, or what kind of order it is.
//   tone  new (peach, dark orange words), cooking (peach, orange words), done (green)
const TYPE_GLYPH = { delivery: 'scooter', takeaway: 'bag' };
export function TicketTile({ order, tone }) {
  const t = useTheme();
  const [bg, fg] = { new: ['primaryTint', 'link'], cooking: ['primaryTint', 'primary'], done: ['madeTint', 'made'] }[tone];
  const glyph = order.type === 'dine_in' ? null : order.type === 'takeaway' && order.car_number ? 'car' : TYPE_GLYPH[order.type];
  return (
    <View style={[{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[bg] }, t.outline]}>
      {glyph ? (
        <Glyph name={glyph} size={22} color={fg} />
      ) : (
        <Txt size={order.table_label?.length > 3 ? 12 : 15} weight={600} color={fg} numberOfLines={1} allowFontScaling={false}>
          {order.table_label}
        </Txt>
      )}
    </View>
  );
}

// The round control at the right of a dish that is cooking. One tap: the dish is ready and its
// waiter is told. Ready, it is filled green; a tap on it again puts the dish back to cooking (a slip
// of the finger), until the waiter has picked it up. 44 px, and a little more to the finger.
export function ReadyTick({ item, working, disabled, onReady, onUndo }) {
  const t = useTheme();
  const made = item.status === 'ready';
  if (item.status === 'delivered') return <Glyph name="check" size={18} color="made" stroke={2.4} />;
  if (!made && item.status !== 'preparing') return null;
  const name = item.size ? `${item.name_snapshot} (${item.size})` : item.name_snapshot;
  return (
    <Pressable
      onPress={made ? onUndo : onReady}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={made ? `Undo ready: ${name}` : `Mark ready: ${name}`}
      accessibilityState={{ disabled: !!disabled, busy: !!working }}
      aria-busy={!!working}
      style={({ pressed }) => [
        {
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: made ? 0 : 2,
          borderColor: pressed || working ? t.c.made : t.c.headSoft,
          backgroundColor: made ? t.c.made : pressed || working ? t.c.madeTint : t.c.card,
          opacity: disabled && !working ? 0.5 : 1,
        },
        t.outline,
      ]}
    >
      {working ? <ActivityIndicator size="small" color={made ? t.c.onSolid : t.c.made} /> : <Glyph name="check" size={18} color={made ? 'onSolid' : 'headSoft'} stroke={2.4} />}
    </Pressable>
  );
}

// One dish as the kitchen reads it: how many, veg or not, the dish and its portion, then what to
// change, the waiter's note and any allergy.
//   right  what stands at the far right (the round tick, a green tick)
//   badge  a small word after the name ("New" on a ticket that is further along)
//   quiet  the dish is made: its words step back
//   plain  only the name (a finished ticket)
export function DishRow({ item, right, badge, quiet, plain, rule, pad = 11 }) {
  const t = useTheme();
  const dead = ['unavailable', 'removed', 'cancelled'].includes(item.status);
  const changes = changesOf(item);
  const ink = quiet || dead ? 'textSecondary' : 'text';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: pad, paddingBottom: pad - 1, borderTopWidth: rule ? t.hair : 0, borderTopColor: t.c.cardLine }}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Txt size={14} weight={600} color="textSecondary" tabular style={{ minWidth: 26 }}>
          {item.qty}×
        </Txt>
        <View style={{ height: t.text(14).lineHeight, justifyContent: 'center' }}>
          <VegMark veg={item.veg} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 }}>
            <Txt size={14} weight={600} color={ink} style={[{ flexShrink: 1 }, dead && { textDecorationLine: 'line-through' }]}>
              {item.name_snapshot}
              {item.size ? ` (${item.size})` : ''}
            </Txt>
            {badge}
          </View>
          {plain ? null : (
            <Txt size={12} weight={500} color="textSecondary">
              {changes || 'No customisation'}
            </Txt>
          )}
          {!plain && item.note ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
              <View style={{ height: t.text(12).lineHeight, justifyContent: 'center' }}>
                <Glyph name="pencil" size={12} color="textSecondary" stroke={2.4} />
              </View>
              <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
                Waiter note: {item.note}
              </Txt>
            </View>
          ) : null}
          {item.allergy_note ? (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
              <View style={{ height: t.text(12).lineHeight, justifyContent: 'center' }}>
                <Glyph name="alert" size={13} color="errorText" />
              </View>
              <Txt size={12} weight={600} color="errorText" style={{ flex: 1 }}>
                Allergy: {item.allergy_note}
              </Txt>
            </View>
          ) : null}
        </View>
      </View>
      {right}
    </View>
  );
}

// A small orange word after a dish that arrived after the rest of its ticket was taken.
function NewWord() {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, height: 20, borderRadius: 999, justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
      <Txt size={11} weight={600} color="orangeInk" allowFontScaling={false}>
        New
      </Txt>
    </View>
  );
}

// The dishes of a ticket, one under the other, each with its tick while it is cooking.
//   card      on the board: a fine line above every dish, the first one too
//   plain     a finished ticket on the board: only the names, each with a small green tick
//   busy      the action running (see useKitchenActions); blocked: nothing can be tapped now
//   begun     part of the ticket is cooking or ready; accepted: part waits to be started
//   children  (item) => anything more under a dish
export function TicketLines({ items, busy, blocked, begun, accepted, onItemReady, onItemUndo, card, plain, children }) {
  return (
    <View>
      {items.map((item, index) => {
        const done = item.status === 'ready' || item.status === 'delivered';
        return (
          <View key={item.id}>
            <DishRow
              item={item}
              rule={card || index > 0}
              pad={card ? 11 : 14}
              quiet={done && !plain}
              plain={plain}
              badge={item.status === 'sent' && (begun || accepted) ? <NewWord /> : null}
              right={plain ? <Glyph name="check" size={18} color="made" stroke={2.4} /> : isWaiting(item) ? null : <ReadyTick item={item} working={busy === `item:${item.id}`} disabled={blocked} onReady={() => onItemReady(item)} onUndo={() => onItemUndo(item)} />}
            />
            {children?.(item)}
          </View>
        );
      })}
    </View>
  );
}

// The second line of a ticket: where it stands.
export function ticketLine(order) {
  const stage = kitchenStage(order);
  const live = liveItems(order);
  const fresh = newItems(order);
  const accepted = acceptedItems(order);
  const { ready, total } = progress(order);
  const begun = cookingItems(order).length > 0 || ready > 0;
  if (stage === 'new') {
    if (begun || accepted.length) return { text: `${plural(servings(fresh), 'more dish', 'more dishes')} to accept`, tone: 'orangeInk' };
    return { text: [TYPE_LABEL[order.type], order.type === 'dine_in' ? order.area_name : null, plural(servings(live), 'item')].filter(Boolean).join(' · '), weight: 500 };
  }
  if (stage === 'accepted') return { text: 'Accepted · not started', tone: 'orangeInk' };
  if (stage === 'preparing') return { text: `${ready} of ${total} ready${accepted.length ? ` · ${servings(accepted)} to start` : ''}` };
  const end = finished(order);
  if (!end) return { text: 'All ready', tone: 'made' };
  return end.pickedUp ? { text: `✓ Picked up · made in ${elapsed(end.minutes)}`, tone: 'made' } : { text: `Waiting for pickup · made in ${elapsed(end.minutes)}`, tone: 'amberText' };
}

// One order on the kitchen board, as the Chef boards draw it. What the chef does to it happens right
// here, so the other orders never leave the screen:
//   new dishes       Deny, or slide to accept
//   accepted dishes  Deny, or Start preparing
//   cooking dishes   the round tick beside each one
//   done             when it was made, and whether the waiter has picked it up
// The top of the card opens the ticket on its own page (prep time, Mark all ready).
//   busy  the action running anywhere on the board (see useKitchenActions)
export function KitchenTicket({ order, now, busy, online, onOpen, onAccept, onStart, onDeny, onItemReady, onItemUndo }) {
  const t = useTheme();
  const fresh = newItems(order);
  const accepted = acceptedItems(order);
  const live = liveItems(order);
  const stage = kitchenStage(order);
  const { ready } = progress(order);
  const blocked = !!busy || !online;
  const begun = cookingItems(order).length > 0 || ready > 0; // part of this ticket is already cooking or ready
  const line = ticketLine(order);
  const end = stage === 'done' ? finished(order) : null;
  const kot = kotLabel(order);
  const name = orderLabel(order);
  const deny = <Button title="Deny" variant="secondary" disabled={blocked} onPress={onDeny} style={{ minHeight: 56, borderRadius: 18, paddingHorizontal: 16 }} />;

  return (
    <Surface.Provider value="card">
      <View
        accessibilityRole="none"
        aria-label={`${name} order`}
        style={[{ padding: 16, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.name === 'light' ? { boxShadow: '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null, t.outline]}
      >
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${kot ? `${kot}, ` : ''}${line.text}. Open ticket`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-start', gap: 12, opacity: pressed ? 0.7 : 1 })}
        >
          <TicketTile order={order} tone={stage === 'done' ? 'done' : stage === 'new' ? 'new' : 'cooking'} />
          <View style={{ flex: 1, minWidth: 0, gap: 3, paddingTop: 2 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
              <Txt size={16} weight={600} numberOfLines={2} style={{ flexShrink: 1 }}>
                {name}
              </Txt>
              {kot ? (
                <Txt size={13} weight={600} color="textSecondary" tabular>
                  {kot}
                </Txt>
              ) : null}
            </View>
            <Txt size={13} weight={line.weight ?? 600} color={line.tone ?? 'textSecondary'} tabular>
              {line.text}
            </Txt>
          </View>
          {stage === 'done' ? end ? <Pill tone="quiet" text={ago(end.at, now)} /> : null : <KitchenTimer since={order.created_at} now={now} />}
        </Pressable>

        <View style={{ marginTop: 10 }}>
          <TicketLines card plain={stage === 'done'} items={live} busy={busy} blocked={blocked} begun={begun} accepted={accepted.length > 0} onItemReady={onItemReady} onItemUndo={onItemUndo} />
        </View>

        {fresh.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            {deny}
            <SlideButton label="Accept order" busy={busy === `${order.id}:accept`} disabled={blocked} onDone={onAccept} style={{ flex: 1 }} />
          </View>
        ) : accepted.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            {deny}
            <Button title="Start preparing" icon="pot" loading={busy === `${order.id}:start`} disabled={blocked && busy !== `${order.id}:start`} onPress={onStart} style={{ flex: 1, minHeight: 56, borderRadius: 18 }} />
          </View>
        ) : null}
      </View>
    </Surface.Provider>
  );
}
