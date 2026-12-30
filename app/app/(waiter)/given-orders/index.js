import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useNow } from '../../../src/lib/useNow';
import { useTablet } from '../../../src/lib/tablet';
import { ORDER_STAGES, useWaiterOrders } from '../../../src/lib/useWaiterOrders';
import { TabOrders } from '../../../src/screens/tab/Orders';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { SearchField } from '../../../src/components/Lists';
import { Segments } from '../../../src/components/Kit';
import { ListState } from '../../../src/components/Feedback';
import { NoOrders, OrderCard } from '../../../src/components/OrderCard';

// Every order this waiter has open, and paid tables not yet closed. Search by table, dish, order
// number, area or kind of order; the bar below narrows them to one stage. Tap one to open it: a page
// on a phone, beside the list on a tablet.
export default function GivenOrders() {
  return useTablet() ? <TabOrders /> : <PhoneOrders />;
}

function PhoneOrders() {
  const router = useRouter();
  const now = useNow();
  const { synced, open, visible, stage, setStage, query, setQuery, searching, count } = useWaiterOrders();

  return (
    <Screen header={<AppHeader crumb="Orders" />}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Txt size={24} weight={600} accessibilityRole="header">
          Orders
        </Txt>
        {synced ? (
          <Txt size={12} weight={500} color="textSecondary" tabular>
            {open.length} active
          </Txt>
        ) : null}
      </View>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search item name or table name" short="Search table or dish" label="Search orders" style={{ marginTop: 12 }} />
      <View style={{ height: 12 }} />
      <Segments
        scroll
        ink="textMid"
        options={ORDER_STAGES.map((s) => ({ value: s.key, label: `${s.label} ${count(s.key)}`, said: `${s.label}, ${count(s.key)}`, line: s.line }))}
        value={stage}
        onChange={setStage}
      />

      {!synced ? (
        <View style={{ paddingTop: 14 }}>
          <ListState loading rows={3} rowHeight={122} />
        </View>
      ) : visible.length === 0 ? (
        <NoOrders none={open.length === 0} searching={searching} />
      ) : (
        <View style={{ gap: 10, paddingTop: 14 }}>
          {visible.map((order) => (
            <OrderCard key={order.id} order={order} now={now} onPress={() => router.push(`/given-orders/${order.id}`)} />
          ))}
        </View>
      )}
    </Screen>
  );
}
