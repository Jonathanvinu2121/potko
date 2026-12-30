import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useConnection } from '../../../src/lib/ws';
import { useNow } from '../../../src/lib/useNow';
import { orderLabel, plural } from '../../../src/lib/format';
import { kitchenStage, progress, servings, kotLabel, waitingItems, newItems, acceptedItems, cookingItems, liveItems, useKitchenOrder, useKitchenActions } from '../../../src/lib/kitchen';
import { TYPE_LABEL } from '../../../src/lib/orders';
import { toast } from '../../../src/store/toast';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { StateWord } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { SlideButton } from '../../../src/components/SlideButton';
import { EmptyState } from '../../../src/components/EmptyState';
import { ListState, Notice, Why } from '../../../src/components/Feedback';
import { DenySheet } from '../../../src/components/DenySheet';
import { KotNotes, TicketLines, KitchenTimer } from '../../../src/components/KitchenTicket';

const PREP_TIMES = [10, 15, 20, 30];

// Where the ticket stands, under its title: a word for it in a small pill.
const PILL = {
  new: { bg: 'newTint', fg: 'info', glyph: 'bell' },
  accepted: { bg: 'primaryTint', fg: 'link', glyph: 'check' },
  preparing: { bg: 'amberTint', fg: 'amberText', glyph: 'pot' },
  done: { bg: 'madeTint', fg: 'made', glyph: 'check-double' },
  none: { bg: 'track', fg: 'textSecondary', glyph: 'close' },
};
function StagePill({ look, text }) {
  const t = useTheme();
  const { bg, fg, glyph } = PILL[look];
  return (
    <View accessibilityRole="text" style={[{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingLeft: 10, paddingRight: 12, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline]}>
      <Glyph name={glyph} size={14} color={fg} stroke={2.2} />
      <Txt size={13} weight={600} color={fg} numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}

// A heading over a group: "Items" with "3 items" at the right.
function Heading({ title, right, style }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 4 }, style]}>
      <Txt size={15} weight={600} accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Txt>
      {right ? (
        <Txt size={12} weight={500} color="textSecondary">
          {right}
        </Txt>
      ) : null}
    </View>
  );
}

// A prep time to tell the waiter: white, black when chosen.
function TimeChoice({ minutes, selected, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      aria-checked={selected}
      style={({ pressed }) => [
        { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: selected ? 0 : 1, borderColor: t.c.cardLine, backgroundColor: selected ? t.c.ink : pressed ? t.c.fill : t.c.card },
        t.outline,
      ]}
    >
      <Txt size={14} weight={600} color={selected ? 'onInk' : 'text'} tabular>
        {minutes} min
      </Txt>
    </Pressable>
  );
}

