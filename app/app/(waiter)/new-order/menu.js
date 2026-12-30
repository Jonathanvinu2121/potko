import { useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useTheme, breakpoints } from '../../../src/theme';
import { totals } from '../../../src/store/draft';
import { money, orderLabel, plural } from '../../../src/lib/format';
import { usePrices } from '../../../src/lib/prices';
import { useTablet } from '../../../src/lib/tablet';
import { TYPE_LABEL } from '../../../src/lib/orders';
import { ALL, TOP, useWaiterMenu } from '../../../src/lib/useWaiterMenu';
import { TabMenu } from '../../../src/screens/tab/Menu';
import { Screen, useDockSpace } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { SearchField } from '../../../src/components/Lists';
import { Head } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { VegMark } from '../../../src/components/VegMark';
import { CodeChip } from '../../../src/components/Kit';
import { CategoryCard, MenuFilter } from '../../../src/components/MenuParts';
import { ItemSheet } from '../../../src/components/ItemSheet';
import { CartBar, AddedRing } from '../../../src/components/CartBar';

export default function Menu() {
  return useTablet() ? <TabMenu /> : <PhoneMenu />;
}

// The menu opens on a grid of categories; a category opens a grid of its dishes. Search by name or
// Item ID, the filter and the most-ordered dishes work from either page. A dish's card opens it
// (sizes, add-ons, a note); its + puts one in the order at once when there is nothing to choose,
// and once it is in the order the + becomes an orange counter.
function PhoneMenu() {
  const t = useTheme();
  const prices = usePrices();
  const router = useRouter();
  const menu = useWaiterMenu();
  const { draft, addedTo, status, error, load, query, setQuery, searching, open, setOpen, category, place, setFilter, filters, grid, ranked, dishes, visible, added, flash, qtyOf, addOne, removeOne, dish, openDish } = menu;
  const [filtering, setFiltering] = useState(false); // the filter's sheet is open
  const [width, setWidth] = useState(0);

  if (!draft.type) return <Redirect href="/new-order" />;

  const { count, subtotal } = totals(draft.lines);
  // Two across on a phone, more when it lies on its side.
  const wide = width >= breakpoints.tablet - 140;
  const columns = wide ? Math.max(3, Math.floor(width / 220)) : 2;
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
  const categoryCard = ({ item: c }) => <CategoryCard category={c} dishes={menu.dishesOf(c.id)} inOrder={menu.chosenOf(c.id)} onPress={() => setOpen(c.id)} style={{ maxWidth: `${100 / columns}%` }} />;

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
          onPress={() => openDish(item)}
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
        <AddedRing play={added?.itemId === item.id ? added.key : null} />
      </View>
    );
  };

  // The most ordered dishes, as white pills that run off the side: the pill opens the dish, its + adds one.
  const pills = (
    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
      {popular.map((item) => (
        <View key={item.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingLeft: 14, paddingRight: 6, borderRadius: 999, overflow: 'hidden' }, t.edge, t.outline]}>
          <Pressable
            onPress={() => openDish(item)}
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
        count > 0 ? <CartBar count={count} total={prices.show ? money(subtotal) : null} added={added} onPress={() => router.push('/new-order/preview')} /> : null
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
          key={`${open ?? 'all'}-${columns}`} // not by searching: the search field in its header must stay while typed in
          numColumns={columns}
          columnWrapperStyle={{ gap: 10 }}
          gap={10}
          extraData={[draft.lines, menu.shown]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={top}
          ListEmptyComponent={!menu.empty ? nothing : <EmptyState art="plate" title="The menu is empty" text="Ask your manager to add categories and dishes." />}
        />
      ) : (
        <List
          data={visible}
          keyExtractor={(item) => `d${item.id}`}
          renderItem={dishCard}
          key={`${open ?? 'all'}-${columns}`}
          numColumns={columns}
          columnWrapperStyle={{ gap: 12 }}
          gap={12}
          extraData={[draft.lines, prices.show]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={top}
          ListEmptyComponent={nothing}
        />
      )}

      <ItemSheet item={dish} onClose={() => openDish(null)} onDone={(message, put) => put && flash(put, put.qty)} />
      <MenuFilter menu={menu} visible={filtering} onClose={() => setFiltering(false)} />
    </Screen>
  );
}

// A list that leaves room for the bar over its end.
function List({ gap, ...props }) {
  const dock = useDockSpace();
  // It reaches both edges of the screen, so the row of pills above it can run off the side.
  return <FlatList {...props} style={{ marginHorizontal: -16 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap, paddingHorizontal: 16, paddingBottom: dock + 12 }} />;
}
