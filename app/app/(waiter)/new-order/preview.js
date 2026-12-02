import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useMenu } from '../../../src/store/menu';
import { useDraft, lineTotal, totals } from '../../../src/store/draft';
import { useConnection, send } from '../../../src/lib/ws';
import { toast } from '../../../src/store/toast';
import { money, orderLabel, plural } from '../../../src/lib/format';
import { usePrices } from '../../../src/lib/prices';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { H, Small, Title, Txt } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Group } from '../../../src/components/Card';
import { ListRow, Sec } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { Stepper } from '../../../src/components/Stepper';
import { VegMark } from '../../../src/components/VegMark';
import { EmptyState } from '../../../src/components/EmptyState';
import { Why } from '../../../src/components/Feedback';
import { ItemSheet } from '../../../src/components/ItemSheet';

// The order before it is sent: check the items, edit or remove, then Send to Kitchen.
export default function Preview() {
  const t = useTheme();
  const prices = usePrices();
  const router = useRouter();
  const draft = useDraft();
  const menuItems = useMenu((s) => s.items);
  const online = useConnection((s) => s.status) === 'online';
  const [editing, setEditing] = useState(null); // the line open in the item sheet
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null); // the saved order, once the kitchen has it

  if (!draft.type && !sent) return <Redirect href="/new-order" />;

  const { count, subtotal } = totals(draft.lines);
  const label = sent ? orderLabel(sent) : orderLabel(draft);
  const locked = !!sent || sending; // nothing can be changed while sending or once sent
  const adding = !!draft.addTo;

  const remove = (line) => {
    const removed = draft.removeLine(line.key);
    if (!removed) return;
    toast(`${line.name} removed`, {
      icon: 'trash-can-outline',
      duration: 4000,
      action: { label: 'Undo', onPress: () => useDraft.getState().restoreLine(removed) },
    });
  };

  const sendToKitchen = async () => {
    setSending(true);
    try {
      const adding = draft.addTo;
      const order = await send(
        adding ? 'order.addItems' : 'order.create',
        {
          orderId: adding?.orderId,
          replacesItemId: adding?.replacesItemId ?? undefined,
          type: draft.type,
          tableId: draft.table?.id,
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          deliveryAddress: draft.deliveryAddress,
          carNumber: draft.carNumber,
          guests: draft.type === 'dine_in' ? draft.guests ?? undefined : undefined,
          items: draft.lines.map((l) => ({
            menuItemId: l.itemId,
            price: l.openPrice ?? undefined,
            size: l.size,
            qty: l.qty,
            customisations: l.customisations,
            addons: (l.addons || []).map(({ group, name }) => ({ group, name })),
            note: l.note,
            allergyNote: l.allergyNote,
          })),
        },
        draft.clientId // the same id on a retry, so the kitchen never gets the order twice
      );
      // Only now, with the server's answer in hand, is success shown.
      // The green bar says so here; the same news follows the waiter to the New Order page as a
      // toast, shown only after the move so the two never sit on screen together.
      setSent(order);
      setTimeout(() => {
        useDraft.getState().clear();
        router.dismissAll(); // back to the New Order page, ready for the next order
        toast(`Sent to kitchen · Order #${order.number} · ${orderLabel(order)}`, { tone: 'success' });
      }, 1500);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
      if (err.code === 'item_unavailable' || err.code === 'unknown_item') useMenu.getState().load();
      // The table lock ran out (5 minutes idle) or someone else has it now: choose the table again.
      if (err.code === 'table_not_yours') router.dismissTo('/new-order/tables');
      // The order was paid or closed meanwhile: there is nothing left to add to.
      if (err.code === 'no_order') {
        useDraft.getState().clear();
        router.dismissAll();
      }
    } finally {
      setSending(false);
    }
  };

  const lines = draft.lines;
  const more = sent ? null : (
    <ListRow key="more" low left={<Icon name="plus" size={20} />} title="Add More Items" disabled={sending} onPress={() => router.back()} />
  );

  return (
    <Screen
      header={<AppHeader title={adding ? 'Review Added Items' : 'Review Order'} subtitle={label} back={!sent} still={!!sent} />}
      footer={
        sent ? (
          <View
            accessibilityRole="alert"
            style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: t.d.button, paddingHorizontal: 18, paddingVertical: 8, borderRadius: t.radius.button, backgroundColor: t.c.success }, t.float]}
          >
            <Icon name="check-bold" size={20} color="onSolid" />
            <View style={{ flexShrink: 1 }}>
              <Txt weight={600} color="onSolid">
                Sent to kitchen
              </Txt>
              <Txt size={13} weight={500} color="onSolid" tabular>
                Order #{sent.number} · {label}
              </Txt>
            </View>
          </View>
        ) : (
          <View>
            {!online ? <Why>Not connected. You can send as soon as the connection is back.</Why> : null}
            <Button title="Send to Kitchen" amount={prices.show && count > 0 ? money(subtotal) : undefined} icon="send-outline" loading={sending} disabled={!online || count === 0} onPress={sendToKitchen} />
          </View>
        )
      }
    >
      {draft.type === 'dine_in' && !adding && !sent ? (
        <Group>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8, paddingLeft: 16, paddingRight: 10 }}>
            <Icon name="account-group-outline" size={20} color="textSecondary" />
            <H style={{ flex: 1 }}>Guests</H>
            <Stepper name="guests" value={draft.guests ?? 1} min={1} max={99} onChange={(guests) => useDraft.setState({ guests })} />
          </View>
        </Group>
      ) : null}

      {lines.length === 0 ? (
        <>
          {more ? <Group style={{ marginTop: 12 }}>{more}</Group> : null}
          <EmptyState compact art="plate" title="Nothing in this order yet" text="Add items to send it to the kitchen." />
        </>
      ) : (
        <>
          <Sec title={plural(count, 'item')} style={{ paddingBottom: 8, paddingTop: draft.type === 'dine_in' && !adding && !sent ? 20 : 4 }} />
          {/* Tap a dish to edit it, − / + for how many, and the bin takes it off the order. */}
          <Group inset={46}>
            {lines.map((line) => {
              const extras = [...(line.addons || []).map((a) => a.name), ...line.customisations, line.note].filter(Boolean).join(' · ');
              return (
                <View key={line.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingBottom: locked ? 14 : 8, paddingHorizontal: 16 }}>
                  <View style={{ height: t.text(17).lineHeight, marginTop: 14, justifyContent: 'center' }}>
                    <VegMark veg={line.veg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Pressable
                      onPress={() => setEditing(line)}
                      disabled={locked}
                      accessibilityRole={locked ? undefined : 'button'}
                      accessibilityLabel={locked ? undefined : `Edit ${line.qty} ${line.name}`}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 14, paddingBottom: locked ? 0 : 6, opacity: pressed ? 0.6 : 1 })}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <H>
                          {line.name}
                          {line.size ? ` (${line.size})` : ''}
                        </H>
                        {extras ? <Small>{extras}</Small> : null}
                        {line.allergyNote ? (
                          <Txt size={13} weight={600} color="error">
                            Allergy: {line.allergyNote}
                          </Txt>
                        ) : null}
                      </View>
                      {locked ? <H color="textSecondary" tabular>{line.qty}×</H> : null}
                      {prices.show ? <H tabular>{money(lineTotal(line))}</H> : null}
                    </Pressable>
                    {locked ? null : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
                        <Stepper value={line.qty} onChange={(qty) => draft.updateLine(line.key, { qty })} />
                        <Pressable
                          onPress={() => remove(line)}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${line.name}`}
                          style={({ pressed }) => ({ width: 44, height: 44, marginRight: -10, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}
                        >
                          <Icon name="trash-can-outline" size={20} color="textSecondary" />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
            {more}
          </Group>

          {prices.show ? (
            <View style={{ paddingHorizontal: 4, paddingTop: 20, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                <H style={{ flex: 1 }}>Items total</H>
                <Title tabular>{money(subtotal)}</Title>
              </View>
              <Small>Tax, any service charge and discounts are worked out on the bill.</Small>
            </View>
          ) : null}
        </>
      )}

      <ItemSheet
        item={editing ? menuItems.find((m) => m.id === editing.itemId) ?? null : null}
        line={editing}
        onClose={() => setEditing(null)}
        onDone={(message) => toast(message, { icon: 'check' })}
      />
    </Screen>
  );
}
