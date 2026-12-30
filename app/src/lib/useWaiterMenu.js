// The menu an order is chosen from, for the phone's page and for the tablet's: searching, the filter,
// the most ordered dishes, and one more or one fewer of a dish.
import { useEffect, useMemo, useState } from 'react';
import { BackHandler } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useMenu } from '../store/menu';
import { useDraft } from '../store/draft';
import { useLive } from '../store/live';
import { useHeldTable } from './useHeldTable';
import { lineFor, quickAddable } from '../components/ItemSheet';

export const ALL = { veg: 'all', ready: false }; // no filter
export const TOP = 'top'; // the page of the most ordered dishes, opened like a category

export function useWaiterMenu() {
  const draft = useDraft();
  const { categories, items, status, error, load } = useMenu();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null); // null = the grid of categories, TOP, or a category's id
  const [filter, setFilter] = useState(ALL);
  const [dish, openDish] = useState(null); // the dish whose sheet is open
  const [added, setAdded] = useState(null);

  useEffect(() => {
    load();
  }, [load]);

  // Android's back button steps out of a category first, the same as the trail in the header.
  // Only while the menu is the screen in front, so it never swallows Back on the review page.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused || open === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(null);
      return true;
    });
    return () => sub.remove();
  }, [focused, open]);

  useHeldTable();

  // The order these dishes are for, when it is already with the kitchen.
  const addedTo = useLive((s) => (draft.addTo ? s.orders.find((o) => o.id === draft.addTo.orderId) : undefined));

  // The dishes the filter lets through.
  const shown = useMemo(
    () => items.filter((i) => (filter.veg === 'all' || !!i.veg === (filter.veg === 'veg')) && (!filter.ready || i.available)),
    [items, filter]
  );
  const ranked = useMemo(() => shown.filter((i) => i.available).sort((a, b) => b.order_count - a.order_count), [shown]);
  // "View All": every dish that has been ordered, the most ordered first.
  const ordered = useMemo(() => {
    const once = ranked.filter((i) => i.order_count > 0);
    return (once.length >= 5 ? once : ranked.slice(0, 5)).slice(0, 30);
  }, [ranked]);
  // What is on the open page: one category, the most ordered, or nothing on the grid of categories.
  const dishes = open === TOP ? ordered : open === null ? [] : shown.filter((i) => i.category_id === open);

  // Name or Item ID, upper or lower case: "itm-001" and "paneer" both find it.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const from = open === TOP ? ordered : shown.filter((i) => open === null || i.category_id === open);
    return from.filter((i) => !q || i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q));
  }, [shown, ordered, query, open]);

  // The dish just added: the page says so where the order is shown, and its card rings once.
  const flash = (item, qty) => setAdded({ key: Date.now(), itemId: item.id, name: item.name, qty });
  const qtyOf = (itemId) => draft.lines.reduce((n, l) => n + (l.itemId === itemId ? l.qty : 0), 0);
  // One more of a dish: at once when there is nothing to choose, else its sheet opens.
  const addOne = (item) => {
    if (!quickAddable(item) || item.sizes?.length > 0) return openDish(item);
    useDraft.getState().addLine(lineFor(item));
    flash(item, 1);
  };
  // One fewer: from the dish's last line in the order.
  const removeOne = (item) => {
    const state = useDraft.getState();
    const line = [...state.lines].reverse().find((l) => l.itemId === item.id);
    if (!line) return;
    if (line.qty > 1) state.updateLine(line.key, { qty: line.qty - 1 });
    else state.removeLine(line.key);
  };

  const category = categories.find((c) => c.id === open);
  const filters = (filter.veg === 'all' ? 0 : 1) + (filter.ready ? 1 : 0);
  return {
    draft,
    addedTo,
    status,
    error,
    load,
    query,
    setQuery,
    searching: query.trim().length > 0,
    open,
    setOpen,
    category,
    place: open === TOP ? 'Most Ordered' : category?.name, // the name of the open page
    filter,
    setFilter,
    filters, // how many are on
    // One card per category, exactly as the manager or admin set them up.
    grid: filters ? categories.filter((c) => shown.some((i) => i.category_id === c.id)) : categories,
    empty: categories.length === 0,
    // Of one category: its dishes, and how many of them are in the order.
    dishesOf: (id) => shown.filter((i) => i.category_id === id).length,
    chosenOf: (id) => draft.lines.reduce((n, l) => n + (items.some((i) => i.id === l.itemId && i.category_id === id) ? l.qty : 0), 0),
    shown,
    ranked,
    dishes,
    visible,
    added,
    flash,
    qtyOf,
    addOne,
    removeOne,
    dish,
    openDish,
  };
}
