import { Children, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useTheme, fonts } from '../theme';
import { usePrices } from '../lib/prices';
import { useMenu, defaultSize, priceFor } from '../store/menu';
import { useDraft } from '../store/draft';
import { money } from '../lib/format';
import { useTablet } from '../lib/tablet';
import { BottomSheet, useSheetTyping } from './BottomSheet';
import { Txt, Title } from './Txt';
import { Chip } from './Chip';
import { Button } from './Button';
import { Stepper } from './Stepper';
import { TextField } from './TextField';
import { VegMark } from './VegMark';
import { Glyph } from './Glyph';
import { CodeChip } from './Kit';
import { Box } from './Lists';
import { Notice } from './Feedback';
import { SheetField, SheetSummary, SummaryTag, NotWhileTyping } from './TypingField';

// What a new order line looks like for a menu item. `addons` are the paid extras picked from the
// dish's add-on groups: [{ group, name, price }]; their prices are part of the unit price.
// An open-price dish has no menu price: openPrice is the price typed in for it.
export const lineFor = (item, { size = defaultSize(item), qty = 1, addons = [], openPrice } = {}) => ({
  itemId: item.id,
  name: item.name,
  code: item.code,
  veg: item.veg,
  size,
  qty,
  unitPrice: (item.open_price ? Number(openPrice) || 0 : priceFor(item, size)) + addons.reduce((sum, a) => sum + (Number(a.price) || 0), 0),
  openPrice: item.open_price ? Number(openPrice) || 0 : undefined,
  customisations: [],
  addons,
  note: '',
  allergyNote: '',
});

// How many options a group needs at least, and allows at most.
const groupMin = (group) => Math.max(Number(group.min) || 0, group.required ? 1 : 0);
const groupMax = (group) => (Number(group.max) > 0 ? Number(group.max) : (group.options || []).length);
// True when the dish can be added with one tap: no add-on group insists on a choice.
export const quickAddable = (item) => !item.open_price && (item.modifier_groups || []).every((g) => groupMin(g) === 0);

// Offered on every dish on top of its own chips: pack this one to take away.
const EXTRA_CHIPS = ['Parcel'];

