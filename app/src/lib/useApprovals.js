// Deciding a request (a discount, a cancelled dish, a refund) from any page: approving asks for the
// PIN, declining for a reason. One place for both, so the dashboard and Approvals do the same.
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../store/auth';
import { toast } from '../store/toast';
import { send } from './ws';
import { approvalAsk, approvalBill, approvalShort } from './approvals';
import { money, orderLabel, tableName } from './format';
import { PinSheet } from '../components/PinSheet';
import { ReasonSheet } from '../components/ReasonSheet';

export const approvalPlace = (a) => (a.table_label ? tableName(a.table_label) : orderLabel({ type: a.order_type, customer_name: a.customer_name, car_number: a.car_number }));

// Gives approve(request, change?), decline(request), and the dialogs to put at the end of the page.
//   onDone(request, approved)  after the server has decided it
export function useApprovals({ onDone } = {}) {
  const router = useRouter();
  const hasPin = useAuth((s) => s.user?.has_pin);
  const [approving, setApproving] = useState(null);
  const [declining, setDeclining] = useState(null);
  const [change, setChange] = useState(null); // { override: { type, value }, reason } when less (or more) is given than asked

  const confirm = async (pin) => {
    const a = approving;
    await send('approval.decide', { approvalId: a.id, approve: true, pin, reason: change?.reason || undefined, override: change?.override });
    setApproving(null);
    toast(`${approvalShort(a)} approved · ${a.requested_by_name} notified`, { tone: 'success', duration: 4000 });
    onDone?.(a, true);
  };
  const refuse = async (reason) => {
    const a = declining;
    try {
      await send('approval.decide', { approvalId: a.id, approve: false, reason });
      setDeclining(null);
      toast(`${approvalShort(a)} declined · ${a.requested_by_name} notified`, { icon: 'close-circle-outline' });
      onDone?.(a, false);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
  };

  return {
    hasPin,
    // Without a PIN nothing can be approved: go and set one.
    approve: (a, given = null) => {
      if (!hasPin) return router.push('/more/settings/pin');
      setChange(given);
      return setApproving(a);
    },
    decline: setDeclining,
    sheets: (
      <>
        <PinSheet
          visible={!!approving}
          text={!approving ? '' : change?.override ? `To approve ${change.override.type === 'amount' ? money(change.override.value) : `${change.override.value}%`} off on ${approvalPlace(approving)}` : approvalAsk(approving, approvalPlace(approving))}
          summary={approving ? { ...approvalBill(approving), ...(change?.override ? { to: null } : null) } : undefined}
          onSubmit={confirm}
          onClose={() => setApproving(null)}
          onForgot={() => {
            setApproving(null);
            router.push('/more/settings/pin');
          }}
        />
        <ReasonSheet
          visible={!!declining}
          title={declining ? `Decline: ${approvalShort(declining)}?` : ''}
          text={declining ? `A reason is optional. ${declining.requested_by_name} sees it.` : ''}
          reasons={declining?.type === 'discount' ? ['Not allowed', 'Too much', 'Ask me at the counter'] : ['Already cooked', 'Already served', 'Not allowed']}
          submitLabel="Decline"
          optional
          destructive
          onSubmit={refuse}
          onClose={() => setDeclining(null)}
        />
      </>
    ),
  };
}
