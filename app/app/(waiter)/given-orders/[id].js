import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useLive } from '../../../src/store/live';
import { useMenu } from '../../../src/store/menu';
import { useDraft } from '../../../src/store/draft';
import { useConnection, send } from '../../../src/lib/ws';
import { useCan } from '../../../src/store/auth';
import { toast } from '../../../src/store/toast';
import { money, orderLabel, plural } from '../../../src/lib/format';
import { TYPE_ICON, TYPE_LABEL, allSettled, cancelRequested, isOpen, itemsWith, onFloor } from '../../../src/lib/orders';
import { usePrices, useSeesBills } from '../../../src/lib/prices';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, H, Small } from '../../../src/components/Txt';
import { Icon } from '../../../src/components/Icon';
import { Group } from '../../../src/components/Card';
import { Dot, StateWord, WORD } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { ListState, Why } from '../../../src/components/Feedback';
import { OrderLine, detailsOf, LINE_INSET } from '../../../src/components/OrderLines';
import { ItemSheet } from '../../../src/components/ItemSheet';
import { ConfirmSheet } from '../../../src/components/ConfirmSheet';
import { ReasonSheet } from '../../../src/components/ReasonSheet';

const CANCEL_REASONS = ['Customer changed mind', 'Wrong item ordered', 'Waited too long', 'Customer left'];

// A small button of words under a dish: Edit, Remove, Request Cancel. 44 px high to the finger.
function Act({ title, onPress, disabled, quiet, loading }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      aria-disabled={!!disabled}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingRight: 18, opacity: pressed || loading ? 0.5 : 1 })}
    >
      <Txt weight={600} color={disabled ? 'hint' : quiet ? 'textSecondary' : 'text'}>
        {title}
      </Txt>
    </Pressable>
  );
}

// A coloured block with one thing to know about the whole order.
function Banner({ icon, tone = 'success', title, text }) {
  return (
    <Group tone={tone === 'success' ? 'successTint' : 'warningSoft'} style={{ marginBottom: 16 }}>
      <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 14, paddingHorizontal: 16 }}>
        <Icon name={icon} color={tone} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <H color={tone}>{title}</H>
          {text ? <Txt color={tone}>{text}</Txt> : null}
        </View>
      </View>
    </Group>
  );
}

