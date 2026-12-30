// Add a dish (board A8f: one step at a time, with a review) or edit one (A8e: everything on one page)
// on a desktop. The rules of the form are the phone's (lib/dishForm).
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useAuth, useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { useMenuAdmin } from '../../store/menu';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useLeave } from '../../lib/desk';
import { cleanCode, dishBody, dishProblems, filled, onlyNumber, rateOk, startDish } from '../../lib/dishForm';
import { kitchenGlyph } from '../../lib/kitchen';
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
import { ListState, Notice } from '../../components/Feedback';
import { DropButton, Groove, Over } from '../../components/Desk';
import { AddLine, Chips, CountCard, DeskForm, Labelled, PickCard, Side, SwitchCard, TickCard, useDraft } from '../../components/DeskForm';

// Names with prices, one under the other: portions and add-ons.
function Priced({ rows, onChange, name, placeholder, add, max }) {
  const t = useTheme();
  const put = (key, changes) => onChange(rows.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  return (
    <View style={{ gap: 10 }}>
      {rows.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Over style={{ flex: 1.4 }}>{name}</Over>
          <Over style={{ flex: 1 }}>Price</Over>
          <View style={{ width: 40 }} />
        </View>
      ) : null}
      {rows.map((r) => (
        <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1.4, minWidth: 0 }}><TextField plain accessibilityLabel={name} value={r.name} onChangeText={(v) => put(r.key, { name: v })} placeholder={placeholder} autoCapitalize="words" maxLength={name === 'Portion' ? 20 : 30} /></View>
          <View style={{ flex: 1, minWidth: 0 }}><TextField plain prefix="₹" accessibilityLabel={`Price of ${r.name || 'this row'}`} value={r.price} onChangeText={(v) => put(r.key, { price: onlyNumber(v) })} placeholder="0" keyboardType="decimal-pad" maxLength={8} /></View>
          <Press onPress={() => onChange(rows.filter((x) => x.key !== r.key))} hitSlop={2} accessibilityRole="button" accessibilityLabel={`Remove ${r.name || 'this row'}`} style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 11, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card })}>
            <Glyph name="close" size={15} color="textMid" />
          </Press>
        </View>
      ))}
      <AddLine small title={add} disabled={rows.length >= max} onPress={() => onChange([...rows, { key: `n${Date.now()}`, name: '', price: '' }])} />
    </View>
  );
}

