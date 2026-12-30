import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme, Surface } from '../theme';
import { minutesSince } from '../lib/useNow';
import { plural, orderLabel, elapsed, ago } from '../lib/format';
import { kotLabel, newItems, acceptedItems, cookingItems, liveItems, progress, servings, kitchenStage, ticketTone, useKitchenLimits, finished, changesOf, kotNotes } from '../lib/kitchen';
import { TYPE_LABEL } from '../lib/orders';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { VegMark } from './VegMark';
import { Button } from './Button';
import { SlideButton } from './SlideButton';

// The pill at the right of a ticket: how long it has waited, green, then amber, then red.
const TONE = { fresh: ['madeTint', 'made'], slow: ['amberTint', 'amberText'], late: ['errorTint', 'errorText'], quiet: ['track', 'textSecondary'] };
export function KitchenTimer({ since, now }) {
  const minutes = minutesSince(since, now);
  return <Pill tone={ticketTone(minutes, useKitchenLimits())} text={elapsed(minutes)} said={`Waiting ${elapsed(minutes)}`} />;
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

// The tick at the right of a dish that is cooking: the waiter's Ready tick (board KitchenPreparing,
// the same as ReadyQueue). Off: a 26 px ring; on: a filled orange circle with a white check. Orange
// is for what the chef is doing now; green stays for finished (the Done tab, a fully ready order).
// It only shows; the whole dish row is what is tapped (see TicketLines).
export function Tick({ on, working }) {
  const t = useTheme();
  return (
    <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.card, borderWidth: on ? 0 : 2, borderColor: t.c.switchOff }, t.outline]}>
      {working ? <ActivityIndicator size="small" color={on ? t.c.onPrimary : t.c.primary} style={{ transform: [{ scale: 0.7 }] }} /> : on ? <Glyph name="check" size={14} color="onPrimary" stroke={2.8} /> : null}
    </View>
  );
}

// A dish that is cooking, or ready and not picked up yet: one tap on its row marks it ready and tells
// its waiter; a tap on a ready one puts it back to cooking (a slip of the finger).
const tickable = (item) => item.status === 'preparing' || item.status === 'ready';
const dishLabel = (item) => (item.size ? `${item.name_snapshot} (${item.size})` : item.name_snapshot);

// The bar under an order's header, as the waiter's "Select all" (board KitchenPreparing):
// "3 dishes", then "Mark all ready" and the tick; once every dish is ticked it reads "All ready" in
// orange, and a tap puts them all back to cooking.
function MarkAll({ count, all, working, disabled, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: all, disabled: !!disabled, busy: !!working }}
      accessibilityLabel={all ? `All ${plural(count, 'dish', 'dishes')} ready. Undo all` : `Mark all ready, ${plural(count, 'dish', 'dishes')}`}
      style={({ pressed }) => ({ marginTop: 10, marginHorizontal: -16, height: 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: t.hair, borderBottomWidth: t.hair, borderColor: t.c.line, backgroundColor: pressed ? t.c.fill : t.c.background, opacity: disabled && !working ? 0.7 : 1 })}
    >
      <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
        {plural(count, 'dish', 'dishes')}
      </Txt>
      <Txt size={13} weight={600} color={all ? 'primary' : 'text'}>
        {all ? 'All ready' : 'Mark all ready'}
      </Txt>
      <Tick on={all} working={working} />
    </Pressable>
  );
}

// One dish as the kitchen reads it: how many, veg or not, the dish and its portion, then what to
// change, the waiter's note and any allergy.
//   right  what stands at the far right (the round tick, a green tick)
//   badge  a small word after the name ("New" on a ticket that is further along)
//   quiet  the dish is made: its words step back
//   plain  only the name (a finished ticket)
//   fade   the dish is ticked ready: its words fade to half (they stay dark, as on the board)
export function DishRow({ item, right, badge, quiet, fade, plain, rule, pad = 11 }) {
  const t = useTheme();
  const dead = ['unavailable', 'removed', 'cancelled'].includes(item.status);
  const changes = changesOf(item);
  const ink = quiet || dead ? 'textSecondary' : 'text';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: pad, paddingBottom: pad - 1, borderTopWidth: rule ? t.hair : 0, borderTopColor: t.c.cardLine }}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10, opacity: fade ? 0.5 : 1 }}>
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

