// Add a category (board A8d: its details, then a review) or edit one (A8c: details, the kitchen that
// cooks it, and its dishes in order) on a desktop.
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useLive } from '../../store/live';
import { priceRange, useMenuAdmin } from '../../store/menu';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useLeave } from '../../lib/desk';
import { cleanCode, kitchensOf, kitchenWords } from '../../lib/dishForm';
import { kitchenGlyph } from '../../lib/kitchen';
import { categoryGlyph } from '../../lib/categoryIcon';
import { money, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Picture } from '../../components/Picture';
import { PhotoBox } from '../../components/PhotoBox';
import { SearchField } from '../../components/Lists';
import { TextField } from '../../components/TextField';
import { ListState } from '../../components/Feedback';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { AddWays } from '../../components/AddWays';
import { AddLine, CountCard, DeskForm, Labelled, PickCard, Side, SwitchCard, TickCard, useDraft } from '../../components/DeskForm';

const price = (i) => (i.open_price ? 'Open price' : money(priceRange(i)[0]));

function Square({ glyph, label, off, onPress }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} disabled={off} hitSlop={3} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }) => ({ width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1, backgroundColor: hovered ? t.c.fill : t.c.card })}>
      <Glyph name={glyph} size={16} color="text" />
    </Press>
  );
}

// Dishes of other categories, to be moved into this one.
function MoveHere({ visible, onClose, items, categories, onAdd }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState([]);
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) {
      setPicked([]);
      setQuery('');
    }
  }
  const words = query.trim().toLowerCase();
  const shown = items.filter((i) => !words || `${i.name} ${i.code}`.toLowerCase().includes(words));
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Add dishes from the menu" subtitle="They move here from the category they are in now." footer={<Button title={picked.length ? `Add ${plural(picked.length, 'dish', 'dishes')}` : 'Add dishes'} disabled={!picked.length} onPress={() => { onAdd(picked); onClose(); }} />}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search dishes" />
      <View style={{ gap: 8 }}>
        {shown.map((i) => <TickCard key={i.id} title={i.name} text={`${categories.find((c) => c.id === i.category_id)?.name} · ${price(i)}`} on={picked.includes(i.id)} onPress={() => setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))} />)}
        {shown.length ? null : <Txt size={13} weight={500} color="textSecondary" center style={{ paddingVertical: 16 }}>No dish matches.</Txt>}
      </View>
    </BottomSheet>
  );
}

