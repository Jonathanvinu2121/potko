import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { Press } from '../../../src/theme/motion';
import { KITCHEN_NAMES, dropKitchen, kitchensProblem, moveCategory, startKitchens } from '../../../src/lib/setup';
import { plural } from '../../../src/lib/format';
import { useSetup } from '../../../src/store/setup';
import { Block, StepPage, useStepDraft, useWide } from '../../../src/components/SetupPage';
import { Chips } from '../../../src/components/DeskForm';
import { TextField } from '../../../src/components/TextField';
import { Notice } from '../../../src/components/Feedback';
import { Button } from '../../../src/components/Button';
import { Glyph } from '../../../src/components/Glyph';
import { Label, Small, Txt } from '../../../src/components/Txt';

const from = (data) => ({ kitchens: startKitchens(data) });

// Step 4: the kitchens, and which of them cooks what.
export default function KitchensStep() {
  const t = useTheme();
  const router = useRouter();
  const wide = useWide();
  const { data, form, set, changed, begin } = useStepDraft(from);
  const save = useSetup((s) => s.save);
  const { kitchens } = form;
  const several = kitchens.length > 1;
  const called = (k) => k.name.trim() || 'No name yet';
  const spare = KITCHEN_NAMES.filter((name) => !kitchens.some((k) => k.name.trim().toLowerCase() === name.toLowerCase()));
  const add = (name) => set({ kitchens: [...kitchens, { id: null, name, home: false, categories: [] }] });

  const onSave = async () => {
    const now = await save('PUT', '/kitchens', { kitchens: kitchens.map(({ id, name, categories }) => ({ id: id ?? undefined, name, categories })) });
    begin(from(now));
    return now;
  };

  return (
    <StepPage step="kitchens" sub="Every dish is cooked in one kitchen, and its ticket (KOT) goes to the screen there." changed={changed.length > 0} problem={kitchensProblem(kitchens)} onSave={onSave}>
      <Block title="Your kitchens" text="One is enough for many restaurants. Add another where a different team cooks, like a tandoor or a bar.">
        <View style={{ gap: 10 }}>
          {kitchens.map((k, i) => (
            <View key={k.id ?? `new-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TextField icon="chef-hat" value={k.name} onChangeText={(name) => set({ kitchens: kitchens.map((x, n) => (n === i ? { ...x, name } : x)) })} placeholder="e.g. Tandoor" accessibilityLabel={`Name of kitchen ${i + 1}`} autoCapitalize="words" maxLength={40} autoFocus={!k.id && !k.name} style={{ flex: 1, maxWidth: wide ? 420 : undefined }} />
              {several && !k.home ? (
                <Press onPress={() => set({ kitchens: dropKitchen(kitchens, i) })} accessibilityRole="button" accessibilityLabel={`Remove ${called(k)}`} style={({ pressed, hovered }) => [{ width: t.d.control, height: t.d.control, borderRadius: t.radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed || hovered ? t.c.errorTint : t.c.fill }, t.outline]}>
                  <Glyph name="trash" size={19} color="errorText" />
                </Press>
              ) : several ? <View style={{ width: t.d.control }} /> : null}
            </View>
          ))}
        </View>
        {kitchens.length < 12 ? (
          <View style={{ gap: 10 }}>
            <Label>Add a kitchen</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[...spare, null].map((name) => (
                <Press key={name ?? 'other'} onPress={() => add(name ?? '')} accessibilityRole="button" accessibilityLabel={name ? `Add ${name}` : 'Add a kitchen with another name'} style={({ pressed, hovered }) => [{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 14, borderRadius: 14, borderWidth: 1, borderColor: hovered ? t.c.chair : t.c.cardLine, backgroundColor: pressed ? t.c.fill : t.c.card }, t.outline]}>
                  <Glyph name="plus" size={15} color="primary" />
                  <Txt size={14} weight={600}>{name ?? 'Another'}</Txt>
                </Press>
              ))}
            </View>
          </View>
        ) : null}
      </Block>

      {!data.categories.length ? (
        <Notice title="The menu is empty" text={`Come back here once it has dishes, to say which kitchen cooks what. Until then everything goes to ${called(kitchens.find((k) => k.home) ?? kitchens[0])}.`}>
          <Button title="Go to the menu" variant="secondary" small onPress={() => router.dismissTo('/setting-up/menu')} style={{ alignSelf: 'flex-start', marginTop: 10, minWidth: 150 }} />
        </Notice>
      ) : several ? (
        <Block title="What is cooked where" gap={0}>
          {data.categories.map((c, i) => {
            const at = Math.max(0, kitchens.findIndex((k) => k.categories.includes(c.id)));
            return (
              <View key={c.id} style={{ gap: 10, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line, ...(wide ? { flexDirection: 'row', alignItems: 'center' } : null) }}>
                <View style={wide ? { width: 220, gap: 1 } : { flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <Txt size={15} weight={600} style={{ flexShrink: 1 }}>{c.name}</Txt>
                  <Small tabular>{plural(c.dishes, 'dish', 'dishes')}</Small>
                </View>
                <View style={wide ? { flex: 1, minWidth: 0 } : null}>
                  <Chips label={`${c.name} is cooked in`} options={kitchens.map((k, n) => ({ value: n, label: called(k) }))} value={at} onChange={(n) => (n === at ? null : set({ kitchens: moveCategory(kitchens, c.id, n) }))} />
                </View>
              </View>
            );
          })}
        </Block>
      ) : (
        <Notice icon="chef-hat" text={`${called(kitchens[0])} cooks the whole menu. Add a second kitchen above to share it out.`} />
      )}
    </StepPage>
  );
}
