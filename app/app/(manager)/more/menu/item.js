import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { useMenuAdmin } from '../../../../src/store/menu';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { categoryIcon } from '../../../../src/lib/categoryIcon';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, Small } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { Button } from '../../../../src/components/Button';
import { Head, ListRow } from '../../../../src/components/Rows';
import { StepChips } from '../../../../src/components/StepChips';
import { TextField } from '../../../../src/components/TextField';
import { Check, RadioCard, SearchField } from '../../../../src/components/Lists';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { PictureField } from '../../../../src/components/PictureField';
import { VegMark } from '../../../../src/components/VegMark';
import { Choices, SwitchRow, NumberRow } from '../../../../src/components/Forms';
import { DragList } from '../../../../src/components/DragList';

const onlyNumber = (text) => text.replace(/[^0-9.]/g, '');
const STEPS = [
  { value: 'price', label: 'Pricing & Tax' },
  { value: 'portions', label: 'Portions' },
  { value: 'addons', label: 'Add-ons' },
  { value: 'pairs', label: 'Goes Well With' },
  { value: 'terminals', label: 'Kitchens' },
];
// The same rule as the server and the menu file.
const CODE = /^[A-Z0-9_-]{1,12}$/;
const ADDONS = 'Add-ons';

// The add-ons are one simple list (the design). Older dishes may have had several groups: the
// first is edited here, the others are kept as they were.
const splitGroups = (groups = []) => ({ main: groups[0] ?? null, rest: groups.slice(1) });

// Rows of name + price that can be dragged into order and removed: portions and add-ons.
function PricedList({ rows, onChange, addLabel, namePlaceholder, max }) {
  const set = (key, changes) => onChange(rows.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const { width } = useWindowDimensions();
  const stacked = width < 350; // the price stands under the name
  return (
    <DragList
      data={rows}
      keyOf={(r) => r.key}
      inset={16}
      onReorder={onChange}
      renderRow={(row, handle) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingLeft: 4, paddingRight: 4 }}>
          {handle}
          <View style={{ flex: 1, minWidth: 0, flexDirection: stacked ? 'column' : 'row', gap: 8 }}>
            <TextField accessibilityLabel="Name" value={row.name} onChangeText={(name) => set(row.key, { name })} placeholder={namePlaceholder} autoCapitalize="words" maxLength={30} style={stacked ? null : { flex: 1, minWidth: 0 }} />
            <TextField accessibilityLabel={`Price of ${row.name || 'this row'}`} prefix="₹" value={row.price} onChangeText={(price) => set(row.key, { price: onlyNumber(price) })} placeholder="0" keyboardType="decimal-pad" maxLength={8} style={stacked ? null : { width: width < 380 ? 92 : 104 }} />
          </View>
          <Pressable onPress={() => onChange(rows.filter((r) => r.key !== row.key))} accessibilityRole="button" accessibilityLabel={`Remove ${row.name || 'this row'}`} style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <Icon name="trash-can-outline" size={20} color="textSecondary" />
          </Pressable>
        </View>
      )}
      footer={<ListRow low left={<Icon name="plus" size={20} color={rows.length >= max ? 'hint' : 'text'} />} title={addLabel} sub={rows.length >= max ? `No more than ${max}` : undefined} disabled={rows.length >= max} onPress={() => onChange([...rows, { key: `n${Date.now()}`, name: '', price: '' }])} style={{ minHeight: 56 }} />}
    />
  );
}

