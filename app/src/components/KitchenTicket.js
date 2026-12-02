import { useState } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme, Surface } from '../theme';
import { minutesSince } from '../lib/useNow';
import { plural } from '../lib/format';
import { fitSize } from '../lib/fit';
import { kitchenLabel, kotLabel, isWaiting, newItems, acceptedItems, cookingItems, liveItems, progress, servings } from '../lib/kitchen';
import { TYPE_ICON } from '../lib/orders';
import { Txt, Small } from './Txt';
import { Icon } from './Icon';
import { Chip } from './Chip';
import { Button } from './Button';
import { Tile } from './Rows';
import { ItemRow, Alert } from './ItemRow';
import { TimerChip } from './TimerChip';

// The round control at the right of a dish that is cooking: one tap marks it ready.
// 48px, so it is easy to hit with busy hands.
export function ReadyTick({ item, working, disabled, onPress }) {
  const t = useTheme();
  const round = { width: 48, height: 48, borderRadius: 24, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' };
  if (item.status === 'ready' || item.status === 'delivered') {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel="Ready" style={[round, { backgroundColor: t.c.success, borderColor: t.c.success }]}>
        <Icon name="check-bold" color="onSolid" />
      </View>
    );
  }
  if (item.status !== 'preparing') return null;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`Mark ${item.name_snapshot} ready`}
      accessibilityState={{ disabled: !!disabled, busy: !!working }}
      aria-busy={!!working}
      style={({ pressed }) => [round, { borderColor: working || pressed ? t.c.success : t.c.off, backgroundColor: working || pressed ? t.c.successTint : 'transparent', opacity: disabled && !working ? 0.5 : 1 }]}
    >
      {working ? <ActivityIndicator size="small" color={t.c.successText} /> : <Icon name="check-bold" color="off" />}
    </Pressable>
  );
}

// The dishes of a ticket, one under the other, as the kitchen reads them.
//   busy          the action running (see useKitchenActions); blocked: nothing can be tapped now
//   begun         part of the ticket is cooking or ready; accepted: part waits to be started
//   big           larger, for the ticket on its own screen
//   children      (item) => anything more under a dish
export function TicketLines({ order, items, busy, blocked, begun, accepted, onItemReady, big, children }) {
  return (
    <View style={{ gap: big ? 14 : 12 }}>
      {items.map((item) => (
        <ItemRow
          key={item.id}
          qty={item.qty}
          name={item.name_snapshot}
          veg={item.veg}
          size={item.size}
          customisations={[...(item.addons || []).map((a) => a.name), ...item.customisations]}
          note={item.note ? `Waiter note: ${item.note}` : null}
          allergyNote={item.allergy_note}
          done={item.status === 'ready' || item.status === 'delivered'}
          dead={['unavailable', 'removed', 'cancelled'].includes(item.status)}
          big={big}
          // On a ticket that is further along, the dishes added later are marked out.
          badge={item.status === 'sent' && (begun || accepted) ? <Chip label="New" tone="primary" /> : item.status === 'accepted' && begun ? <Chip label="Accepted" icon="check" /> : null}
          right={isWaiting(item) ? null : <ReadyTick item={item} working={busy === `item:${item.id}`} disabled={blocked} onPress={() => onItemReady(item)} />}
        >
          {children?.(item)}
        </ItemRow>
      ))}
    </View>
  );
}

// One order on the kitchen board. Everything the chef does to it happens right here, so the
// board with all the other orders never leaves the screen:
//   new dishes       Deny / Accept
//   accepted dishes  Deny / Start preparing
//   cooking dishes   a tick beside each one, and All ready
// The top row opens the ticket on its own screen (larger, with prep time), which is optional.
//   busy  the action running anywhere on the board (see useKitchenActions)
export function KitchenTicket({ order, now, busy, online, onOpen, onAccept, onStart, onDeny, onItemReady, onAllReady }) {
  const t = useTheme();
  const { fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(0); // how wide the ticket's name may be
  const fresh = newItems(order);
  const accepted = acceptedItems(order);
  const cooking = cookingItems(order);
  const live = liveItems(order);
  const done = fresh.length === 0 && accepted.length === 0 && cooking.length === 0;
  const { ready, total } = progress(order);
  const minutes = minutesSince(order.created_at, now);
  const allergy = order.items.some((i) => i.allergy_note);
  const blocked = !!busy || !online;
  const begun = cooking.length > 0 || ready > 0; // part of this ticket is already cooking or ready
  const state =
    fresh.length > 0 ? (begun || accepted.length > 0 ? `${servings(fresh)} more to accept` : 'New')
    : accepted.length > 0 ? (begun ? `${servings(accepted)} more to start` : 'Accepted')
    : done ? 'All ready' : `${ready} of ${total} ready`;
  const tone = done ? 'success' : fresh.length > 0 ? 'primary' : cooking.length > 0 ? 'warning' : 'plain';
  const small = { minHeight: Math.max(48, t.d.control), borderRadius: t.radius.control };
  const deny = <Button title="Deny" variant="secondary" disabled={blocked} onPress={onDeny} style={[small, { paddingHorizontal: 24 }]} />;

  return (
    <Surface.Provider value="card">
      <View style={[{ padding: t.d.pad, borderRadius: t.radius.big, backgroundColor: t.c.card }, t.lift, t.outline]}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${kitchenLabel(order)}, order ${order.number}, ${state}, ${plural(minutes, 'minute')}. Open ticket`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, opacity: pressed ? 0.7 : 1 })}
        >
          <Tile text={order.type === 'dine_in' ? order.table_label : undefined} icon={order.type === 'dine_in' ? undefined : TYPE_ICON[order.type]} tone={tone} />
          <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ flex: 1, minWidth: 0 }}>
            <Txt size={room ? fitSize(kitchenLabel(order), room, [22, 17], (s) => t.text(s).fontSize * fontScale) : 22} weight={700} numberOfLines={3}>
              {kitchenLabel(order)}
            </Txt>
            <Small tabular numberOfLines={3}>
              #{order.number}
              {kotLabel(order) ? ` · ${kotLabel(order)}` : ''} · {state}
            </Small>
          </View>
          {done ? <Chip label="Done" icon="check" tone="success" style={{ minHeight: 32, alignSelf: 'center' }} /> : <TimerChip since={order.created_at} now={now} />}
        </Pressable>

        {allergy ? <Alert style={{ marginTop: 12 }}>Allergy on this order</Alert> : null}

        <View style={{ paddingTop: 12 }}>
          <TicketLines order={order} items={live} busy={busy} blocked={blocked} begun={begun} accepted={accepted.length > 0} onItemReady={onItemReady} />
        </View>

        {fresh.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, paddingTop: 16 }}>
            {deny}
            <Button title="Accept" icon="check" loading={busy === `${order.id}:accept`} disabled={blocked && busy !== `${order.id}:accept`} onPress={onAccept} style={[small, { flex: 1 }]} />
          </View>
        ) : accepted.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10, paddingTop: 16 }}>
            {deny}
            <Button title="Start Preparing" icon="pot-steam-outline" loading={busy === `${order.id}:start`} disabled={blocked && busy !== `${order.id}:start`} onPress={onStart} style={[small, { flex: 1 }]} />
          </View>
        ) : cooking.length > 1 ? (
          <Button title="All Ready" variant="success" icon="check-all" loading={busy === `${order.id}:all`} disabled={blocked && busy !== `${order.id}:all`} onPress={onAllReady} style={[small, { marginTop: 16 }]} />
        ) : null}
      </View>
    </Surface.Provider>
  );
}