// The dish sheet: size, quantity, customisation chips, note, allergy and "goes well with" add-ons.
//   item      the menu item to show (null keeps the sheet closed)
//   line      the order line being edited; leave out when adding a new dish
//   onSubmit  given when editing a dish already sent to the kitchen: receives the choices and
//             saves them on the server. Without it the sheet works on the unsent draft.
// Closing by scrim or swipe changes nothing. onDone(message, { id, name, qty }) runs after Add / Update.
export function ItemSheet({ item, line, onClose, onDone, onSubmit }) {
  const t = useTheme();
  const prices = usePrices();
  const tablet = !!useTablet();
  const menuItems = useMenu((s) => s.items);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [customisations, setCustomisations] = useState([]);
  const [note, setNote] = useState('');
  const [allergyNote, setAllergyNote] = useState('');
  const [allergyUp, setAllergyUp] = useState(false); // being typed in: the note waits under it
  const [addedAddons, setAddedAddons] = useState([]);
  const [picked, setPicked] = useState([]); // paid add-ons: [{ group, name, price }]
  const [typed, setTyped] = useState(''); // the price of an open-price dish

  // Fill the sheet each time it opens: from the line when editing, else the item's defaults.
  useEffect(() => {
    if (!item) return;
    setSize(line?.size ?? defaultSize(item));
    setQty(line?.qty ?? 1);
    setCustomisations(line?.customisations ?? []);
    setNote(line?.note ?? '');
    setAllergyNote(line?.allergyNote ?? '');
    setAddedAddons([]);
    setPicked(line?.addons ?? []);
    setTyped(line?.openPrice ? String(line.openPrice) : '');
  }, [item, line]);

  if (!item) return null;

  // A dish already sent keeps the add-ons it was sent with: they are shown, not changed, here.
  const groups = onSubmit ? [] : item.modifier_groups || [];
  const extras = picked.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
  const base = item.open_price ? Number(typed) || 0 : priceFor(item, size);
  const unitPrice = base + (onSubmit ? (line?.addonsTotal ?? 0) : extras);
  const needsPrice = item.open_price && !onSubmit && !(Number(typed) > 0);
  const chips = [...item.customisations, ...EXTRA_CHIPS];
  const pickedIn = (group) => picked.filter((a) => a.group === group.name);
  const missing = groups.find((g) => pickedIn(g).length < groupMin(g));
  const pick = (group, option) =>
    setPicked((list) => {
      const mine = list.filter((a) => a.group === group.name);
      if (mine.some((a) => a.name === option.name)) return list.filter((a) => !(a.group === group.name && a.name === option.name));
      const entry = {
        group: group.name,
        name: option.name,
        price: Number(option.price) || 0,
      };
      const max = groupMax(group);
      // One allowed: tapping another swaps it. More allowed: the choice is simply refused past the limit.
      if (max === 1) return [...list.filter((a) => a.group !== group.name), entry];
      return mine.length >= max ? list : [...list, entry];
    });
  // Add-ons go into the unsent draft, so they are not offered while editing a dish already sent.
  // (A dish that insists on a paid choice of its own cannot be added with one tap, so it is not offered.)
  const addons = onSubmit ? [] : item.addon_ids.map((id) => menuItems.find((m) => m.id === id)).filter((m) => m?.available && quickAddable(m));

  const toggle = (chip) => setCustomisations((list) => (list.includes(chip) ? list.filter((c) => c !== chip) : [...list, chip]));

  const submit = () => {
    // Add-ons are kept in the order the dish lists them, so the same choice always reads the same.
    const addons = groups.flatMap((g) =>
      (g.options || [])
        .filter((o) => pickedIn(g).some((a) => a.name === o.name))
        .map((o) => ({
          group: g.name,
          name: o.name,
          price: Number(o.price) || 0,
        })),
    );
    const chosen = {
      ...lineFor(item, { size, qty, addons, openPrice: typed }),
      // keep the item's own chip order so the kitchen always reads them the same way
      customisations: chips.filter((c) => customisations.includes(c)),
      note: note.trim(),
      allergyNote: allergyNote.trim(),
    };
    if (onSubmit) {
      onSubmit(chosen);
      return onClose();
    }
    if (line) useDraft.getState().updateLine(line.key, chosen);
    else useDraft.getState().addLine(chosen);
    onDone?.(line ? 'Updated' : 'Added', { id: item.id, name: item.name, qty });
    onClose();
  };

  const sizes = !item.open_price && item.sizes.length > 0;
  const blocked = needsPrice || !!missing;

  return (
    <BottomSheet
      visible
      onClose={onClose}
      divided
      docked
      width={560}
      // While the keyboard is up (board 2b2) the choices above the notes fold into this one row.
      summary={
        <SheetSummary
          lead={sizes && size ? <SummaryTag text={size} /> : null}
          title={[...picked.map((a) => a.name), ...customisations].join(' · ') || 'No customisation'}
          line={[prices.show && !needsPrice ? `${money(unitPrice)} each` : null, [sizes ? 'Size' : null, groups.length ? 'add-ons' : null, 'customisation'].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(' · ')
            .replace(/^./, (c) => c.toUpperCase())}
        />
      }
      title={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <VegMark veg={item.veg} size={18} />
          <Title accessibilityRole="header" style={{ flex: 1 }}>
            {item.name}
          </Title>
          <CodeChip code={item.code} />
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: tablet ? 110 : 100 }}>
            <Stepper tall value={qty} onChange={setQty} name="servings" />
          </View>
          <Button
            title={needsPrice ? 'Enter the Price' : missing ? `Choose ${missing.name}` : line ? 'Update' : 'Add to Order'}
            amount={blocked || !prices.show ? undefined : money(unitPrice * qty)}
            disabled={blocked}
            onPress={submit}
            style={{ flex: 1, paddingHorizontal: 10 }}
          />
        </View>
      }
    >
      {item.open_price && !onSubmit ? (
        <TextField
          label="Price"
          icon="cash"
          value={typed}
          onChangeText={(v) => setTyped(v.replace(/[^0-9.]/g, ''))}
          placeholder="Enter the price"
          hint="This dish has no fixed price: the price is entered when it is ordered."
          keyboardType="decimal-pad"
          maxLength={8}
        />
      ) : null}

      <NotWhileTyping>
        {sizes ? (
          <View style={{ gap: 10 }}>
            <Part title="Size" hint="Pick one" />
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {item.sizes.map((s) => (
                <Size key={s.label} label={s.label} price={prices.show ? money(s.price) : null} selected={s.label === size} onPress={() => setSize(s.label)} />
              ))}
            </View>
          </View>
        ) : null}

        {groups.map((group) => {
          const min = groupMin(group);
          const max = groupMax(group);
          const mine = pickedIn(group);
          const short = mine.length < min;
          return (
            <View key={group.name}>
              <Part
                title={`${group.name}${min > 0 ? ' *' : ''}`}
                hint={min > 0 && max === 1 ? 'Choose one' : min > 0 ? `Choose ${min === max ? min : `${min} to ${max}`}` : max === 1 ? 'Optional, one' : `Optional, up to ${max}`}
                short={short}
              />
              {(group.options || []).map((option, index) => (
                <View key={option.name}>
                  {index > 0 ? <View style={{ height: 1, backgroundColor: t.c.line }} /> : null}
                  <Option
                    label={option.name}
                    price={Number(option.price) > 0 && prices.show ? `+${money(option.price)}` : null}
                    one={max === 1}
                    selected={mine.some((a) => a.name === option.name)}
                    onPress={() => pick(group, option)}
                  />
                </View>
              ))}
            </View>
          );
        })}
        {onSubmit && line?.addons?.length ? <Notice text={`Add-ons sent with this dish: ${line.addons.map((a) => a.name).join(', ')}. To change them, remove the dish and add it again.`} /> : null}

        <View style={{ gap: 10 }}>
          <Part title="Customisation" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chips.map((c) => (
              <Chip key={c} label={c} icon={c === 'Parcel' ? 'bag' : undefined} selected={customisations.includes(c)} onPress={() => toggle(c)} />
            ))}
          </View>
        </View>
      </NotWhileTyping>

      <Beside turned={allergyUp}>
        <SheetField icon="note" value={note} onChangeText={setNote} placeholder="Add a note for the kitchen" label="Note for the kitchen" maxLength={200} hint="The kitchen sees this on the ticket." />
        <SheetField
          icon="alert"
          danger
          value={allergyNote}
          onChangeText={setAllergyNote}
          placeholder="Allergy, if any"
          label="Allergy"
          maxLength={80}
          hint="Kitchen sees this in red on the ticket."
          picks={['Peanuts', 'Dairy', 'Gluten', 'Egg', 'Shellfish']}
          onOpen={setAllergyUp}
        />
      </Beside>

      <NotWhileTyping>
        {addons.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Part title="Goes well with" />
            <Across share={tablet && addons.length === 3}>
              {addons.map((addon) => {
                const added = addedAddons.includes(addon.id);
                return (
                  <View
                    key={addon.id}
                    style={[
                      {
                        ...(tablet && addons.length === 3 ? { flex: 1 } : { width: tablet ? 164 : 128 }),
                        gap: 8,
                        padding: 10,
                        borderRadius: 18,
                        backgroundColor: t.c.background,
                      },
                      t.edge,
                      t.outline,
                    ]}
                  >
                    <View>
                      <Txt size={14} weight={600} numberOfLines={1}>
                        {addon.name}
                      </Txt>
                      {prices.show ? (
                        <Txt size={12} weight={500} color="textSecondary" tabular>
                          {money(addon.price)}
                        </Txt>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => {
                        useDraft.getState().addLine(lineFor(addon));
                        setAddedAddons((ids) => [...ids, addon.id]);
                      }}
                      disabled={added}
                      accessibilityRole="button"
                      accessibilityLabel={added ? `${addon.name} added` : `Add ${addon.name}`}
                      accessibilityState={{ disabled: added }}
                      style={({ pressed }) => [
                        {
                          height: 40,
                          borderRadius: 12,
                          flexDirection: 'row',
                          gap: 6,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: added ? t.c.successTint : pressed ? t.c.fill : t.c.card,
                        },
                        added ? null : t.edge,
                        t.outline,
                      ]}
                    >
                      {added ? <Glyph name="check" size={14} color="successText" /> : null}
                      <Txt size={13} weight={600} color={added ? 'successText' : 'link'}>
                        {added ? 'Added' : '+ Add'}
                      </Txt>
                    </Pressable>
                  </View>
                );
              })}
            </Across>
          </View>
        ) : null}
      </NotWhileTyping>
    </BottomSheet>
  );
}

