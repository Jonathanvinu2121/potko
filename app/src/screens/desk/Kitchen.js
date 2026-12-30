// Edit a kitchen on a desktop (board A7c): what it is called and where it is, the dishes it cooks,
// who works there, and when a ticket counts as slow or late. Everything is saved together.
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useAuth, useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { useMenuAdmin } from '../../store/menu';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useLeave } from '../../lib/desk';
import { kitchenGlyph, limitsOf } from '../../lib/kitchen';
import { money, plural } from '../../lib/format';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Box, SearchField } from '../../components/Lists';
import { TextField } from '../../components/TextField';
import { ListState } from '../../components/Feedback';
import { Avatar } from '../../components/Picture';
import { DeskButton, DeskLink, Over } from '../../components/Desk';
import { Count, DeskForm, Labelled, Side, SwitchCard, TickCard, useDraft } from '../../components/DeskForm';

const ICONS = [['kitchen', 'Pot'], ['chef-hat', 'Chef’s hat'], ['glass', 'Glass'], ['cake', 'Cake']];

// The categories at the left with a tick for a whole one, the dishes of the open one at the right.
function Dishes({ kitchen, categories, items, picked, onChange, elsewhere, locked }) {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const words = query.trim().toLowerCase();
  const hit = (i) => !words || i.name.toLowerCase().includes(words) || String(i.code).toLowerCase().includes(words);
  const groups = categories.map((c) => ({ ...c, dishes: items.filter((i) => i.category_id === c.id && hit(i)) })).filter((g) => g.dishes.length);
  const cur = groups.find((g) => g.id === open) ?? groups[0];
  const has = (i) => picked.includes(i.id);
  const put = (dishes, on) => {
    const ids = dishes.filter((i) => !locked(i)).map((i) => i.id);
    onChange(on ? [...new Set([...picked, ...ids])] : picked.filter((x) => !ids.includes(x)));
  };
  const full = (g) => g.dishes.every(has);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search the menu, e.g. naan or paneer" style={{ flex: 1, minHeight: 48 }} />
        <DeskButton glyph="plus" title="Add full menu" disabled={items.every(has)} onPress={() => put(items, true)} style={{ minHeight: 48 }} />
      </View>
      {!cur ? (
        <Txt size={13} weight={500} color="textSecondary" center style={{ paddingVertical: 28 }}>{items.length ? 'No dish matches. Try another name or Item ID.' : 'Add dishes under Menu first.'}</Txt>
      ) : (
        <View style={{ height: 480, flexDirection: 'row', gap: 16 }}>
          <View style={[{ width: 230, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 8, gap: 4 }}>
              <Over style={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 }}>Categories</Over>
              {groups.map((g) => {
                const n = g.dishes.filter(has).length;
                const on = g.id === cur.id;
                return (
                  <View key={g.id} dataSet={on ? undefined : { row: '' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4, paddingRight: 8, borderRadius: 12, backgroundColor: on ? t.c.primaryWash : 'transparent' }}>
                    <Press onPress={() => put(g.dishes, !full(g))} accessibilityRole="checkbox" accessibilityLabel={`All of ${g.name}`} accessibilityState={{ checked: full(g) ? true : n ? 'mixed' : false }} aria-checked={full(g) ? true : n ? 'mixed' : false} style={{ width: 36, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                      <Box checked={full(g)} mixed={n > 0} />
                    </Press>
                    <Press onPress={() => setOpen(g.id)} accessibilityRole="button" aria-current={on ? 'true' : undefined} accessibilityLabel={`${g.name}, ${n} of ${g.dishes.length} here`} style={{ flex: 1, minWidth: 0, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt size={14} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={2} style={{ flex: 1 }}>{g.name}</Txt>
                      <Txt size={12} weight={600} color={n ? 'orangeInk' : 'textSecondary'} tabular>{n}/{g.dishes.length}</Txt>
                    </Press>
                  </View>
                );
              })}
            </ScrollView>
          </View>
          <View style={[{ flex: 1, minWidth: 0, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, overflow: 'hidden' }, t.outline]}>
            <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 12, borderBottomWidth: 1, borderBottomColor: t.c.line, backgroundColor: t.c.background }}>
              <Txt size={14} weight={600} numberOfLines={2} tabular style={{ flex: 1 }}>{cur.name} <Txt size={14} weight={500} color="textSecondary">· {cur.dishes.filter(has).length} of {cur.dishes.length} here</Txt></Txt>
              <DeskButton small title={full(cur) ? 'Remove all' : 'Add all'} label={`${full(cur) ? 'Remove' : 'Add'} all of ${cur.name}`} disabled={cur.dishes.every(locked)} onPress={() => put(cur.dishes, !full(cur))} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 10 }}>
              {cur.dishes.map((i) => {
                const others = elsewhere(i);
                const note = locked(i) ? 'Cooked here: no other kitchen has it' : has(i) ? (others ? `Cooked here and at ${others}` : 'Cooked here') : others ? `Now at ${others}` : 'Not cooked here';
                return (
                  <Press key={i.id} scale={0.995} disabled={locked(i)} onPress={() => put([i], !has(i))} accessibilityRole="checkbox" accessibilityLabel={`${i.name}, ${note}`} accessibilityState={{ checked: has(i), disabled: locked(i) }} aria-checked={has(i)} style={({ hovered }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: t.c.line, backgroundColor: hovered ? t.c.background : 'transparent' })}>
                    <Box checked={has(i)} disabled={locked(i)} />
                    <VegMark veg={i.veg} size={14} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Txt size={14} weight={600} numberOfLines={2}>{i.name}</Txt>
                      <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>{note}</Txt>
                    </View>
                    <Txt size={14} weight={600} color="textMid" tabular>{i.open_price ? 'Open price' : money(i.price)}</Txt>
                  </Press>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }}>
        <Glyph name="note" size={17} color="textSecondary" />
        <Txt size={13} weight={500} color="textMid" style={{ flex: 1 }} tabular>
          {kitchen.is_default ? `${plural(picked.length, 'dish', 'dishes')} here. The default kitchen also cooks every dish no other kitchen has.` : picked.length ? `${plural(picked.length, 'dish', 'dishes')} from ${plural(categories.filter((c) => items.some((i) => i.category_id === c.id && has(i))).length, 'category', 'categories')}` : 'No dish is sent here yet.'}
        </Txt>
        {picked.length && !kitchen.is_default ? <DeskLink title="Clear all" tone="errorText" onPress={() => onChange([])} /> : null}
      </View>
    </View>
  );
}

export function DeskKitchen({ id }) {
  const t = useTheme();
  const mayDishes = useCan('menu.manage');
  const mayChefs = useCan('staff.manage');
  const delay = useAuth((s) => s.restaurant?.settings?.kitchen_delay_minutes) ?? 15;
  const terminals = useLive((s) => s.terminals);
  const synced = useLive((s) => s.synced);
  const { categories, items, status, load } = useMenuAdmin();
  const [chefs, setChefs] = useState(null);
  const [saving, setSaving] = useState(false);
  const draft = useDraft(null);
  const kitchen = terminals.find((k) => k.id === id);
  const fallback = terminals.find((k) => k.is_default);
  const { part } = useLocalSearchParams();

  useEffect(() => {
    if (mayDishes) load();
  }, [mayDishes, load]);
  useEffect(() => {
    if (mayChefs) api('/users').then((r) => setChefs(r.users.filter((u) => u.role === 'chef' && u.active))).catch(() => setChefs([]));
  }, [mayChefs]);

  const kitchensOf = (i) => (i.terminal_ids?.length ? i.terminal_ids : [fallback?.id]);
  const here = useMemo(() => items.filter((i) => kitchensOf(i).includes(id)).map((i) => i.id), [items, id, fallback?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = kitchen && (!mayDishes || status === 'ready') && (!mayChefs || chefs);
  useEffect(() => {
    if (!ready || draft.form) return;
    draft.begin({
      name: kitchen.name,
      icon: kitchenGlyph(kitchen),
      short_name: kitchen.short_name ?? '',
      location: kitchen.location ?? '',
      is_default: kitchen.is_default,
      dishes: [...here].sort((a, b) => a - b),
      chefs: (kitchen.chefs ?? []).map((c) => c.id).sort((a, b) => a - b),
      target_minutes: kitchen.target_minutes ?? null,
      late_minutes: kitchen.late_minutes ?? null,
    });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = useLeave('/more/kitchens');
  if (!kitchen || !draft.form) {
    return (
      <Screen header={<AppHeader title={kitchen?.name ?? 'Kitchen'} crumbs={[{ label: 'Kitchens', href: '/more/kitchens' }, { label: 'Edit' }]} />}>
        <ListState loading={!synced || !!kitchen} empty={synced && !kitchen} art="pot" title="This kitchen is no longer there" text="Go back to the list of kitchens." />
      </Screen>
    );
  }
  const { form, set, changed } = draft;
  const has = (key) => changed.includes(key);
  const limits = limitsOf([{ ...kitchen, late_minutes: null, target_minutes: form.target_minutes }], delay);
  const late = form.late_minutes ?? limits.late;

  const save = async () => {
    setSaving(true);
    try {
      const body = {};
      for (const key of ['name', 'icon', 'short_name', 'location', 'target_minutes', 'late_minutes']) if (has(key)) body[key] = form[key];
      if (has('is_default') && form.is_default) body.is_default = true;
      if (Object.keys(body).length) await api(`/terminals/${id}`, { method: 'PATCH', body });
      if (has('dishes')) await api(`/terminals/${id}/items`, { method: 'PUT', body: { itemIds: form.dishes } });
      if (has('chefs')) await api(`/terminals/${id}/chefs`, { method: 'PUT', body: { userIds: form.chefs } });
      await Promise.all([useLive.getState().syncFloor(), mayDishes ? load() : null]);
      toast(`${form.name.trim()} saved`, { tone: 'success' });
      leave();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      setSaving(false);
    }
  };

  const sections = [
    {
      key: 'info', glyph: 'tag', title: 'Basic info', heading: 'Basic information', sub: 'How this kitchen shows up on tickets, screens and reports', note: form.short_name || form.name,
      problem: form.name.trim() ? null : 'Give the kitchen a name.',
      body: (
        <>
          <Labelled label="Icon">
            <View accessibilityRole="radiogroup" accessibilityLabel="Icon" style={{ flexDirection: 'row', gap: 10 }}>
              {ICONS.map(([glyph, said]) => {
                const on = form.icon === glyph;
                return (
                  <Press key={glyph} onPress={() => set({ icon: glyph })} accessibilityRole="radio" accessibilityLabel={said} accessibilityState={{ checked: on }} aria-checked={on} style={({ hovered }) => ({ width: 56, height: 56, borderRadius: 16, borderWidth: on ? 1.5 : 1, borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primaryWash : t.c.card })}>
                    <Glyph name={glyph} size={24} color={on ? 'primary' : 'textMid'} />
                  </Press>
                );
              })}
            </View>
          </Labelled>
          <Side>
            <TextField plain label="Kitchen name" value={form.name} onChangeText={(name) => set({ name })} autoCapitalize="words" maxLength={40} />
            <TextField plain label="Short name" optional value={form.short_name} onChangeText={(v) => set({ short_name: v.toUpperCase() })} placeholder="e.g. MAIN" autoCapitalize="characters" maxLength={10} hint="Shown where there is little room" />
            <TextField plain label="Location" optional value={form.location} onChangeText={(location) => set({ location })} placeholder="e.g. Ground floor" autoCapitalize="sentences" maxLength={40} />
          </Side>
          <SwitchCard title="Default kitchen" text={kitchen.is_default ? 'Dishes with no kitchen set go here. To change it, make another kitchen the default.' : `Dishes with no kitchen set go here. Now it is ${fallback?.name ?? 'not set'}.`} value={form.is_default} disabled={kitchen.is_default} onChange={(is_default) => set({ is_default })} />
        </>
      ),
    },
    mayDishes && {
      key: 'dishes', glyph: 'cutlery', title: 'Dishes', note: String(form.dishes.length),
      body: (
        <Dishes
          kitchen={kitchen}
          categories={categories}
          items={items}
          picked={form.dishes}
          onChange={(dishes) => set({ dishes: [...dishes].sort((a, b) => a - b) })}
          locked={(i) => kitchen.is_default && !i.terminal_ids?.length}
          elsewhere={(i) => kitchensOf(i).filter((k) => k !== id).map((k) => terminals.find((x) => x.id === k)?.name).filter(Boolean).join(', ')}
        />
      ),
    },
    mayChefs && {
      key: 'chefs', glyph: 'chef-hat', title: 'Chefs', note: String(form.chefs.length), sub: 'Who works here. They see its tickets as soon as they are signed in.',
      body: chefs.length ? (
        <Side gap={10}>
          {chefs.map((c) => {
            const others = terminals.filter((k) => k.id !== id && (k.chefs || []).some((x) => x.id === c.id)).map((k) => k.name);
            const on = form.chefs.includes(c.id);
            return <TickCard key={c.id} title={c.name} text={others.length ? `Also at ${others.join(', ')}` : 'No other kitchen'} on={on} left={<Avatar name={c.name} imageId={c.image_id} role="chef" size={36} />} onPress={() => set({ chefs: (on ? form.chefs.filter((x) => x !== c.id) : [...form.chefs, c.id]).sort((a, b) => a - b) })} />;
          })}
        </Side>
      ) : (
        <Txt size={13} weight={500} color="textSecondary">There is no chef yet. Add one under Staff, then choose them here.</Txt>
      ),
    },
    {
      key: 'times', glyph: 'clock', title: 'Timing', note: `${late} min`, sub: 'When a ticket turns amber and red on the kitchen’s screens',
      body: (
        <>
          <Side>
            <Labelled label="Target time" hint={form.target_minutes ? 'How long a dish should take here. After it a ticket turns amber.' : `Not set: a ticket turns amber after ${limitsOf([{ late_minutes: late }], delay).slow} minutes.`}>
              {form.target_minutes ? <Count name="Target time" unit="min" value={form.target_minutes} min={1} max={Math.min(120, late)} onChange={(n) => set({ target_minutes: n })} /> : null}
            </Labelled>
            <Labelled label="Late after" hint={form.late_minutes ? 'A ticket turns red.' : `The restaurant’s own alert, set under Settings: ${delay} minutes.`}>
              {form.late_minutes ? <Count name="Late after" unit="min" value={form.late_minutes} min={Math.max(1, form.target_minutes ?? 1)} max={180} onChange={(n) => set({ late_minutes: n })} /> : null}
            </Labelled>
          </Side>
          <Side gap={10}>
            <SwitchCard title="Set a target time" text="Also shown beside today’s average" value={!!form.target_minutes} onChange={(on) => set({ target_minutes: on ? Math.min(late, kitchen.target_minutes ?? 12) : null })} />
            <SwitchCard title="Its own late time" text="For a bar that is faster, or a slow grill" value={!!form.late_minutes} onChange={(on) => set({ late_minutes: on ? (kitchen.late_minutes ?? Math.max(delay, form.target_minutes ?? 0)) : null })} />
          </Side>
        </>
      ),
    },
  ].filter(Boolean);

  return (
    <DeskForm
      title={`Edit ${kitchen.name}`}
      glyph={form.icon}
      crumbs={[{ label: 'Kitchens', href: '/more/kitchens' }, { label: kitchen.name, href: '/more/kitchens' }, { label: 'Edit' }]}
      sections={sections}
      first={part}
      changes={changed.length}
      saving={saving}
      onSave={save}
      onRevert={draft.revert}
      onLeave={leave}
    />
  );
}
