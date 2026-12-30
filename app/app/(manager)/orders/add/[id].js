import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useLive } from '../../../../src/store/live';
import { useMenu } from '../../../../src/store/menu';
import { useDraft, lineTotal, totals } from '../../../../src/store/draft';
import { send } from '../../../../src/lib/ws';
import { toast } from '../../../../src/store/toast';
import { money, orderLabel, plural } from '../../../../src/lib/format';
import { isOpen } from '../../../../src/lib/orders';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { H, Small } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { DockBar } from '../../../../src/components/DockBar';
import { Button } from '../../../../src/components/Button';
import { Group } from '../../../../src/components/Card';
import { Count, Head, ListRow } from '../../../../src/components/Rows';
import { EmptyState } from '../../../../src/components/EmptyState';
import { Stepper } from '../../../../src/components/Stepper';
import { VegMark } from '../../../../src/components/VegMark';
import { SearchField, WordTabs } from '../../../../src/components/Lists';
import { ListState } from '../../../../src/components/Feedback';
import { useDesk } from '../../../../src/lib/desk';
import { Compose } from '../../../../src/screens/desk/Compose';
import { ItemSheet } from '../../../../src/components/ItemSheet';

// Tables > an order > Add Item: more dishes for an order that is already with the kitchen.
// Pick dishes, check the list at the top, then send them: the kitchen gets a new ticket.
export default function AddItemsPage() {
  const id = Number(useLocalSearchParams().id);
  return useDesk() ? <Compose orderId={id} /> : <AddItems />;
}

function AddItems() {
  const t = useTheme();
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const order = useLive((s) => s.orders.find((o) => o.id === id));
  const { categories, items, status, error, load } = useMenu();
  const lines = useDraft((s) => s.lines);
  const addTo = useDraft((s) => s.addTo);
  const clientId = useDraft((s) => s.clientId);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [sheetItem, setSheetItem] = useState(null);
  const [editing, setEditing] = useState(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    load();
  }, [load]);
  // The list being built belongs to this order; one left over from another order is dropped.
  useEffect(() => {
    if (order && useDraft.getState().addTo?.orderId !== order.id) useDraft.getState().startAdd(order);
  }, [order]);

  if (!order || !isOpen(order)) {
    return (
      <Screen header={<AppHeader title="Add Item" back />}>
        <EmptyState art="slip" title="Nothing can be added" text="This order is paid or closed." />
      </Screen>
    );
  }

  const mine = addTo?.orderId === order.id ? lines : [];
  const { count, subtotal } = totals(mine);
  const text = query.trim().toLowerCase();
  const shown = items.filter((i) => (text ? `${i.name} ${i.code}`.toLowerCase().includes(text) : categoryId ? i.category_id === categoryId : true));

  const sendToKitchen = async () => {
    setSending(true);
    try {
      await send(
        'order.addItems',
        {
          orderId: order.id,
          items: mine.map((l) => ({ menuItemId: l.itemId, price: l.openPrice ?? undefined, size: l.size, qty: l.qty, customisations: l.customisations, addons: (l.addons || []).map(({ group, name }) => ({ group, name })), note: l.note, allergyNote: l.allergyNote })),
        },
        clientId // the same id on a retry, so the kitchen never gets the dishes twice
      );
      toast(`${plural(count, 'item')} sent to the kitchen`, { tone: 'success' });
      useDraft.getState().clear();
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      if (err.code === 'item_unavailable' || err.code === 'unknown_item') load();
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen
      narrow
      header={<AppHeader title="Add Item" subtitle={`${orderLabel(order)} · Order #${order.number}`} back above={[{ label: orderLabel(order), href: `/orders/${id}` }]} />}
      footer={
        <DockBar title={count ? plural(count, 'item') : 'No items yet'} sub={count ? money(subtotal) : undefined} quiet={!count}>
          <Button title="Send to Kitchen" disabled={count === 0} loading={sending} onPress={sendToKitchen} />
        </DockBar>
      }
    >
      {mine.length ? (
        <View style={{ paddingBottom: 12 }}>
          <Head title="To send" icon="send-outline" style={{ paddingBottom: 8 }} />
          <Group>
            {mine.map((line) => (
              <View key={line.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingVertical: 6, paddingLeft: 16, paddingRight: 8 }}>
                <Pressable onPress={() => setEditing(line)} accessibilityRole="button" accessibilityLabel={`Edit ${line.name}`} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <VegMark veg={line.veg} />
                    <H style={{ flex: 1 }}>
                      {line.name}
                      {line.size ? ` (${line.size})` : ''}
                    </H>
                  </View>
                  <Small tabular>{[...(line.addons || []).map((a) => a.name), ...line.customisations, line.note, money(lineTotal(line))].filter(Boolean).join(' · ')}</Small>
                </Pressable>
                <Stepper compact value={line.qty} onChange={(qty) => useDraft.getState().updateLine(line.key, { qty })} />
                <Pressable
                  onPress={() => useDraft.getState().removeLine(line.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${line.name}`}
                  style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}
                >
                  <Icon name="trash-can-outline" size={20} color="textSecondary" />
                </Pressable>
              </View>
            ))}
          </Group>
        </View>
      ) : null}

      <SearchField value={query} onChangeText={setQuery} placeholder="Search by name or Item ID" />
      <View style={{ paddingTop: 6, paddingBottom: 8 }}>
        {text ? null : <WordTabs options={[{ value: 'all', label: 'All' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} value={categoryId ?? 'all'} onChange={(v) => setCategoryId(v === 'all' ? null : v)} />}
      </View>

      {status === 'error' ? (
        <ListState error={error} onRetry={load} />
      ) : status !== 'ready' ? (
        <ListState loading rows={6} rowHeight={64} />
      ) : shown.length === 0 ? (
        <ListState empty art={text ? 'find' : 'plate'} title="No dish matches" text="Try another name, code or category." />
      ) : (
        <Group inset={46}>
          {shown.map((item) => {
            const inList = mine.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.qty, 0);
            return (
              <ListRow
                key={item.id}
                left={<VegMark veg={item.veg} style={item.available ? null : { opacity: 0.45 }} />}
                title={<H color={item.available ? 'text' : 'hint'}>{item.name}</H>}
                sub={item.available ? `${item.code} · ${money(item.price)}` : <Small color="error">{`${item.code} · Unavailable`}</Small>}
                right={
                  !item.available ? null : inList ? (
                    <View style={{ width: 36, alignItems: 'center' }}>
                      <Count value={inList} />
                    </View>
                  ) : (
                    <View style={[{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.c.primaryTint, alignItems: 'center', justifyContent: 'center' }, t.outline]}>
                      <Icon name="plus" size={20} color="accent" />
                    </View>
                  )
                }
                disabled={!item.available}
                label={`${item.name}, ${money(item.price)}${item.available ? '' : ', unavailable'}${inList ? `, ${inList} to send` : ''}`}
                onPress={() => setSheetItem(item)}
              />
            );
          })}
        </Group>
      )}

      <ItemSheet item={sheetItem} onClose={() => setSheetItem(null)} onDone={(message) => toast(message, { icon: 'check' })} />
      <ItemSheet item={editing ? items.find((m) => m.id === editing.itemId) ?? null : null} line={editing} onClose={() => setEditing(null)} onDone={(message) => toast(message, { icon: 'check' })} />
    </Screen>
  );
}
