import { useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Pressable, ScrollView, View } from 'react-native';
import { Redirect, useIsFocused, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../../src/theme';
import { useMenu } from '../../../src/store/menu';
import { useDraft, totals } from '../../../src/store/draft';
import { useAuth } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { toast } from '../../../src/store/toast';
import { money, orderLabel, plural, tableName } from '../../../src/lib/format';
import { usePrices } from '../../../src/lib/prices';
import { TYPE_LABEL } from '../../../src/lib/orders';
import { categoryGlyph } from '../../../src/lib/categoryIcon';
import { Screen, useDockSpace } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph, Mark } from '../../../src/components/Glyph';
import { SearchField } from '../../../src/components/Lists';
import { Choices, SwitchRow } from '../../../src/components/Forms';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Picture } from '../../../src/components/Picture';
import { Count, Head } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { VegMark } from '../../../src/components/VegMark';
import { ArrowDot, CodeChip, Wash } from '../../../src/components/Kit';
import { ItemSheet, lineFor, quickAddable } from '../../../src/components/ItemSheet';

const ALL = { veg: 'all', ready: false }; // no filter
const TOP = 'top'; // the page of the most ordered dishes, opened like a category

// The menu opens on a grid of categories; a category opens a grid of its dishes. Search by name or
// Item ID, the filter and the most-ordered dishes work from either page. A dish's card opens it
// (sizes, add-ons, a note); its + puts one in the order at once when there is nothing to choose,
// and once it is in the order the + becomes an orange counter.
export default function Menu() {
  const t = useTheme();
  const prices = usePrices();
  const router = useRouter();
  const draft = useDraft();
  const { categories, items, status, error, load } = useMenu();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null); // null = the grid of categories, TOP, or a category's id
  const [filter, setFilter] = useState(ALL);
  const [filtering, setFiltering] = useState(false); // the filter's sheet is open
  const [sheetItem, setSheetItem] = useState(null);
  const [width, setWidth] = useState(0);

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

  // Dine-in: if the table stops being mine (the lock ran out after 5 idle minutes),
  // say so and go back to the floor plan. The dishes chosen so far are kept for when it is tapped again.
  const userId = useAuth((s) => s.user?.id);
  const tableId = draft.table?.id;
  const liveTable = useLive((s) => s.tables.find((x) => x.id === tableId));
  const lostTable = !!liveTable && !draft.addTo && liveTable.locked_by !== userId;
  useEffect(() => {
    if (!lostTable) return;
    toast(`${tableName(liveTable.label)} was released. Tap it again to continue.`, { icon: 'lock-open-outline', tone: 'error', duration: 4000 });
    router.dismissTo('/new-order/tables');
  }, [lostTable]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Name or Item ID, upper or lower case: "itm-001" and "paneer" both find it.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const from = open === TOP ? ordered : shown.filter((i) => open === null || i.category_id === open);
    return from.filter((i) => !q || i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q));
  }, [shown, ordered, query, open]);

  if (!draft.type) return <Redirect href="/new-order" />;

  const { count, subtotal } = totals(draft.lines);
  const qtyOf = (itemId) => draft.lines.reduce((n, l) => n + (l.itemId === itemId ? l.qty : 0), 0);
  // One more of a dish: at once when there is nothing to choose, else its sheet opens.
  const addOne = (item) => {
    if (!quickAddable(item) || item.sizes?.length > 0) return setSheetItem(item);
    useDraft.getState().addLine(lineFor(item));
  };
  // One fewer: from the dish's last line in the order.
  const removeOne = (item) => {
    const state = useDraft.getState();
    const line = [...state.lines].reverse().find((l) => l.itemId === item.id);
    if (!line) return;
    if (line.qty > 1) state.updateLine(line.key, { qty: line.qty - 1 });
    else state.removeLine(line.key);
  };

  // Two across on a phone, more on a tablet.
  const wide = width >= breakpoints.tablet - 140;
  const columns = wide ? Math.max(3, Math.floor(width / 220)) : 2;
  const searching = query.trim().length > 0;
  const category = categories.find((c) => c.id === open);
  const filters = (filter.veg === 'all' ? 0 : 1) + (filter.ready ? 1 : 0);
  const place = open === TOP ? 'Most Ordered' : category?.name;
  const popular = (open === null || open === TOP ? ranked : ranked.filter((i) => i.category_id === open)).slice(0, 5);

  // The trail: how the order started, who it is for, and where in the menu this is. Inside a
  // category the order's own step leads back to the categories (Dine-in › T5 › Breads).
  const backToStart = () => (draft.type === 'dine_in' ? router.dismissTo('/new-order/tables') : router.back());
  const crumbs = [
    draft.addTo ? { label: 'Orders', href: '/given-orders' } : { label: TYPE_LABEL[draft.type] ?? 'New Order', href: '/new-order' },
    { label: draft.table?.label ?? orderLabel(draft), onPress: place ? () => setOpen(null) : draft.addTo ? () => router.back() : backToStart },
    { label: place ?? 'Menu' },
  ];
  const title = place ?? (draft.addTo?.replacesName ? `Replace ${draft.addTo.replacesName}` : draft.addTo ? 'Add Items' : 'New Order');
  const about = draft.addTo && !place ? [addedTo ? `Order #${addedTo.number}` : null, orderLabel(draft), addedTo?.guests ? plural(addedTo.guests, 'guest') : null].filter(Boolean).join(' · ') : null;

  // The menu's first page: one card per category, exactly as the manager or admin set them up.
  const grid = filters ? categories.filter((c) => shown.some((i) => i.category_id === c.id)) : categories;
  const categoryCard = ({ item: c }) => {
    const dishes = shown.filter((i) => i.category_id === c.id);
    const inOrder = draft.lines.reduce((n, l) => n + (items.some((i) => i.id === l.itemId && i.category_id === c.id) ? l.qty : 0), 0);
    return (
      <Pressable
        onPress={() => setOpen(c.id)}
        accessibilityRole="button"
        accessibilityLabel={`${c.name}, ${plural(dishes.length, 'dish', 'dishes')}${inOrder > 0 ? `, ${inOrder} in order` : ''}`}
        style={({ pressed }) => [
          { flex: 1, maxWidth: `${100 / columns}%`, minHeight: 100, justifyContent: 'space-between', gap: 2, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 20, overflow: 'hidden', backgroundColor: t.c.card },
          t.edge,
          t.outline,
          pressed ? { transform: [{ scale: 0.98 }] } : null,
        ]}
      >
        <Wash />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            {c.image_id ? (
              <Picture imageId={c.image_id} icon="silverware-fork-knife" tone="primary" size={36} radius={10} />
            ) : (
              <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }}>
                <Mark name={categoryGlyph(c.name)} size={20} color="onPrimary" />
              </View>
            )}
            {inOrder > 0 ? (
              <View style={{ position: 'absolute', right: -7, top: -7 }}>
                <Count value={inOrder} small />
              </View>
            ) : null}
          </View>
          <ArrowDot size={32} />
        </View>
        <View style={{ gap: 3 }}>
          <Txt size={14} weight={600} numberOfLines={2}>
            {c.name}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt size={13} weight={500} color="textMid" tabular>
              {plural(dishes.length, 'dish', 'dishes')}
            </Txt>
            <CodeChip code={c.code ?? c.prefix} tone="peach" />
          </View>
        </View>
      </Pressable>
    );
  };

  // The + of a dish, or once it is in the order an orange counter.
  const adder = (item, inOrder) =>
    inOrder > 0 ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 12, backgroundColor: t.c.primary }}>
        <Pressable onPress={() => removeOne(item)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Remove one ${item.name}`} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Glyph name="minus" size={16} color="onPrimary" stroke={2.4} />
        </Pressable>
        <Txt size={14} weight={600} color="onPrimary" tabular center allowFontScaling={false} style={{ minWidth: 16 }} accessibilityLabel={`${inOrder} in order`}>
          {inOrder}
        </Txt>
        <Pressable onPress={() => addOne(item)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Add one ${item.name}`} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Glyph name="plus" size={16} color="onPrimary" stroke={2.4} />
        </Pressable>
      </View>
    ) : (
      <Pressable
        onPress={() => addOne(item)}
        accessibilityRole="button"
        accessibilityLabel={`Add one ${item.name}`}
        style={({ pressed }) => [
          { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card },
          t.edge,
          t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.06)' } : null,
          t.outline,
        ]}
      >
        <Glyph name="plus" size={16} color="primary" />
      </Pressable>
    );

  // One dish: its card opens it, its + adds one.
  const dishCard = ({ item }) => {
    const inOrder = qtyOf(item.id);
    const price = prices.show && !(item.open_price && !(item.price > 0));
    return (
      <View style={[{ flex: 1, maxWidth: `${100 / columns}%`, minHeight: 106, paddingTop: 12, paddingBottom: 12, paddingLeft: 13, paddingRight: 12, borderRadius: 20, overflow: 'hidden' }, t.edge, inOrder > 0 ? { borderColor: t.c.primaryRing } : null, t.outline]}>
        <Pressable
          onPress={() => setSheetItem(item)}
          disabled={!item.available}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.code}${price ? `, ${money(item.price)}` : ''}${item.available ? '' : ', unavailable'}${inOrder > 0 ? `, ${inOrder} in order` : ''}`}
          accessibilityHint={item.available ? 'Opens the dish' : undefined}
          accessibilityState={{ disabled: !item.available }}
          aria-disabled={!item.available}
          style={({ pressed }) => ({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: pressed ? t.c.fill : inOrder > 0 ? t.c.primaryWash : t.c.card })}
        />
        <View style={{ pointerEvents: 'none', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, opacity: item.available ? 1 : 0.5 }}>
          <VegMark veg={item.veg} size={18} />
          <CodeChip code={item.code} />
        </View>
        <Txt size={14} weight={600} color={item.available ? 'text' : 'hint'} numberOfLines={2} style={{ marginTop: 2, pointerEvents: 'none' }}>
          {item.name}
        </Txt>
        <View style={{ flex: 1, minHeight: 4, pointerEvents: 'none' }} />
        <View style={{ pointerEvents: 'box-none', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 44 }}>
          {!item.available ? (
            <Txt size={13} weight={600} color="errorText" style={{ pointerEvents: 'none' }}>
              Unavailable
            </Txt>
          ) : price ? (
            <Txt size={16} weight={600} tabular style={{ pointerEvents: 'none' }}>
              {money(item.price)}
            </Txt>
          ) : (
            <View />
          )}
          {item.available ? adder(item, inOrder) : null}
        </View>
      </View>
    );
  };

  // The most ordered dishes, as white pills that run off the side: the pill opens the dish, its + adds one.
  const pills = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
      {popular.map((item) => (
        <View key={item.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingLeft: 14, paddingRight: 6, borderRadius: 999, overflow: 'hidden' }, t.edge, t.outline]}>
          <Pressable
            onPress={() => setSheetItem(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}${prices.show ? `, ${money(item.price)}` : ''}`}
            style={({ pressed }) => ({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: pressed ? t.c.fill : t.c.card })}
          />
          <View style={{ pointerEvents: 'none' }}>
            <Txt size={13} weight={600} numberOfLines={1}>
              {item.name}
            </Txt>
            {prices.show && !item.open_price ? (
              <Txt size={12} weight={500} color="textSecondary" tabular>
                {money(item.price)}
              </Txt>
            ) : null}
          </View>
          <Pressable
            onPress={() => addOne(item)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Add one ${item.name}`}
            style={({ pressed }) => ({ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.primarySoft : t.c.primaryTint })}
          >
            <Glyph name="plus" size={14} color="primary" />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );

  // What stands above the cards and scrolls away with them.
  const dishes = open === TOP ? ordered : open === null ? [] : shown.filter((i) => i.category_id === open);
  const top = (
    <View style={{ paddingBottom: open === null && !searching ? 4 : 2 }}>
      <Txt size={24} weight={600} accessibilityRole="header">
        {title}
      </Txt>
      {place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Txt size={13} weight={500} color="textSecondary" tabular>
            {plural(dishes.length, 'dish', 'dishes')}
          </Txt>
          {category ? <CodeChip code={category.code ?? category.prefix} tone="peach" /> : null}
        </View>
      ) : about ? (
        <Txt size={13} weight={500} color="textSecondary" style={{ marginTop: 2 }}>
          {about}
        </Txt>
      ) : null}
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={category ? `Search in ${category.name}` : 'Search dish name or Item ID'}
        short={category ? 'Search' : 'Search dish or Item ID'}
        label="Search menu"
        filter={{ on: filters, onPress: () => setFiltering(true) }}
        style={{ marginTop: 14 }}
      />
      {searching ? (
        <Txt size={13} weight={600} color="textSecondary" tabular style={{ marginTop: 14 }}>
          {visible.length} {visible.length === 1 ? 'match' : 'matches'}
          {filters ? ' with the filter' : ''}
        </Txt>
      ) : (
        <>
          {open !== TOP && popular.length > 0 ? (
            <View style={{ marginTop: 14, gap: 8 }}>
              <Head
                title={open === null ? 'Most Ordered' : 'Most ordered'}
                icon="flame"
                link={open === null ? { title: 'View All', label: 'View all of the most ordered dishes', onPress: () => setOpen(TOP) } : undefined}
              />
              {pills}
            </View>
          ) : null}
          {open === null && grid.length > 0 ? <Head title="Menu Categories" icon="grid" right={plural(grid.length, 'category', 'categories')} style={{ marginTop: 13 }} /> : null}
        </>
      )}
    </View>
  );

  const nothing = filters ? (
    <EmptyState art="find" title="Nothing matches the filter" text={searching ? 'Try another name, or clear the filter.' : 'No dish here fits the filter.'}>
      <Button title="Clear Filter" variant="secondary" small onPress={() => setFilter(ALL)} style={{ minWidth: 160 }} />
    </EmptyState>
  ) : (
    <EmptyState art={searching ? 'find' : 'plate'} title="Nothing matches" text={searching ? 'Try another name, code or category.' : 'This category has no dishes yet.'} />
  );

  return (
    <Screen
      scroll={false}
      header={<AppHeader crumbs={crumbs} />}
      footer={
        count > 0 ? (
          <Pressable
            onPress={() => router.push('/new-order/preview')}
            accessibilityRole="button"
            accessibilityLabel={`${plural(count, 'item')}${prices.show ? `, ${money(subtotal)}` : ''}. Review Order`}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 56, paddingHorizontal: 18, borderRadius: 16, backgroundColor: pressed ? t.c.primaryPressed : t.c.primary },
              t.name === 'light' ? { boxShadow: '0px 8px 20px rgba(24, 24, 27, 0.16)' } : null,
              t.outline,
            ]}
          >
            <Txt size={15} weight={600} color="onPrimary" tabular numberOfLines={1} style={{ flexShrink: 1 }}>
              {prices.show ? `${plural(count, 'item')} · ${money(subtotal)}` : plural(count, 'item')}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt size={16} weight={600} color="onPrimary">
                Review Order
              </Txt>
              <Glyph name="arrow-right" size={18} color="onPrimary" stroke={2.2} />
            </View>
          </Pressable>
        ) : null
      }
    >
      <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} />
      {status === 'loading' ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={29} width={180} radius={8} />
          <Skeleton height={54} radius={18} />
          {[0, 1, 2].map((n) => (
            <View key={n} style={{ flexDirection: 'row', gap: 10 }}>
              <Skeleton height={100} radius={20} style={{ flex: 1 }} />
              <Skeleton height={100} radius={20} style={{ flex: 1 }} />
            </View>
          ))}
        </View>
      ) : status === 'error' ? (
        <EmptyState art="plate" title="Couldn’t load the menu" text={error || 'Check the connection and try again.'}>
          <Button title="Try Again" variant="secondary" small icon="refresh" onPress={load} style={{ minWidth: 160 }} />
        </EmptyState>
      ) : open === null && !searching ? (
        <List
          data={grid}
          keyExtractor={(c) => `category-${c.id}`}
          renderItem={categoryCard}
          key={`categories-${columns}`}
          numColumns={columns}
          columnWrapperStyle={{ gap: 10 }}
          gap={10}
          extraData={[draft.lines, shown]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={top}
          ListEmptyComponent={categories.length ? nothing : <EmptyState art="plate" title="The menu is empty" text="Ask your manager to add categories and dishes." />}
        />
      ) : (
        <List
          data={visible}
          keyExtractor={(item) => String(item.id)}
          renderItem={dishCard}
          key={`dishes-${columns}`}
          numColumns={columns}
          columnWrapperStyle={{ gap: 12 }}
          gap={12}
          extraData={[draft.lines, prices.show]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={top}
          ListEmptyComponent={nothing}
        />
      )}

      <ItemSheet item={sheetItem} onClose={() => setSheetItem(null)} onDone={(message) => toast(message, { icon: 'check' })} />

      <BottomSheet
        visible={filtering}
        onClose={() => setFiltering(false)}
        title="Filter dishes"
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Clear" variant="secondary" disabled={!filters} onPress={() => setFilter(ALL)} style={{ flex: 1 }} />
            <Button title={`Show ${plural(shown.length, 'dish', 'dishes')}`} onPress={() => setFiltering(false)} style={{ flex: 2 }} />
          </View>
        }
      >
        <Choices
          label="Type"
          options={[{ value: 'all', label: 'All' }, { value: 'veg', label: 'Veg' }, { value: 'non', label: 'Non-veg' }]}
          value={filter.veg}
          onChange={(veg) => setFilter((f) => ({ ...f, veg }))}
        />
        <SwitchRow plain title="Available now" text="Leaves out dishes that are unavailable" value={filter.ready} onChange={(ready) => setFilter((f) => ({ ...f, ready }))} />
      </BottomSheet>
    </Screen>
  );
}

// A list that leaves room for the bar over its end.
function List({ gap, ...props }) {
  const dock = useDockSpace();
  // It reaches both edges of the screen, so the row of pills above it can run off the side.
  return <FlatList {...props} style={{ marginHorizontal: -16 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap, paddingHorizontal: 16, paddingBottom: dock + 12 }} />;
}
