// What the bill would come to if the chosen dishes were sent now, tax and service charge included. The
// server works it out with the sums of the real bill. bill is null while it is not known (nothing
// chosen, not connected, or this person sees no bills); fresh is false while a newer one is on its way.
import { useEffect, useState } from 'react';
import { useDraft, linesToSend } from '../store/draft';
import { send, useConnection } from './ws';
import { useSeesBills } from './prices';

export function useEstimate() {
  const sees = useSeesBills();
  const online = useConnection((s) => s.status) === 'online';
  const type = useDraft((s) => s.type);
  const lines = useDraft((s) => s.lines);
  const orderId = useDraft((s) => s.addTo?.orderId);
  const [found, setFound] = useState({ bill: null, lines: null });
  const on = sees && online && lines.length > 0;

  useEffect(() => {
    if (!on) return setFound({ bill: null, lines: null });
    let gone = false;
    // A counter tapped several times in a row asks once.
    const timer = setTimeout(async () => {
      const bill = await send('order.estimate', { type, orderId, items: linesToSend(lines) }).then((r) => r.bill, () => null);
      if (!gone) setFound({ bill, lines });
    }, 150);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [on, type, orderId, lines]);

  return { bill: on ? found.bill : null, fresh: found.lines === lines };
}
