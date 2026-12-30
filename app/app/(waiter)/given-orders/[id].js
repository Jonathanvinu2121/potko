import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTablet } from '../../../src/lib/tablet';
import { useOrderView, OrderFoot } from '../../../src/screens/OrderView';
import { TabOrders } from '../../../src/screens/tab/Orders';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { EmptyState } from '../../../src/components/EmptyState';
import { ListState } from '../../../src/components/Feedback';

// One order as a page (see useOrderView): what the kitchen has done with each dish, and what the
// waiter can still do with it. On a tablet it opens beside the list.
//   above   the step before it in the header's path: Orders, or the page it was opened from
export default function OrderStatus({ above = { label: 'Orders', href: '/given-orders' } }) {
  const id = Number(useLocalSearchParams().id);
  return useTablet() ? <TabOrders key={id} id={id} /> : <PhoneOrder key={id} id={id} above={above} />;
}

function PhoneOrder({ id, above }) {
  const router = useRouter();
  const view = useOrderView(id, { onGone: () => router.back(), toBill: (orderId) => router.push(`/given-orders/bill/${orderId}`) });
  const { order } = view;

  if (!order) {
    return (
      <Screen header={<AppHeader crumbs={[above, { label: 'Order' }]} />}>
        {view.synced ? <EmptyState art="slip" title="This order is closed" text="It has been paid or cancelled. Open orders are in the list." /> : <ListState loading rows={2} rowHeight={120} />}
      </Screen>
    );
  }
  return (
    <Screen
      header={<AppHeader crumbs={[above, { label: view.dineIn ? order.table_label : `#${order.number}` }]} />}
      footer={view.paidBill && !view.seesBills && !view.canClose ? null : <OrderFoot view={view} />}
    >
      {view.head}
      {view.body}
      {view.sheets}
    </Screen>
  );
}
