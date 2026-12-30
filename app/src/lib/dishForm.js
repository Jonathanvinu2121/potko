// The form of a dish, the same on a phone and on a desktop: what it starts with, what is still wrong
// with it, and what is sent to the server.

// The same rule as the server and the menu file.
export const CODE = /^[A-Z0-9_-]{1,12}$/;
export const ADDONS = 'Add-ons';
export const onlyNumber = (text) => text.replace(/[^0-9.]/g, '');
export const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z0-9_-]/g, '');

// The add-ons are one simple list (the design). Older dishes may have had several groups: the
// first is edited here, the others are kept as they were.
const splitGroups = (groups = []) => ({ main: groups[0] ?? null, rest: groups.slice(1) });

//   item      the dish, or null for a new one;  category  the category it starts in
export function startDish({ item, category, items, tax }) {
  const inCategory = items.filter((i) => i.category_id === category);
  const { main, rest } = splitGroups(item?.modifier_groups);
  let n = 0;
  const keyed = (list) => list.map((r) => ({ key: `k${(n += 1)}`, name: r.name ?? r.label, price: r.price === undefined || r.price === null ? '' : String(r.price) }));
  return {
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
  };
}

export const filled = (rows) => rows.filter((r) => r.name.trim() || r.price);

// What still needs doing, and on which step: [step, words], or null.
//   codeEditable  a new dish may be given its Item ID; afterwards only an admin changes it
export function dishProblems(form, codeEditable) {
  const out = [];
  const code = form.code.trim().toUpperCase();
  const portions = filled(form.portions);
  if (!form.name.trim()) out.push(['details', 'Enter the item name.']);
  if (code && codeEditable && !CODE.test(code)) out.push(['details', 'An Item ID is 1 to 12 letters, digits, hyphens or underscores.']);
  if (!form.category_id) out.push(['details', 'Choose a category.']);
  if (!form.open_price && !portions.length && !(form.price !== '' && Number(form.price) >= 0)) out.push(['price', 'Enter the base price, or tick Open Price.']);
  if (form.ownTax && !rateOk(form)) out.push(['price', 'Enter a tax rate from 0 to 100.']);
  if (!form.open_price && !portions.every((p) => p.name.trim() && p.price !== '' && Number(p.price) >= 0)) out.push(['portions', 'Every portion needs a name and a price.']);
  if (!filled(form.addons).every((a) => a.name.trim())) out.push(['addons', 'Every add-on needs a name.']);
  return out;
}
export const rateOk = (form) => !form.ownTax || (form.tax_rate !== '' && Number(form.tax_rate) >= 0 && Number(form.tax_rate) <= 100);

export function dishBody(form, item, codeEditable) {
  const portions = filled(form.portions);
  const addons = filled(form.addons);
  const code = form.code.trim().toUpperCase();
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
  return body;
}

// The kitchens that cook a dish: its own, or the default one.
export const kitchensOf = (item, terminals) => {
  const at = item.terminal_ids?.length ? item.terminal_ids : [terminals.find((k) => k.is_default)?.id];
  return at.map((id) => terminals.find((k) => k.id === id)).filter(Boolean);
};
// "Main Kitchen", "Tandoor +1", for all the dishes of a category together.
export const kitchenWords = (items, terminals) => {
  const names = [...new Set(items.flatMap((i) => kitchensOf(i, terminals).map((k) => k.name)))];
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? 'No dishes yet');
};
