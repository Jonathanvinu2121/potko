// One order beside the floor plan or the list of orders on a waiter's tablet (boards TabHomePreview and
// TabOrders): the same parts as the phone's order page (see OrderView), in a panel. Give it the order's
// id as its key too, so another order starts afresh.
//   slide    the end of the visit is a bar to slide (the Orders page)
//   onClose  the panel was closed; without it the panel has no cross
//   onGone   its order has just left this waiter's hands (else onClose)
import { useRouter } from 'expo-router';
import { TABLET_BILL } from '../../lib/paths';
import { useOrderView, OrderFoot } from '../OrderView';
import { SidePanel } from '../../components/Tab';
import { EmptyState } from '../../components/EmptyState';
import { ListState } from '../../components/Feedback';

export function OrderPanel({ id, title, width, slide, onClose, onGone = onClose }) {
  const router = useRouter();
  const view = useOrderView(id, { inset: true, onGone, toBill: (orderId) => router.push(TABLET_BILL(orderId)) });
  const { order } = view;
  const foot = order && !(view.paidBill && !view.seesBills && !view.canClose) ? <OrderFoot view={view} slide={slide} /> : null;
  return (
    <SidePanel title={title} width={width} onClose={onClose} foot={foot}>
      {order ? (
        <>
          {view.head}
          {view.body}
          {view.sheets}
        </>
      ) : view.synced ? (
        <EmptyState art="slip" title="This order is closed" text="It has been paid or cancelled." />
      ) : (
        <ListState loading rows={2} rowHeight={120} />
      )}
    </SidePanel>
  );
}