// One order: what the kitchen has done with each dish, and what the waiter can still do.
//   Sent              Edit, Remove (until the kitchen starts preparing)
//   Preparing         locked; cancelling needs the manager
//   Ready             deliver
//   Unavailable       Replace item or Remove
// When every dish is served: a waiter who takes payment opens the bill; one who does not ("Close
// table only") closes the table, which sends the bill to the counter and frees the table. They
// never see an amount. A "No access" waiter leaves the table to a manager.
export default function OrderStatus() {
  const t = useTheme();
  const prices = usePrices();
  const seesBills = useSeesBills();
  const canClose = useCan('tables.close');
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const order = useLive((s) => s.orders.find((o) => o.id === id));
  const synced = useLive((s) => s.synced);
  const menuItems = useMenu((s) => s.items);
  const online = useConnection((s) => s.status) === 'online';
  const [busy, setBusy] = useState(null); // 'deliver' | 'close' | 'remove' | item id
  const [editing, setEditing] = useState(null); // dish open in the item sheet
  const [removing, setRemoving] = useState(null); // dish waiting for "are you sure?"
  const [cancelling, setCancelling] = useState(null); // dish whose cancel reason is being asked
  const [closing, setClosing] = useState(false);
  const [handing, setHanding] = useState(false); // "Close Table?" for a waiter who does not take payment
  const [showDelivered, setShowDelivered] = useState(null); // null: open when nothing else is left to show

  // Editing a dish needs the menu (its sizes and chips).
  useEffect(() => {
    useMenu.getState().load();
  }, []);

  // A paid table stays here until it is closed, so the waiter can still close or move it.
  if (!order || !onFloor(order)) {
    return (
      <Screen header={<AppHeader title="Order" back />}>
        {synced ? <EmptyState art="slip" title="This order is closed" text="It has been paid or cancelled. Open orders are in the list." /> : <ListState loading rows={2} rowHeight={120} />}
      </Screen>
    );
  }

  const ready = itemsWith(order, 'ready');
  // Counted in servings, like every other count of items (2× Spring Roll is 2 items).
  const servings = (items) => items.reduce((n, i) => n + i.qty, 0);
  const readyQty = servings(ready);
  const unavailable = itemsWith(order, 'unavailable');
  const preparing = itemsWith(order, 'preparing');
  const waiting = itemsWith(order, 'accepted', 'sent');
  const delivered = itemsWith(order, 'delivered');
  const cancelled = itemsWith(order, 'cancelled');
  const settled = allSettled(order);
  const dineIn = order.type === 'dine_in';
  const paidBill = !isOpen(order); // paid, guests still seated

  // Runs one action. The screen itself redraws from the server's order.updated event.
  const run = async (key, type, payload, done) => {
    setBusy(key);
    try {
      const result = await send(type, payload);
      done?.(result);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    } finally {
      setBusy(null);
    }
  };

  const deliver = () =>
    run('deliver', 'waiter.deliver', { itemIds: ready.map((i) => i.id) }, () =>
      toast(`${readyQty} ${readyQty === 1 ? 'item' : 'items'} delivered`, { tone: 'success' })
    );

  const addMore = (replaces = null) => {
    useDraft.getState().startAdd(order, replaces);
    router.push('/new-order/menu');
  };

  const saveEdit = (item, chosen) =>
    run(item.id, 'item.edit', {
      itemId: item.id,
      size: chosen.size,
      qty: chosen.qty,
      customisations: chosen.customisations,
      note: chosen.note,
      allergyNote: chosen.allergyNote,
    }, () => toast(`${item.name_snapshot} updated`, { icon: 'check' }));

  const remove = async () => {
    const item = removing;
    await run('remove', 'item.remove', { itemId: item.id }, (updated) => {
      toast(`${item.name_snapshot} removed`, { icon: 'trash-can-outline' });
      if (updated.status === 'cancelled') router.back(); // that was the last dish: the order is gone
    });
    setRemoving(null);
  };

  const requestCancel = async (reason) => {
    const item = cancelling;
    try {
      await send('approval.request', { type: 'cancel', orderId: order.id, itemId: item.id, payload: { reason } });
      toast(`${item.status === 'delivered' ? 'Void' : 'Cancel'} request sent to manager`, { icon: 'shield-account-outline' });
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4000 });
    }
    setCancelling(null);
  };

  // The meal is over: the table shows "Bill requested", joins the payment queue, and the bill opens.
  const askForBill = () =>
    run('close', 'bill.request', { orderId: order.id }, () => {
      setClosing(false);
      router.push(`/given-orders/bill/${order.id}`);
    }).then(() => setClosing(false));
  const openBill = () => (order.bill_requested_at ? router.push(`/given-orders/bill/${order.id}`) : setClosing(true));

  // A waiter who does not take payment closes the table: the bill goes to the counter, the table is
  // free for the next guests, and the order is locked (a manager can reopen it).
  const handOver = () =>
    run('close', 'order.handover', { orderId: order.id }, () => {
      setHanding(false);
      toast(`${dineIn ? orderLabel(order) : 'Order'} closed. The bill is with the manager.`, { icon: 'receipt-text-outline', tone: 'success', duration: 4000 });
      router.back();
    }).then(() => setHanding(false));

  // The guests have left a paid table: free it.
  const closePaidTable = () =>
    run('close', 'order.close', { orderId: order.id }, () => {
      toast(dineIn ? `${orderLabel(order)} closed and free again` : 'Order completed', { tone: 'success' });
      router.back();
    });

  // The saved dish, shaped like a draft line so the item sheet can open it filled in.
  const asLine = (item) => ({
    key: String(item.id),
    size: item.size,
    qty: item.qty,
    customisations: item.customisations,
    addons: item.addons || [],
    addonsTotal: (item.addons || []).reduce((sum, a) => sum + (Number(a.price) || 0), 0),
    note: item.note || '',
    allergyNote: item.allergy_note || '',
  });

  const line = (item) => {
    const asked = cancelRequested(order, item.id);
    const dead = item.status === 'cancelled';
    const blocked = !!busy || !online;
    const sent = item.status === 'sent' || item.status === 'accepted';
    const locked = ['preparing', 'ready', 'delivered'].includes(item.status);
    return (
      <View key={item.id}>
        <OrderLine
          qty={item.qty}
          veg={item.veg}
          name={item.name_snapshot}
          details={detailsOf(item)}
          note={item.note}
          allergy={item.allergy_note}
          dead={dead}
          price={prices.show ? money(item.qty * item.unit_price) : null}
          style={!paidBill && (sent || (locked && !asked)) ? { paddingBottom: 4 } : null}
        >
          {item.status === 'unavailable' && item.unavailable_reason ? (
            <Txt size={13} weight={600} color="error">
              Kitchen: {item.unavailable_reason}
            </Txt>
          ) : null}
          {!paidBill && sent ? (
            <View style={{ flexDirection: 'row' }}>
              <Act title="Edit" loading={busy === item.id} disabled={blocked} onPress={() => setEditing(item)} />
              <Act title="Remove" quiet disabled={blocked} onPress={() => setRemoving(item)} />
            </View>
          ) : null}
          {!paidBill && locked ? (
            asked ? (
              <StateWord tone="warning" icon="clock-outline" style={{ marginTop: 6 }}>
                {`${item.status === 'delivered' ? 'Void' : 'Cancel'} requested · waiting for manager`}
              </StateWord>
            ) : (
              <Act title={`Request ${item.status === 'delivered' ? 'Void' : 'Cancel'}`} quiet disabled={blocked} onPress={() => setCancelling(item)} />
            )
          ) : null}
        </OrderLine>
        {!paidBill && item.status === 'unavailable' ? (
          <View style={{ flexDirection: 'row', gap: 10, paddingTop: 2, paddingHorizontal: 16, paddingBottom: 16 }}>
            <Button title="Replace Item" disabled={blocked} onPress={() => addMore(item)} style={{ flex: 1, minHeight: 52, borderRadius: t.radius.control }} />
            <Button title="Remove" variant="secondary" disabled={blocked} onPress={() => setRemoving(item)} style={{ minHeight: 52, borderRadius: t.radius.control }} />
          </View>
        ) : null}
      </View>
    );
  };

  // One state of the kitchen: its name, how many, and its dishes.
  const block = (title, tone, items, note) =>
    items.length === 0 ? null : (
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 12, paddingBottom: 8 }}>
          <Dot tone={tone} size={10} />
          <H color={WORD[tone]} accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </H>
          <Small tabular>{[plural(servings(items), 'item'), note].filter(Boolean).join(' · ')}</Small>
        </View>
        <Group inset={LINE_INSET}>{items.map(line)}</Group>
      </View>
    );

  const nothingElse = unavailable.length + ready.length + preparing.length + waiting.length === 0;
  const deliveredOpen = showDelivered ?? nothingElse;
  const editingMenuItem = editing ? menuItems.find((m) => m.id === editing.menu_item_id) ?? null : null;
  const pending = !paidBill && settled && order.pending_approvals.length > 0;

  // What happens next, and Add Items beside it. Add Items is the main button while nothing else is.
  const next =
    ready.length > 0 ? (
      <Button title={`Deliver Ready (${readyQty})`} variant="success" loading={busy === 'deliver'} disabled={!online} onPress={deliver} style={{ flex: 1 }} />
    ) : settled && seesBills ? (
      <Button title="Bill & Payment" disabled={!!busy || !online} onPress={openBill} style={{ flex: 1 }} />
    ) : settled && canClose ? (
      <Button title={dineIn ? 'Close Table' : 'Close Order'} disabled={!!busy || !online} onPress={() => setHanding(true)} style={{ flex: 1 }} />
    ) : null;

  return (
    <Screen
      header={
        <AppHeader
          title={orderLabel(order)}
          subtitle={[`Order #${order.number}`, TYPE_LABEL[order.type], order.guests && dineIn ? plural(order.guests, 'guest') : null].filter(Boolean).join(' · ')}
          crumbIcon={TYPE_ICON[order.type]}
          back
        />
      }
      footer={
        paidBill && !seesBills && !canClose ? null : (
          <View>
            {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
            {paidBill ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {seesBills ? <Button title="View Bill" variant="secondary" disabled={!!busy} onPress={() => router.push(`/given-orders/bill/${order.id}`)} style={canClose ? null : { flex: 1 }} /> : null}
                {canClose ? <Button title={dineIn ? 'Close Table' : 'Complete Order'} loading={busy === 'close'} disabled={!online} onPress={closePaidTable} style={{ flex: 1 }} /> : null}
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Add Items" icon="plus" variant={next || unavailable.length > 0 ? 'secondary' : 'primary'} disabled={!!busy || !online} onPress={() => addMore()} style={next ? null : { flex: 1 }} />
                {next}
              </View>
            )}
          </View>
        )
      }
    >
      {pending ? (
        <Banner icon="shield-check-outline" tone="warning" title="A request is waiting for a manager" text={seesBills ? 'The bill can be paid once it is decided.' : 'The table can be closed once it is decided.'} />
      ) : paidBill ? (
        <Banner
          icon="check"
          title={prices.show ? `Bill paid · ${money(order.total)}` : 'Bill paid'}
          text={!canClose ? 'A manager closes the table.' : dineIn ? 'Close the table when the guests leave, or move them from the Tables screen.' : 'Complete the order.'}
        />
      ) : settled && delivered.length > 0 ? (
        <Banner icon="check-all" title={order.bill_requested_at ? 'All items delivered · bill requested' : seesBills || canClose ? 'All items delivered' : 'All items delivered · a manager closes the table'} />
      ) : null}

      <View style={{ gap: 4 }}>
        {block('Unavailable', 'error', unavailable)}
        {block('Ready', 'success', ready)}
        {block('Preparing', 'warning', preparing, order.prep_minutes ? `about ${order.prep_minutes} min` : null)}
        {block('Sent to Kitchen', 'primary', waiting)}
      </View>

      {paidBill && delivered.length > 0 ? (
        <Group inset={LINE_INSET}>{delivered.map(line)}</Group>
      ) : delivered.length > 0 ? (
        <Group inset={LINE_INSET} style={{ marginTop: nothingElse ? 0 : 20 }}>
          <Pressable
            onPress={() => setShowDelivered(!deliveredOpen)}
            accessibilityRole="button"
            aria-expanded={deliveredOpen}
            accessibilityState={{ expanded: deliveredOpen }}
            accessibilityLabel={`Delivered ${servings(delivered)}, ${deliveredOpen ? 'hide' : 'show'}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, backgroundColor: pressed ? t.c.fill : 'transparent' })}
          >
            <Icon name="check-all" size={20} color="success" />
            <H style={{ flex: 1 }}>Delivered</H>
            <Small tabular>{plural(servings(delivered), 'item')}</Small>
            <Icon name={deliveredOpen ? 'chevron-up' : 'chevron-down'} size={20} color="textSecondary" />
          </Pressable>
          {deliveredOpen ? delivered.map(line) : null}
        </Group>
      ) : null}

      {cancelled.length > 0 && (deliveredOpen || delivered.length === 0) ? (
        <Group inset={LINE_INSET} style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16 }}>
            <Icon name="close" size={20} color="textSecondary" />
            <H style={{ flex: 1 }}>Cancelled</H>
            <Small tabular>{plural(servings(cancelled), 'item')}</Small>
          </View>
          {cancelled.map(line)}
        </Group>
      ) : null}

      <ItemSheet item={editingMenuItem} line={editing ? asLine(editing) : null} onClose={() => setEditing(null)} onSubmit={(chosen) => saveEdit(editing, chosen)} />
      <ConfirmSheet
        visible={!!removing}
        title={removing ? `Remove ${removing.qty}× ${removing.name_snapshot}?` : ''}
        text="The kitchen is told straight away. This cannot be undone."
        confirmLabel="Remove"
        destructive
        busy={busy === 'remove'}
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      />
      <ConfirmSheet
        visible={closing}
        title={`Get the bill for ${orderLabel(order)}?`}
        text={dineIn ? 'The table shows “Bill requested” and the bill joins the payment queue. More items can still be added until it is paid.' : 'The bill joins the payment queue. More items can still be added until it is paid.'}
        confirmLabel="Get Bill"
        busy={busy === 'close'}
        onConfirm={askForBill}
        onClose={() => setClosing(false)}
      />
      <ConfirmSheet
        visible={handing}
        title={dineIn ? `Close ${orderLabel(order)}?` : `Close order #${order.number}?`}
        text={`The bill goes to the manager${dineIn ? ' and the table is free for the next guests' : ''}. You cannot add items after this; only a manager can reopen it.`}
        confirmLabel={dineIn ? 'Close Table' : 'Close Order'}
        busy={busy === 'close'}
        onConfirm={handOver}
        onClose={() => setHanding(false)}
      />
      <ReasonSheet
        visible={!!cancelling}
        title={cancelling ? `${cancelling.status === 'delivered' ? 'Void' : 'Cancel'} ${cancelling.qty}× ${cancelling.name_snapshot}?` : ''}
        text={cancelling?.status === 'delivered' ? 'This dish was already served, so taking it off the bill needs a manager. Say why.' : 'The kitchen has started this dish, so a manager has to approve. Say why.'}
        reasons={CANCEL_REASONS}
        onSubmit={requestCancel}
        onClose={() => setCancelling(null)}
      />
    </Screen>
  );
}
