import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme, fonts } from '../../../../src/theme';
import { Press } from '../../../../src/theme/motion';
import { STARTER_MENUS } from '../../../../src/lib/starterMenus';
import { dishCount, dishKey, menuFrom, menuProblem, newOwn, priceOf, withRoom } from '../../../../src/lib/setup';
import { useAcross } from '../../../../src/lib/across';
import { money, plural } from '../../../../src/lib/format';
import { useSetup } from '../../../../src/store/setup';
import { useMenuAdmin } from '../../../../src/store/menu';
import { toast } from '../../../../src/store/toast';
import { Block, SmallField, StepPage, useStepDraft, useWide } from '../../../../src/components/SetupPage';
import { AddLine, Chips } from '../../../../src/components/DeskForm';
import { IconTile, Segments } from '../../../../src/components/Kit';
import { TextField } from '../../../../src/components/TextField';
import { VegMark } from '../../../../src/components/VegMark';
import { ListRow } from '../../../../src/components/Rows';
import { Group } from '../../../../src/components/Card';
import { Button } from '../../../../src/components/Button';
import { Glyph } from '../../../../src/components/Glyph';
import { Small, Txt } from '../../../../src/components/Txt';

const empty = () => ({ prices: {}, own: [newOwn()] });
const low = (text) => text.trim().toLowerCase();

// Step 3: the dishes. Common ones only need a price; others are typed; a long menu comes from a file.
export default function MenuStep() {
  const router = useRouter();
  const across = useAcross();
  const wide = useWide();
  const { data, form, set, begin } = useStepDraft(empty);
  const save = useSetup((s) => s.save);
  const { items, categories, load } = useMenuAdmin();
  const [way, setWay] = useState('common');
  const [list, setList] = useState(STARTER_MENUS[0].key);
  useEffect(() => {
    load();
  }, [load]);

  const typed = menuFrom(form, STARTER_MENUS);
  const count = dishCount(typed);
  const wrong = menuProblem(form);
  const there = data.categories.filter((c) => c.dishes > 0);
  // The price of a dish that is on the menu already.
  const held = (category, name) => {
    const at = categories.find((c) => low(c.name) === low(category));
    return items.find((i) => i.category_id === at?.id && low(i.name) === low(name))?.price ?? null;
  };

  const onSave = async () => {
    const now = await save('POST', '/menu', { categories: typed });
    begin(empty());
    load();
    toast(`${plural(now.added, 'dish', 'dishes')} added to the menu${now.skipped ? `, ${now.skipped} already there` : ''}`, { tone: 'success' });
    return now;
  };

  return (
    <StepPage
      step="menu"
      sub="Give your dishes a price. Photos, sizes and add-ons can come later, under More, Menu."
      changed={count > 0 || !!wrong}
      problem={wrong ?? (count ? null : 'Type a price beside at least one dish')}
      note={count ? `${plural(count, 'dish', 'dishes')} to add` : null}
      onSave={onSave}
    >
      {there.length ? (
        <Group>
          <ListRow
            left={<IconTile glyph="menu-card" size={44} />}
            title={`${plural(there.reduce((n, c) => n + c.dishes, 0), 'dish', 'dishes')} on the menu`}
            sub={there.map((c) => `${c.name} ${c.dishes}`).join(', ')}
            chevron
            label="Open the menu to change its dishes"
            onPress={() => across('/more/menu')}
          />
        </Group>
      ) : null}
      <Segments tall options={[{ value: 'common', label: 'Suggested' }, { value: 'own', label: 'Your own' }, { value: 'file', label: 'From a file' }]} value={way} onChange={setWay} />
      {way === 'file' ? (
        <Block title="Bring in the whole menu at once" text="From an Excel or CSV list: categories, dishes and prices, with sizes and add-ons if you have them. You see every row before anything is saved.">
          <Button title="Go to the import" icon="tray-arrow-up" variant="tint" onPress={() => router.push('/setting-up/menu/import')} style={{ alignSelf: wide ? 'flex-start' : 'stretch', paddingHorizontal: 26 }} />
        </Block>
      ) : way === 'common' ? (
        <Common list={STARTER_MENUS.find((l) => l.key === list)} onList={setList} prices={form.prices} held={held} onPrice={(key, text) => set({ prices: { ...form.prices, [key]: text } })} />
      ) : (
        <Own own={form.own} known={categories.map((c) => c.name)} onChange={(own) => set({ own })} />
      )}
    </StepPage>
  );
}

