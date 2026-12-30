// The dishes waiting at the pass, as the phone's Ready page and the tablet's show them: by order, the
// longest wait first; tick some of them, or a whole order, and serve them in one go.
import { useState } from 'react';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { send, useConnection } from './ws';
import { isOpen, readyItems } from './orders';
import { minutesSince, useNow } from './useNow';

// How long a dish may wait at the pass before its order counts as waiting long.
export const LATE = 10;
const RECENT = 30; // minutes: what was served lately

// The filters over the queue: by kind of order, and the orders whose dishes have waited long.
const FILTERS = [
  ['all', 'All', () => true],
  ['dine_in', 'Dine-in', (o) => o.type === 'dine_in'],
  ['takeaway', 'Takeaway', (o) => o.type === 'takeaway'],
  ['delivery', 'Delivery', (o) => o.type === 'delivery'],
  ['late', `Waiting ${LATE}m+`, (o, wait) => wait >= LATE],
];

// The drawing of each kind of order.
export const readyGlyph = (order) => (order.car_number ? 'car' : { dine_in: 'cutlery', delivery: 'scooter', takeaway: 'bag-heart' }[order.type]);

// Counted in servings, like every other count of items (2× Spring Roll is 2 items).
export const servings = (items) => items.reduce((n, i) => n + i.qty, 0);

export function useReadyQueue() {
  const orders = useLive((s) => s.orders);
  const online = useConnection((s) => s.status) === 'online';
  const now = useNow();
  const [ticked, setTicked] = useState([]); // ids of the ticked dishes
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(null); // what is being served: 'picked', or an order's id

  // Each order's ready dishes and how long the first of them has waited.
  const all = orders
    .filter(isOpen)
    .map((order) => {
      const items = readyItems(order);
      const since = items.map((i) => i.ready_at || i.updated_at).filter(Boolean).sort()[0] ?? order.updated_at;
      return { id: order.id, order, items, since, wait: minutesSince(since, now) };
    })
    .filter((g) => g.items.length > 0)
    .sort((a, b) => new Date(a.since) - new Date(b.since));
  const matches = (f) => all.filter((g) => f[2](g.order, g.wait));

  // A dish served from another screen may still be ticked here: only what is still ready counts.
  const isPicked = (id) => ticked.includes(id);
  const picked = all.map((g) => ({ ...g, items: g.items.filter((i) => isPicked(i.id)), of: g.items })).filter((g) => g.items.length > 0);
  const served = orders.flatMap((o) => o.items).filter((i) => i.status === 'delivered' && i.delivered_at && minutesSince(i.delivered_at, now) < RECENT);

  const toggle = (id) => setTicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const setGroup = (items, on) =>
    setTicked((list) => {
      const ids = items.map((i) => i.id);
      return on ? [...new Set([...list, ...ids])] : list.filter((x) => !ids.includes(x));
    });

  const serve = async (items, what) => {
    if (busy || items.length === 0) return;
    setBusy(what);
    try {
      const n = servings(items);
      const ids = items.map((i) => i.id);
      await send('waiter.deliver', { itemIds: ids });
      setTicked((list) => list.filter((x) => !ids.includes(x)));
      toast(`${n} ${n === 1 ? 'item' : 'items'} served`, { tone: 'success' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(null);
    }
  };

  return {
    now,
    online,
    busy,
    all, // [{ id, order, items, since, wait }], the longest wait first
    groups: matches(FILTERS.find((f) => f[0] === filter) ?? FILTERS[0]), // those the filter leaves
    filters: FILTERS.map((f) => ({ value: f[0], label: f[1], count: matches(f).length })),
    filter,
    setFilter,
    total: servings(all.flatMap((g) => g.items)),
    picked, // the same groups with only their ticked dishes (of: all that are ready)
    pickedCount: servings(picked.flatMap((g) => g.items)),
    servedLately: servings(served),
    isPicked,
    toggle,
    setGroup,
    clear: () => setTicked([]),
    servePicked: () => serve(picked.flatMap((g) => g.items), 'picked'),
    serveOrder: (group) => serve(group.items, group.id),
  };
}
