// The bills in a waiter's hands, for the tablet's Bills page (screens/tab/Bills): those being asked for,
// the tables still eating, and what was paid since the business day began.
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useLive } from '../store/live';
import { api } from './api';
import { billState } from './billState';
import { orderLabel } from './format';
import { isOpen, onFloor, TYPE_LABEL } from './orders';

export const BILL_STAGES = [
  { key: 'all', label: 'All', line: 'quietLine' },
  { key: 'asked', label: 'Bill requested', line: 'orangeInk' },
  { key: 'open', label: 'Open', line: 'textSecondary' },
  { key: 'paid', label: 'Paid today', line: 'success' },
];

const at = (iso) => new Date(iso).getTime();
// Guests who asked for their bill come first, the longest wait on top; then tables whose food is served,
// then those still waiting for food; the bills paid today last, the latest on top.
const rankOf = (o) => ({ asked: 0, paid: 3 }[billState(o).key] ?? (o.status === 'delivered' ? 1 : 2));
const byNeed = (a, b) => rankOf(a) - rankOf(b) || (isOpen(a) ? at(a.bill_requested_at ?? a.created_at) - at(b.bill_requested_at ?? b.created_at) : at(b.paid_at) - at(a.paid_at));

// What a bill is found by: its table, its number, its guest or car.
const wordsOf = (o) => [orderLabel(o), o.table_label, `#${o.number}`, o.area_name, o.floor_name, TYPE_LABEL[o.type], o.customer_name, o.customer_phone, o.car_number].filter(Boolean).join(' ').toLowerCase();

// Gives { synced, bills, visible, stage, setStage, query, setQuery, searching, count(stage), failed, reload }
export function useWaiterBills() {
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const [stage, setStage] = useState('all');
  const [query, setQuery] = useState('');
  const [done, setDone] = useState([]); // paid today, also those whose table was closed since
  const [failed, setFailed] = useState(null);

  const reload = useCallback(
    () =>
      api('/orders/paid-today')
        .then((r) => {
          setDone(r.orders);
          setFailed(null);
        })
        .catch((err) => setFailed(err.message)),
    []
  );
  // Again whenever the page comes to the front, and when a bill is paid or its table closed meanwhile.
  const paidHere = orders.filter((o) => !isOpen(o) && o.paid_at).map((o) => `${o.id}${o.status}`).join();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload, paidHere]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  const live = new Map(orders.map((o) => [o.id, o]));
  const paid = new Map(done.map((o) => [o.id, o]));
  for (const o of orders) if (!isOpen(o) && o.paid_at) paid.set(o.id, o);
  const bills = [...orders.filter((o) => isOpen(o) && onFloor(o)), ...[...paid.values()].filter((o) => !isOpen(live.get(o.id) ?? o))].sort(byNeed);
  const q = query.trim().toLowerCase();
  const found = q ? bills.filter((o) => wordsOf(o).includes(q)) : bills;
  const of = (key) => (key === 'all' ? found : found.filter((o) => billState(o).key === key));
  return { synced, bills, visible: of(stage), stage, setStage, query, setQuery, searching: !!q, count: (key) => of(key).length, failed, reload };
}
