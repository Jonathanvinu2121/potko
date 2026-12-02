import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLive } from '../../src/store/live';
import { useConnection, send } from '../../src/lib/ws';
import { toast } from '../../src/store/toast';
import { orderLabel, plural } from '../../src/lib/format';
import { isOpen, readyItems, TYPE_ICON } from '../../src/lib/orders';
import { Screen } from '../../src/components/Screen';
import { AppHeader } from '../../src/components/AppHeader';
import { Txt, H, Small } from '../../src/components/Txt';
import { Group } from '../../src/components/Card';
import { Dot, Tile } from '../../src/components/Rows';
import { Button } from '../../src/components/Button';
import { Box } from '../../src/components/Lists';
import { EmptyState } from '../../src/components/EmptyState';
import { Why } from '../../src/components/Feedback';
import { useTheme } from '../../src/theme';

// Every dish the kitchen has finished, grouped by order. Tap rows to select, then one button
// delivers them all. There are no per-dish Deliver buttons.
export default function Ready() {
  const t = useTheme();
  const orders = useLive((s) => s.orders);
  const online = useConnection((s) => s.status) === 'online';
  const [picked, setPicked] = useState([]); // ids of the selected dishes
  const [busy, setBusy] = useState(false);

  const groups = orders
    .filter(isOpen)
    .map((order) => ({ order, items: readyItems(order) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => new Date(a.order.created_at) - new Date(b.order.created_at));
  const readyIds = groups.flatMap((g) => g.items.map((i) => i.id));
  // A dish delivered from another screen may still be in the selection: only count what is still ready.
  const selected = picked.filter((id) => readyIds.includes(id));
  // Counted in servings, like every other count of items (2× Spring Roll is 2 items).
  const servings = (ids) => groups.flatMap((g) => g.items).filter((i) => ids.includes(i.id)).reduce((n, i) => n + i.qty, 0);

  const toggle = (id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const setGroup = (items, on) =>
    setPicked((list) => {
      const ids = items.map((i) => i.id);
      return on ? [...new Set([...list, ...ids])] : list.filter((x) => !ids.includes(x));
    });

  const deliver = async () => {
    setBusy(true);
    try {
      const n = servings(selected);
      await send('waiter.deliver', { itemIds: selected });
      setPicked([]);
      toast(`${n} ${n === 1 ? 'item' : 'items'} delivered`, { tone: 'success' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<AppHeader title="Ready to Deliver" />}
      footer={
        groups.length === 0 ? null : (
          <View>
            {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
            <Button
              title={selected.length === 0 ? 'Select Items to Deliver' : `Deliver Selected (${servings(selected)})`}
              variant="success"
              disabled={selected.length === 0 || !online}
              loading={busy}
              onPress={deliver}
            />
          </View>
        )
      }
    >
      {groups.length === 0 ? (
        <EmptyState art="dome" title="Nothing ready yet" text="Ready kitchen items will appear here as soon as they are prepared." />
      ) : (
        <>
          <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
            <Dot tone="success" />
            <Txt weight={600} color="success" tabular>
              {plural(servings(readyIds), 'item')} ready
            </Txt>
          </View>
          {groups.map(({ order, items }) => {
            const allOn = items.every((i) => selected.includes(i.id));
            const dineIn = order.type === 'dine_in';
            return (
              <View key={order.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 16, paddingBottom: 6, paddingLeft: 4 }}>
                  <Tile text={dineIn ? order.table_label : undefined} icon={dineIn ? undefined : TYPE_ICON[order.type]} tone="success" size={40} iconSize={20} />
                  <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                    <H style={{ flexShrink: 1 }}>{orderLabel(order)}</H>
                    <Small tabular>#{order.number}</Small>
                  </View>
                  <Button title={allOn ? 'Clear' : 'Select All'} variant="link" onPress={() => setGroup(items, !allOn)} />
                </View>
                <Group inset={56}>
                  {items.map((item) => {
                    const on = selected.includes(item.id);
                    const detail = [item.size, ...item.customisations].filter(Boolean).join(' · ');
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => toggle(item.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        aria-checked={on}
                        accessibilityLabel={`${item.qty} ${item.name_snapshot}${item.allergy_note ? `, allergy: ${item.allergy_note}` : ''}`}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: t.d.row, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: pressed ? t.c.fill : 'transparent' })}
                      >
                        <Box checked={on} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <H tabular>
                            {item.qty}× {item.name_snapshot}
                          </H>
                          {detail ? <Small>{detail}</Small> : null}
                          {item.allergy_note ? (
                            <Txt size={13} weight={600} color="error">
                              Allergy: {item.allergy_note}
                            </Txt>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </Group>
              </View>
            );
          })}
        </>
      )}
    </Screen>
  );
}
