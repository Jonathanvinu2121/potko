import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useCan } from '../store/auth';
import { toast } from '../store/toast';
import { send } from '../lib/ws';
import { ConfirmSheet } from './ConfirmSheet';
import { CancelSheet } from './CancelSheet';

const STARTED = ['preparing', 'ready', 'delivered'];

// Taking a dish off an order, the same wherever a manager does it: at once while the kitchen has not
// started it; after that it is asked for with a reason, and decided under Approvals.
//   take(item)   opens the question for that dish;  sheets  goes into the page
export function useTakeOff(order) {
  const router = useRouter();
  const decides = useCan('approvals.decide');
  const [item, setItem] = useState(null);
  const [busy, setBusy] = useState(false);
  const started = !!item && STARTED.includes(item.status);
  const run = async (type, payload, words, action) => {
    setBusy(true);
    try {
      await send(type, payload);
      toast(words, { tone: 'success', action, duration: action ? 6000 : undefined });
      setItem(null);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };
  const sheets = (
    <>
      <ConfirmSheet
        visible={!!item && !started}
        title={`Take off ${item?.name_snapshot}?`}
        text="The kitchen has not started it, so it comes off the order at once."
        confirmLabel="Take off"
        destructive
        busy={busy}
        onConfirm={() => run('item.remove', { itemId: item.id }, `${item.name_snapshot} taken off`)}
        onClose={() => setItem(null)}
      />
      <CancelSheet
        item={started ? item : null}
        order={order}
        busy={busy}
        onClose={() => setItem(null)}
        onSend={({ qty, reason }) =>
          run('approval.request', { type: 'cancel', orderId: order.id, itemId: item.id, payload: { reason, qty } }, 'Asked for. It waits under Approvals.', decides ? { label: 'Decide', onPress: () => router.push('/payments/approvals') } : undefined)
        }
      />
    </>
  );
  return { take: setItem, sheets };
}
