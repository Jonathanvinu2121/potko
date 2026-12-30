// One bill from review to money, for every page that shows it: the phone's and the counter's
// (screens/BillScreen.js) and the waiter's tablet (screens/tab/Payment.js). What is due, the ways to pay,
// cash and change, paying in parts, and recording each payment. The pages only draw it.
import { useEffect, useState } from 'react';
import { useAuth, useCan } from '../store/auth';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { send } from './ws';
import { money, orderLabel } from './format';
import { isOpen, allSettled, amountDue, goodPayments, handedOver, methodLabel, pendingDiscount, METHODS } from './orders';
import { plans } from './splitPlans';

export const num = (text) => Number(String(text).replace(/[^0-9.]/g, '')) || 0;
export const round2 = (n) => Math.round(n * 100) / 100;

// The drawing on each way to pay. Paytm and PhonePe are UPI apps, so they share its drawing.
export const GLYPH = { cash: 'cash', upi: 'upi', card: 'card', split: 'split', later: 'later', other: 'dots' };
// Paytm and PhonePe are UPI apps: they stand under the one UPI choice, and the app is picked below it.
export const UPI_APPS = ['upi', 'paytm', 'phonepe'];
export const kindOf = (m) => (UPI_APPS.includes(m) ? 'upi' : m);
export const wayName = (m) => (m === 'later' ? 'Pay later' : METHODS[m]?.label ?? m);

// Round amounts a guest is likely to hand over: the exact bill, then the next 50, 100, 500, 1,000
// and 2,000 (₹861: ₹861, ₹900, ₹1,000, ₹2,000).
export function quickCash(due) {
  const up = (step) => Math.ceil(due / step) * step;
  return [...new Set([due, up(50), up(100), up(500), up(1000), up(2000)])].filter((v) => v >= due).slice(0, 4);
}

// An equal split of what is still due among the parts not yet paid, in whole rupees; the last part
// takes what is left over (₹862 in three: ₹287, ₹287, ₹288).
export function shares(due, n) {
  const base = n > 1 ? Math.floor(due / n) : due;
  if (n <= 1 || base <= 0) return [due];
  return [...Array(n - 1).fill(base), round2(due - base * (n - 1))];
}

// The parts of an equal split: the payments made so far fill the first ones, the rest share what is due.
export function partsOf(n, takings, due) {
  const done = takings.map((p) => ({ amount: p.amount, payment: p }));
  return due > 0 ? [...done, ...shares(due, Math.max(1, n - done.length)).map((amount) => ({ amount }))] : done;
}