// What the guest pays for each portion, with the tax worked out.
function GuestPays({ form, tax }) {
  const t = useTheme();
  const rate = (form.ownTax ? Number(form.tax_rate) || 0 : Number(tax.rate)) / 100;
  const inside = form.ownTax ? form.inclusive : tax.mode === 'inclusive';
  const portions = filled(form.portions);
  const list = form.open_price ? [] : portions.length ? portions.map((p) => [p.name || 'Portion', Number(p.price) || 0]) : [['One portion', Number(form.price) || 0]];
  const cash = (n) => money(Math.round(n * 100) / 100);
  return (
    <View style={{ width: 280, padding: 18, gap: 4, borderLeftWidth: 1, borderLeftColor: t.c.line, backgroundColor: t.c.background }}>
      <Over style={{ paddingBottom: 6 }}>Guest pays</Over>
      {list.map(([name, p], i) => {
        const base = inside ? p / (1 + rate) : p;
        const gst = inside ? p - base : p * rate;
        return (
          <View key={i} accessible accessibilityLabel={`${name}: guest pays ${cash(base + gst)}`} style={{ gap: 6, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>{name}</Txt>
              <Txt size={18} weight={600} tabular>{cash(base + gst)}</Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Txt size={12} weight={500} color="textSecondary" tabular style={{ flex: 1 }}>Price {cash(base)}</Txt>
              <Txt size={12} weight={500} color="textSecondary" tabular>GST {cash(gst)}</Txt>
            </View>
          </View>
        );
      })}
      {list.length ? null : <Txt size={13} weight={500} color="textSecondary">The price is entered when the dish is ordered.</Txt>}
      <View style={{ flex: 1 }} />
      <Txt size={12} weight={500} color="textSecondary" tabular style={{ paddingTop: 10 }}>{rate ? `${Math.round(rate * 10000) / 100}% GST, ${inside ? 'already in the menu price' : 'added on the bill'}` : 'No GST on this dish'}</Txt>
    </View>
  );
}

const RATES = ['0', '5', '12', '18'];

export function DeskDish() {
  const t = useTheme();
  const params = useLocalSearchParams();
  const itemId = params.id ? Number(params.id) : null;
  const tax = useAuth((s) => s.restaurant?.settings?.tax) ?? { rate: 5, mode: 'exclusive' };
  const isAdmin = useCan('staff.admin');
  const terminals = useLive((s) => s.terminals);
  const { categories, items, status, error, load } = useMenuAdmin();
  const draft = useDraft(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    load();
  }, [load]);
  const item = itemId ? items.find((i) => i.id === itemId) : null;
  useEffect(() => {
    if (draft.form || status !== 'ready' || (itemId && !item)) return;
    draft.begin(startDish({ item, category: item?.category_id ?? (Number(params.category) || categories[0]?.id), items, tax }));
  }, [status, item]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = itemId ? 'Edit dish' : 'Add dish';
  const inside = item?.category_id ?? params.category;
  const above = inside ? `/more/menu/${inside}` : '/more/menu';
  const leave = useLeave(above);
  if (!draft.form) {
    return (
      <Screen header={<AppHeader title={title} crumbs={[{ label: 'Menu', href: '/more/menu' }, { label: title }]} />}>
        <ListState loading={status !== 'error' && !(status === 'ready' && itemId && !item)} error={status === 'error' ? error : null} onRetry={load} empty={status === 'ready' && itemId && !item} art="plate" title="This dish is no longer on the menu" />
      </Screen>
    );
  }
  const { form, set, changed } = draft;
  const codeEditable = !item || isAdmin;
  const problems = dishProblems(form, codeEditable);
  const wrong = (...steps) => problems.find(([step]) => steps.includes(step))?.[1];
  const category = categories.find((c) => c.id === form.category_id);
  const most = items.filter((i) => i.category_id === form.category_id && i.id !== itemId).length + 1;
  const portions = filled(form.portions);
  const addons = filled(form.addons);
  const def = terminals.find((k) => k.is_default);
  const cooks = form.terminal_ids.map((k) => terminals.find((x) => x.id === k)?.name).filter(Boolean);
  const kitchens = cooks.length ? cooks.join(', ') : `${def?.name ?? 'Default kitchen'} (default)`;
  const pairs = form.addonIds.map((x) => items.find((i) => i.id === x)?.name).filter(Boolean);
  const priceWords = form.open_price ? 'Entered when ordered' : portions.length ? portions.map((p) => `${p.name} ${money(Number(p.price) || 0)}`).join(' · ') : form.price === '' ? 'Not set' : money(Number(form.price));
  const taxWords = form.ownTax ? `GST ${form.tax_rate}%, ${form.inclusive ? 'in the price' : 'added on top'}` : `Restaurant tax, GST ${tax.rate}%`;

  const save = async () => {
    setSaving(true);
    try {
      const body = dishBody(form, item, codeEditable);
      const result = item ? await api(`/menu/items/${item.id}`, { method: 'PATCH', body }) : await api('/menu/items', { method: 'POST', body });
      toast(item ? `${result.item.name} saved` : `${result.item.name} added`, { tone: 'success' });
      await load();
      leave();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      setSaving(false);
    }
  };

  const toCategory = (category_id) => set({ category_id, position: items.filter((i) => i.category_id === category_id && i.id !== itemId).length + 1 });
  const details = (
    <>
      <PhotoBox title="Dish photo" text="JPG or PNG, square, 600 px or more" imageId={form.image_id} onChange={(image_id) => set({ image_id })} />
      <Side>
        <TextField plain label="Dish name" value={form.name} onChangeText={(name) => set({ name })} placeholder="e.g. Paneer Tikka" autoCapitalize="words" maxLength={80} />
        <TextField plain label="Item ID" value={form.code} onChangeText={(v) => set({ code: cleanCode(v) })} placeholder="Made for you if empty" autoCapitalize="characters" maxLength={12} editable={codeEditable} hint={codeEditable ? 'Used in the menu file' : 'Only an admin can change it'} />
      </Side>
      {item ? <Labelled label="Category"><DropButton label="Category" value={form.category_id} onChange={toCategory} options={categories.map((c) => ({ value: c.id, label: c.name }))} width={300} /></Labelled> : <Labelled label="Category"><Chips label="Category" value={form.category_id} onChange={toCategory} options={categories.map((c) => ({ value: c.id, label: c.name }))} /></Labelled>}
      <Labelled label="Food type">
        <View accessibilityRole="radiogroup" accessibilityLabel="Food type" style={{ flexDirection: 'row', gap: 10 }}>
          {[[true, 'Veg', 'success', 'successTint', 'successText'], [false, 'Non-veg', 'primary', 'primaryWash', 'orangeInk']].map(([veg, label, edge, bg, ink]) => {
            const on = form.veg === veg;
            return (
              <Press key={label} onPress={() => set({ veg })} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} style={({ hovered }) => [{ width: 150, height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 13, borderWidth: on ? 1.5 : 1, borderColor: on ? t.c[edge] : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c[bg] : t.c.card }, t.outline]}>
                <VegMark veg={veg} size={18} />
                <Txt size={14} weight={600} color={on ? ink : 'text'}>{label}</Txt>
              </Press>
            );
          })}
        </View>
      </Labelled>
      <TextField plain label="Description" optional value={form.description} onChangeText={(description) => set({ description })} placeholder="e.g. Grilled, with mint" autoCapitalize="sentences" multiline maxLength={200} />
    </>
  );
  const basePrice = (
    <>
      <SwitchCard title="Open price" text="The price is entered when the dish is ordered" value={form.open_price} onChange={(open_price) => set({ open_price })} />
      {form.open_price || portions.length ? null : <View style={{ width: 240 }}><TextField plain label="Menu price" prefix="₹" value={form.price} onChangeText={(v) => set({ price: onlyNumber(v) })} placeholder="180" keyboardType="decimal-pad" maxLength={8} /></View>}
      {!item && portions.length ? <Notice text="This dish has portions; their prices are used." /> : null}
    </>
  );
  const portionRows = form.open_price ? <Notice text="A dish with an open price has no portions." /> : <Priced rows={form.portions} onChange={(rows) => set({ portions: rows })} name="Portion" placeholder="e.g. Half" add="Add portion" max={6} />;
  const taxCard = (
    <View style={[{ flexDirection: 'row', borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, overflow: 'hidden' }, t.outline]}>
      <View style={{ flex: 1, minWidth: 0, padding: 18, gap: 18 }}>
        <Labelled label="Tax">
          <Groove choice label="Tax" value={form.ownTax} onChange={(ownTax) => set({ ownTax })} options={[{ value: false, label: `Restaurant tax (${tax.rate}%)` }, { value: true, label: 'Its own tax' }]} />
        </Labelled>
        {form.ownTax ? (
          <>
            <Labelled label="GST rate">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 }}>
                <Chips label="GST rate" value={form.tax_rate} onChange={(tax_rate) => set({ tax_rate })} options={RATES.map((r) => ({ value: r, label: `${r}%` }))} />
                <View style={{ width: 130 }}><TextField plain accessibilityLabel="Another rate, in percent" value={form.tax_rate} onChangeText={(v) => set({ tax_rate: onlyNumber(v) })} keyboardType="decimal-pad" maxLength={5} error={rateOk(form) ? undefined : '0 to 100'} right={<Txt size={14} weight={600} color="textSecondary">%</Txt>} /></View>
              </View>
            </Labelled>
            <Labelled label="Menu price is">
              <Groove choice label="Menu price is" value={form.inclusive} onChange={(inclusive) => set({ inclusive })} options={[{ value: false, label: '+ GST on top' }, { value: true, label: 'GST included' }]} />
            </Labelled>
          </>
        ) : (
          <Txt size={13} weight={500} color="textSecondary">The rate set for the whole restaurant, {tax.mode === 'inclusive' ? 'already in the menu price' : 'added on the bill'}. A change under Settings changes this dish too.</Txt>
        )}
      </View>
      <GuestPays form={form} tax={tax} />
    </View>
  );
  const extras = (
    <>
      <Priced rows={form.addons} onChange={(rows) => set({ addons: rows })} name="Add-on" placeholder="e.g. Extra cheese" add="Add an add-on" max={20} />
      {form.otherGroups.length ? <Notice text={`This dish also has ${plural(form.otherGroups.length, 'older add-on group')}. They stay as they are.`} /> : null}
    </>
  );
  const words = query.trim().toLowerCase();
  const others = items.filter((i) => i.id !== itemId);
  // The ticked ones first; until something is searched, only the dishes sold most are listed after them.
  const listed = [
    ...others.filter((i) => form.addonIds.includes(i.id)),
    ...others.filter((i) => !form.addonIds.includes(i.id) && (!words || `${i.name} ${i.code}`.toLowerCase().includes(words))).sort((a, b) => b.order_count - a.order_count).slice(0, words ? 40 : 8),
  ];
  const goes = (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search dishes" />
      <Side gap={10}>
        {listed.map((i) => {
          const on = form.addonIds.includes(i.id);
          return <TickCard key={i.id} title={i.name} text={categories.find((c) => c.id === i.category_id)?.name} on={on} left={<VegMark veg={i.veg} size={14} />} right={<Txt size={14} weight={600} color="textMid" tabular>{i.open_price ? 'Open' : money(i.price)}</Txt>} onPress={() => set({ addonIds: on ? form.addonIds.filter((x) => x !== i.id) : [...form.addonIds, i.id] })} />;
        })}
      </Side>
      {others.length > listed.length && !words ? <Txt size={12} weight={500} color="textSecondary">Search to find any of the other dishes.</Txt> : null}
    </>
  );
  const cooked = (
    <Labelled label="Cooked in" hint={form.terminal_ids.length ? (form.terminal_ids.length > 1 ? 'Its ticket shows at each of these kitchens.' : undefined) : `None chosen: it is cooked at ${def?.name ?? 'the default kitchen'}.`}>
      <Side gap={10}>
        {terminals.map((k) => {
          const on = form.terminal_ids.includes(k.id);
          return <PickCard key={k.id} multi glyph={kitchenGlyph(k)} title={k.name} text={[k.location, k.active ? plural(k.chefs?.length ?? 0, 'chef') : 'paused'].filter(Boolean).join(' · ')} on={on} onPress={() => set({ terminal_ids: on ? form.terminal_ids.filter((x) => x !== k.id) : [...form.terminal_ids, k.id] })} />;
        })}
      </Side>
    </Labelled>
  );
  const shows = (
    <>
      <SwitchCard title="Available" text="Turn off when it runs out: waiters cannot order it" value={form.available} onChange={(available) => set({ available })} />
      <CountCard title="Display order" text={`1 is shown first in ${category?.name ?? 'its category'}`} value={Math.min(form.position, most)} min={1} max={most} onChange={(position) => set({ position })} />
    </>
  );

  const shared = { changes: changed.length, saving, onSave: save, onRevert: draft.revert, onLeave: leave };
  const trail = [{ label: 'Menu', href: '/more/menu' }, ...(category ? [{ label: category.name, href: `/more/menu/${category.id}` }] : [])];
  if (!item) {
    return (
      <DeskForm
        steps
        title="Add dish"
        glyph="plus"
        crumbs={[...trail, { label: 'Add dish' }]}
        saveTitle="Add dish"
        sections={[
          { key: 'details', title: 'Details', note: form.name || 'Name, category, food type', sub: 'What the dish is called and where it sits in the menu', problem: wrong('details'), body: <>{details}{shows}</> },
          { key: 'portions', title: 'Portions', note: portions.length ? plural(portions.length, 'portion') : 'One size', sub: 'Only when it is sold in more than one size, such as Half and Full', problem: wrong('portions'), body: portionRows },
          { key: 'price', title: 'Pricing & tax', note: priceWords, sub: 'What it costs, and the tax on it', problem: wrong('price'), body: <>{basePrice}{taxCard}</> },
          { key: 'addons', title: 'Add-ons', note: addons.length ? plural(addons.length, 'add-on') : 'None yet', sub: 'Extras the guest can have with it, each with its price', problem: wrong('addons'), body: extras },
          { key: 'pairs', title: 'Goes well with', note: `${form.addonIds.length} selected`, sub: 'Dishes the waiter is offered when this one is ordered', body: goes },
          { key: 'kitchen', title: 'Kitchens', note: cooks[0] ?? def?.name ?? 'Default', sub: 'Where its ticket goes', body: cooked },
        ]}
        review={[
          { label: 'Dish', value: [form.name, form.veg ? 'Veg' : 'Non-veg', category?.name].filter(Boolean).join(' · '), go: 'details' },
          { label: 'On the menu', value: `${form.available ? 'Available' : 'Out of stock'} · place ${Math.min(form.position, most)}`, go: 'details' },
          { label: 'Price', value: priceWords, go: portions.length ? 'portions' : 'price' },
          { label: 'Tax', value: taxWords, go: 'price' },
          { label: 'Add-ons', value: addons.map((a) => `${a.name} ${Number(a.price) ? `+${money(Number(a.price))}` : 'free'}`).join(' · ') || 'None', go: 'addons' },
          { label: 'Goes well with', value: pairs.join(', ') || 'None', go: 'pairs' },
          { label: 'Kitchen', value: kitchens, go: 'kitchen' },
        ]}
        {...shared}
      />
    );
  }
  return (
    <DeskForm
      title={`Edit ${item.name}`}
      picture={form.image_id ? <Picture imageId={form.image_id} size={48} radius={14} /> : <View style={{ width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center' }}><VegMark veg={form.veg} size={22} /></View>}
      crumbs={[...trail, { label: item.name }, { label: 'Edit' }]}
      sections={[
        { key: 'details', glyph: 'tag', title: 'Details', note: form.name, problem: wrong('details'), body: details },
        { key: 'price', glyph: 'rupee', title: 'Price', heading: 'Portions & price', note: form.open_price ? 'Open' : portions.length ? portions.map((p) => p.name).join(' · ') : priceWords, problem: wrong('price', 'portions'), body: <>{basePrice}{form.open_price ? null : portionRows}{taxCard}</> },
        { key: 'kitchen', glyph: 'kitchen', title: 'Kitchen', note: cooks[0] ?? def?.name, body: cooked },
        { key: 'addons', glyph: 'plus-circle', title: 'Add-ons', note: String(addons.length), problem: wrong('addons'), body: extras },
        { key: 'pairs', glyph: 'link', title: 'Goes well with', note: String(form.addonIds.length), sub: 'Dishes the waiter is offered when this one is ordered', body: goes },
        { key: 'shown', glyph: 'clock', title: 'Availability', note: form.available ? 'On' : 'Out', body: shows },
      ]}
      {...shared}
    />
  );
}