// One ticket on its own page, as the Chef boards draw it. Everything here can also be done from the
// board; this page is for a closer look, for giving the waiter a prep time, and for Mark all ready.
// The buttons at the bottom follow the ticket:
//   New        Deny items, tap Accept, or slide it to accept and start preparing at once
//   Accepted   Deny items, or Start preparing with an optional prep time. Starting goes back to the
//              board, so the other orders are in view again.
//   Preparing  tick each dish as it is ready, or Mark all ready
export default function KitchenOrder() {
  const t = useTheme();
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  // Only the dishes sent to this chef's terminals.
  const order = useKitchenOrder(id);
  const synced = useLive((s) => s.synced);
  const online = useConnection((s) => s.status) === 'online';
  const now = useNow();
  const actions = useKitchenActions();
  const [denyOpen, setDenyOpen] = useState(false);
  const [prepMinutes, setPrepMinutes] = useState(null);
  const toBoard = () => (router.canGoBack() ? router.back() : router.replace('/board'));

  if (!order) {
    return (
      <Screen header={<AppHeader title="Order" back />}>
        {synced ? (
          <EmptyState art="pot" title="Nothing here for your kitchen" text="The order was closed, or none of its dishes are cooked at your kitchen. Go back to the board." />
        ) : (
          <ListState loading rows={2} rowHeight={120} />
        )}
      </Screen>
    );
  }

  const stage = kitchenStage(order);
  const { ready, total } = progress(order);
  const waiting = waitingItems(order);
  const fresh = newItems(order);
  const accepted = acceptedItems(order);
  const cooking = cookingItems(order);
  const begun = cooking.length > 0 || ready > 0;
  const busy = actions.busy;
  const blocked = !!busy || !online;
  // Dishes the waiter has asked a manager to cancel. The chef can see this but cannot decide it.
  const cancelAsked = order.pending_approvals.filter((a) => a.type === 'cancel').map((a) => a.order_item_id);
  const count = servings(liveItems(order));

  const start = async () => {
    if (await actions.start(order, prepMinutes)) toBoard();
  };
  const allReady = async () => {
    if (await actions.allReady(order)) toBoard();
  };
  const deny = async (payload) => {
    try {
      await actions.deny(order, payload);
      setDenyOpen(false);
      toBoard();
    } catch (err) {
      setDenyOpen(false);
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    }
  };

  const pill = {
    new: { look: 'new', text: begun || accepted.length ? `${plural(servings(fresh), 'more dish', 'more dishes')} · waiting for you` : 'New · waiting for you' },
    accepted: { look: 'accepted', text: 'Accepted · not started' },
    preparing: { look: 'preparing', text: `Preparing · ${ready} of ${total} ready${accepted.length ? ` · ${servings(accepted)} to start` : ''}` },
    done: { look: 'done', text: 'All ready · the waiter has been told' },
  }[stage] ?? { look: 'none', text: 'Nothing to cook · every item was denied or removed' };

  // The buttons float over the end of the page, as on the boards.
  const lift = t.name === 'light' ? { boxShadow: '0px 8px 20px rgba(24, 24, 27, 0.12)' } : null;
  const denyButton = <Button title="Deny items" variant="secondary" disabled={blocked} onPress={() => setDenyOpen(true)} style={[{ minHeight: 56, borderRadius: 18, paddingHorizontal: 18 }, lift]} />;
  const footer =
    fresh.length > 0 || accepted.length > 0 ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {denyButton}
        {fresh.length > 0 ? (
          <SlideButton busy={busy === `${order.id}:accept` ? 'tap' : busy === `${order.id}:start` ? 'slide' : null} disabled={blocked} onTap={() => actions.accept(order)} onSlide={start} style={[{ flex: 1 }, lift]} />
        ) : (
          <Button title="Start preparing" variant="tint" icon="pot" loading={busy === `${order.id}:start`} disabled={!online || (!!busy && busy !== `${order.id}:start`)} onPress={start} style={[{ flex: 1, minHeight: 56, borderRadius: 18 }, lift]} />
        )}
      </View>
    ) : stage === 'preparing' ? (
      <Button title="Mark all ready" variant="success" icon="check-double" loading={busy === `${order.id}:all`} disabled={!online || (!!busy && busy !== `${order.id}:all`)} onPress={allReady} style={[{ minHeight: 56, borderRadius: 18 }, lift]} />
    ) : null;

  return (
    <Screen
      narrow
      floating
      header={
        <AppHeader
          title={orderLabel(order)}
          subtitle={[kotLabel(order), TYPE_LABEL[order.type], order.type === 'dine_in' ? order.area_name : null].filter(Boolean).join(' · ')}
          crumb={order.type === 'dine_in' ? order.table_label : `Order #${order.number}`}
          right={stage && stage !== 'done' ? <View style={{ marginBottom: 10 }}><KitchenTimer since={order.created_at} now={now} /></View> : null}
          back
        />
      }
      footer={
        footer ? (
          <View style={{ gap: 8 }}>
            {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
            {footer}
          </View>
        ) : null
      }
    >
      <View style={{ gap: 16 }}>
        <StagePill {...pill} />

        {cancelAsked.length > 0 ? <Notice tone="error" icon="alert-outline" title="Cancel requested · waiting for manager" /> : null}

        <View style={{ gap: 8 }}>
          <Heading title="Items" right={plural(count, 'item')} />
          <KotNotes items={liveItems(order)} />
          <View style={[{ paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.name === 'light' ? { boxShadow: '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null, t.outline]}>
            <TicketLines items={order.items} busy={busy} blocked={blocked} begun={begun} accepted={accepted.length > 0} onItemReady={(item) => actions.itemReady(order, item)} onItemUndo={(item) => actions.itemUndo(order, item)}>
              {(item) =>
                cancelAsked.includes(item.id) || ['unavailable', 'removed', 'cancelled'].includes(item.status) ? (
                  <View style={{ paddingLeft: 62, paddingBottom: 12, marginTop: -6, gap: 4 }}>
                    {cancelAsked.includes(item.id) ? (
                      <Txt size={12} weight={600} color="errorText">
                        Waiter asked to cancel this dish
                      </Txt>
                    ) : null}
                    {['unavailable', 'removed', 'cancelled'].includes(item.status) ? (
                      <StateWord tone="error" icon="close">
                        {item.status === 'unavailable' ? ['Unavailable', item.unavailable_reason].filter(Boolean).join(' · ') : item.status === 'removed' ? 'Removed' : 'Cancelled'}
                      </StateWord>
                    ) : null}
                  </View>
                ) : null
              }
            </TicketLines>
          </View>
        </View>

        {fresh.length === 0 && accepted.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Heading title="Prep time" right="Optional" />
            <View accessibilityRole="radiogroup" accessibilityLabel="Prep time" style={{ flexDirection: 'row', gap: 8 }}>
              {PREP_TIMES.map((minutes) => (
                <TimeChoice key={minutes} minutes={minutes} selected={prepMinutes === minutes} onPress={() => setPrepMinutes(prepMinutes === minutes ? null : minutes)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 6 }}>
              <Glyph name="lock" size={14} color="textSecondary" stroke={2.2} />
              <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>
                Locked for the waiter once you start
              </Txt>
            </View>
          </View>
        ) : null}
      </View>

      <DenySheet visible={denyOpen} items={waiting} onClose={() => setDenyOpen(false)} onSubmit={deny} />
    </Screen>
  );
}