// Add or edit a dish, in the steps of the "finals" design:
//   Details        picture, name, Item ID, description, category, display order, on/off
//   Pricing & Tax  base price, open price, the restaurant's tax or the dish's own
//   Portions       Regular / Large / XL with their prices (dragged into order)
//   Add-ons        one list of extras with their prices
//   Goes Well With other dishes the waiter is offered with this one (as in the menu file)
//   Kitchens       the kitchens that show the dish; usually one, several is allowed
// Importing dishes from a file is chosen before this form opens ("Add Items" in a category asks).
// Opened with ?id= to edit a dish, or ?category= to add one to that category (the category is then
// not asked again). The row of step names is on every step, as in the staff form: when editing any
// step can be opened, when adding the steps already done.
export default function ItemForm() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const itemId = params.id ? Number(params.id) : null;
  const tax = useAuth((s) => s.restaurant?.settings?.tax) ?? { rate: 5, mode: 'exclusive' };
  const terminals = useLive((s) => s.terminals).filter((k) => k.active !== false);
  const { categories, items, status, error, load } = useMenuAdmin();
  const isAdmin = useCan('staff.admin');
  const [pairQuery, setPairQuery] = useState('');
  const [step, setStep] = useState('details');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, [load]);

  const item = itemId ? items.find((i) => i.id === itemId) : null;
  useEffect(() => {
    if (form || status !== 'ready') return;
    if (itemId && !item) return;
    const category = item?.category_id ?? (Number(params.category) || categories[0]?.id);
    const inCategory = items.filter((i) => i.category_id === category);
    const { main, rest } = splitGroups(item?.modifier_groups);
    let n = 0;
    const keyed = (list) => list.map((r) => ({ key: `k${(n += 1)}`, name: r.name ?? r.label, price: r.price === undefined || r.price === null ? '' : String(r.price) }));
    setForm({
      name: item?.name ?? '',
      code: item?.code ?? '',
      addonIds: item?.addon_ids ?? [],
      description: item?.description ?? '',
      category_id: category,
      position: item ? inCategory.findIndex((i) => i.id === item.id) + 1 : inCategory.length + 1,
      available: item?.available ?? true,
      veg: item?.veg ?? true,
      image_id: item?.image_id ?? null,
      price: item && !item.open_price ? String(item.price) : '',
      open_price: item?.open_price ?? false,
      ownTax: item ? item.tax_rate !== null || item.tax_mode !== null : false,
      tax_rate: String(item?.tax_rate ?? tax.rate),
      inclusive: (item?.tax_mode ?? tax.mode) === 'inclusive',
      portions: keyed(item?.sizes ?? []),
      addonName: main?.name ?? ADDONS,
      addons: keyed(main?.options ?? []),
      otherGroups: rest,
      terminal_ids: item?.terminal_ids ?? [],
    });
  }, [status, item]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) {
    return (
      <Screen narrow header={<AppHeader title={itemId ? 'Edit Item' : 'Add Item'} back />}>
        <ListState loading={status !== 'error' && !(status === 'ready' && itemId && !item)} error={status === 'error' ? error : null} onRetry={load} empty={status === 'ready' && itemId && !item} art="plate" title="This item is no longer on the menu" />
      </Screen>
    );
  }

  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const portions = form.portions.filter((p) => p.name.trim() || p.price);
  const addons = form.addons.filter((a) => a.name.trim() || a.price);
  const portionsOk = portions.every((p) => p.name.trim() && p.price !== '' && Number(p.price) >= 0);
  const priceOk = form.open_price || portions.length > 0 || (form.price !== '' && Number(form.price) >= 0);
  const rateOk = !form.ownTax || (form.tax_rate !== '' && Number(form.tax_rate) >= 0 && Number(form.tax_rate) <= 100);
  const addonsOk = addons.every((a) => a.name.trim());
  const inCategory = items.filter((i) => i.category_id === form.category_id && i.id !== itemId).length + 1;

  // What still needs doing, and on which step.
  // A new dish may be given its Item ID; afterwards only an admin changes it (other files point at it).
  const code = form.code.trim().toUpperCase();
  const codeEditable = !item || isAdmin;
  const problem = !form.name.trim()
    ? ['details', 'Enter the item name.']
    : code && codeEditable && !CODE.test(code)
      ? ['details', 'An Item ID is 1 to 12 letters, digits, hyphens or underscores.']
    : !form.category_id
      ? ['details', 'Choose a category.']
      : !priceOk
        ? ['price', 'Enter the base price, or tick Open Price.']
        : !rateOk
          ? ['price', 'Enter a tax rate from 0 to 100.']
          : !portionsOk
            ? ['portions', 'Every portion needs a name and a price.']
            : !addonsOk
              ? ['addons', 'Every add-on needs a name.']
              : null;

  const save = async () => {
    if (problem) {
      setStep(problem[0]);
      return toast(problem[1], { icon: 'alert-circle-outline', tone: 'error' });
    }
    setBusy(true);
    try {
      const groups = addons.length ? [{ name: form.addonName || ADDONS, required: false, min: 0, max: 0, options: addons.map((a) => ({ name: a.name.trim(), price: Number(a.price) || 0 })) }] : [];
      const body = {
        name: form.name,
        description: form.description,
        category_id: form.category_id,
        position: form.position,
        veg: form.veg,
        available: form.available,
        image_id: form.image_id,
        open_price: form.open_price,
        sizes: form.open_price ? [] : portions.map((p) => ({ label: p.name.trim(), price: Number(p.price) })),
        price: form.open_price ? 0 : Number(form.price) || (portions.length ? Number(portions[portions.length - 1].price) : 0),
        tax_rate: form.ownTax ? Number(form.tax_rate) : null,
        tax_mode: form.ownTax ? (form.inclusive ? 'inclusive' : 'exclusive') : null,
        modifier_groups: [...groups, ...form.otherGroups],
        terminal_ids: form.terminal_ids,
        addonIds: form.addonIds,
        ...(code && codeEditable && code !== item?.code ? { code } : {}),
      };
      if (!item) body.customisations = [];
      const result = item ? await api(`/menu/items/${item.id}`, { method: 'PATCH', body }) : await api('/menu/items', { method: 'POST', body });
      toast(item ? `${result.item.name} saved` : `${result.item.name} added`, { tone: 'success' });
      await load();
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  const order = ['details', ...STEPS.map((s) => s.value)];
  const at = order.indexOf(step);
  const last = at === order.length - 1;
  const back = () => (at === 0 ? router.back() : setStep(order[at - 1]));
  const next = () => (last ? save() : setStep(order[at + 1]));
  const allTicked = terminals.length > 0 && terminals.every((k) => form.terminal_ids.includes(k.id));
  const tick = (id, on) => set({ terminal_ids: on ? [...form.terminal_ids, id] : form.terminal_ids.filter((x) => x !== id) });
  const defaultTerminal = terminals.find((k) => k.is_default);
  // Adding from inside a category: that category is the dish's, so it is not asked.
  const fromCategory = !item && params.category ? categories.find((c) => c.id === Number(params.category)) : null;

  // The dishes to pair with: the ticked ones first, then the rest in menu order.
  const words = pairQuery.trim().toLowerCase();
  const others = items.filter((i) => i.id !== itemId);
  const pairs = [...others.filter((i) => form.addonIds.includes(i.id)), ...others.filter((i) => !form.addonIds.includes(i.id))].filter((i) => !words || i.name.toLowerCase().includes(words) || i.code.toLowerCase().includes(words));
  const what = (text) => (
    <Txt color="textSecondary" style={{ paddingHorizontal: 4 }}>
      {text}
    </Txt>
  );

  return (
    <Screen
      narrow
      header={<AppHeader title={item ? 'Edit Item' : 'Add Item'} subtitle={item ? item.name : fromCategory ? `Adding to ${fromCategory.name}` : 'Enter item details one by one'} back />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={at === 0 ? 'Cancel' : 'Back'} variant="secondary" disabled={busy} onPress={back} style={{ paddingHorizontal: 24 }} />
          <Button title={last ? 'Save Item' : 'Next'} loading={busy && last} onPress={next} style={{ flex: 1 }} />
        </View>
      }
    >
      <StepChips steps={[{ value: 'details', label: 'Details' }, ...STEPS]} value={step} onChange={setStep} canOpen={(value, n) => !!item || n < at} />

      <View style={{ gap: 18, paddingTop: 12 }}>
        {step === 'details' ? (
          <>
            <PictureField imageId={form.image_id} onChange={(image_id) => set({ image_id })} icon={categoryIcon(categories.find((c) => c.id === form.category_id)?.name)} label="Add Image (Optional)" hint="Tap to upload or select image. JPG or PNG." />
            <TextField label="Item Name" value={form.name} onChangeText={(name) => set({ name })} placeholder="e.g. Classic Burger" autoCapitalize="words" maxLength={80} />
            <TextField
              label="Item ID"
              value={form.code}
              onChangeText={(value) => set({ code: value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })}
              placeholder="Made for you if empty"
              autoCapitalize="characters"
              maxLength={12}
              editable={codeEditable}
              hint={codeEditable ? 'Used in the menu file and in Goes Well With. 1 to 12 letters, digits, hyphens or underscores.' : 'Only an admin can change an Item ID.'}
            />
            <TextField label="Description" optional value={form.description} onChangeText={(description) => set({ description })} placeholder="e.g. Grilled, with mint" autoCapitalize="sentences" multiline maxLength={200} />
            {fromCategory ? null : <Choices label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} value={form.category_id} onChange={(category_id) => set({ category_id, position: items.filter((i) => i.category_id === category_id && i.id !== itemId).length + 1 })} />}
            <Choices label="Type" options={[{ value: true, label: 'Veg', left: <VegMark veg /> }, { value: false, label: 'Non-veg', left: <VegMark /> }]} value={form.veg} onChange={(veg) => set({ veg })} />
            <Group>
              <NumberRow label="Display Order" value={Math.min(form.position, inCategory)} min={1} max={inCategory} onChange={(position) => set({ position })} unit="1 is shown first" />
              <SwitchRow title={form.available ? 'Active' : 'Inactive'} text="Inactive items cannot be ordered" value={form.available} onChange={(available) => set({ available })} />
            </Group>
          </>
        ) : null}

        {step === 'price' ? (
          <>
            <TextField
              label="Base Price"
              prefix="₹"
              value={form.price}
              onChangeText={(price) => set({ price: onlyNumber(price) })}
              placeholder="180"
              keyboardType="decimal-pad"
              maxLength={8}
              editable={!form.open_price}
              hint={portions.length ? 'This item has portions; their prices are used (see Portions).' : undefined}
            />
            <Group>
              <Check label="Open Price" sub="Price can be entered at the time of ordering" checked={form.open_price} onChange={(open_price) => set({ open_price })} />
            </Group>
            <View style={{ gap: 10 }}>
              <Head title="Tax Configuration" icon="percent-outline" />
              <RadioCard title="Use Restaurant Tax" text={`GST (${tax.rate}%)`} selected={!form.ownTax} onPress={() => set({ ownTax: false })} />
              <RadioCard title="Custom Tax for this Item" text="Set specific tax for this item" selected={form.ownTax} onPress={() => set({ ownTax: true })} />
            </View>
            {form.ownTax ? (
              <>
                <TextField label="Tax rate (%)" icon="percent-outline" value={form.tax_rate} onChangeText={(tax_rate) => set({ tax_rate: onlyNumber(tax_rate) })} keyboardType="decimal-pad" maxLength={5} error={rateOk ? undefined : 'Enter a tax rate from 0 to 100.'} />
                <Group>
                  <SwitchRow title="Price includes tax" text={form.inclusive ? 'The guest pays the price shown' : 'Tax is added on top of the price'} value={form.inclusive} onChange={(inclusive) => set({ inclusive })} />
                </Group>
              </>
            ) : null}
          </>
        ) : null}

        {step === 'portions' ? (
          form.open_price ? (
            <Notice text="An open-price item has no portions: the price is entered when it is ordered." />
          ) : (
            <View style={{ gap: 12 }}>
              {what('Manage different portion sizes and prices.')}
              <PricedList rows={form.portions} onChange={(rows) => set({ portions: rows })} addLabel="Add Portion" namePlaceholder="e.g. Regular" max={6} />
            </View>
          )
        ) : null}

        {step === 'addons' ? (
          <View style={{ gap: 12 }}>
            {what('Optional items that can be added with this item.')}
            <PricedList rows={form.addons} onChange={(rows) => set({ addons: rows })} addLabel="Add an Add-on" namePlaceholder="e.g. Extra Cheese" max={20} />
            {form.otherGroups.length ? <Notice text={`This item also has ${form.otherGroups.length} older add-on group${form.otherGroups.length === 1 ? '' : 's'}. They stay as they are.`} /> : null}
          </View>
        ) : null}

        {step === 'pairs' ? (
          <View style={{ gap: 12 }}>
            <Txt color="textSecondary" style={{ paddingHorizontal: 4 }}>
              Dishes the waiter is offered with this one when it is ordered.{' '}
              <Txt weight={600}>{form.addonIds.length ? `${form.addonIds.length} selected.` : 'None selected: nothing is suggested with this dish.'}</Txt>
            </Txt>
            <SearchField value={pairQuery} onChangeText={setPairQuery} placeholder="Search dishes" />
            {pairs.length === 0 ? (
              <Small center style={{ paddingVertical: 14 }}>
                {others.length ? 'No dish matches.' : 'Add more dishes to the menu first.'}
              </Small>
            ) : (
              <Group inset={56}>
                {pairs.map((i) => (
                  <Check
                    key={i.id}
                    label={i.name}
                    sub={[categories.find((c) => c.id === i.category_id)?.name, i.code].filter(Boolean).join(' · ')}
                    checked={form.addonIds.includes(i.id)}
                    onChange={(on) => set({ addonIds: on ? [...form.addonIds, i.id] : form.addonIds.filter((x) => x !== i.id) })}
                  />
                ))}
              </Group>
            )}
          </View>
        ) : null}

        {step === 'terminals' ? (
          <View style={{ gap: 12 }}>
            {what('Select the kitchens that cook this item. Usually one; its ticket shows at every kitchen ticked.')}
            <Group inset={56}>
              <Check label="All Kitchens" checked={allTicked} onChange={(on) => set({ terminal_ids: on ? terminals.map((k) => k.id) : [] })} />
              {terminals.map((k) => (
                <Check key={k.id} label={k.name} checked={form.terminal_ids.includes(k.id)} onChange={(on) => tick(k.id, on)} />
              ))}
            </Group>
            {form.terminal_ids.length === 0 ? <Small style={{ paddingHorizontal: 8 }}>None ticked: the item is cooked at {defaultTerminal?.name ?? 'the main kitchen'}.</Small> : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
