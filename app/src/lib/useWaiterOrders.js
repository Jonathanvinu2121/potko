// The orders in a waiter's hands, as the phone's Orders page and the tablet's list them (see
// given-orders/index and screens/tab/Orders): what needs the waiter first, a search, one stage at a time.
import { useState } from 'react';
import { useLive } from '../store/live';
import { orderLabel } from './format';
import { isOpen, itemsWith, onFloor, readyItems, unavailableItems, TYPE_LABEL } from './orders';

// Where an order is, each in one place: in the kitchen (accepted, preparing), ready to serve, its
// bill asked for, or paid and done. An order whose dishes are all served is under All only.
export const ORDER_STAGES = [
  { key: 'all', label: 'All', line: 'text' },
  { key: 'accepted', label: 'Accepted', line: 'textSecondary' },
  { key: 'preparing', label: 'Preparing', line: 'primary' },
  { key: 'ready', label: 'Ready', line: 'success' },
  { key: 'bill', label: 'Bill requested', line: 'orangeInk' },
  { key: 'done', label: 'Done', line: 'quiet' },
];
const stageOf = (o) => {
  if (!isOpen(o)) return 'done';
  if (readyItems(o).length) return 'ready';
  if (o.bill_requested_at || o.paid_total > 0) return 'bill';
  if (itemsWith(o, 'preparing').length) return 'preparing';
  if (itemsWith(o, 'sent', 'accepted').length) return 'accepted';
  return null;
};

// Orders that need the waiter come first (something unavailable, something ready), then those in
// the kitchen, then served ones, then paid tables to close; the oldest first within each.
const rankOf = (o) => (!isOpen(o) ? 4 : unavailableItems(o).length ? 0 : readyItems(o).length ? 1 : itemsWith(o, 'sent', 'accepted', 'preparing').length ? 2 : 3);

// What an order is found by: its table, number, area, kind, customer and dishes.
const wordsOf = (o) =>
  [orderLabel(o), o.table_label, `#${o.number}`, o.area_name, o.floor_name, TYPE_LABEL[o.type], o.customer_name, o.car_number, ...o.items.map((i) => i.name_snapshot)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

// Gives { synced, open, visible, stage, setStage, query, setQuery, searching, count(stage) }: open is
// every order still on the floor, visible what the search and the stage leave of them.
export function useWaiterOrders() {
  const orders = useLive((s) => s.orders);
  const synced = useLive((s) => s.synced);
  const [stage, setStage] = useState('all');
  const [query, setQuery] = useState('');
  const open = orders.filter(onFloor).sort((a, b) => rankOf(a) - rankOf(b) || new Date(a.created_at) - new Date(b.created_at));
  const q = query.trim().toLowerCase();
  const found = q ? open.filter((o) => wordsOf(o).includes(q)) : open;
  const at = (key) => (key === 'all' ? found : found.filter((o) => stageOf(o) === key));
  return { synced, open, visible: at(stage), stage, setStage, query, setQuery, searching: !!q, count: (key) => at(key).length };
}
