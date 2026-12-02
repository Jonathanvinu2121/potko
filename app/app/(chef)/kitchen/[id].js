import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useConnection } from '../../../src/lib/ws';
import { useNow } from '../../../src/lib/useNow';
import { kitchenLabel, kitchenStage, progress, servings, kotLabel, waitingItems, newItems, acceptedItems, cookingItems, useKitchenOrder, useKitchenActions } from '../../../src/lib/kitchen';
import { TYPE_ICON } from '../../../src/lib/orders';
import { toast } from '../../../src/store/toast';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Small } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Card } from '../../../src/components/Card';
import { Chip } from '../../../src/components/Chip';
import { ChipRow } from '../../../src/components/Lists';
import { Sec, StateWord } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { ListState, Notice, Why } from '../../../src/components/Feedback';
import { TimerChip } from '../../../src/components/TimerChip';
import { DenySheet } from '../../../src/components/DenySheet';
import { TicketLines } from '../../../src/components/KitchenTicket';

const PREP_TIMES = [10, 15, 20, 30];

// Where the ticket stands, across the top: a word for it, how much is ready, and how long it has waited.
const STRIP = {
  primary: ['primaryTint', 'orangeInk'],
  warning: ['warningTint', 'warningText'],
  success: ['successTint', 'successText'],
  neutral: ['fill', 'text'],
};
function Strip({ icon, tone, text, right, pct }) {
  const t = useTheme();
  const [bg, fg] = STRIP[tone];
  return (
    <View accessibilityRole="alert" style={[{ gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: t.radius.button, backgroundColor: t.c[bg] }, t.outline]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, minHeight: 32 }}>
        <Icon name={icon} size={20} color={fg} />
        <Txt weight={600} color={fg} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120 }}>
          {text}
        </Txt>
        {right}
      </View>
      {pct === undefined ? null : (
        <View style={{ height: 8, borderRadius: 4, backgroundColor: t.c.card, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: t.c[fg] }} />
        </View>
      )}
    </View>
  );
}

// One ticket, large. Everything here can also be done from the board; this screen is for a closer
// look, and for giving the waiter a prep time. One main button that follows the ticket:
//   New        Accept order (or Deny items)
//   Accepted   Start preparing, with an optional prep time. Starting goes straight back to the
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
      <Screen header={<AppHeader title="Order" back onBack={toBoard} />}>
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

  const accept = () => actions.accept(order);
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

  const strip = {
    new: { text: cooking.length || ready || accepted.length ? `${servings(fresh)} more to accept` : 'New · waiting to be accepted', icon: 'bell-ring-outline', tone: 'primary' },
    accepted: { text: 'Accepted · not started yet', icon: 'check', tone: 'primary' },
    preparing: { text: accepted.length ? `Preparing · ${servings(accepted)} more to start` : 'Preparing', icon: 'pot-steam-outline', tone: 'warning' },
    done: { text: 'All ready · the waiter has been told', icon: 'check-all', tone: 'success' },
  }[stage] ?? { text: 'Nothing to cook · every item was denied or removed', icon: 'close', tone: 'neutral' };

  const footer = (
    <View>
      {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
      {fresh.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Deny Items" variant="secondary" disabled={blocked} onPress={() => setDenyOpen(true)} />
          <Button title="Accept Order" icon="check" loading={busy === `${order.id}:accept`} disabled={!online || (!!busy && busy !== `${order.id}:accept`)} onPress={accept} style={{ flex: 1 }} />
        </View>
      ) : accepted.length > 0 ? (
        <View style={{ gap: 10 }}>
          {online ? <Small center>The waiter can’t change these dishes once you start.</Small> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Deny Items" variant="secondary" disabled={blocked} onPress={() => setDenyOpen(true)} />
            <Button title="Start Preparing" icon="pot-steam-outline" loading={busy === `${order.id}:start`} disabled={!online || (!!busy && busy !== `${order.id}:start`)} onPress={start} style={{ flex: 1 }} />
          </View>
        </View>
      ) : stage === 'preparing' ? (
        <Button title="Mark All Ready" variant="success" icon="check-all" loading={busy === `${order.id}:all`} disabled={!online || (!!busy && busy !== `${order.id}:all`)} onPress={allReady} />
      ) : (
        <Button title="Back to Board" variant={stage === 'done' ? 'success' : 'secondary'} icon="chevron-left" onPress={toBoard} />
      )}
    </View>
  );

  return (
    <Screen narrow header={<AppHeader title={`${kitchenLabel(order)} · #${order.number}`} crumb={kitchenLabel(order)} crumbIcon={TYPE_ICON[order.type]} subtitle={kotLabel(order) ?? undefined} back onBack={toBoard} />} footer={footer}>
      <View style={{ gap: 12 }}>
        <Strip
          {...strip}
          pct={stage === 'preparing' ? (total ? (ready / total) * 100 : 0) : undefined}
          right={
            <>
              {stage === 'preparing' ? (
                <Txt weight={600} color="warning" tabular>
                  {ready} of {total} ready
                </Txt>
              ) : null}
              {stage && stage !== 'done' ? <TimerChip since={order.created_at} now={now} /> : null}
            </>
          }
        />

        {cancelAsked.length > 0 ? <Notice tone="error" icon="alert-outline" title="Cancel requested · waiting for manager" /> : null}

        <Card style={{ borderRadius: t.radius.big, paddingVertical: 16 }}>
          <TicketLines big order={order} items={order.items} busy={busy} blocked={blocked} begun={begun} accepted={accepted.length > 0} onItemReady={(item) => actions.itemReady(order, item)}>
            {(item) => (
              <>
                {cancelAsked.includes(item.id) ? (
                  <Txt weight={500} color="textSecondary">
                    Waiter asked to cancel this dish
                  </Txt>
                ) : null}
                {['unavailable', 'removed', 'cancelled'].includes(item.status) ? (
                  <StateWord tone="error" icon="close" style={{ paddingTop: 4 }}>
                    {item.status === 'unavailable' ? ['Unavailable', item.unavailable_reason].filter(Boolean).join(' · ') : item.status === 'removed' ? 'Removed' : 'Cancelled'}
                  </StateWord>
                ) : null}
              </>
            )}
          </TicketLines>
        </Card>

        {fresh.length === 0 && accepted.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Sec title="Prep time" right="Optional · shown to the waiter" style={{ paddingTop: 8 }} />
            <ChipRow>
              {PREP_TIMES.map((minutes) => (
                <Chip key={minutes} label={`${minutes} min`} selected={prepMinutes === minutes} onPress={() => setPrepMinutes(prepMinutes === minutes ? null : minutes)} />
              ))}
            </ChipRow>
          </View>
        ) : null}
      </View>

      <DenySheet visible={denyOpen} items={waiting} onClose={() => setDenyOpen(false)} onSubmit={deny} />
    </Screen>
  );
}
