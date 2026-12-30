import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLive } from '../../src/store/live';
import { useKitchenView } from '../../src/store/kitchen';
import { useConnection } from '../../src/lib/ws';
import { useNow } from '../../src/lib/useNow';
import { plural } from '../../src/lib/format';
import { kotNotes, liveItems, progress, waitingItems, finished, useKitchenOrders, useKitchenSections, useMyTerminals, useKitchenActions } from '../../src/lib/kitchen';
import { Notice, ListState } from '../../src/components/Feedback';
import { Screen } from '../../src/components/Screen';
import { AppHeader, HeaderButton } from '../../src/components/AppHeader';
import { EmptyState } from '../../src/components/EmptyState';
import { KitchenTicket } from '../../src/components/KitchenTicket';
import { DenySheet } from '../../src/components/DenySheet';
import { toast } from '../../src/store/toast';

const SECTIONS = {
  new: { title: 'New orders', empty: { art: 'pot', title: 'No new orders', text: 'New orders from the waiters appear here straight away.' } },
  preparing: { title: 'Preparing', empty: { art: 'pot', title: 'Nothing cooking', text: 'Orders you accept move here.' } },
  done: { title: 'Done', empty: { art: 'plate', title: 'Nothing finished yet', text: 'Orders you finish during this service are listed here.' } },
};

// About how tall a ticket will be, to keep the columns of a wide screen even.
const heightOf = (order) => liveItems(order).reduce((h, i) => h + 58 + (i.note ? 19 : 0) + (i.allergy_note ? 19 : 0), 150 + kotNotes(liveItems(order)).length * 44);

// The kitchen board, one section at a time (the bar at the bottom changes it):
//   New orders  tickets waiting: Deny, tap to accept, or slide to accept and start preparing at once
//   Preparing   accepted tickets: Start preparing, then tick each dish as it is ready (a tap on its
//               row), or Mark all ready; a finished ticket stays here, green, for a few seconds
//   Done        what was finished during this service, and whether the waiter has picked it up
// Every ticket carries its own buttons, so the chef works from this page and never has to open a
// ticket. Accepting a ticket moves it to Preparing and leaves the chef on New orders, with the next
// ticket in front of them; the count on each section stays in view in the bar.
export default function Board() {
  const router = useRouter();
  const orders = useKitchenOrders();
  const sections = useKitchenSections();
  const section = useKitchenView((s) => s.section);
  const mine = useMyTerminals();
  const terminals = useLive((s) => s.terminals);
  const synced = useLive((s) => s.synced);
  const online = useConnection((s) => s.status) === 'online';
  const names = terminals.filter((k) => mine.includes(k.id)).map((k) => k.name);
  const stations = names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' · ');
  const now = useNow();
  const actions = useKitchenActions();
  const [width, setWidth] = useState(0);
  const [denyId, setDenyId] = useState(null); // the order whose deny sheet is open

  const list = sections[section];
  const info = SECTIONS[section];
  const denyOrder = denyId ? orders.find((o) => o.id === denyId) : null;

  // Under the title: how much is waiting in this section.
  const dishes = list.reduce((sum, o) => sum + progress(o).total, 0);
  const made = list.reduce((sum, o) => sum + progress(o).ready, 0);
  const pickup = list.filter((o) => !finished(o)?.pickedUp).length;
  const subtitle = !synced
    ? undefined
    : {
        new: [`${list.length} waiting`, stations].filter(Boolean).join(' · '),
        preparing: list.length ? `${plural(list.length, 'order')} · ${made} of ${plural(dishes, 'dish', 'dishes')} ready` : stations,
        done: list.length ? `${plural(list.length, 'order')} · ${pickup} waiting for pickup` : stations,
      }[section];

  // One column on a phone, more on a tablet or a wall screen. Each ticket goes to the shortest column,
  // so the oldest still stand at the top, from left to right.
  const gap = 14;
  const columns = Math.max(1, Math.floor((width + gap) / 340));
  const stacks = Array.from({ length: columns }, () => ({ height: 0, tickets: [] }));
  for (const order of list) {
    const shortest = stacks.reduce((best, s) => (s.height < best.height ? s : best), stacks[0]);
    shortest.tickets.push(order);
    shortest.height += heightOf(order);
  }

  return (
    <Screen header={<AppHeader title={info.title} subtitle={subtitle} crumb="Kitchen" right={<HeaderButton title="My Dishes" glyph="cutlery" onPress={() => router.push('/dishes')} />} />}>
      <View style={{ gap }}>
        {synced && mine.length === 0 ? <Notice tone="warning" icon="alert-outline" title="No kitchen assigned" text="A manager has to assign you to a kitchen (More, Kitchens) before tickets appear here." /> : null}
        {!online && synced ? <Notice tone="error" icon="wifi-off" title="Not connected" text="Buttons work again as soon as the connection is back." /> : null}

        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
          {!synced ? (
            <View style={{ flex: 1 }}>
              <ListState loading rows={2} rowHeight={200} />
            </View>
          ) : (
            stacks.map((stack, i) => (
              <View key={i} style={{ flex: 1, gap }}>
                {stack.tickets.map((order) => (
                  <KitchenTicket
                    key={order.id}
                    order={order}
                    now={now}
                    busy={actions.busy}
                    online={online}
                    onOpen={() => router.push(`/kitchen/${order.id}`)}
                    onAccept={() => actions.accept(order)}
                    onStart={() => actions.start(order)}
                    onDeny={() => setDenyId(order.id)}
                    onItemReady={(item) => actions.itemReady(order, item)}
                    onItemUndo={(item) => actions.itemUndo(order, item)}
                    onAllReady={() => actions.allReady(order)}
                    held={section === 'preparing'}
                  />
                ))}
              </View>
            ))
          )}
        </View>
      </View>

      {synced && list.length === 0 ? <EmptyState {...info.empty} /> : null}

      <DenySheet
        visible={!!denyOrder}
        items={denyOrder ? waitingItems(denyOrder) : []}
        onClose={() => setDenyId(null)}
        onSubmit={async (payload) => {
          try {
            await actions.deny(denyOrder, payload);
          } catch (err) {
            // The ticket moved on while the sheet was open: say so and let the board show where it is now.
            toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
          }
          setDenyId(null);
        }}
      />
    </Screen>
  );
}
