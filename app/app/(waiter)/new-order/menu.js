import { useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { Redirect, useIsFocused, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../../src/theme';
import { useMenu } from '../../../src/store/menu';
import { useDraft, totals } from '../../../src/store/draft';
import { useAuth } from '../../../src/store/auth';
import { useLive } from '../../../src/store/live';
import { toast } from '../../../src/store/toast';
import { money, orderLabel, plural, tableName } from '../../../src/lib/format';
import { usePrices } from '../../../src/lib/prices';
import { categoryIcon } from '../../../src/lib/categoryIcon';
import { Screen, useDockSpace } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, H, Label, Small } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Chip } from '../../../src/components/Chip';
import { ChipRow, SearchField } from '../../../src/components/Lists';
import { Choices, SwitchRow } from '../../../src/components/Forms';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Picture } from '../../../src/components/Picture';
import { Count, Head } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { DockBar } from '../../../src/components/DockBar';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { VegMark } from '../../../src/components/VegMark';
import { ItemSheet } from '../../../src/components/ItemSheet';

const ALL = { veg: 'all', ready: false }; // no filter
const TOP = 'top'; // the page of the most ordered dishes, opened like a category

// The menu opens on a grid of categories; a category opens the list of its dishes. Search by name
// or Item ID, the filter and the most-ordered shortcuts work from either page.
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
  const { fontScale } = useWindowDimensions();

  useEffect(() => {
    load();
  }, [load]);

  // Android's back button steps out of a category first, the same as the arrow in the header.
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
  // say so and go back to Tables. The dishes chosen so far are kept for when it is tapped again.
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
  const popular = ranked.slice(0, 5);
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

  // Categories stand two across on a phone, more on a tablet; dishes are a list, in two columns on a tablet.
  const wide = width >= breakpoints.tablet - 140;
  const columns = wide ? Math.max(3, Math.floor(width / 220)) : 2;

  const searching = query.trim().length > 0;
  const category = categories.find((c) => c.id === open);
  const filters = (filter.veg === 'all' ? 0 : 1) + (filter.ready ? 1 : 0);

  // "Table 5 · 2 guests": who the order is for, under the title.
  const who = draft.addTo?.replacesName ? `Replace ${draft.addTo.replacesName}` : draft.addTo ? `Add to ${orderLabel(draft)}` : orderLabel(draft);
  const guests = draft.addTo ? addedTo?.guests : draft.guests;
  const about = [who, draft.addTo?.replacesName ? orderLabel(draft) : null, draft.addTo && addedTo ? `Order #${addedTo.number}` : null, guests ? plural(guests, 'guest') : null].filter(Boolean).join(' · ');

  const place = open === TOP ? 'Most Ordered' : category?.name;
  const start = draft.addTo
    ? { label: orderLabel(draft), icon: 'receipt-text-outline', onPress: () => router.back() }
    : { label: 'New Order', icon: 'home', href: '/new-order' };
  const crumbs = [
    start,
    { label: place ? 'Menu' : 'Menu Categories', icon: 'view-grid-outline', onPress: () => setOpen(null) },
    place ? { label: place, icon: open === TOP ? 'fire' : category.image_id ? null : categoryIcon(place) } : null,
  ].filter(Boolean);

  // The names stand beside their tiles; where a long word would not fit there, below them.
  const card = width ? (width - 8 * (columns - 1)) / columns : 0;
  const longest = Math.max(0, ...categories.flatMap((c) => String(c.name).split(/\s+/)).map((word) => word.length));
  const tight = card < 172; // a narrow phone: everything in the card moves closer
  const beside = card - (tight ? 76 : 92) >= longest * t.text(15).fontSize * 0.56 * Math.min(fontScale, 1.6);

  // The menu's first page: one card per category, exactly as the manager or admin set them up.
  const grid = filters ? categories.filter((c) => shown.some((i) => i.category_id === c.id)) : categories;
  const categoryCard = ({ item: c }) => {
    const dishes = shown.filter((i) => i.category_id === c.id);
    const inOrder = draft.lines.reduce((n, l) => n + (items.some((i) => i.id === l.itemId && i.category_id === c.id) ? l.qty : 0), 0);
    const tile = (
      <View>
        <Picture imageId={c.image_id} icon={categoryIcon(c.name)} tone="primary" size={tight ? 38 : 40} radius={t.radius.small} />
        {inOrder > 0 ? <View style={{ position: 'absolute', right: -9, top: -9 }}><Count value={inOrder} small /></View> : null}
      </View>
    );
    const end = <Icon name="chevron-right" size={tight ? 18 : 20} color="textSecondary" />;
    const words = (
      <>
        <Txt size={15} weight={700}>
          {c.name}
        </Txt>
        <Small tabular>{plural(dishes.length, 'dish', 'dishes')}</Small>
      </>
    );
    return (
      <Pressable
        onPress={() => setOpen(c.id)}
        accessibilityRole="button"
        accessibilityLabel={`${c.name}, ${plural(dishes.length, 'dish', 'dishes')}${inOrder > 0 ? `, ${inOrder} in order` : ''}`}
        style={({ pressed }) => [
          { flex: 1, maxWidth: card || `${100 / columns}%`, minHeight: 78, paddingVertical: 12, paddingLeft: beside ? (tight ? 8 : 10) : 12, paddingRight: beside ? (tight ? 6 : 8) : 12, borderRadius: t.radius.card, backgroundColor: pressed ? t.c.fill : t.c.card, transform: [{ scale: pressed ? 0.98 : 1 }] },
          beside ? { flexDirection: 'row', alignItems: 'center', gap: tight ? 8 : 10 } : { gap: 10 },
          t.lift,
          t.outline,
        ]}
      >
        {beside ? (
          <>
            {tile}
            <View style={{ flex: 1, minWidth: 0 }}>{words}</View>
            <View style={{ marginLeft: -8, marginRight: -2 }}>{end}</View>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {tile}
              {end}
            </View>
            <View>{words}</View>
          </>
        )}
      </Pressable>
    );
  };

  // One dish: a row of a white block. The whole row opens the dish.
  const dishRow = ({ item, index }) => {
    const inOrder = qtyOf(item.id);
    const r = t.radius.card;
    const first = wide || index === 0;
    const last = wide || index === visible.length - 1;
    return (
      <View style={wide ? { flex: 1, maxWidth: '50%' } : null}>
        {first ? null : (
          <View style={{ backgroundColor: t.c.card }}>
            <View style={{ height: t.hair, marginLeft: 46, marginRight: 16, backgroundColor: t.c.line }} />
          </View>
        )}
        <Pressable
          onPress={() => setSheetItem(item)}
          disabled={!item.available}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.code}${prices.show ? `, ${money(item.price)}` : ''}${item.available ? '' : ', unavailable'}${inOrder > 0 ? `, ${inOrder} in order` : ''}`}
          accessibilityState={{ disabled: !item.available }}
          aria-disabled={!item.available}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            minHeight: t.d.row,
            paddingVertical: 12,
            paddingHorizontal: 16,
            backgroundColor: pressed ? t.c.fill : t.c.card,
            borderTopLeftRadius: first ? r : 0,
            borderTopRightRadius: first ? r : 0,
            borderBottomLeftRadius: last ? r : 0,
            borderBottomRightRadius: last ? r : 0,
            ...(wide ? t.outline : null),
          })}
        >
          <VegMark veg={item.veg} style={item.available ? null : { opacity: 0.45 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <H color={item.available ? 'text' : 'hint'}>{item.name}</H>
            {item.available ? <Small tabular>{item.code}</Small> : <Small color="error">Unavailable</Small>}
          </View>
          {prices.show && !(item.open_price && !(item.price > 0)) ? (
            <H tabular color={item.available ? 'text' : 'hint'}>
              {money(item.price)}
            </H>
          ) : null}
          {!item.available ? null : inOrder > 0 ? (
            <View style={{ width: 36, alignItems: 'center' }}>
              <Count value={inOrder} />
            </View>
          ) : (
            <View style={[{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.c.primaryTint, alignItems: 'center', justifyContent: 'center' }, t.outline]}>
              <Icon name="plus" size={20} color="accent" />
            </View>
          )}
        </Pressable>
      </View>
    );
  };

  const shortcuts = (
    <ChipRow>
      {popular.map((item, index) => (
        <Chip key={item.id} label={item.name} tone={index === 0 ? 'primary' : undefined} onPress={() => setSheetItem(item)} />
      ))}
    </ChipRow>
  );

  // What stands above the list and scrolls away with it.
  const top =
    open === null && !searching ? (
      <View style={{ gap: 10, paddingBottom: 8 }}>
        {popular.length > 0 ? (
          <>
            <Head title="Most Ordered" icon="fire" link={{ title: 'View All', label: 'View all of the most ordered dishes', onPress: () => setOpen(TOP) }} style={{ paddingTop: 8 }} />
            {shortcuts}
          </>
        ) : null}
        {grid.length > 0 ? <Head title="Menu Categories" icon="layers-triple-outline" style={{ paddingTop: 12 }} /> : null}
      </View>
    ) : searching ? (
      <Label tabular style={{ paddingHorizontal: 4, paddingTop: 10, paddingBottom: 8 }}>
        {visible.length} {visible.length === 1 ? 'match' : 'matches'}
        {filters ? ' with the filter' : ''}
      </Label>
    ) : (
      <View style={{ paddingTop: 4, paddingBottom: 10 }}>{open === TOP ? null : shortcuts}</View>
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
      header={<AppHeader title={(!searching && place) || 'New Order'} subtitle={about || undefined} back onBack={open !== null ? () => setOpen(null) : undefined} crumbs={crumbs} />}
      footer={
        count === 0 ? (
          <DockBar title="No items yet" quiet>
            <Button title="Review Order" disabled />
          </DockBar>
        ) : (
          <DockBar title={plural(count, 'item')} sub={prices.show ? money(subtotal) : undefined}>
            <Button title="Review Order" onPress={() => router.push('/new-order/preview')} />
          </DockBar>
        )
      }
    >
      <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ paddingBottom: 8 }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search dish name or Item ID" short="Search dish or Item ID" label="Search the menu" filter={{ on: filters, onPress: () => setFiltering(true) }} />
      </View>

      {status === 'loading' ? (
        <View style={{ gap: 12, paddingTop: 8 }}>
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} height={76} radius={t.radius.card} />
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
          columnWrapperStyle={{ gap: 8 }}
          gap={8}
          extraData={[draft.lines, shown, beside]}
          ListHeaderComponent={top}
          ListEmptyComponent={categories.length ? nothing : <EmptyState art="plate" title="The menu is empty" text="Ask your manager to add categories and dishes." />}
        />
      ) : (
        <List
          data={visible}
          keyExtractor={(item) => String(item.id)}
          renderItem={dishRow}
          key={`dishes-${wide}`}
          numColumns={wide ? 2 : 1}
          columnWrapperStyle={wide ? { gap: 10 } : undefined}
          gap={wide ? 10 : 0}
          extraData={draft.lines}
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
  // It reaches both edges of the screen, so the row of chips above it can run off the side.
  return <FlatList {...props} style={{ marginHorizontal: -16 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap, paddingHorizontal: 16, paddingBottom: dock + 12 }} />;
}