export function DeskCategoryForm({ id }) {
  const t = useTheme();
  const router = useRouter();
  const terminals = useLive((s) => s.terminals);
  const { categories, items, status, error, load } = useMenuAdmin();
  const draft = useDraft(null);
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    load();
  }, [load]);
  const category = id ? categories.find((c) => c.id === id) : null;
  const mine = useMemo(() => items.filter((i) => i.category_id === id), [items, id]);
  useEffect(() => {
    if (draft.form || status !== 'ready' || (id && !category)) return;
    // The kitchen every dish of it goes to; null when they go to different ones, or there is none yet.
    const at = [...new Set(mine.map((i) => kitchensOf(i, terminals).map((k) => k.id).join()))];
    draft.begin({
      image_id: category?.image_id ?? null,
      name: category?.name ?? '',
      code: category?.code ?? '',
      description: category?.description ?? '',
      active: category?.active ?? true,
      position: category ? categories.indexOf(category) + 1 : categories.length + 1,
      kitchen: at.length === 1 && !at[0].includes(',') ? Number(at[0]) : null,
      dishes: mine.map((i) => i.id),
    });
  }, [status, category]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = useLeave(id ? `/more/menu/${id}` : '/more/menu');
  if (!draft.form) {
    return (
      <Screen header={<AppHeader title={id ? 'Edit category' : 'Add category'} crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: id ? 'Edit' : 'Add category' }]} />}>
        <ListState loading={status !== 'ready' && status !== 'error'} error={status === 'error' ? error : null} onRetry={load} empty={status === 'ready'} art="plate" title="This category is no longer there" />
      </Screen>
    );
  }
  const { form, set, changed } = draft;
  const taken = categories.some((c) => c.id !== id && c.name.trim().toLowerCase() === form.name.trim().toLowerCase());

  const save = async () => {
    setSaving(true);
    try {
      const has = (k) => !id || changed.includes(k);
      const body = {};
      for (const key of ['name', 'description', 'active', 'image_id', 'position']) if (has(key)) body[key] = form[key];
      if (has('code')) body.code = form.code.trim();
      if (id && changed.includes('dishes')) body.items = form.dishes;
      if (id && changed.includes('kitchen') && form.kitchen) body.terminal_ids = [form.kitchen];
      const { category: saved } = await api(id ? `/menu/categories/${id}` : '/menu/categories', { method: id ? 'PATCH' : 'POST', body });
      await Promise.all([load(), useLive.getState().syncFloor()]);
      toast(id ? `${saved.name} saved` : `${saved.name} added. Add its dishes next.`, { tone: 'success' });
      if (id) leave();
      else router.replace(`/more/menu/${saved.id}`);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      setSaving(false);
    }
  };

  const details = (
    <>
      {id ? null : <AddWays value="type" onChange={() => router.replace('/more/menu/import?kind=categories')} />}
      <PhotoBox title="Category picture" text="JPG or PNG. Shown next to the category." imageId={form.image_id} onChange={(image_id) => set({ image_id })} />
      <Side>
        <TextField plain label="Category name" value={form.name} onChangeText={(name) => set({ name })} placeholder="e.g. Starters" autoCapitalize="words" maxLength={40} error={taken ? 'Another category has this name' : undefined} />
        <TextField plain label="Category ID" optional value={form.code} onChangeText={(v) => set({ code: cleanCode(v) })} placeholder="e.g. CAT-001" autoCapitalize="characters" maxLength={12} hint="Used in the menu file" />
      </Side>
      <TextField plain label="Description" optional value={form.description} onChangeText={(description) => set({ description })} placeholder="e.g. Burgers, sandwiches" autoCapitalize="sentences" multiline maxLength={120} />
      <CountCard title="Display order" text={`1 is shown first · ${plural(categories.length, 'category', 'categories')} now`} value={form.position} min={1} max={categories.length + (id ? 0 : 1)} onChange={(position) => set({ position })} />
      <SwitchCard title="Show on the menu" text="Off hides every dish in this category from waiters" value={form.active} onChange={(active) => set({ active })} />
    </>
  );
  const problem = !form.name.trim() ? 'Give the category a name.' : taken ? 'Another category has this name.' : null;
  if (!id) {
    return (
      <DeskForm
        steps
        title="Add category"
        glyph="plus"
        crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: 'Add category' }]}
        sections={[{ key: 'details', title: 'Category details', note: 'Name, picture, order', sub: 'Name it, add a picture and choose where it shows in the menu', problem, body: details }]}
        review={[
          { label: 'Name', value: form.name || '–', go: 'details' },
          { label: 'Category ID', value: form.code || 'None', go: 'details' },
          { label: 'Description', value: form.description || 'None', go: 'details' },
          { label: 'Display order', value: `${form.position} of ${categories.length + 1}`, go: 'details' },
          { label: 'On the menu', value: form.active ? 'Shown' : 'Hidden', go: 'details' },
        ]}
        saveTitle="Add category"
        changes={changed.length}
        saving={saving}
        onSave={save}
        onLeave={leave}
      />
    );
  }

  const rows = form.dishes.map((x) => items.find((i) => i.id === x)).filter(Boolean);
  const swap = (n, by) => {
    const next = [...form.dishes];
    [next[n], next[n + by]] = [next[n + by], next[n]];
    set({ dishes: next });
  };
  const kitchen = terminals.find((k) => k.id === form.kitchen);
  return (
    <DeskForm
      title={`Edit ${category.name}`}
      glyph={categoryGlyph(form.name)}
      picture={form.image_id ? <Picture imageId={form.image_id} size={48} radius={14} /> : null}
      crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: category.name, href: `/more/menu/${id}` }, { label: 'Edit' }]}
      sections={[
        { key: 'details', glyph: 'tag', title: 'Details', note: form.name, problem, body: details },
        {
          key: 'kitchen', glyph: 'kitchen', title: 'Kitchen', note: kitchen?.short_name || kitchen?.name || (rows.length ? 'Several' : 'None yet'),
          body: rows.length ? (
            <Labelled label="Cooked in" hint={form.kitchen ? (!changed.includes('kitchen') && rows.some((i) => i.category_id !== id) ? 'Dishes you move here keep their own kitchen.' : 'Every dish of this category is sent here.') : `Its dishes go to different kitchens now (${kitchenWords(rows, terminals)}). Choosing one sends all of them there.`}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Cooked in">
                <Side gap={10}>
                  {terminals.map((k) => <PickCard key={k.id} glyph={kitchenGlyph(k)} title={k.name} text={[k.location, k.active ? plural(k.chefs?.length ?? 0, 'chef') : 'paused'].filter(Boolean).join(' · ')} on={form.kitchen === k.id} onPress={() => set({ kitchen: k.id })} />)}
                </Side>
              </View>
            </Labelled>
          ) : (
            <Txt size={13} weight={500} color="textSecondary">Add dishes first. Each one is sent to a kitchen.</Txt>
          ),
        },
        {
          key: 'dishes', glyph: 'cutlery', title: 'Dishes', note: String(rows.length),
          body: (
            <View style={{ gap: 10 }}>
              {rows.map((i, n) => (
                <View key={i.id} style={[{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 12, paddingRight: 10, borderRadius: 12, borderWidth: 1, borderColor: i.category_id === id ? t.c.cardLine : t.c.primaryLine, backgroundColor: i.category_id === id ? t.c.card : t.c.primaryWash }, t.outline]}>
                  <Txt size={13} weight={600} color="textSecondary" tabular style={{ width: 26 }}>{n + 1}</Txt>
                  <VegMark veg={i.veg} size={16} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Txt size={14} weight={600} numberOfLines={2}>{i.name}</Txt>
                    <Txt size={12} weight={500} color={i.available ? 'textSecondary' : 'errorText'} numberOfLines={1}>{i.category_id === id ? (i.available ? i.code : 'Out of stock') : `Moves here from ${categories.find((c) => c.id === i.category_id)?.name}`}</Txt>
                  </View>
                  <Txt size={14} weight={600} color="textMid" tabular style={{ marginRight: 6 }}>{price(i)}</Txt>
                  <Square glyph="chevron-up" label={`Move ${i.name} up`} off={n === 0} onPress={() => swap(n, -1)} />
                  <Square glyph="chevron-down" label={`Move ${i.name} down`} off={n === rows.length - 1} onPress={() => swap(n, 1)} />
                  {i.category_id === id ? null : <Square glyph="close" label={`Leave ${i.name} where it was`} onPress={() => set({ dishes: form.dishes.filter((x) => x !== i.id) })} />}
                </View>
              ))}
              <AddLine title="Add dishes from the menu" disabled={items.length === rows.length} onPress={() => setMoving(true)} />
            </View>
          ),
        },
      ]}
      changes={changed.length}
      saving={saving}
      onSave={save}
      onRevert={draft.revert}
      onLeave={leave}
    >
      <MoveHere visible={moving} onClose={() => setMoving(false)} items={items.filter((i) => !form.dishes.includes(i.id))} categories={categories} onAdd={(ids) => set({ dishes: [...form.dishes, ...ids] })} />
    </DeskForm>
  );
}
