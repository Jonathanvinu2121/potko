// The menu on a desktop (boards A8, A8b): the categories in one table, and the dishes of a category in
// another. Rows are dragged into the order waiters see; a switch shows or hides; the pencil edits.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useLive } from '../../store/live';
import { priceRange, useMenuAdmin } from '../../store/menu';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useLeave } from '../../lib/desk';
import { kitchensOf, kitchenWords } from '../../lib/dishForm';
import { categoryGlyph } from '../../lib/categoryIcon';
import { money, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Picture } from '../../components/Picture';
import { SearchField } from '../../components/Lists';
import { Toggle } from '../../components/Bits';
import { DragList } from '../../components/DragList';
import { ListState } from '../../components/Feedback';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useSwitchConfirm } from '../../components/SwitchConfirm';
import { DeskButton, DropMenu, Groove, NoMatch, PeachTile } from '../../components/Desk';
import { Chips, Labelled, Lead } from '../../components/DeskForm';
import { RoundArrow } from './Areas';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// "34 dishes | 3 out of stock", at the end of a page's title.
function Totals({ dishes, out }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View accessible accessibilityLabel={plural(dishes, 'dish', 'dishes')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Glyph name="cutlery" size={16} color="textSecondary" />
        <Txt size={14} weight={500} color="textSecondary" tabular><Txt size={14} weight={600}>{dishes}</Txt>  {dishes === 1 ? 'dish' : 'dishes'}</Txt>
      </View>
      {out ? (
        <>
          <View style={{ width: 1, height: 22, backgroundColor: t.c.cardLine }} />
          <View accessible accessibilityLabel={`${out} out of stock`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c.error }} />
            <Txt size={14} weight={500} color="textSecondary" tabular><Txt size={14} weight={600}>{out}</Txt>  out of stock</Txt>
          </View>
        </>
      ) : null}
    </View>
  );
}

// The white table: its heads, its rows (dragged by their handles) and a line that adds one more.
function Table({ heads, data, renderRow, onReorder, disabled, add, onAdd }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: t.radius.card, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }, t.lift, t.outline]}>
      <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 8, paddingRight: 20, borderTopLeftRadius: t.radius.card, borderTopRightRadius: t.radius.card, borderBottomWidth: 1, borderBottomColor: t.c.line, backgroundColor: t.c.background }}>
        {heads.map((h, i) => (
          <View key={i} style={h.at}>
            {h.title ? <Txt size={12} weight={600} color="textSecondary" allowFontScaling={false} style={{ textTransform: 'uppercase' }}>{h.title}</Txt> : null}
          </View>
        ))}
      </View>
      <DragList
        cards={0.01}
        data={data}
        keyOf={(r) => r.id}
        disabled={disabled || data.length < 2}
        onReorder={onReorder}
        renderRow={(row, handle) => (
          <View dataSet={{ row: '' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 8, paddingRight: 20, borderBottomWidth: 1, borderBottomColor: t.c.line, backgroundColor: t.c.card }}>
            <View style={{ width: 34 }}>{handle}</View>
            {renderRow(row)}
          </View>
        )}
      />
      {add ? (
        <Press onPress={onAdd} scale={0.995} accessibilityRole="button" accessibilityLabel={add} style={({ hovered }) => ({ height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderBottomLeftRadius: t.radius.card, borderBottomRightRadius: t.radius.card, backgroundColor: hovered ? t.c.primaryWash : 'transparent' })}>
          <Glyph name="plus" size={16} color="link" />
          <Txt size={14} weight={600} color="link">{add}</Txt>
        </Press>
      ) : null}
    </View>
  );
}

const Fact = ({ glyph, children, quiet }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
    <Glyph name={glyph} size={16} color="textSecondary" />
    <Txt size={14} weight={500} color={quiet ? 'textSecondary' : 'text'} numberOfLines={1} tabular style={{ flexShrink: 1 }}>{children}</Txt>
  </View>
);

