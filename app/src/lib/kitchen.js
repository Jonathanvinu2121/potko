// How the kitchen reads an order, and the few things a chef can do to it. Everything here is
// worked out from the items' statuses, which only the server changes.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { send } from './ws';

const NONE = [];

// The kitchen terminals the signed-in chef works at (set by a manager under Kitchens or Staff).
export const useMyTerminals = () => useAuth((s) => s.user?.terminals) ?? NONE;

// The part of an order that is cooked at these terminals. A chef's screens only ever show this
// part; the server refuses to act on anything else.
// A dish can show at several terminals (terminal_ids); older lines carry only terminal_id.
export const lineTerminals = (item) => (item.terminal_ids?.length ? item.terminal_ids : [item.terminal_id]);
export const atTerminals = (order, terminals) => ({ ...order, items: order.items.filter((i) => lineTerminals(i).some((t) => terminals.includes(t))) });

// Every order in progress, cut down to this chef's dishes (or to the kitchens given, for the office).
export function useKitchenOrders(at) {
  const orders = useLive((s) => s.orders);
  const mine = useMyTerminals();
  const terminals = at ?? mine;
  return useMemo(() => orders.map((o) => atTerminals(o, terminals)).filter((o) => o.items.length > 0), [orders, terminals]);
}

// The kitchen board's three sections, oldest first so the longest wait is on top; Done shows the
// latest finished first.
// A ticket the chef finishes stays on Preparing a little while, green, before it moves to Done
// (board KitchenPreparing: "order fully ready" turns green in place), so the chef sees it go and
// can still undo a slip of the finger. Tickets already finished when the board opens go to Done.
export const HELD_MS = 10000;
export function useKitchenSections() {
  const orders = useKitchenOrders();
  const last = useRef(new Map()); // order id → the section it was in last time
  const held = useRef(new Map()); // order id → when (on this phone) it was finished here
  const [tick, setTick] = useState(0);
  const sections = useMemo(() => {
    const now = Date.now();
    const placed = new Map();
    for (const o of orders) {
      const plain = sectionOf(o);
      if (plain === 'done' && last.current.get(o.id) === 'preparing' && !held.current.has(o.id)) held.current.set(o.id, now);
      if (plain !== 'done') held.current.delete(o.id);
      const since = held.current.get(o.id);
      placed.set(o.id, plain === 'done' && since != null && now - since < HELD_MS && !finished(o)?.pickedUp ? 'preparing' : plain);
    }
    last.current = placed;
    const byAge = [...orders].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const of = (key) => byAge.filter((o) => placed.get(o.id) === key);
    const doneAt = (o) => finished(o)?.at ?? '';
    return { new: of('new'), preparing: of('preparing'), done: of('done').sort((a, b) => doneAt(b).localeCompare(doneAt(a))) };
  }, [orders, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Look again when the next held ticket is due to move on.
  useEffect(() => {
    const due = [...held.current.values()].map((at) => at + HELD_MS - Date.now()).filter((ms) => ms > 0);
    if (!due.length) return undefined;
    const timer = setTimeout(() => setTick((n) => n + 1), Math.min(...due) + 50);
    return () => clearTimeout(timer);
  }, [sections]);
  return sections;
}

// One order, cut down the same way. Null when it has nothing for this chef.
export function useKitchenOrder(id) {
  const order = useLive((s) => s.orders.find((o) => o.id === id));
  const terminals = useMyTerminals();
  return useMemo(() => {
    if (!order) return null;
    const mine = atTerminals(order, terminals);
    return mine.items.length > 0 ? mine : null;
  }, [order, terminals]);
}

// "KOT #12" or "KOT #12, #15" when more dishes were sent later.
export function kotLabel(order) {
  const numbers = [...new Set(order.items.map((i) => i.kot_number).filter(Boolean))].sort((a, b) => a - b);
  return numbers.length ? `KOT ${numbers.map((n) => `#${n}`).join(', ')}` : null;
}

// What the waiter wrote to the kitchen on everything sent together, each note once.
export const kotNotes = (items) => [...new Set(items.map((i) => i.kot_note).filter(Boolean))];

// Dishes the kitchen is (or was) making: not denied, removed or cancelled.
export const liveItems = (order) => order.items.filter((i) => !['unavailable', 'removed', 'cancelled'].includes(i.status));
// Dishes not cooking yet, which the chef can still deny: new (to accept) or accepted (to start).
export const isWaiting = (item) => item.status === 'sent' || item.status === 'accepted';
export const waitingItems = (order) => order.items.filter(isWaiting);
export const newItems = (order) => order.items.filter((i) => i.status === 'sent');
export const acceptedItems = (order) => order.items.filter((i) => i.status === 'accepted');
export const cookingItems = (order) => order.items.filter((i) => i.status === 'preparing');

// The order type is the biggest thing on a kitchen card: Dine-in T5 / Delivery Rahul / Car PB10AB1234.
export function kitchenLabel(order) {
  if (order.type === 'dine_in') return `Dine-in ${order.table_label}`;
  if (order.type === 'delivery') return `Delivery ${order.customer_name}`;
  return `Car ${order.car_number || order.customer_name}`;
}

// Where an order sits for the chef:
//   'new'        something waits to be accepted or denied
//   'preparing'  cooking (dishes accepted later may still wait to be started)
//   'accepted'   accepted, nothing started yet
//   'done'       every dish is ready or delivered
//   null         nothing left for the kitchen (every dish denied or removed)
export function kitchenStage(order) {
  const live = liveItems(order);
  if (live.length === 0) return null;
  if (live.some((i) => i.status === 'sent')) return 'new';
  if (live.some((i) => i.status === 'preparing')) return 'preparing';
  if (live.some((i) => i.status === 'accepted')) return 'accepted';
  return 'done';
}

// What to change on a dish, as one line: Parcel first (it decides how the dish is packed), then the
// add-ons and the other changes. Empty when there is nothing.
export const changesOf = (item) => {
  const chips = item.customisations ?? [];
  return [...chips.filter((c) => c === 'Parcel'), ...(item.addons || []).map((a) => a.name), ...chips.filter((c) => c !== 'Parcel')].join(' · ');
};

// The section of the board an order stands in: new, preparing (accepted or cooking) or done.
export const sectionOf = (order) => ({ new: 'new', accepted: 'preparing', preparing: 'preparing', done: 'done' })[kitchenStage(order)] ?? null;

// Counted in servings (2× Butter Naan is 2), like every other count of items in the app.
export const servings = (items) => items.reduce((n, i) => n + (Number(i.qty) || 1), 0);

// "1 of 3 ready"
export function progress(order) {
  const live = liveItems(order);
  return { ready: servings(live.filter((i) => i.status === 'ready' || i.status === 'delivered')), total: servings(live) };
}

// When a ticket turns amber and red at these kitchens. A kitchen has its own times (Kitchens > Edit);
// without them the restaurant's kitchen delay alert is the red one, and amber starts at two thirds of
// it (10 and 15 minutes as delivered). A chef of several kitchens gets the strictest.
export function limitsOf(kitchens, delay = 15) {
  const lates = kitchens.map((k) => k?.late_minutes ?? Math.max(delay, k?.target_minutes ?? 0));
  const late = lates.length ? Math.min(...lates) : delay;
  const slows = kitchens.map((k) => k?.target_minutes).filter(Boolean);
  return { late, slow: Math.min(late, slows.length ? Math.min(...slows) : Math.round((late * 2) / 3)) };
}
export function useKitchenLimits(at) {
  const mine = useMyTerminals();
  const all = useLive((s) => s.terminals);
  const delay = useAuth((s) => s.restaurant?.settings?.kitchen_delay_minutes) ?? 15;
  const ids = at ?? mine;
  return useMemo(() => limitsOf(all.filter((k) => ids.includes(k.id)), delay), [all, ids, delay]);
}

// How long a ticket has waited, in the kitchen's colours: green while it is fresh, then amber, then
// red. The minutes are always written out too, so colour is never the only signal.
export const ticketTone = (minutes, { slow, late } = { slow: 10, late: 15 }) => (minutes >= late ? 'late' : minutes >= slow ? 'slow' : 'fresh');

// The tickets a kitchen is working on: [{ id, minutes, dishes }], one for every KOT with a dish still
// to make there.
export function openTickets(orders, kitchenId, now) {
  const kots = new Map();
  for (const o of orders)
    for (const i of o.items) {
      if (!['sent', 'accepted', 'preparing'].includes(i.status) || !lineTerminals(i).includes(kitchenId)) continue;
      const key = i.kot_id ?? `o${o.id}`;
      const kot = kots.get(key) ?? { id: key, since: i.created_at, dishes: 0 };
      kot.dishes += Number(i.qty) || 1;
      if (new Date(i.created_at) < new Date(kot.since)) kot.since = i.created_at;
      kots.set(key, kot);
    }
  return [...kots.values()].map((k) => ({ ...k, minutes: Math.max(0, Math.floor((now - new Date(k.since).getTime()) / 60000)) }));
}

// A kitchen's drawing: the one chosen for it, else the pot for the main kitchen, a glass for the bar, a
// cake for desserts, a chef's hat for any other.
export const kitchenGlyph = (k) =>
  k.icon || (k.is_default || /kitchen/i.test(k.name) ? 'kitchen' : /bar|drink|bev|juice|coffee|chai|tea\b|mocktail|cocktail/i.test(k.name) ? 'glass' : /dessert|sweet|bake|cake|pastry|ice ?cream/i.test(k.name) ? 'cake' : 'chef-hat');

// A finished ticket: when its last dish was made, how many minutes that took from the moment its
// dishes reached the kitchen, and whether the waiter has picked everything up. Null while cooking.
export function finished(order) {
  const live = liveItems(order);
  const made = live.map((i) => i.ready_at ?? i.delivered_at).filter(Boolean).map((at) => new Date(at).getTime());
  if (live.length === 0 || made.length < live.length) return null;
  const at = Math.max(...made);
  const came = Math.min(...live.map((i) => new Date(i.created_at).getTime()));
  return { at: new Date(at).toISOString(), minutes: Math.max(1, Math.round((at - came) / 60000)), pickedUp: live.every((i) => i.status === 'delivered') };
}

// ---- The kitchen TV ----

const firstAt = (items) => Math.min(...items.map((i) => new Date(i.created_at).getTime()));

// Tickets with a dish on the fire, oldest first: the TV numbers them in this order.
export const cookingTickets = (orders) =>
  orders.filter((o) => cookingItems(o).length > 0).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

// Dishes not started yet, per ticket, the longest wait first. `fresh`: some are new (not accepted).
export const waitingTickets = (orders) =>
  orders
    .filter((o) => waitingItems(o).length > 0)
    .map((order) => ({ order, items: waitingItems(order), since: firstAt(waitingItems(order)), fresh: newItems(order).length > 0 }))
    .sort((a, b) => a.since - b.since);

// A dish's changes as the TV marks them: an addition (+ Extra butter), something left out or cut
// down (− Less spicy), or how to make or pack it (Dry, Boneless, Parcel). Add-ons are additions.
const kindOf = (text) => (/^(extra|more|add|with|double)\b/i.test(text) ? 'plus' : /^(less|no|without)\b/i.test(text) ? 'minus' : 'how');
export function changeMarks(item) {
  const chips = item.customisations ?? [];
  return [
    ...chips.filter((c) => c === 'Parcel').map((text) => ({ text, kind: 'how' })),
    ...(item.addons ?? []).map((a) => ({ text: a.name, kind: 'plus' })),
    ...chips.filter((c) => c !== 'Parcel').map((text) => ({ text, kind: kindOf(text) })),
  ];
}

// "2× Butter Naan, 1× Chicken Curry (Half)"
export const dishList = (items) => items.map((i) => `${i.qty}× ${i.name_snapshot}${i.size ? ` (${i.size})` : ''}`).join(', ');

// The chef's actions, the same from the board and from an open ticket. Each one tells the server,
// says what happened in a toast, and leaves the screen to redraw from the server's own update.
//   busy  which action is running: "12:start", "12:all" or "item:45" (null when idle)
export function useKitchenActions() {
  const [busy, setBusy] = useState(null);

  // `type` is the server's action, or a function that sends several.
  const run = async (key, type, payload, done) => {
    setBusy(key);
    try {
      const result = typeof type === 'function' ? await type() : await send(type, payload);
      done?.(result);
      return result;
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
      return null;
    } finally {
      setBusy(null);
    }
  };

  return {
    busy,
    accept: (order) => run(`${order.id}:accept`, 'chef.accept', { orderId: order.id }, () => toast(`${kitchenLabel(order)} · accepted`, { icon: 'check' })),
    start: (order, prepMinutes) =>
      run(`${order.id}:start`, 'chef.start', { orderId: order.id, prepMinutes }, () => toast(`${kitchenLabel(order)} · preparing`, { icon: 'pot-steam-outline' })),
    itemReady: (order, item) =>
      run(`item:${item.id}`, 'chef.itemReady', { itemId: item.id }, (updated) =>
        toast(kitchenStage(atTerminals(updated, order.items.flatMap(lineTerminals))) === 'done' ? `${kitchenLabel(order)} · all ready, waiter told` : `${item.name_snapshot} ready · waiter told`, { tone: 'success' })
      ),
    // A dish ticked by mistake goes back to cooking (only until the waiter picks it up).
    itemUndo: (order, item) => run(`item:${item.id}`, 'chef.itemUndo', { itemId: item.id }, () => toast(`${item.name_snapshot} · back to cooking`, { icon: 'undo' })),
    // A whole ticket marked ready by mistake (Recall on the kitchen TV): every dish the waiter has not
    // picked up yet goes back, and one message says so.
    recall: (order) =>
      run(
        `${order.id}:recall`,
        async () => {
          for (const i of liveItems(order).filter((x) => x.status === 'ready')) await send('chef.itemUndo', { itemId: i.id });
        },
        null,
        () => toast(`${kitchenLabel(order)} · back to cooking`, { icon: 'undo' })
      ),
    allReady: (order) => run(`${order.id}:all`, 'chef.allReady', { orderId: order.id }, () => toast(`${kitchenLabel(order)} · all ready, waiter told`, { tone: 'success' })),
    // Resolves the server's answer, or throws: the deny sheet shows its own busy state.
    async deny(order, { itemIds, reason, note }) {
      const result = await send('chef.deny', { orderId: order.id, itemIds, reason, note });
      const accepted = result.accepted ?? 0;
      toast(`Waiter told · ${result.unavailable} unavailable${accepted ? `, ${accepted} accepted` : ''}`, { icon: 'bell-outline', duration: 4000 });
      return result;
    },
  };
}
