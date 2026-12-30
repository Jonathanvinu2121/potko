import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLive } from '../../../../src/store/live';
import { useMenuAdmin } from '../../../../src/store/menu';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { useDesk } from '../../../../src/lib/desk';
import { DeskKitchen } from '../../../../src/screens/desk/Kitchen';
import { plural } from '../../../../src/lib/format';
import { categoryIcon } from '../../../../src/lib/categoryIcon';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Group } from '../../../../src/components/Card';
import { Head } from '../../../../src/components/Rows';
import { Button } from '../../../../src/components/Button';
import { EmptyState } from '../../../../src/components/EmptyState';
import { Check, SearchField } from '../../../../src/components/Lists';
import { ListState, Notice } from '../../../../src/components/Feedback';

// More > Kitchens > one kitchen: the dishes it cooks. Tick a dish to cook it here, or a whole
// category at once. Usually a dish is at one kitchen; ticked at several, its ticket shows at each.
// A dish left with no kitchen is cooked at the default one.
// On a desktop it is the whole of the kitchen: its details, dishes, chefs and times.
export default function KitchenPage() {
  const id = Number(useLocalSearchParams().id);
  return useDesk() ? <DeskKitchen key={id} id={id} /> : <KitchenDishes key={id} />;
}

function KitchenDishes() {
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const terminals = useLive((s) => s.terminals);
  const synced = useLive((s) => s.synced);
  const { categories, items, status, error, load } = useMenuAdmin();
  const terminal = terminals.find((k) => k.id === id);
  const fallback = terminals.find((k) => k.is_default);
  const [picked, setPicked] = useState(null); // dish ids ticked; null until the menu is here
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, [load]);

  // Where a dish is cooked today: its own kitchen, or the default one.
  // A dish can be at several kitchens; one with none of its own is at the default kitchen.
  const kitchensOf = (item) => (item.terminal_ids?.length ? item.terminal_ids : [fallback?.id]);
  const here = useMemo(() => items.filter((i) => kitchensOf(i).includes(id)).map((i) => i.id), [items, id, fallback?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (picked === null && status === 'ready' && terminal) setPicked(here);
  }, [picked, status, terminal, here]);

  if (!terminal) {
    return (
      <Screen scroll={false} header={<AppHeader title="Kitchen" back />}>
        {synced ? <EmptyState art="pot" title="This kitchen is no longer there" text="Go back to the list of kitchens." /> : <ListState loading />}
      </Screen>
    );
  }

  const chosen = picked ?? [];
  const isDefault = terminal.is_default;
  // The default kitchen cooks whatever no other kitchen has, so its own dishes cannot be unticked here.
  const locked = (item) => isDefault && here.includes(item.id) && !(item.terminal_ids?.length);
  const toggle = (item, on) => setPicked(on ? [...chosen, item.id] : chosen.filter((x) => x !== item.id));
  const words = query.trim().toLowerCase();
  const shown = items.filter((i) => !words || i.name.toLowerCase().includes(words) || String(i.code).toLowerCase().includes(words));
  const changed = picked !== null && (chosen.length !== here.length || chosen.some((x) => !here.includes(x)));
  const nameOf = (terminalId) => terminals.find((k) => k.id === terminalId)?.name;

  const save = async () => {
    setBusy(true);
    try {
      await api(`/terminals/${id}/items`, { method: 'PUT', body: { itemIds: chosen } });
      await Promise.all([load(), useLive.getState().syncFloor()]);
      toast(`${terminal.name} now cooks ${plural(chosen.length, 'dish', 'dishes')}`, { tone: 'success' });
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      narrow
      header={<AppHeader title={`Dishes at ${terminal.name}`} subtitle="Tick the dishes this kitchen cooks" crumb={terminal.name} back />}
      footer={<Button title={`Save · ${plural(chosen.length, 'dish', 'dishes')}`} disabled={!changed} loading={busy} onPress={save} />}
    >
      <SearchField value={query} onChangeText={setQuery} placeholder="Search a dish" />
      {isDefault ? <Notice text={`${terminal.name} is the default kitchen: it cooks every dish that no other kitchen has. Tick a dish to bring it back here.`} style={{ marginTop: 12 }} /> : null}

      {status === 'error' ? (
        <ListState error={error} onRetry={load} />
      ) : status !== 'ready' || picked === null ? (
        <View style={{ paddingTop: 16 }}>
          <ListState loading rows={5} />
        </View>
      ) : shown.length === 0 ? (
        <EmptyState art={items.length ? 'find' : 'plate'} title={items.length ? 'No dish matches' : 'No dishes on the menu yet'} text={items.length ? 'Try another name or Item ID.' : 'Add dishes under More, Menu first.'} />
      ) : (
        categories.map((category) => {
          const dishes = shown.filter((i) => i.category_id === category.id);
          if (dishes.length === 0) return null;
          const free = dishes.filter((i) => !locked(i));
          const all = free.length > 0 && free.every((i) => chosen.includes(i.id));
          const setAll = () => {
            const ids = free.map((i) => i.id);
            setPicked(all ? chosen.filter((x) => !ids.includes(x)) : [...new Set([...chosen, ...ids])]);
          };
          return (
            <View key={category.id}>
              <Head
                title={category.name}
                icon={categoryIcon(category.name)}
                text={`${dishes.filter((i) => chosen.includes(i.id)).length} of ${dishes.length} here`}
                link={free.length > 0 ? { title: all ? 'Untick all' : 'Tick all', icon: null, label: all ? `Untick all of ${category.name}` : `Tick all of ${category.name}`, onPress: setAll } : undefined}
                style={{ paddingTop: 18, paddingBottom: 8 }}
              />
              <Group inset={56}>
                {dishes.map((item) => {
                  const elsewhere = kitchensOf(item).filter((k) => k !== id).map(nameOf).filter(Boolean).join(', ') || null;
                  const ticked = chosen.includes(item.id);
                  return (
                    <Check
                      key={item.id}
                      label={item.name}
                      sub={locked(item) ? `${item.code} · cooked here` : elsewhere ? `${item.code} · ${ticked ? 'also at' : 'at'} ${elsewhere}` : item.code}
                      checked={ticked}
                      disabled={locked(item)}
                      onChange={(on) => toggle(item, on)}
                    />
                  );
                })}
              </Group>
            </View>
          );
        })
      )}
    </Screen>
  );
}
