import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useMenu } from '../../src/store/menu';
import { api } from '../../src/lib/api';
import { plural } from '../../src/lib/format';
import { toast } from '../../src/store/toast';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt } from '../../src/components/Txt';
import { Group } from '../../src/components/Card';
import { Toggle } from '../../src/components/Bits';
import { useSwitchConfirm } from '../../src/components/SwitchConfirm';
import { SearchField } from '../../src/components/Lists';
import { ListState } from '../../src/components/Feedback';
import { BottomSheet } from '../../src/components/BottomSheet';
import { Button } from '../../src/components/Button';
import { Choices } from '../../src/components/Forms';

const SHOW = [
  { value: 'all', label: 'All' },
  { value: 'off', label: 'Off the menu' },
  { value: 'on', label: 'On the menu' },
];

// One dish and its switch: on the menu (green), or off (red words, the name set back).
function DishRow({ item, busy, onSwitch }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 61, paddingVertical: 8, paddingLeft: 16, paddingRight: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={14} weight={600} color={item.available ? 'text' : 'textSecondary'}>
          {item.name}
        </Txt>
        <Txt size={12} weight={600} color={item.available ? 'made' : 'errorText'}>
          {item.available ? 'On the menu' : 'Off · out of stock'}
        </Txt>
      </View>
      <Toggle quiet label={`${item.name}, ${item.available ? 'on the menu' : 'off the menu'}`} value={item.available} disabled={busy} onChange={onSwitch} />
    </View>
  );
}

// The dishes cooked at this chef's kitchens (the server sends no others), one switch each, as the
// My Dishes board draws it. Switched off, a dish shows as unavailable on every waiter's menu at once;
// the switch asks first. The filter shows only the dishes that are off (or on).
export default function MyDishes() {
  const { items, categories, status, error, load } = useMenu();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('all');
  const [filtering, setFiltering] = useState(false);
  const [busy, setBusy] = useState(null);
  const switcher = useSwitchConfirm();

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (item, available) => {
    setBusy(item.id);
    try {
      await api(`/menu/items/${item.id}/availability`, { method: 'PATCH', body: { available } });
      toast(available ? `${item.name} is back on the menu` : `${item.name} switched off`, { tone: available ? 'success' : 'neutral' });
      load();
    } catch (err) {
      toast(err.message, { tone: 'error', icon: 'alert-circle-outline' });
    } finally {
      setBusy(null);
    }
  };

  const q = query.trim().toLowerCase();
  const kept = (i) => show === 'all' || (show === 'off' ? !i.available : i.available);
  const shown = items.filter((i) => (!q || i.name.toLowerCase().includes(q)) && kept(i));
  const off = items.filter((i) => !i.available).length;
  const ready = status === 'ready';

  return (
    <Screen header={<AppHeader title="My Dishes" subtitle={ready ? `${off} of ${plural(items.length, 'dish', 'dishes')} off the menu` : undefined} back />}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search dishes" label="Search dishes" filter={{ on: show === 'all' ? 0 : 1, onPress: () => setFiltering(true) }} />
      {!ready ? (
        <View style={{ paddingTop: 16 }}>
          <ListState loading={status === 'loading' || status === 'idle'} error={error} onRetry={load} />
        </View>
      ) : shown.length === 0 ? (
        q || show !== 'all' ? (
          <ListState empty art="find" title="Nothing matches" text={show === 'off' && !q ? 'Every dish is on the menu.' : 'Try another name, or clear the filter.'} />
        ) : (
          <ListState empty art="plate" title="No dishes here" text="A manager chooses each kitchen’s dishes under More, Kitchens." />
        )
      ) : (
        categories
          .filter((c) => shown.some((i) => i.category_id === c.id))
          .map((c) => {
            const all = items.filter((i) => i.category_id === c.id);
            const down = all.filter((i) => !i.available).length;
            return (
              <View key={c.id} style={{ paddingTop: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 4 }}>
                  <Txt size={17} weight={600} accessibilityRole="header" style={{ flex: 1, letterSpacing: -0.2 }}>
                    {c.name}
                  </Txt>
                  <Txt size={12} weight={500} color={down ? 'errorText' : 'textSecondary'}>
                    {down ? `${down} off` : 'All on'}
                  </Txt>
                </View>
                <Group>
                  {shown
                    .filter((i) => i.category_id === c.id)
                    .map((item) => (
                      <DishRow
                        key={item.id}
                        item={item}
                        busy={busy === item.id}
                        onSwitch={(on) => switcher.ask({ name: item.name, on, text: on ? 'Waiters can order it again.' : 'Waiters cannot order it until it is switched on again.', apply: () => toggle(item, on) })}
                      />
                    ))}
                </Group>
              </View>
            );
          })
      )}
      {switcher.sheet}

      <BottomSheet
        visible={filtering}
        onClose={() => setFiltering(false)}
        title="Filter dishes"
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Clear" variant="secondary" disabled={show === 'all'} onPress={() => setShow('all')} style={{ flex: 1 }} />
            <Button title={`Show ${plural(items.filter(kept).length, 'dish', 'dishes')}`} onPress={() => setFiltering(false)} style={{ flex: 2 }} />
          </View>
        }
      >
        <Choices label="Show" options={SHOW} value={show} onChange={setShow} />
      </BottomSheet>
    </Screen>
  );
}