// Narrowing a table: by kitchen, and by veg or not (or shown and hidden).
const NONE = { kitchen: null, kind: null };
function Filter({ visible, onClose, value, onApply, kitchens, kinds, kindLabel, countOf, noun }) {
  const [draft, setDraft] = useState(value);
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) setDraft(value);
  }
  const n = countOf(draft);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filter" footer={
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Clear" variant="secondary" disabled={!draft.kitchen && !draft.kind} onPress={() => setDraft(NONE)} style={{ paddingHorizontal: 24 }} />
        <Button title={`Show ${plural(n, noun[0], noun[1])}`} onPress={() => { onApply(draft); onClose(); }} style={{ flex: 1 }} />
      </View>
    }>
      <Labelled label="Kitchen"><Chips label="Kitchen" value={draft.kitchen} onChange={(kitchen) => setDraft((d) => ({ ...d, kitchen }))} options={[{ value: null, label: 'All' }, ...kitchens.map((k) => ({ value: k.id, label: k.name }))]} /></Labelled>
      <Labelled label={kindLabel}><Chips label={kindLabel} value={draft.kind} onChange={(kind) => setDraft((d) => ({ ...d, kind }))} options={[{ value: null, label: 'All' }, ...kinds]} /></Labelled>
    </BottomSheet>
  );
}
const narrowed = (f) => (f.kitchen ? 1 : 0) + (f.kind ? 1 : 0);