// The two fields stand beside each other on a tablet; one under the other on a phone, and while one of
// them is typed in.
//   turned   the second one stands first (only drawn that way round, so it keeps the keyboard)
function Beside({ turned, children }) {
  const tablet = !!useTablet();
  const typing = useSheetTyping();
  const row = !typing && tablet;
  return (
    <View style={{ flexDirection: row ? 'row' : turned ? 'column-reverse' : 'column', gap: row ? 10 : typing ? 12 : 8 }}>
      {Children.map(children, (child) => (
        <View style={row ? { flex: 1, minWidth: 0 } : null}>{child}</View>
      ))}
    </View>
  );
}

// A row of cards that share the sheet's width, or run off its side.
function Across({ share, children }) {
  const pad = useTablet() ? 24 : 20;
  if (share) return <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 8 }}>
      {children}
    </ScrollView>
  );
}

// The name of a part of the sheet, with what it asks for on the right: Size … Pick one.
function Part({ title, hint, short }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <Txt size={15} weight={600} style={{ flex: 1 }}>
        {title}
      </Txt>
      {hint ? (
        <Txt size={12} weight={short ? 600 : 500} color={short ? 'errorText' : 'textSecondary'}>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

// One portion of the dish: Half ₹220. The chosen one is peach with an orange edge.
function Size({ label, price, selected, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={price ? `${label}, ${price}` : label}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? t.c.primary : t.c.cardLine,
          backgroundColor: selected ? t.c.primaryTint : pressed ? t.c.fill : t.c.card,
        },
        t.outline,
      ]}
    >
      <Txt size={14} weight={600}>
        {label}
      </Txt>
      {price ? (
        <Txt size={13} weight={selected ? 600 : 500} color={selected ? 'orangeInk' : 'textSecondary'} tabular>
          {price}
        </Txt>
      ) : null}
    </Pressable>
  );
}

// One add-on: a tick box, or a round mark when only one of the group can be chosen.
function Option({ label, price, one, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={one ? 'radio' : 'checkbox'}
      accessibilityLabel={price ? `${label}, ${price}` : label}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 48,
        paddingVertical: 8,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Box checked={selected} round={one} />
      <Txt size={14} weight={500} style={{ flex: 1 }}>
        {label}
      </Txt>
      {price ? (
        <Txt size={13} weight={500} color="textSecondary" tabular>
          {price}
        </Txt>
      ) : null}
    </Pressable>
  );
}

// A grey line to write in, with its drawing: a note for the kitchen, an allergy.
export function NoteField({ icon, value, onChangeText, placeholder, label, maxLength, low }) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: low ? 44 : 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          backgroundColor: t.c.fill,
        },
        t.outline,
      ]}
    >
      <Glyph name={icon} size={18} color="textSecondary" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.c.textSecondary}
        accessibilityLabel={label}
        autoCapitalize="sentences"
        maxLength={maxLength}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 44,
          fontFamily: fonts[500],
          fontSize: t.text(14).fontSize,
          color: t.c.text,
          ...Platform.select({ web: { outlineStyle: 'none' } }),
        }}
      />
    </View>
  );
}
