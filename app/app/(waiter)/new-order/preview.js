import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useMenu } from '../../../src/store/menu';
import { useDraft, lineTotal, totals } from '../../../src/store/draft';
import { useLive } from '../../../src/store/live';
import { useConnection, send } from '../../../src/lib/ws';
import { toast } from '../../../src/store/toast';
import { money, orderLabel, plural } from '../../../src/lib/format';
import { TYPE_LABEL } from '../../../src/lib/orders';
import { usePrices } from '../../../src/lib/prices';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { Glyph } from '../../../src/components/Glyph';
import { Button } from '../../../src/components/Button';
import { Stepper } from '../../../src/components/Stepper';
import { VegMark } from '../../../src/components/VegMark';
import { EmptyState } from '../../../src/components/EmptyState';
import { Why } from '../../../src/components/Feedback';
import { ItemSheet } from '../../../src/components/ItemSheet';

const SHOWN = 3; // choices shown on a dish before "+N more"

// The order before it is sent: check the dishes, change or remove them, then Send to Kitchen.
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
  const [opened, setOpened] = useState([]); // dishes showing all their choices

  // Where the table is: Table 5 · Ground Floor.
  const liveTable = useLive((s) => s.tables.find((x) => x.id === draft.table?.id));
  const area = useLive((s) => s.areas.find((a) => a.id === liveTable?.area_id));
  const floor = useLive((s) => s.floors.find((f) => f.id === area?.floor_id));

  if (!draft.type && !sent) return <Redirect href="/new-order" />;

  const { count, subtotal } = totals(draft.lines);
  const label = sent ? orderLabel(sent) : orderLabel(draft);
  const locked = !!sent || sending; // nothing can be changed while sending or once sent
  const adding = !!draft.addTo;
  const where = [label, draft.type === 'dine_in' ? floor?.name ?? area?.name : null].filter(Boolean).join(' · ');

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

  // The trail: how the order started, who it is for, Review. Adding to an order leads back to it.
  const crumbs = adding
    ? [{ label: 'Orders', href: '/given-orders' }, { label: draft.table?.label ?? label, href: `/given-orders/${draft.addTo.orderId}` }, { label: 'Review' }]
    : [
        { label: TYPE_LABEL[draft.type] ?? 'New Order', href: '/new-order' },
        { label: draft.table?.label ?? label, href: draft.type === 'dine_in' ? '/new-order/tables' : '/new-order/details' },
        { label: 'Review' },
      ];

  const lines = draft.lines;
  const more = sent ? null : (
    <Pressable
      onPress={() => router.back()}
      disabled={sending}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel="Add more items"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 32, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed, backgroundColor: pressed ? t.c.fill : 'transparent', opacity: sending ? 0.5 : 1 },
        t.outline,
      ]}
    >
      <Glyph name="plus" size={16} color="link" stroke={2.4} />
      <Txt size={14} weight={600} color="link">
        Add more items
      </Txt>
    </Pressable>
  );

  // One dish of the order: tap it to change it, − / + for how many, the red ✕ takes it off.
  const dish = (line) => {
    const choices = [...(line.addons || []).map((a) => a.name), ...line.customisations];
    const open = opened.includes(line.key) || choices.length <= SHOWN + 1;
    const shown = open ? choices : choices.slice(0, SHOWN);
    const plain = choices.length === 0 && !line.note && !line.allergyNote;
    return (
      <View key={line.key} style={{ paddingTop: 4, paddingRight: 4 }}>
        <View style={[{ borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, overflow: 'hidden' }, t.edge, t.name === 'light' ? { boxShadow: '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null, t.outline]}>
          <Pressable
            onPress={() => setEditing(line)}
            disabled={locked}
            accessibilityRole={locked ? undefined : 'button'}
            accessibilityLabel={`${line.qty} ${line.name}${line.size ? ` (${line.size})` : ''}${prices.show ? `, ${money(lineTotal(line))}` : ''}`}
            accessibilityHint={locked ? undefined : 'Opens the dish to change it'}
            style={({ pressed }) => ({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: pressed && !locked ? t.c.fill : t.c.card })}
          />
          <View style={{ pointerEvents: 'box-none', flexDirection: 'row', gap: 10 }}>
            <View style={{ pointerEvents: 'none', height: t.text(14).lineHeight, justifyContent: 'center' }}>
              <VegMark veg={line.veg} />
            </View>
            <View style={{ pointerEvents: 'box-none', flex: 1, minWidth: 0, gap: 10 }}>
              <View style={{ pointerEvents: 'none', flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <Txt size={14} weight={600} style={{ flex: 1 }}>
                  {line.name}
                  {line.size ? ` (${line.size})` : ''}
                </Txt>
                {prices.show ? (
                  <Txt size={16} weight={600} tabular style={{ marginRight: 10 }}>
                    {money(lineTotal(line))}
                  </Txt>
                ) : null}
              </View>
              <View style={{ pointerEvents: 'box-none', flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                <View style={{ pointerEvents: 'box-none', flex: 1, minWidth: 0, minHeight: locked ? 0 : 38, justifyContent: 'center', gap: 8 }}>
                  {shown.length > 0 ? (
                    <View style={{ pointerEvents: 'box-none', flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {shown.map((c) => (
                        <View key={c} style={{ pointerEvents: 'none', justifyContent: 'center', minHeight: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: t.c.fill }}>
                          <Txt size={12} weight={500} color="textSecondary">
                            {c}
                          </Txt>
                        </View>
                      ))}
                      {open ? null : (
                        <Pressable
                          onPress={() => setOpened((keys) => [...keys, line.key])}
                          hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Show ${choices.length - SHOWN} more choices of ${line.name}`}
                          style={({ pressed }) => ({ justifyContent: 'center', minHeight: 26, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed, backgroundColor: pressed ? t.c.fill : t.c.card })}
                        >
                          <Txt size={12} weight={600} color="link">
                            +{choices.length - SHOWN} more
                          </Txt>
                        </Pressable>
                      )}
                    </View>
                  ) : null}
                  {line.note ? (
                    <View style={{ pointerEvents: 'none', flexDirection: 'row', gap: 6 }}>
                      <Glyph name="note" size={13} color="textSecondary" style={{ marginTop: 2 }} />
                      <Txt size={12} weight={500} color="textSecondary" numberOfLines={2} style={{ flex: 1 }}>
                        {line.note}
                      </Txt>
                    </View>
                  ) : null}
                  {line.allergyNote ? (
                    <View style={{ pointerEvents: 'none', flexDirection: 'row', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, backgroundColor: t.c.errorTint }}>
                      <Glyph name="alert" size={14} color="errorText" stroke={2.4} style={{ marginTop: 1 }} />
                      <Txt size={12} weight={600} color="errorText" style={{ flexShrink: 1 }}>
                        Allergy: {line.allergyNote}
                      </Txt>
                    </View>
                  ) : null}
                  {plain ? (
                    <Txt size={12} weight={500} color="textSecondary" style={{ pointerEvents: 'none' }}>
                      No customisation
                    </Txt>
                  ) : null}
                </View>
                {locked ? (
                  <Txt size={14} weight={600} color="textSecondary" tabular style={{ pointerEvents: 'none' }}>
                    {line.qty}×
                  </Txt>
                ) : (
                  <View>
                    <Stepper compact value={line.qty} onChange={(qty) => draft.updateLine(line.key, { qty })} />
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
        {locked ? null : (
          <Pressable
            onPress={() => remove(line)}
            hitSlop={11}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${line.name}`}
            style={({ pressed }) => [
              { position: 'absolute', top: 0, right: 0, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.error, opacity: pressed ? 0.8 : 1 },
              { boxShadow: t.name === 'light' ? `0px 0px 0px 2px ${t.c.card}, 0px 2px 6px rgba(214, 69, 65, 0.35)` : `0px 0px 0px 2px ${t.c.card}` },
            ]}
          >
            <Glyph name="close" size={10} color="onSolid" stroke={3.2} />
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <Screen
      header={<AppHeader crumbs={crumbs} still={!!sent} />}
      footer={
        sent ? (
          <View
            accessibilityRole="alert"
            style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 56, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 16, backgroundColor: t.c.success }, t.float]}
          >
            <Glyph name="check" size={20} color="onSolid" stroke={2.6} />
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
          <View style={{ gap: 10 }}>
            {prices.show && count > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Txt size={15} weight={600}>
                    Items total
                  </Txt>
                  <Txt size={12} weight={500} color="textSecondary">
                    Taxes, service charge and discounts on the bill
                  </Txt>
                </View>
                <Txt size={20} weight={600} tabular>
                  {money(subtotal)}
                </Txt>
              </View>
            ) : null}
            {!online ? <Why>Not connected. You can send as soon as the connection is back.</Why> : null}
            <Button title="Send to Kitchen" amount={prices.show && count > 0 ? money(subtotal) : undefined} icon="send" iconSize={20} loading={sending} disabled={!online || count === 0} onPress={sendToKitchen} />
          </View>
        )
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={24} weight={600} accessibilityRole="header">
            {adding ? 'Review added items' : 'Review order'}
          </Txt>
          <Txt size={13} weight={500} color="textSecondary" style={{ marginTop: 2 }}>
            {where}
          </Txt>
        </View>
        {sent ? null : (
          <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.primaryTint }}>
            <Txt size={12} weight={600} color="orangeInk">
              Not sent yet
            </Txt>
          </View>
        )}
      </View>

      {draft.type === 'dine_in' && !adding && !sent ? (
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, marginTop: 12, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, borderRadius: 18, backgroundColor: t.c.card }, t.edge, t.outline]}>
          <Glyph name="users" size={20} color="text" />
          <Txt size={14} weight={600} style={{ flex: 1 }}>
            Guests
          </Txt>
          <Stepper name="guests" value={draft.guests ?? 1} min={1} max={99} onChange={(guests) => useDraft.setState({ guests })} />
        </View>
      ) : null}

      {lines.length === 0 ? (
        <View style={{ marginTop: 14, gap: 12 }}>
          {more}
          <EmptyState compact art="plate" title="Nothing in this order yet" text="Add items to send it to the kitchen." />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 14, marginBottom: 8 }}>
            <Txt size={15} weight={600} accessibilityRole="header">
              Items
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {plural(lines.length, 'item')} · {count} qty
            </Txt>
          </View>
          <View style={{ gap: 8 }}>{lines.map(dish)}</View>
          {more ? <View style={{ marginTop: 12 }}>{more}</View> : null}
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
