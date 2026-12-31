// The menu on a tablet, with the order being put together beside it (boards TabMenu, TabMenuItems and
// TabMenuDish): the most ordered dishes across the page, the categories or the dishes of one under
// them, and the order at the right. The rules are the phone's (see lib/useWaiterMenu).
import { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Redirect } from 'expo-router';
import { usePlaceNames } from '../../lib/places';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useMenu } from '../../store/menu';
import { useLive } from '../../store/live';
import { TOP, useWaiterMenu } from '../../lib/useWaiterMenu';
import { useSendOrder } from '../../lib/useSendOrder';
import { useTablet } from '../../lib/tablet';
import { usePrices } from '../../lib/prices';
import { money, orderLabel, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { SearchField } from '../../components/Lists';
import { Head } from '../../components/Rows';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { VegMark } from '../../components/VegMark';
import { CodeChip } from '../../components/Kit';
import { CategoryCard, MenuFilter } from '../../components/MenuParts';
import { ItemSheet } from '../../components/ItemSheet';
import { TabHead } from '../../components/Tab';
import { DraftPanel } from './DraftPanel';

export function TabMenu() {
  const t = useTheme();
  const prices = usePrices();
  const wide = useTablet() === 'wide';
  const menu = useWaiterMenu();
  const sender = useSendOrder();
  const menuItems = useMenu((s) => s.items);
  const { draft, addedTo, status, error, load, query, setQuery, searching, open, setOpen, category, place, setFilter, filters, grid, ranked, dishes, visible, added, flash, qtyOf, addOne, dish, openDish } = menu;
  const [filtering, setFiltering] = useState(false); // the filter's dialog is open
  const [editing, setEditing] = useState(null); // the line of the order open in the dish dialog
  const [room, setRoom] = useState(0); // how high the two columns are
  const table = useLive((s) => s.tables.find((x) => x.id === draft.table?.id));
  const where = usePlaceNames()(table?.area_id);
  if (!draft.type && !sender.sent) return <Redirect href="/new-order" />;

  const adding = !!draft.addTo;
  const guests = (adding ? addedTo?.guests : draft.guests) ?? null;
  const sub = [orderLabel(draft), where, addedTo ? `Order #${addedTo.number}` : null, guests && draft.type === 'dine_in' ? plural(guests, 'guest') : null].filter(Boolean).join(' · ');
  // The trail, as on the board: New order › T5 › Menu. The table's step chooses another table.
  const crumbs = adding
    ? [{ label: 'Orders', href: '/given-orders' }, { label: draft.table?.label ?? orderLabel(draft), href: `/given-orders/${draft.addTo.orderId}` }, { label: 'Menu' }]
    : [{ label: 'New order', href: '/new-order' }, { label: draft.table?.label ?? orderLabel(draft), href: draft.type === 'dine_in' ? '/new-order/tables' : '/new-order/details' }, { label: 'Menu' }];
  // With the keyboard up there is no room for the order; the list of dishes takes the whole width.
  const low = room > 0 && room < 300;
  const columns = wide ? 3 : low ? 3 : 2;
  const chosen = dishes.reduce((n, i) => n + qtyOf(i.id), 0);

  // A dish most people order: the card puts one in the order, held it opens the dish.
  const popular = (item) => {
    const n = qtyOf(item.id);
    return (
      <Press
        key={item.id}
        scale={0.97}
        onPress={() => addOne(item)}
        onLongPress={() => openDish(item)}
        accessibilityRole="button"
        accessibilityLabel={`Add one ${item.name}${prices.show && !item.open_price ? `, ${money(item.price)}` : ''}${n ? `, ${n} in order` : ''}`}
        accessibilityHint="Hold to choose a size or write a note"
        style={({ pressed }) => [
          { width: 136, height: 66, justifyContent: 'space-between', paddingTop: 9, paddingRight: 8, paddingBottom: 7, paddingLeft: 10, borderRadius: 14, borderWidth: n ? 1.5 : 1, borderColor: n ? t.c.primary : t.c.cardLine, backgroundColor: pressed ? t.c.fill : n ? t.c.primaryWash : t.c.card },
          t.name === 'light' ? { boxShadow: '0px 1px 4px rgba(24, 24, 27, 0.04)' } : null,
          t.outline,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <VegMark veg={item.veg} size={14} />
          <Txt size={13} weight={600} numberOfLines={1} style={{ flex: 1 }}>
            {item.name}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt size={13} weight={600} color="textMid" tabular>
            {prices.show && !item.open_price ? money(item.price) : ''}
          </Txt>
          <Plus n={n} round />
        </View>
      </Press>
    );
  };

  // One dish of the open category, or found by the search: the row opens it, its + adds one.
  const dishRow = ({ item, index }) => {
    const n = qtyOf(item.id);
    const price = prices.show && !(item.open_price && !(item.price > 0));
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 69, borderTopWidth: index ? 1 : 0, borderTopColor: t.c.line }}>
        <Press
          onPress={() => openDish(item)}
          disabled={!item.available}
          scale={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.code}${price ? `, ${money(item.price)}` : ''}${item.available ? '' : ', unavailable'}${n ? `, ${n} in order` : ''}`}
          accessibilityHint={item.available ? 'Opens the dish' : undefined}
          accessibilityState={{ disabled: !item.available }}
          aria-disabled={!item.available}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', gap: 10, paddingVertical: 13, opacity: pressed ? 0.6 : 1 })}
        >
          <VegMark veg={item.veg} style={{ marginTop: 1, opacity: item.available ? 1 : 0.5 }} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Txt size={14} weight={600} color={item.available ? 'text' : 'hint'} numberOfLines={2}>
              {item.name}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CodeChip code={item.code} />
              {price ? (
                <Txt size={13} weight={600} color={item.available ? 'text' : 'hint'} tabular>
                  {money(item.price)}
                </Txt>
              ) : null}
            </View>
          </View>
        </Press>
        {item.available ? (
          <Press onPress={() => addOne(item)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Add one ${item.name}`}>
            <Plus n={n} />
          </Press>
        ) : (
          <Txt size={13} weight={600} color="errorText">
            Unavailable
          </Txt>
        )}
      </View>
    );
  };

  const nothing = filters ? (
    <EmptyState art="find" title="Nothing matches the filter" text={searching ? 'Try another name, or clear the filter.' : 'No dish here fits the filter.'}>
      <Button title="Clear Filter" variant="secondary" small onPress={() => setFilter({ veg: 'all', ready: false })} style={{ minWidth: 160 }} />
    </EmptyState>
  ) : (
    <EmptyState art={searching ? 'find' : 'plate'} title="Nothing matches" text={searching ? 'Try another name, code or category.' : 'This category has no dishes yet.'} />
  );

  const list = (
    <FlatList
      key="dishes"
      data={visible}
      keyExtractor={(item) => String(item.id)}
      renderItem={dishRow}
      extraData={[draft.lines, prices.show]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={{ flexGrow: 0, borderRadius: 20 }}
      contentContainerStyle={[{ paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.c.card }, t.edge, t.outline]}
    />
  );

  const left =
    status === 'loading' ? (
      <View style={{ gap: 10 }}>
        {[0, 1, 2].map((n) => (
          <View key={n} style={{ flexDirection: 'row', gap: 10 }}>
            {[...Array(columns)].map((_, i) => (
              <Skeleton key={i} height={100} radius={20} style={{ flex: 1 }} />
            ))}
          </View>
        ))}
      </View>
    ) : status === 'error' ? (
      <EmptyState art="plate" title="Couldn’t load the menu" text={error || 'Check the connection and try again.'}>
        <Button title="Try Again" variant="secondary" small icon="refresh" onPress={load} style={{ minWidth: 160 }} />
      </EmptyState>
    ) : searching || place ? (
      <>
        <View style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          {place ? (
            <Press onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Back to categories" hitSlop={4} style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : t.c.card }, t.edge, t.outline]}>
              <Glyph name="chevron-left" size={18} color="text" stroke={2.2} />
            </Press>
          ) : null}
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Txt size={17} weight={600} numberOfLines={1} accessibilityRole="header" style={{ letterSpacing: -0.2 }}>
              {place ?? 'Matches'}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLiveRegion="polite">
              {(searching
                ? [`${visible.length} ${visible.length === 1 ? 'match' : 'matches'}`, filters ? 'with the filter' : null]
                : [plural(dishes.length, 'dish', 'dishes'), category?.code ?? category?.prefix, chosen ? `${chosen} added` : null]
              ).filter(Boolean).join(' · ')}
            </Txt>
          </View>
        </View>
        {visible.length ? list : nothing}
      </>
    ) : (
      <>
        <Head title="Menu Categories" icon="grid" right={plural(grid.length, 'category', 'categories')} style={{ marginBottom: 14 }} />
        <FlatList keyboardShouldPersistTaps="handled"
          key={`categories-${columns}`}
          data={grid}
          keyExtractor={(c) => String(c.id)}
          renderItem={({ item: c }) => <CategoryCard category={c} dishes={menu.dishesOf(c.id)} inOrder={menu.chosenOf(c.id)} onPress={() => setOpen(c.id)} style={{ maxWidth: `${100 / columns}%` }} />}
          numColumns={columns}
          columnWrapperStyle={{ gap: 10 }}
          extraData={[draft.lines, menu.shown]}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 10 }}
          ListEmptyComponent={!menu.empty ? nothing : <EmptyState art="plate" title="The menu is empty" text="Ask your manager to add categories and dishes." />}
        />
      </>
    );

  return (
    <Screen fixed header={<AppHeader crumbs={crumbs} still={!!sender.sent} />}>
      <TabHead title={draft.addTo?.replacesName ? `Replace ${draft.addTo.replacesName}` : adding ? 'Add items' : 'Menu'} sub={sub} />
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={category ? `Search in ${category.name}` : 'Search dish name or code'}
        label="Search menu"
        filter={{ on: filters, onPress: () => setFiltering(true) }}
        style={{ marginTop: 14 }}
      />
      {searching || low || !ranked[0]?.order_count || status !== 'ready' ? null : (
        <View style={{ marginTop: 14, gap: 10 }}>
          <Head title="Most Ordered" icon="flame" link={open === TOP ? undefined : { title: 'View All', label: 'View all of the most ordered dishes', onPress: () => setOpen(TOP) }} />
          <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 2 }}>
            {ranked.slice(0, 10).map(popular)}
          </ScrollView>
        </View>
      )}
      <View onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.height))} style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: wide ? 20 : 16, marginTop: 16 }}>
        <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
        {low ? null : <DraftPanel width={wide ? 400 : 358} wide={wide} sender={sender} added={added} onEdit={setEditing} />}
      </View>

      <ItemSheet item={dish} onClose={() => openDish(null)} onDone={(message, put) => put && flash(put, put.qty)} />
      <ItemSheet
        item={editing ? menuItems.find((m) => m.id === editing.itemId) ?? null : null}
        line={editing}
        onClose={() => setEditing(null)}
        onDone={(message, put) => put && flash(put, put.qty)}
      />
      <MenuFilter menu={menu} visible={filtering} onClose={() => setFiltering(false)} />
    </Screen>
  );
}

// The + of a dish; once it is in the order, how many beside it on orange. round: on a card of the row.
function Plus({ n, round }) {
  const t = useTheme();
  const h = round ? 26 : 40;
  const on = n > 0;
  return (
    <View
      style={[
        { minWidth: round ? 26 : 44, height: h, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: round ? 2 : 4, paddingHorizontal: on ? (round ? 7 : 10) : 0, borderRadius: round ? 13 : 12, backgroundColor: on ? t.c.primary : round ? t.c.primaryTint : t.c.card },
        !on && !round ? t.edge : null,
        on && t.name === 'light' ? { boxShadow: '0px 3px 8px rgba(244, 102, 27, 0.28)' } : null,
        t.outline,
      ]}
    >
      {on ? (
        <Txt size={round ? 12 : 14} weight={600} color="onPrimary" tabular allowFontScaling={false}>
          {n}
        </Txt>
      ) : null}
      <Glyph name="plus" size={on ? (round ? 10 : 13) : round ? 13 : 16} color={on ? 'onPrimary' : 'primary'} stroke={2.6} />
    </View>
  );
}
