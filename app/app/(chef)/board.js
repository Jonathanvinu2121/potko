import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../src/theme';
import { useLive } from '../../src/store/live';
import { useConnection } from '../../src/lib/ws';
import { useNow } from '../../src/lib/useNow';
import { kitchenStage, liveItems, waitingItems, useKitchenOrders, useMyTerminals, useKitchenActions } from '../../src/lib/kitchen';
import { Notice, ListState } from '../../src/components/Feedback';
import { Screen } from '../../src/components/Screen';
import { AppHeader, HeaderButton } from '../../src/components/AppHeader';
import { Small } from '../../src/components/Txt';
import { Tabs } from '../../src/components/Lists';
import { EmptyState } from '../../src/components/EmptyState';
import { KitchenTicket } from '../../src/components/KitchenTicket';
import { DenySheet } from '../../src/components/DenySheet';
import { toast } from '../../src/store/toast';

const TABS = [
  { key: 'new', label: 'New Orders', short: 'New', empty: { art: 'pot', title: 'No new orders', text: 'New orders from the waiters appear here straight away.' } },
  { key: 'preparing', label: 'Preparing', empty: { art: 'pot', title: 'Nothing cooking', text: 'Orders you accept move here.' } },
  { key: 'done', label: 'Done', empty: { art: 'plate', title: 'Nothing finished yet', text: 'Orders you finish during this service are listed here.' } },
];

// About how tall a ticket will be, to keep the columns of a wide screen even.
const heightOf = (order) => liveItems(order).reduce((h, i) => h + 36 + (i.size || i.customisations.length ? 22 : 0) + (i.note ? 24 : 0) + (i.allergy_note ? 44 : 0), 190);

// The kitchen board, in three sections:
//   New orders  tickets waiting: Deny, or Accept
//   Preparing   accepted tickets: Start preparing, then tick each dish as it is ready, or All ready
//   Done        what was finished during this service
// Every ticket carries its own buttons, so the chef works from this screen and never has to open
// a ticket. Accepting a ticket moves it to Preparing and leaves the chef on New orders, with the
// next ticket in front of them. The count on each section is always in view.
export default function Board() {
  const t = useTheme();
  const router = useRouter();
  const orders = useKitchenOrders();
  const mine = useMyTerminals();
  const terminals = useLive((s) => s.terminals);
  const synced = useLive((s) => s.synced);
  const online = useConnection((s) => s.status) === 'online';
  const stations = terminals.filter((k) => mine.includes(k.id)).map((k) => k.name).join(' · ');
  const now = useNow();
  const actions = useKitchenActions();
  const wall = useWindowDimensions().width >= breakpoints.desktop - 24; // a tablet on its side: the sections stand in the header
  const [tab, setTab] = useState('new');
  const [width, setWidth] = useState(0);
  const [denyId, setDenyId] = useState(null); // the order whose deny sheet is open

  // Oldest first, so the longest wait is always on top.
  const byAge = [...orders].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const staged = byAge.map((order) => ({ order, stage: kitchenStage(order) })).filter((x) => x.stage);
  const groups = {
    new: staged.filter((x) => x.stage === 'new').map((x) => x.order),
    preparing: staged.filter((x) => x.stage === 'accepted' || x.stage === 'preparing').map((x) => x.order),
    done: staged.filter((x) => x.stage === 'done').map((x) => x.order).reverse(), // history: latest first
  };
  const denyOrder = denyId ? orders.find((o) => o.id === denyId) : null;
  const list = groups[tab];
  const info = TABS.find((x) => x.key === tab);

  // One column on a phone, more on a tablet or a wall screen. Each ticket goes to the shortest column,
  // so the oldest still stand at the top, from left to right.
  const gap = 12;
  const columns = Math.max(1, Math.floor((width + gap) / 340));
  const stacks = Array.from({ length: columns }, () => ({ height: 0, tickets: [] }));
  for (const order of list) {
    const shortest = stacks.reduce((best, s) => (s.height < best.height ? s : best), stacks[0]);
    shortest.tickets.push(order);
    shortest.height += heightOf(order);
  }

  const sections = (
    <Tabs
      options={TABS.map((item) => {
        const count = groups[item.key].length;
        // New orders waiting while another section is open: the count is filled, so it cannot be missed.
        const calling = item.key === 'new' && count > 0 && tab !== 'new';
        return { value: item.key, label: calling ? item.label : `${item.label} ${count}`, short: item.short ? (calling ? item.short : `${item.short} ${count}`) : undefined, badge: calling ? count : undefined, alert: calling };
      })}
      value={tab}
      onChange={setTab}
    />
  );

  return (
    <Screen
      header={
        <AppHeader
          title="Kitchen"
          subtitle={wall && mine.length > 2 ? stations : undefined}
          right={
            <>
              {wall ? <View style={{ width: 480, marginRight: 12 }}>{sections}</View> : null}
              <HeaderButton title="My Dishes" icon="silverware-fork-knife" onPress={() => router.push('/dishes')} />
            </>
          }
        />
      }
    >
      <View style={{ gap: 12 }}>
        {/* The header names one or two kitchens; more are all named here. */}
        {!wall && mine.length > 2 ? <Small style={{ paddingHorizontal: 4, marginTop: -4 }}>{stations}</Small> : null}
        {synced && mine.length === 0 ? <Notice tone="warning" icon="alert-outline" title="No kitchen assigned" text="A manager has to assign you to a kitchen (More, Kitchens) before tickets appear here." /> : null}
        {!online && synced ? <Notice tone="error" icon="wifi-off" title="Not connected" text="Buttons work again as soon as the connection is back." /> : null}
        {wall ? null : sections}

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
                    onAllReady={() => actions.allReady(order)}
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