// The price of a dish. The keyboard's Next key goes to the dish below.
const Price = ({ value, onChange, name, field, onNext, width = 104 }) => (
  <SmallField
    ref={field}
    left="₹"
    value={value}
    onChangeText={(text) => onChange(text.replace(/[^0-9.]/g, ''))}
    wrong={!!value.trim() && priceOf(value) === null}
    keyboardType="decimal-pad"
    inputMode="decimal"
    maxLength={9}
    returnKeyType={onNext ? 'next' : 'done'}
    submitBehavior={onNext ? 'submit' : 'blurAndSubmit'}
    onSubmitEditing={onNext}
    accessibilityLabel={`Price of ${name}`}
    style={{ width }}
  />
);

function Common({ list, onList, prices, held, onPrice }) {
  const t = useTheme();
  const wide = useWide();
  const fields = useRef({});
  const keys = list.categories.flatMap((c) => c.dishes.filter((d) => held(c.name, d.name) === null).map((d) => dishKey(list.key, c.name, d.name)));
  return (
    <>
      <View style={{ gap: 12 }}>
        <Chips round label="Kind of dishes" options={STARTER_MENUS.map((l) => ({ value: l.key, label: l.name }))} value={list.key} onChange={onList} />
        <Small style={{ paddingHorizontal: 4 }}>A dish goes on your menu when you type its price. Leave the others empty.</Small>
      </View>
      {list.categories.map((c) => (
        <Block key={c.name} title={c.name} gap={8}>
          <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: 36 } : null}>
            {c.dishes.map((d, i) => {
              const key = dishKey(list.key, c.name, d.name);
              const now = held(c.name, d.name);
              const next = keys[keys.indexOf(key) + 1];
              return (
                <View key={d.name} style={{ width: wide ? '47%' : undefined, flexGrow: wide ? 1 : 0, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i > (wide ? 1 : 0) ? 1 : 0, borderTopColor: t.c.line }}>
                  <VegMark veg={d.veg} />
                  <Txt size={15} weight={500} style={{ flex: 1, minWidth: 0 }}>{d.name}</Txt>
                  {now === null ? (
                    <Price name={d.name} value={prices[key] ?? ''} onChange={(text) => onPrice(key, text)} field={(el) => { fields.current[key] = el; }} onNext={next ? () => fields.current[next]?.focus() : undefined} />
                  ) : (
                    <Small tabular color="successText" weight={600}>On the menu, {money(now)}</Small>
                  )}
                </View>
              );
            })}
            {wide && c.dishes.length % 2 ? <View style={{ width: '47%', flexGrow: 1 }} /> : null}
          </View>
        </Block>
      ))}
    </>
  );
}

function Own({ own, known, onChange }) {
  const t = useTheme();
  const wide = useWide();
  const change = (i, changes) => onChange(own.map((c, n) => (n === i ? { ...c, ...changes } : c)));
  const dish = (i, j, changes) => change(i, { dishes: withRoom(own[i].dishes.map((d, n) => (n === j ? { ...d, ...changes } : d))) });
  return (
    <>
      {own.map((c, i) => (
        <Block key={i}>
          <TextField label="Category" value={c.category} onChangeText={(category) => change(i, { category })} placeholder={known.length ? `e.g. ${known[0]}, or a new one` : 'e.g. Starters'} autoCapitalize="words" maxLength={40} />
          <View style={{ gap: 8 }}>
            <Small>Dishes. Tap the mark to change a dish to non-veg.</Small>
            {c.dishes.map((d, j) => {
              const name = d.name.trim() || 'this dish';
              return (
                <View key={j} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Press onPress={() => dish(i, j, { veg: !d.veg })} accessibilityRole="button" accessibilityLabel={`${d.veg ? 'Veg' : 'Non-veg'}. Change ${name} to ${d.veg ? 'non-veg' : 'veg'}`} style={({ pressed, hovered }) => [{ width: 48, height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed || hovered ? t.c.fill2 : t.c.fill }, t.outline]}>
                    <VegMark veg={d.veg} size={18} />
                  </Press>
                  <SmallField value={d.name} onChangeText={(text) => dish(i, j, { name: text })} placeholder="Name of the dish" autoCapitalize="words" maxLength={80} accessibilityLabel={`Name of dish ${j + 1}`} style={{ flex: 1, minWidth: 0 }} words={wide ? null : { fontFamily: fonts[500], fontSize: t.text(15).fontSize }} />
                  <Price name={name} value={d.price} onChange={(price) => dish(i, j, { price })} width={wide ? 104 : 84} />
                </View>
              );
            })}
          </View>
          {own.length > 1 ? (
            <Press onPress={() => onChange(own.filter((_, n) => n !== i))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${c.category.trim() || 'this category'} and what you typed in it`} style={{ alignSelf: 'flex-start', minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Glyph name="trash" size={16} color="errorText" />
              <Txt size={14} weight={600} color="errorText">Remove this category</Txt>
            </Press>
          ) : null}
        </Block>
      ))}
      <AddLine title="Add another category" onPress={() => onChange([...own, newOwn()])} />
    </>
  );
}
