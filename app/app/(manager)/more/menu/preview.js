import { useEffect } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../../../src/store/auth';
import { useDesk } from '../../../../src/lib/desk';
import { useLive } from '../../../../src/store/live';
import { useMenuAdmin } from '../../../../src/store/menu';
import { money } from '../../../../src/lib/format';
import { categoryIcon } from '../../../../src/lib/categoryIcon';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, Small, Title } from '../../../../src/components/Txt';
import { Card, Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { Button } from '../../../../src/components/Button';
import { Picture } from '../../../../src/components/Picture';
import { VegMark } from '../../../../src/components/VegMark';
import { ListState } from '../../../../src/components/Feedback';

// One row of the preview: a label on the left, its values on the right.
function Block({ label, rows }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 16 }}>
      <Txt weight={600} style={{ width: 104 }}>
        {label}
      </Txt>
      <View style={{ flex: 1, gap: 2 }}>
        {rows.map(([name, value], n) => (
          <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Txt color="textSecondary" style={{ flex: 1 }}>
              {name}
            </Txt>
            {value !== undefined ? (
              <Txt weight={500} tabular>
                {value}
              </Txt>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

// Item Preview: everything about one dish, view only. "Edit" opens the dish form. On a desktop the
// form itself shows the dish as the waiter sees it, so that opens.
export default function ItemPreview() {
  const id = Number(useLocalSearchParams().id);
  return useDesk() ? <Redirect href={`/more/menu/item?id=${id}`} /> : <Preview id={id} />;
}

function Preview({ id }) {
  const router = useRouter();
  const tax = useAuth((s) => s.restaurant?.settings?.tax) ?? { rate: 5, mode: 'exclusive' };
  const terminals = useLive((s) => s.terminals);
  const { categories, items, status, error, load } = useMenuAdmin();

  useEffect(() => {
    load();
  }, [load]);

  const item = items.find((i) => i.id === id);
  if (!item) {
    return (
      <Screen narrow header={<AppHeader title="Item Preview" back />}>
        <ListState loading={status !== 'ready' && status !== 'error'} error={status === 'error' ? error : null} onRetry={load} empty={status === 'ready'} art="plate" title="This item is no longer on the menu" />
      </Screen>
    );
  }

  const category = categories.find((c) => c.id === item.category_id);
  const rate = item.tax_rate ?? tax.rate;
  const mode = item.tax_mode ?? tax.mode;
  const at = item.terminal_ids?.length ? item.terminal_ids : [terminals.find((k) => k.is_default)?.id];
  const options = (item.modifier_groups || []).flatMap((g) => g.options || []);
  const pairs = (item.addon_ids || []).map((pid) => items.find((i) => i.id === pid)).filter(Boolean);
  const kitchens = at.map((tid) => terminals.find((k) => k.id === tid)).filter(Boolean);

  return (
    <Screen narrow header={<AppHeader title="Item Preview" crumb={item.name} crumbIcon={categoryIcon(category?.name)} back />} footer={<Button title="Edit" icon="pencil-outline" onPress={() => router.push(`/more/menu/item?id=${item.id}`)} />}>
      <View style={{ gap: 12 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18 }}>
          <Picture imageId={item.image_id} icon={categoryIcon(category?.name)} tone="primary" size={96} radius={24} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <View style={{ height: 28, justifyContent: 'center' }}>
                <VegMark veg={item.veg} />
              </View>
              <Title style={{ flex: 1 }}>{item.name}</Title>
            </View>
            <Small>{[category?.name, item.code].filter(Boolean).join(' · ')}</Small>
            <Chip label={item.available ? 'Active' : 'Inactive'} tone={item.available ? 'success' : 'neutral'} style={{ marginTop: 8 }} />
          </View>
        </Card>
        {item.description ? (
          <Txt color="textSecondary" style={{ paddingHorizontal: 8 }}>
            {item.description}
          </Txt>
        ) : null}
        <Group>
          <Block label="Base Price" rows={[[item.open_price ? 'Entered when ordered' : item.sizes.length ? 'Set by the portions below' : '', item.open_price || item.sizes.length ? undefined : money(item.price)]]} />
          <Block label="Tax" rows={[[mode === 'inclusive' ? 'Included in the price' : 'Added on top', `GST (${rate}%)`]]} />
          {item.sizes.length ? <Block label="Portions" rows={item.sizes.map((s) => [s.label, money(s.price)])} /> : null}
          {options.length ? <Block label="Add-ons" rows={options.map((o) => [o.name, money(o.price)])} /> : null}
          {pairs.length ? <Block label="Goes Well With" rows={pairs.map((p) => [p.name, p.open_price ? 'Open price' : money(p.price)])} /> : null}
          <Block label="Available At" rows={kitchens.length ? kitchens.map((k) => [k.name]) : [['No kitchen']]} />
        </Group>
      </View>
    </Screen>
  );
}
