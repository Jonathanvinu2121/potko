import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useMenu } from '../../src/store/menu';
import { useLive } from '../../src/store/live';
import { useMyTerminals } from '../../src/lib/kitchen';
import { categoryIcon } from '../../src/lib/categoryIcon';
import { api } from '../../src/lib/api';
import { toast } from '../../src/store/toast';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt } from '../../src/components/Txt';
import { Group } from '../../src/components/Card';
import { Head, ListRow } from '../../src/components/Rows';
import { Picture } from '../../src/components/Picture';
import { Toggle } from '../../src/components/Bits';
import { useSwitchConfirm } from '../../src/components/SwitchConfirm';
import { SearchField } from '../../src/components/Lists';
import { ListState } from '../../src/components/Feedback';

// The dishes cooked at this chef's kitchens (the server sends no others), one switch each. Switched
// off, a dish shows as unavailable on every waiter's menu at once.
export default function MyDishes() {
  const { items, categories, status, error, load } = useMenu();
  const mine = useMyTerminals();
  const stations = useLive((s) => s.terminals).filter((k) => mine.includes(k.id)).map((k) => k.name).join(' · ');
  const [query, setQuery] = useState('');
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
  const shown = items.filter((i) => !q || i.name.toLowerCase().includes(q));

  return (
    <Screen header={<AppHeader title="My Dishes" subtitle={stations || undefined} back />}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search dishes…" />
      {status !== 'ready' ? (
        <View style={{ paddingTop: 16 }}>
          <ListState loading={status === 'loading' || status === 'idle'} error={error} onRetry={load} />
        </View>
      ) : shown.length === 0 ? (
        q ? (
          <ListState empty art="find" title="Nothing matches" text="Try another name." />
        ) : (
          <ListState empty art="plate" title="No dishes here" text="A manager chooses each kitchen’s dishes under More, Kitchens." />
        )
      ) : (
        categories
          .filter((c) => shown.some((i) => i.category_id === c.id))
          .map((c) => (
            <View key={c.id}>
              <Head title={c.name} icon={categoryIcon(c.name)} style={{ paddingTop: 18, paddingBottom: 8 }} />
              <Group inset={78}>
                {shown
                  .filter((i) => i.category_id === c.id)
                  .map((item) => (
                    <ListRow
                      key={item.id}
                      left={<Picture imageId={item.image_id} icon={categoryIcon(c.name)} tone={item.available ? 'primary' : 'neutral'} size={48} />}
                      title={item.name}
                      sub={
                        <Txt size={13} weight={600} color={item.available ? 'success' : 'error'}>
                          {item.available ? 'On the menu' : 'Switched off'}
                        </Txt>
                      }
                      right={
                        <Toggle
                          quiet
                          label={item.available ? `Switch off ${item.name}` : `Switch on ${item.name}`}
                          value={item.available}
                          disabled={busy === item.id}
                          onChange={(on) => switcher.ask({ name: item.name, on, text: on ? 'Waiters can order it again.' : 'Waiters cannot order it until it is switched on again.', apply: () => toggle(item, on) })}
                        />
                      }
                    />
                  ))}
              </Group>
            </View>
          ))
      )}
      {switcher.sheet}
    </Screen>
  );
}