// Everything a table of dishes can do with one: its switch, duplicate, delete and what they ask first.
function useDishActions(load) {
  const router = useRouter();
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null);
  const switcher = useSwitchConfirm();
  const setAvailable = async (item, available) => {
    setBusy(item.id);
    try {
      await api(`/menu/items/${item.id}/availability`, { method: 'PATCH', body: { available } });
      toast(available ? `${item.name} can be ordered again` : `${item.name} is out of stock on every menu`, { icon: available ? 'check-circle-outline' : 'close-circle-outline' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };
  const duplicate = async (item) => {
    try {
      const { item: copy } = await api(`/menu/items/${item.id}/duplicate`, { method: 'POST', body: {} });
      toast(`${copy.name} added, out of stock until you check it`, { tone: 'success', icon: 'content-copy' });
      await load();
      router.push(`/more/menu/item?id=${copy.id}`);
    } catch (err) {
      fail(err);
    }
  };
  const remove = async () => {
    setBusy(removing.id);
    try {
      await api(`/menu/items/${removing.id}`, { method: 'DELETE' });
      toast(`${removing.name} deleted`, { tone: 'success' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
      setRemoving(null);
    }
  };
  return {
    busy,
    edit: (item) => router.push(`/more/menu/item?id=${item.id}`),
    toggle: (item) => switcher.ask({ name: item.name, on: !item.available, title: item.available ? `Mark ${item.name} out of stock?` : `Put ${item.name} back on the menu?`, verb: item.available ? 'Mark out of stock' : 'Put back', text: item.available ? 'Waiters cannot order it until it is put back.' : 'Waiters can order it again.', apply: () => setAvailable(item, !item.available) }),
    menu: (item) => [
      { label: 'Edit dish', glyph: 'pencil', onPress: () => router.push(`/more/menu/item?id=${item.id}`) },
      { label: 'Duplicate', glyph: 'copy', onPress: () => duplicate(item) },
      { label: 'Delete dish', glyph: 'trash', tone: 'danger', onPress: () => setRemoving(item) },
    ],
    sheets: (
      <>
        <ConfirmSheet visible={!!removing} title={`Delete ${removing?.name ?? ''}?`} text="It leaves the menu for good. Past orders and bills keep it as it was sold. To stop selling it for a while, mark it out of stock instead." confirmLabel="Delete" destructive busy={!!busy} onConfirm={remove} onClose={() => setRemoving(null)} />
        {switcher.sheet}
      </>
    ),
  };
}

const DISH = { name: { flex: 1.9 }, kitchen: { flex: 1 }, price: { flex: 0.7 }, state: { flex: 1.2 }, end: { width: 92 } };
function Dishes({ data, terminals, actions, category, ...table }) {
  return (
    <Table
      heads={[{ at: { width: 34 } }, { title: 'Dish', at: DISH.name }, { title: 'Kitchen', at: DISH.kitchen }, { title: 'Price', at: DISH.price }, { title: 'Available', at: DISH.state }, { at: DISH.end }]}
      data={data}
      {...table}
      renderRow={(item) => {
        const [low] = priceRange(item);
        const off = !item.available;
        const at = kitchensOf(item, terminals);
        const under = [category?.(item), item.sizes.length ? item.sizes.map((s) => `${s.label} ${money(s.price)}`).join(' · ') : item.description || item.code].filter(Boolean).join(' · ');
        return (
          <>
            <Press onPress={() => actions.edit(item)} scale={0.995} accessibilityRole="button" accessibilityLabel={`Edit ${item.name}, ${item.open_price ? 'open price' : money(low)}, ${off ? 'out of stock' : 'available'}`} style={{ flex: DISH.name.flex + DISH.kitchen.flex + DISH.price.flex, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: off ? 0.6 : 1 }}>
              <View style={[DISH.name, { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
                {item.image_id ? (
                  <View>
                    <Picture imageId={item.image_id} size={48} radius={14} />
                    <VegMark veg={item.veg} size={16} style={{ position: 'absolute', right: -4, bottom: -4 }} />
                  </View>
                ) : (
                  <Tile><VegMark veg={item.veg} size={20} /></Tile>
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Txt size={16} weight={600} numberOfLines={2}>{item.name}</Txt>
                  <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} tabular>{under}</Txt>
                </View>
              </View>
              <View style={[DISH.kitchen, { minWidth: 0 }]}><Fact glyph="kitchen">{at.length > 1 ? `${at[0].name} +${at.length - 1}` : at[0]?.name}</Fact></View>
              <View style={DISH.price}><Txt size={15} weight={600} numberOfLines={1} tabular>{item.open_price ? 'Open' : money(low)}</Txt></View>
            </Press>
            <View style={[DISH.state, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
              <Toggle quiet label={off ? `${item.name} is out of stock. Put back` : `${item.name} is available. Mark out of stock`} value={!off} disabled={actions.busy === item.id} onChange={() => actions.toggle(item)} />
              <Txt size={14} weight={500} color={off ? 'errorText' : 'text'} numberOfLines={1}>{off ? 'Out of stock' : 'Available'}</Txt>
            </View>
            <View style={[DISH.end, { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }]}>
              <DropMenu boxed size={38} label={`Actions for ${item.name}`} options={actions.menu(item)} />
              <RoundArrow glyph="pencil" label={`Edit ${item.name}`} onPress={() => actions.edit(item)} />
            </View>
          </>
        );
      }}
    />
  );
}
const Tile = ({ children }) => {
  const t = useTheme();
  return <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }}>{children}</View>;
};

const CAT = { name: { flex: 1.8 }, kitchen: { flex: 1.1 }, count: { flex: 1.1 }, state: { flex: 1.1 }, end: { width: 92 } };

export function DeskMenu() {
  const router = useRouter();
  const terminals = useLive((s) => s.terminals);
  const { categories, items, status, error, load } = useMenuAdmin();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(NONE);
  const [filtering, setFiltering] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null);
  const switcher = useSwitchConfirm();
  const dish = useDishActions(load);
  useEffect(() => {
    load();
  }, [load]);

  const of = (c) => items.filter((i) => i.category_id === c.id);
  const fits = (c, f) => (!f.kitchen || of(c).some((i) => kitchensOf(i, terminals).some((k) => k.id === f.kitchen))) && (!f.kind || (f.kind === 'out' ? of(c).some((i) => !i.available) : (f.kind === 'on') === c.active));
  const words = query.trim().toLowerCase();
  const shown = categories.filter((c) => fits(c, filter) && (!words || c.name.toLowerCase().includes(words) || c.code?.toLowerCase().includes(words)));
  const dishes = words ? items.filter((i) => (!filter.kitchen || kitchensOf(i, terminals).some((k) => k.id === filter.kitchen)) && `${i.name} ${i.code}`.toLowerCase().includes(words)) : [];

  const setActive = async (c, active) => {
    setBusy(c.id);
    try {
      await api(`/menu/categories/${c.id}`, { method: 'PATCH', body: { active } });
      toast(active ? `${c.name} is on the menu again` : `${c.name} is hidden from waiters`, { icon: active ? 'check-circle-outline' : 'eye-off-outline' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };
  const reorder = (rows) => api('/menu/categories/order', { method: 'PUT', body: { ids: rows.map((c) => c.id) } }).then(load).catch((err) => { fail(err); load(); });
  const remove = async () => {
    setBusy(removing.id);
    try {
      await api(`/menu/categories/${removing.id}`, { method: 'DELETE' });
      toast(`${removing.name} deleted`, { tone: 'success' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
      setRemoving(null);
    }
  };
  const add = () => router.push('/more/menu/category');
  const open = (c) => router.push(`/more/menu/${c.id}`);

  return (
    <Screen header={<AppHeader title="Menu" crumbs={[{ label: 'Menu' }]} right={status === 'ready' ? <Totals dishes={items.length} out={items.filter((i) => !i.available).length} /> : null} />}>
      <View style={{ gap: 20 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><SearchField value={query} onChangeText={setQuery} placeholder="Search category or dish" filter={{ on: narrowed(filter), onPress: () => setFiltering(true) }} /></View>
          <DeskButton glyph="upload" title="Import from file" onPress={() => router.push('/more/menu/import')} style={{ minHeight: 54 }} />
          <DeskButton variant="primary" glyph="plus" title="Add category" onPress={add} style={{ minHeight: 54 }} />
        </View>
        {status === 'error' ? (
          <ListState error={error} onRetry={load} />
        ) : status !== 'ready' ? (
          <ListState loading rowHeight={77} rows={6} />
        ) : !shown.length && !dishes.length ? (
          categories.length ? <NoMatch title="Nothing matches" onClear={() => { setQuery(''); setFilter(NONE); }} /> : <ListState empty art="plate" title="No categories yet" text="Add the first category, or import your menu from a file." />
        ) : (
          <>
            {shown.length ? (
              <Table
                heads={[{ at: { width: 34 } }, { title: 'Category', at: CAT.name }, { title: 'Kitchen', at: CAT.kitchen }, { title: 'Dishes', at: CAT.count }, { title: 'On menu', at: CAT.state }, { at: CAT.end }]}
                data={shown}
                disabled={!!words || narrowed(filter) > 0}
                onReorder={reorder}
                add={words || narrowed(filter) ? null : 'Add category'}
                onAdd={add}
                renderRow={(c) => {
                  const mine = of(c);
                  const out = mine.filter((i) => !i.available).length;
                  return (
                    <>
                      <Press onPress={() => open(c)} scale={0.995} accessibilityRole="button" accessibilityLabel={`Open ${c.name}, ${plural(mine.length, 'dish', 'dishes')}${out ? `, ${out} out of stock` : ''}${c.active ? '' : ', hidden'}`} style={{ flex: CAT.name.flex + CAT.kitchen.flex + CAT.count.flex, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, opacity: c.active ? 1 : 0.65 }}>
                        <View style={[CAT.name, { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
                          {c.image_id ? <Picture imageId={c.image_id} size={48} radius={14} /> : <PeachTile glyph={categoryGlyph(c.name)} size={48} radius={14} mark={21} tone="fill" color="text" />}
                          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                            <Txt size={16} weight={600} numberOfLines={2}>{c.name}</Txt>
                            {c.description || c.code ? <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>{[c.description, c.code].filter(Boolean).join(' · ')}</Txt> : null}
                          </View>
                        </View>
                        <View style={[CAT.kitchen, { minWidth: 0 }]}><Fact glyph="kitchen" quiet={!mine.length}>{kitchenWords(mine, terminals)}</Fact></View>
                        <View style={[CAT.count, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                          <Fact glyph="cutlery">{plural(mine.length, 'dish', 'dishes')}</Fact>
                          {out ? <Txt size={12} weight={600} color="errorText" tabular>· {out} out</Txt> : null}
                        </View>
                      </Press>
                      <View style={[CAT.state, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                        <Toggle quiet label={c.active ? `${c.name} is shown. Hide it` : `${c.name} is hidden. Show it`} value={c.active} disabled={busy === c.id} onChange={() => switcher.ask({ name: c.name, on: !c.active, verb: c.active ? 'Hide' : 'Show', text: c.active ? 'Its dishes are hidden from the waiters until you show it again.' : 'Its dishes show for the waiters again.', apply: () => setActive(c, !c.active) })} />
                        <Txt size={14} weight={500} color={c.active ? 'text' : 'textSecondary'}>{c.active ? 'Shown' : 'Hidden'}</Txt>
                      </View>
                      <View style={[CAT.end, { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }]}>
                        <DropMenu boxed size={38} label={`Actions for ${c.name}`} options={[
                          { label: 'Edit category', glyph: 'pencil', onPress: () => router.push(`/more/menu/category?id=${c.id}`) },
                          { label: 'Add a dish', glyph: 'plus', onPress: () => router.push(`/more/menu/item?category=${c.id}`) },
                          { label: 'Delete category', glyph: 'trash', tone: 'danger', onPress: () => setRemoving(c) },
                        ]} />
                        <RoundArrow label={`Open ${c.name}`} onPress={() => open(c)} />
                      </View>
                    </>
                  );
                }}
              />
            ) : null}
            {dishes.length ? (
              <View style={{ gap: 12 }}>
                <Txt size={16} weight={600} accessibilityRole="header" tabular>Dishes ({dishes.length})</Txt>
                <Dishes data={dishes} terminals={terminals} actions={dish} disabled onReorder={() => {}} category={(i) => categories.find((c) => c.id === i.category_id)?.name} />
              </View>
            ) : null}
          </>
        )}
      </View>
      <Filter visible={filtering} onClose={() => setFiltering(false)} value={filter} onApply={setFilter} kitchens={terminals} kindLabel="Show" kinds={[{ value: 'on', label: 'Shown' }, { value: 'off', label: 'Hidden' }, { value: 'out', label: 'Something out of stock' }]} noun={['category', 'categories']} countOf={(f) => categories.filter((c) => fits(c, f)).length} />
      <ConfirmSheet
        visible={!!removing}
        title={`Delete ${removing?.name ?? ''}?`}
        text={removing?.item_count ? `This also takes its ${plural(removing.item_count, 'dish', 'dishes')} off the menu. Past orders and bills keep every dish as it was sold. To hide the category for a while, use its switch instead.` : 'The category is removed from the menu.'}
        confirmLabel={removing?.item_count ? `Delete with ${plural(removing.item_count, 'dish', 'dishes')}` : 'Delete'}
        destructive
        busy={!!busy}
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      />
      {switcher.sheet}
      {dish.sheets}
    </Screen>
  );
}

export function DeskCategory({ id }) {
  const router = useRouter();
  const terminals = useLive((s) => s.terminals);
  const { categories, items, status, error, load } = useMenuAdmin();
  const [query, setQuery] = useState('');
  const [state, setState] = useState('all');
  const [filter, setFilter] = useState(NONE);
  const [filtering, setFiltering] = useState(false);
  const dish = useDishActions(load);
  useEffect(() => {
    load();
  }, [load]);
  const category = categories.find((c) => c.id === id);
  const leave = useLeave('/more/menu');
  if (!category) {
    return (
      <Screen header={<AppHeader title="Category" crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: 'Category' }]} />}>
        <ListState loading={status !== 'ready' && status !== 'error'} error={status === 'error' ? error : null} onRetry={load} empty={status === 'ready'} art="plate" title="This category is no longer there" text="It may have been deleted from another screen." />
      </Screen>
    );
  }
  const mine = items.filter((i) => i.category_id === id);
  const words = query.trim().toLowerCase();
  const fits = (i, f) => (!f.kitchen || kitchensOf(i, terminals).some((k) => k.id === f.kitchen)) && (!f.kind || (f.kind === 'veg') === i.veg);
  const found = mine.filter((i) => fits(i, filter) && (!words || `${i.name} ${i.code}`.toLowerCase().includes(words)));
  const shown = found.filter((i) => state === 'all' || (state === 'on') === i.available);
  const count = (on) => found.filter((i) => i.available === on).length;
  const add = () => router.push(`/more/menu/item?category=${id}`);
  const reorder = (rows) => api(`/menu/categories/${id}/order`, { method: 'PUT', body: { ids: rows.map((i) => i.id) } }).then(load).catch((err) => { fail(err); load(); });
  const all = state === 'all' && !words && !narrowed(filter);

  return (
    <Screen
      header={
        <AppHeader
          title={category.name}
          onBack={leave}
          quietBack
          crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: category.name }]}
          lead={<Lead glyph={categoryGlyph(category.name)} picture={category.image_id ? <Picture imageId={category.image_id} size={48} radius={14} /> : null} onBack={leave} />}
          right={<Totals dishes={mine.length} out={mine.filter((i) => !i.available).length} />}
        />
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><SearchField value={query} onChangeText={setQuery} placeholder={`Search dish in ${category.name}`} filter={{ on: narrowed(filter), onPress: () => setFiltering(true) }} /></View>
          <DeskButton glyph="pencil" title="Edit category" onPress={() => router.push(`/more/menu/category?id=${id}`)} style={{ minHeight: 54 }} />
          <DeskButton variant="primary" glyph="plus" title="Add dish" onPress={add} style={{ minHeight: 54 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Groove label="Which dishes" value={state} onChange={setState} options={[{ value: 'all', label: `All ${found.length}`, line: 'textSecondary' }, { value: 'on', label: `Available ${count(true)}`, line: 'success' }, { value: 'off', label: `Out of stock ${count(false)}`, line: 'error' }]} />
          <Txt size={13} weight={500} color="textSecondary">{category.active ? (mine.length > 1 ? (all ? 'Drag to change the order waiters see' : 'Show all the dishes to change their order') : '') : 'Hidden from waiters'}</Txt>
        </View>
        {shown.length || (all && mine.length) ? (
          <Dishes data={shown} terminals={terminals} actions={dish} disabled={!all} onReorder={reorder} add={all ? 'Add dish' : null} onAdd={add} />
        ) : (
          mine.length ? <NoMatch title="No dish matches" onClear={() => { setQuery(''); setFilter(NONE); setState('all'); }} /> : <ListState empty art="plate" title="No dishes here yet" text="Add the first dish to this category, or import dishes from a file." />
        )}
      </View>
      <Filter visible={filtering} onClose={() => setFiltering(false)} value={filter} onApply={setFilter} kitchens={terminals} kindLabel="Food type" kinds={[{ value: 'veg', label: 'Veg', left: <VegMark veg size={14} /> }, { value: 'non', label: 'Non-veg', left: <VegMark size={14} /> }]} noun={['dish', 'dishes']} countOf={(f) => mine.filter((i) => fits(i, f)).length} />
      {dish.sheets}
    </Screen>
  );
}