//   start    the step it opens at: 'review' (the bill first), or 'pay' (a bill already being paid in
//            parts then opens at 'split')
//   onLater  after "Pay later": the bill is with the counter, and this page is done with it
//   shown    the page itself shows every part that is paid: after one, only the change is said
export function useBill(orderId, { start = 'review', onLater, shown } = {}) {
  const restaurant = useAuth((s) => s.restaurant);
  const me = useAuth((s) => s.user);
  const collects = useCan('payments.collect');
  const closes = useCan('tables.close');
  const reopens = useCan('orders.manage'); // a manager's power: put back a table its waiter closed
  const order = useLive((s) => s.orders.find((o) => o.id === orderId));
  const table = useLive((s) => s.tables.find((x) => x.id === order?.table_id));
  const inParts = !!order && plans.has(order.id) && goodPayments(order).some((p) => p.kind !== 'refund');
  const [step, setStep] = useState(start === 'pay' && inParts ? 'split' : start); // review -> pay -> split -> done
  const [method, setMethod] = useState(null); // the way to pay chosen on the payment page
  const [ways, setWays] = useState(null); // equal parts on the split card; 0 is custom amounts
  const [partMethod, setPartMethod] = useState(null); // how the next part is paid
  const [part, setPart] = useState(''); // the next typed amount
  const [pill, setPill] = useState(null); // a round amount of cash handed over
  const [typed, setTyped] = useState(''); // or one typed in
  const [reference, setReference] = useState('');
  const [through, setThrough] = useState(null); // what an "Other" payment went through: Zomato Pay
  const [app, setApp] = useState(null); // which UPI app, when the restaurant takes more than one
  const [checking, setChecking] = useState(null); // { method, amount, part }: did it go through?
  const [busy, setBusy] = useState(null);
  const [last, setLast] = useState(null); // the payment that settled the bill
  const due = order ? amountDue(order) : 0;

  // The next typed amount starts at everything still due, and again after each payment.
  useEffect(() => {
    if (step === 'split') setPart(due > 0 ? String(due) : '');
  }, [step, due]);

  const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
  const act = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };
  const base = { restaurant, me, collects, closes, reopens, order, table, step, setStep, busy, act, fail, due };
  if (!order) return base;

  const name = orderLabel(order);
  const dineIn = order.type === 'dine_in';
  // Its waiter closed the table: the bill is here, the table is free, and nothing more can be added
  // unless a manager reopens it, which works only while nobody new is at the table.
  const closed = handedOver(order);
  const taken = closed && dineIn && !!table && (table.status !== 'free' || !!table.locked_by);
  const paid = goodPayments(order);
  const takings = paid.filter((p) => p.kind !== 'refund');
  const waitingDiscount = pendingDiscount(order);
  const blocked = !allSettled(order)
    ? 'Serve or remove every dish before taking payment.'
    : order.pending_approvals.length > 0
      ? 'A request on this order is waiting for a manager.'
      : null;

  // The ways to pay, in the design's order: Cash, UPI, Card (and any UPI app taken), Split, Pay
  // later, Other. Pay later closes the order and leaves the bill with the counter.
  const methods = (restaurant?.settings?.payment_methods ?? ['cash', 'upi', 'card']).filter((m) => m !== 'split');
  const canLater = !closed && closes && (order.waiter_id === me?.id || reopens);
  const apps = methods.filter((m) => UPI_APPS.includes(m));
  const kinds = [...new Set(methods.map(kindOf))];
  const appOf = (kind) => (kind === 'upi' ? (app && apps.includes(app) ? app : apps[0]) : kind);
  const tiles = [...kinds.filter((m) => m !== 'other'), 'split', ...(canLater ? ['later'] : []), ...(kinds.includes('other') ? ['other'] : [])];
  const chosen = method && tiles.includes(method) ? method : tiles[0];
  const cash = chosen === 'cash' ? (pill ?? (typed !== '' ? num(typed) : null)) : null;
  const change = cash !== null ? round2(cash - due) : null;
  const shortCash = cash !== null && cash < due;
  const payProblem = shortCash ? `${money(cash)} is less than ${money(due)}.` : null;

  // Records one payment.
  //   part      it is one part of a bill paid in parts
  //   received  the cash handed over for a part (for the whole bill it is what was typed above)
  const record = (m, amount, { part: isPart, failed, received = isPart ? undefined : cash ?? undefined } = {}) =>
    act(failed ? 'failed' : 'pay', async () => {
      const after = await send('payment.add', {
        orderId: order.id,
        method: m,
        amount: amount < due ? amount : undefined,
        received: m === 'cash' ? received : undefined,
        reference: m !== 'cash' ? [m === 'other' ? through : null, reference.trim()].filter(Boolean).join(' · ') || undefined : undefined,
        status: failed ? 'failed' : 'successful',
      });
      setChecking(null);
      if (failed) return toast('Recorded as failed. The bill is still open.', { icon: 'close-circle-outline', tone: 'error', duration: 4000 });
      setPill(null);
      setTyped('');
      setReference('');
      const back = m === 'cash' && received > amount ? round2(received - amount) : 0;
      if (isOpen(after)) {
        if (shown && back) toast(`Give back ${money(back)}`, { icon: 'cash', tone: 'success', duration: 8000 });
        if (shown) return;
        toast(`${money(amount)} by ${methodLabel(m)} recorded${back ? ` · give back ${money(back)}` : ''} · ${money(amountDue(after))} left`, { tone: 'success', duration: back ? 6000 : 4000 });
        return;
      }
      plans.delete(order.id);
      setLast({ amount, method: m, change: back, split: after.payment_method === 'split' });
      setStep('done');
    });

  // Cash is taken as it is. Any other way is asked first whether it went through; a failed try is
  // recorded too, and the bill stays open.
  const collect = (m, amount, isPart, received) => (m === 'cash' ? record(m, amount, { part: isPart, received: isPart ? received : undefined }) : setChecking({ method: m, amount, part: isPart }));

  // The guest pays another time: the table is free and the bill waits at the counter.
  const payLater = (who) =>
    act('later', async () => {
      await send('order.handover', { orderId: order.id, ...who });
      toast(`${name} closed · ${money(due)} to pay later`, { tone: 'success', duration: 4000 });
      onLater?.();
    });

  const guests = Number(order.guests) || 0;
  const n = ways ?? (guests >= 2 && guests <= 4 ? guests : 2);
  const startSplit = () => {
    plans.set(order.id, { n });
    setPartMethod(null);
    setStep('split');
  };
  const toPay = () => setStep(takings.length > 0 && plans.has(order.id) ? 'split' : 'pay');

  // Paying in parts: the parts of an equal split, which one is next, and how much it is.
  const plan = plans.get(order.id) ?? { n: 0 };
  const equal = plan.n > 0;
  const parts = equal ? partsOf(plan.n, takings, due) : null;
  const current = parts ? parts.findIndex((p) => !p.payment) : -1;
  const pm = partMethod && kinds.includes(partMethod) ? partMethod : kinds[0];
  const amount = equal ? (parts[current]?.amount ?? due) : num(part);
  const splitProblem = equal ? null : !(amount > 0) ? 'Type the amount of this payment.' : amount > due ? `Only ${money(due)} is left to pay.` : null;

  return {
    ...base,
    name, dineIn, closed, taken, paid, takings, waitingDiscount, blocked,
    methods, canLater, apps, kinds, appOf, app, setApp, tiles, chosen, setMethod,
    pill, setPill, typed, setTyped, cash, change, shortCash, payProblem, reference, setReference, through, setThrough,
    checking, setChecking, record, collect, payLater, last,
    guests, n, setWays, startSplit, toPay,
    plan, equal, parts, current, pm, setPartMethod, part, setPart, amount, splitProblem,
  };
}