// The waiter's note on everything sent together, above the dishes of a ticket.
export function KotNotes({ items, style }) {
  const t = useTheme();
  const notes = kotNotes(items);
  if (!notes.length) return null;
  return (
    <View style={[{ gap: 6 }, style]}>
      {notes.map((note) => (
        <View key={note} accessible accessibilityLabel={`Waiter note for the order: ${note}`} style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: t.c.warningTint }, t.outline]}>
          <View style={{ height: t.text(13).lineHeight, justifyContent: 'center' }}>
            <Glyph name="note" size={14} color="warningText" stroke={2.2} />
          </View>
          <Txt size={13} weight={600} color="warningText" style={{ flex: 1 }}>
            {note}
          </Txt>
        </View>
      ))}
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
        const made = item.status === 'ready';
        const working = busy === `item:${item.id}`;
        const row = (
          <DishRow
            item={item}
            rule={card || index > 0}
            pad={card ? 11 : 14}
            quiet={item.status === 'delivered' && !plain}
            fade={made && !plain}
            plain={plain}
            badge={item.status === 'sent' && (begun || accepted) ? <NewWord /> : null}
            right={plain || item.status === 'delivered' ? <Glyph name="check" size={18} color="made" stroke={2.4} /> : tickable(item) ? <Tick on={made} working={working} /> : null}
          />
        );
        return (
          <View key={item.id}>
            {!plain && tickable(item) ? (
              <Pressable
                onPress={() => (made ? onItemUndo(item) : onItemReady(item))}
                disabled={blocked}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: made, disabled: !!blocked, busy: working }}
                accessibilityLabel={made ? `Undo ready: ${dishLabel(item)}` : `Mark ready: ${dishLabel(item)}`}
                aria-busy={working}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : blocked && !working ? 0.7 : 1 })}
              >
                {row}
              </Pressable>
            ) : (
              row
            )}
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
//   held        a ticket just finished, still on Preparing for a moment: green, ticks still undoable
//   onAllReady  the Mark all ready bar under the header
export function KitchenTicket({ order, now, busy, online, held, onOpen, onAccept, onStart, onDeny, onItemReady, onItemUndo, onAllReady }) {
  const t = useTheme();
  const fresh = newItems(order);
  const accepted = acceptedItems(order);
  const live = liveItems(order);
  const stage = kitchenStage(order);
  const { ready } = progress(order);
  const blocked = !!busy || !online;
  const begun = cookingItems(order).length > 0 || ready > 0; // part of this ticket is already cooking or ready
  const green = held && stage === 'done'; // fully ready, shown on Preparing
  const line = green ? { text: '✓ All ready · sent to waiter', tone: 'made' } : ticketLine(order);
  const end = stage === 'done' ? finished(order) : null;
  const plain = stage === 'done' && !green;
  // The dishes the Mark all ready bar is about: those cooking or ready, not picked up.
  const cooking = live.filter(tickable);
  const allMade = cooking.length > 0 && cooking.every((i) => i.status === 'ready');
  const bar = !plain && cooking.length > 0 && (stage === 'preparing' || green);
  const kot = kotLabel(order);
  const name = orderLabel(order);
  const deny = <Button title="Deny" variant="secondary" disabled={blocked} onPress={onDeny} style={{ minHeight: 56, borderRadius: 18, paddingHorizontal: 16 }} />;

  return (
    <Surface.Provider value="card">
      <View
        accessibilityRole="none"
        aria-label={`${name} order`}
        style={[
          { padding: 16, borderRadius: 20, backgroundColor: t.c.card },
          t.edge,
          // Accepted but not started: a peach edge, as on board K1 (the bar inside is peach too).
          stage === 'accepted' ? { borderWidth: 2, borderColor: t.c.primaryLine, padding: 15 } : null,
          // Fully ready: a green edge (board KitchenPreparing).
          green ? { borderWidth: 2, borderColor: t.c.made, padding: 15 } : null,
          t.name === 'light' ? { boxShadow: '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null,
          t.outline,
        ]}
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
          {green ? <Pill tone="fresh" text={elapsed(minutesSince(order.created_at, now))} said={`Took ${elapsed(minutesSince(order.created_at, now))}`} /> : stage === 'done' ? end ? <Pill tone="quiet" text={ago(end.at, now)} /> : null : <KitchenTimer since={order.created_at} now={now} />}
        </Pressable>

        {plain ? null : <KotNotes items={live} style={{ marginTop: 10 }} />}
        {bar ? <MarkAll count={cooking.length} all={allMade} working={busy === `${order.id}:all`} disabled={blocked} onPress={() => (allMade ? cooking.forEach((i) => onItemUndo(i)) : onAllReady?.())} /> : null}

        <View style={{ marginTop: bar ? 0 : 10 }}>
          <TicketLines card={!bar} plain={plain} items={live} busy={busy} blocked={blocked} begun={begun} accepted={accepted.length > 0} onItemReady={onItemReady} onItemUndo={onItemUndo} />
        </View>

        {fresh.length > 0 || accepted.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            {deny}
            {fresh.length > 0 ? (
              <SlideButton busy={busy === `${order.id}:accept` ? 'tap' : busy === `${order.id}:start` ? 'slide' : null} disabled={blocked} onTap={onAccept} onSlide={onStart} style={{ flex: 1 }} />
            ) : (
              <Button title="Start preparing" variant="tint" icon="pot" loading={busy === `${order.id}:start`} disabled={blocked && busy !== `${order.id}:start`} onPress={onStart} style={{ flex: 1, minHeight: 56, borderRadius: 18 }} />
            )}
          </View>
        ) : null}
      </View>
    </Surface.Provider>
  );
}
