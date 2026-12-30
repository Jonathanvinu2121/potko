// Sending the chosen dishes to the kitchen (see store/draft): a new order, or more dishes on one that
// is already there. `sent` is the saved order once the kitchen has it. The page says so in green, and
// a moment later the waiter is back at the start of New order, ready for the next one.
import { useEffect, useRef, useState } from 'react';
import { useIsFocused, useRouter } from 'expo-router';
import { useDraft, linesToSend } from '../store/draft';
import { useMenu } from '../store/menu';
import { hideToast, toast } from '../store/toast';
import { send, useConnection } from './ws';
import { orderLabel } from './format';

export function useSendOrder() {
  const router = useRouter();
  const online = useConnection((s) => s.status) === 'online';
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  // Somebody who has gone on to another page meanwhile stays there.
  const focused = useIsFocused();
  const here = useRef(focused);
  useEffect(() => {
    here.current = focused;
  }, [focused]);

  const sendOrder = async () => {
    const draft = useDraft.getState();
    hideToast(); // the Undo of a dish taken off ends here
    setSending(true);
    try {
      const adding = draft.addTo;
      const order = await send(
        adding ? 'order.addItems' : 'order.create',
        {
          orderId: adding?.orderId,
          replacesItemId: adding?.replacesItemId ?? undefined,
          type: draft.type,
          tableId: draft.table?.id,
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          deliveryAddress: draft.deliveryAddress,
          carNumber: draft.carNumber,
          guests: draft.type === 'dine_in' ? draft.guests ?? undefined : undefined,
          kitchenNote: draft.kitchenNote.trim() || undefined,
          items: linesToSend(draft.lines),
        },
        draft.clientId // the same id on a retry, so the kitchen never gets the order twice
      );
      // Only now, with the server's answer in hand, is success shown.
      // The green bar says so here; the same news follows the waiter to the New Order page as a
      // toast, shown only after the move so the two never sit on screen together.
      setSent(order);
      setTimeout(() => {
        useDraft.getState().clear();
        if (here.current) router.dismissAll(); // back to the New Order page, ready for the next order
        toast(`Sent to kitchen · Order #${order.number} · ${orderLabel(order)}`, { tone: 'success' });
      }, 1500);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
      if (err.code === 'item_unavailable' || err.code === 'unknown_item') useMenu.getState().load();
      // The table lock ran out (5 minutes idle) or someone else has it now: choose the table again.
      if (err.code === 'table_not_yours') router.dismissTo('/new-order/tables');
      // The order was paid or closed meanwhile: there is nothing left to add to.
      if (err.code === 'no_order') {
        useDraft.getState().clear();
        router.dismissAll();
      }
    } finally {
      setSending(false);
    }
  };

  // locked: nothing can be changed while sending or once sent.
  return { online, sending, sent, locked: sending || !!sent, sendOrder };
}
