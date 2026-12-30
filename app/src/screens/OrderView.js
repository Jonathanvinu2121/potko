// One order of a waiter: what the kitchen has done with each dish, and what can still be done.
//   Sent              Edit, Remove (until the kitchen starts preparing)
//   Preparing         locked; cancelling needs the manager
//   Ready             deliver
//   Unavailable       Replace item or Remove
// When every dish is served: a waiter who takes payment opens the bill; one who does not ("Close
// table only") closes the table, which sends the bill to the counter and frees the table. They
// never see an amount. A "No access" waiter leaves the table to a manager.
// The phone shows it as a page (given-orders/[id]), a tablet in a panel beside the floor plan or the
// list of orders: both are made of the parts this gives.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme';
import { Turn } from '../theme/motion';
import { useLive } from '../store/live';
import { useMenu } from '../store/menu';
import { useDraft } from '../store/draft';
import { useConnection, send } from '../lib/ws';
import { useCan } from '../store/auth';
import { toast } from '../store/toast';
import { money, orderLabel, plural } from '../lib/format';
import { TYPE_LABEL, allSettled, cancelRequested, isOpen, itemsWith, onFloor } from '../lib/orders';
import { usePrices, useSeesBills } from '../lib/prices';
import { Txt } from '../components/Txt';
import { Glyph } from '../components/Glyph';
import { Button } from '../components/Button';
import { Why } from '../components/Feedback';
import { OrderLine, dishName, extrasOf } from '../components/OrderLines';
import { ItemSheet } from '../components/ItemSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { CancelSheet } from '../components/CancelSheet';
import { LineAct } from '../components/LineAct';
import { SlideButton } from '../components/SlideButton';

// The look of each kitchen state's heading: the dot and the words.
const LOOK = {
  unavailable: ['error', 'errorText'],
  ready: ['success', 'successText'],
  preparing: ['primary', 'link'],
  sent: ['quiet', 'text'],
};

// A tinted block with one thing to know about the whole order.
function Banner({ glyph, tone = 'success', title, text }) {
  const t = useTheme();
  const [bg, fg] = tone === 'success' ? ['successTint', 'successText'] : ['warningTint', 'warningText'];
  return (
    <View accessibilityRole="alert" style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: t.c[bg] }, t.outline]}>
      <Glyph name={glyph} size={20} color={fg} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={14} weight={600} color={fg}>
          {title}
        </Txt>
        {text ? (
          <Txt size={13} weight={500} color={fg}>
            {text}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

// In a tablet's panel, once every dish is on the table: a green tick and what comes next.
function Served({ text }) {
  const t = useTheme();
  return (
    <View accessibilityRole="alert" style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: t.c.successLine, backgroundColor: t.c.successTint }, t.outline]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
        <Glyph name="check" size={20} color="onSolid" stroke={2.6} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={15} weight={600} color="successText">
          Everything is served
        </Txt>
        <Txt size={12} weight={500} color="successText">
          {text}
        </Txt>
      </View>
    </View>
  );
}

//   id      the order; it may be gone (paid, cancelled): then only { order: null, synced } comes back
//   inset   its dishes stand on a white panel, so their cards are pale instead of white
//   onGone  the order has just left this waiter's hands: its last dish removed, its table closed
//   toBill  opens its bill (an order's id)
// Gives { order, head, body, sheets } to draw, and what OrderFoot needs.
export function useOrderView(id, { inset, onGone, toBill }) {
  const t = useTheme();
  const prices = usePrices();
  const seesBills = useSeesBills();
  const canClose = useCan('tables.close');
  const router = useRouter();
  const found = useLive((s) => s.orders.find((o) => o.id === id));
  const synced = useLive((s) => s.synced);
  const menuItems = useMenu((s) => s.items);
  const online = useConnection((s) => s.status) === 'online';
  const [busy, setBusy] = useState(null); // 'deliver' | 'close' | 'remove' | 'cancel' | item id
  const [editing, setEditing] = useState(null); // dish open in the item sheet
  const [removing, setRemoving] = useState(null); // dish waiting for "are you sure?"
  const [cancelling, setCancelling] = useState(null); // dish whose cancel is being asked for
  const [closing, setClosing] = useState(false);
  const [handing, setHanding] = useState(false); // "Close table?" for a waiter who does not take payment
  const [showDelivered, setShowDelivered] = useState(null); // null: open when nothing else is left to show

  // Editing a dish needs the menu (its sizes and chips).
  useEffect(() => {
    useMenu.getState().load();
  }, []);

  // A paid table stays here until it is closed, so the waiter can still close or move it.
  const order = found && onFloor(found) ? found : null;
  if (!order) return { order: null, synced };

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
      if (updated.status === 'cancelled') onGone(); // that was the last dish: the order is gone
    });
    setRemoving(null);
  };

  // The sheet stays open if the request fails, so it can be sent again.
  const requestCancel = ({ qty, reason }) => {
    const item = cancelling;
    return run('cancel', 'approval.request', { type: 'cancel', orderId: order.id, itemId: item.id, payload: { reason, qty } }, () => {
      toast(`${item.status === 'delivered' ? 'Void' : 'Cancel'} request sent to manager`, { icon: 'shield-account-outline' });
      setCancelling(null);
    });
  };

  // The meal is over: the table shows "Bill requested", joins the payment queue, and the bill opens.
  const askForBill = () =>
    run('close', 'bill.request', { orderId: order.id }, () => {
      setClosing(false);
      toBill(order.id);
    }).then(() => setClosing(false));
  const openBill = () => (order.bill_requested_at ? toBill(order.id) : setClosing(true));

  // A waiter who does not take payment closes the table: the bill goes to the counter, the table is
  // free for the next guests, and the order is locked (a manager can reopen it).
  const handOver = () =>
    run('close', 'order.handover', { orderId: order.id }, () => {
      setHanding(false);
      toast(`${dineIn ? orderLabel(order) : 'Order'} closed. The bill is with the manager.`, { icon: 'receipt-text-outline', tone: 'success', duration: 4000 });
      onGone();
    }).then(() => setHanding(false));

  // The guests have left a paid table: free it.
  const closePaidTable = () =>
    run('close', 'order.close', { orderId: order.id }, () => {
      toast(dineIn ? `${orderLabel(order)} closed and free again` : 'Order completed', { tone: 'success' });
      onGone();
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
    const asked = cancelRequested(order, item.id) ? order.pending_approvals.find((a) => a.order_item_id === item.id) : null;
    const dead = item.status === 'cancelled';
    const blocked = !!busy || !online;
    const sent = item.status === 'sent' || item.status === 'accepted';
    const locked = ['preparing', 'ready', 'delivered'].includes(item.status);
    const voids = item.status === 'delivered';
    const acts = [];
    if (!paidBill && sent) {
      acts.push(<LineAct key="edit" title="Edit" label={`Edit ${item.name_snapshot}`} glyph="pencil" loading={busy === item.id} disabled={blocked} onPress={() => setEditing(item)} />);
      acts.push(<LineAct key="remove" title="Remove" label={`Remove ${item.name_snapshot}`} glyph="close" disabled={blocked} onPress={() => setRemoving(item)} />);
    }
    if (!paidBill && locked && !asked) acts.push(<LineAct key="cancel" title={voids ? 'Request void' : 'Request cancel'} label={`${voids ? 'Request void' : 'Request cancel'}: ${item.name_snapshot}`} glyph="cancel-circle" disabled={blocked} onPress={() => setCancelling(item)} />);
    if (!paidBill && item.status === 'unavailable') {
      acts.push(<LineAct key="replace" title="Replace item" label={`Replace item: ${item.name_snapshot}`} glyph="plus" solid disabled={blocked} onPress={() => addMore(item)} />);
      acts.push(<LineAct key="remove" title="Remove" label={`Remove ${item.name_snapshot}`} glyph="close" disabled={blocked} onPress={() => setRemoving(item)} />);
    }
    return (
      <OrderLine
        qty={item.qty}
        veg={item.veg}
        name={dishName(item)}
        details={extrasOf(item) || (item.note || item.allergy_note ? null : 'No customisation')}
        note={item.note}
        allergy={item.allergy_note}
        dead={dead}
        price={prices.show ? money(item.qty * item.unit_price) : null}
      >
        {item.status === 'unavailable' && item.unavailable_reason ? (
          <Txt size={12} weight={600} color="errorText" style={{ marginTop: 4 }}>
            Kitchen: {item.unavailable_reason}
          </Txt>
        ) : null}
        {!paidBill && locked && asked ? (
          <View
            accessible
            accessibilityLabel={`${voids ? 'Void' : 'Cancel'} requested${asked.payload?.qty < item.qty ? ` for ${asked.payload.qty} of ${item.qty}` : ''}, waiting for a manager`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 28, marginTop: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.warningTint }}
          >
            <Glyph name="clock" size={13} color="warningText" />
            <Txt size={12} weight={600} color="warningText">
              {voids ? 'Void requested' : 'Cancel requested'}
              {asked.payload?.qty < item.qty ? ` · ${asked.payload.qty} of ${item.qty}` : ''}
            </Txt>
          </View>
        ) : null}
        {acts.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>{acts}</View> : null}
      </OrderLine>
    );
  };

  // A white card of dishes, a line between each.
  const rows = (items, under) =>
    items.map((item, i) => (
      <View key={item.id}>
        {i > 0 || under ? <View style={{ height: 1, marginHorizontal: 16, backgroundColor: t.c.line }} /> : null}
        {line(item)}
      </View>
    ));
  const plate = [{ overflow: 'hidden', backgroundColor: inset ? t.c.inset : t.c.card }, inset ? { borderWidth: 1, borderColor: t.c.insetLine } : [t.edge, t.name === 'light' ? { boxShadow: '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null], t.outline];
  const card = (items) => <View style={[plate, { borderRadius: 20 }]}>{rows(items)}</View>;

  // The heading of one part: a dot or drawing, its name, how many, and maybe a way to fold it.
  const heading = ({ dot, glyph, word, title, count, fold }) => {
    const inner = (
      <>
        {glyph ? <Glyph name={glyph} size={18} color={dot} stroke={2.2} /> : <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.c[dot] }} />}
        <Txt size={17} weight={600} color={word} accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt size={12} weight={500} color="textSecondary" tabular>
            {count}
          </Txt>
          {fold ? <Glyph name="chevron-up" size={16} color="textSecondary" /> : null}
        </View>
      </>
    );
    const row = { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22, paddingHorizontal: 4, marginTop: 16, marginBottom: 8 };
    return fold ? (
      <Pressable onPress={fold} hitSlop={{ top: 11, bottom: 11 }} accessibilityRole="button" aria-expanded accessibilityState={{ expanded: true }} accessibilityLabel={`${title}, ${count}, hide`} style={({ pressed }) => [row, { opacity: pressed ? 0.6 : 1 }]}>
        {inner}
      </Pressable>
    ) : (
      <View style={row}>{inner}</View>
    );
  };

  // One state of the kitchen: its heading and its dishes.
  const block = (key, title, items, note) =>
    items.length === 0 ? null : (
      <View key={key}>
        {heading({ dot: LOOK[key][0], word: LOOK[key][1], title, count: [plural(servings(items), 'item'), note].filter(Boolean).join(' · ') })}
        {card(items)}
      </View>
    );

  const nothingElse = unavailable.length + ready.length + preparing.length + waiting.length === 0;
  const deliveredOpen = (paidBill && !inset) || (showDelivered ?? nothingElse);
  const editingMenuItem = editing ? menuItems.find((m) => m.id === editing.menu_item_id) ?? null : null;
  const pending = !paidBill && settled && order.pending_approvals.length > 0;


  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={24} weight={600} accessibilityRole="header">
          {orderLabel(order)}
        </Txt>
        <Txt size={13} weight={500} color="textSecondary" style={{ marginTop: 2 }}>
          {[`Order #${order.number}`, TYPE_LABEL[order.type], order.guests && dineIn ? plural(order.guests, 'guest') : null].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      {prices.show ? (
        <Txt size={16} weight={600} tabular>
          {money(order.total)}
        </Txt>
      ) : null}
    </View>
  );

  const body = (
    <>
      {pending ? (
        <Banner glyph="clock" tone="warning" title="A request is waiting for a manager" text={seesBills ? 'The bill can be paid once it is decided.' : 'The table can be closed once it is decided.'} />
      ) : paidBill ? (
        <Banner
          glyph="check-circle"
          title={prices.show ? `Bill paid · ${money(order.total)}` : 'Bill paid'}
          text={!canClose ? 'A manager closes the table.' : dineIn ? 'Close the table when the guests leave, or move them from the floor plan.' : 'Complete the order.'}
        />
      ) : settled && delivered.length > 0 && !seesBills && !canClose ? (
        <Banner glyph="check-double" title="All items delivered" text="A manager closes the table." />
      ) : inset && settled && delivered.length > 0 ? (
        <Served text={[plural(servings(delivered), 'item'), order.bill_requested_at ? 'the bill is asked for' : seesBills ? 'ready for the bill' : dineIn ? 'the table can be closed' : 'the order can be closed'].join(' · ')} />
      ) : null}

      {block('unavailable', 'Unavailable', unavailable)}
      {block('ready', 'Ready', ready)}
      {block('preparing', 'Preparing', preparing, order.prep_minutes ? `about ${order.prep_minutes} min` : null)}
      {block('sent', 'Sent to kitchen', waiting)}

      {delivered.length === 0 ? null : inset ? (
        // In a panel: one card that opens where it is.
        <View style={[plate, { borderRadius: 18, marginTop: 16 }]}>
          <Pressable
            onPress={() => setShowDelivered(!deliveredOpen)}
            accessibilityRole="button"
            aria-expanded={deliveredOpen}
            accessibilityState={{ expanded: deliveredOpen }}
            accessibilityLabel={`Delivered, ${plural(servings(delivered), 'item')}, ${deliveredOpen ? 'hide' : 'show'}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, backgroundColor: pressed ? t.c.fill : 'transparent' })}
          >
            <Glyph name="check" size={18} color="success" stroke={2.4} />
            <Txt size={14} weight={600} style={{ flex: 1 }}>
              Delivered
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {plural(servings(delivered), 'item')}
            </Txt>
            <Turn on={deliveredOpen}>
              <Glyph name="chevron-down" size={18} color="textSecondary" />
            </Turn>
          </Pressable>
          {deliveredOpen ? rows(delivered, true) : null}
        </View>
      ) : (
        deliveredOpen ? (
          <View>
            {heading({ glyph: 'check-double', dot: 'success', word: 'successText', title: 'Delivered', count: plural(servings(delivered), 'item'), fold: paidBill ? undefined : () => setShowDelivered(false) })}
            {card(delivered)}
          </View>
        ) : (
          <Pressable
            onPress={() => setShowDelivered(true)}
            accessibilityRole="button"
            aria-expanded={false}
            accessibilityState={{ expanded: false }}
            accessibilityLabel={`Delivered, ${plural(servings(delivered), 'item')}, show`}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, marginTop: 16, paddingHorizontal: 16, borderRadius: 16, backgroundColor: pressed ? t.c.fill : t.c.card },
              t.edge,
              t.outline,
            ]}
          >
            <Glyph name="check" size={18} color="success" stroke={2.4} />
            <Txt size={14} weight={600} style={{ flex: 1 }}>
              Delivered
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {plural(servings(delivered), 'item')}
            </Txt>
            <Glyph name="chevron-down" size={18} color="textSecondary" />
          </Pressable>
        )
      )}

      {cancelled.length > 0 ? (
        <View>
          {heading({ glyph: 'close', dot: 'textSecondary', word: 'textSecondary', title: 'Cancelled', count: plural(servings(cancelled), 'item') })}
          {card(cancelled)}
        </View>
      ) : null}
    </>
  );

  const sheets = (
    <>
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
        confirmLabel="Get bill"
        busy={busy === 'close'}
        onConfirm={askForBill}
        onClose={() => setClosing(false)}
      />
      <ConfirmSheet
        visible={handing}
        title={dineIn ? `Close ${orderLabel(order)}?` : `Close order #${order.number}?`}
        text={`The bill goes to the manager${dineIn ? ' and the table is free for the next guests' : ''}. You cannot add items after this; only a manager can reopen it.`}
        confirmLabel={dineIn ? 'Close table' : 'Close order'}
        busy={busy === 'close'}
        onConfirm={handOver}
        onClose={() => setHanding(false)}
      />
      <CancelSheet item={cancelling} order={order} busy={busy === 'cancel'} onClose={() => setCancelling(null)} onSend={requestCancel} />
    </>
  );

  return {
    order, synced, head, body, sheets, inset, busy, online, dineIn, paidBill, settled, pending, seesBills, canClose, unavailable, readyQty,
    // everything the kitchen or the waiter still has to do something with
    openQty: servings([...unavailable, ...preparing, ...waiting]),
    deliver, addMore, openBill, askForBill, handOver, closePaidTable, askHandOver: () => setHanding(true), viewBill: () => toBill(order.id),
  };
}

// What happens next with the order, and Add items beside it (the main button while nothing else is).
//   slide  the tablet's list of orders: round, and what ends the visit is a bar to slide. Sliding it
//          does it at once; a tap asks first. Until every dish is served it is locked and says why.
export function OrderFoot({ view, slide }) {
  const { order, inset, busy, online, dineIn, paidBill, settled, pending, seesBills, canClose, unavailable, readyQty, openQty } = view;
  if (paidBill && !seesBills && !canClose) return null;
  const round = slide ? { borderRadius: 999, minHeight: 60 } : inset ? { borderRadius: 18 } : null; // a tablet's buttons are rounder
  const off = !!busy || !online;
  const bar = (title, onSlide, onTap) => <SlideButton key={title} round title={title} sliding={title} glyph={null} knob="arrow-right" said={title} hint="Slide right to do it at once, or tap" onSlide={onSlide} onTap={onTap} busy={busy === 'close' ? 'slide' : null} disabled={off} style={{ flex: 1 }} />;
  const locked = (title, glyph = 'lock') => <SlideButton round title={title} glyph={null} knob={glyph} said={title} disabled style={{ flex: 1 }} />;

  let next = null;
  if (paidBill) next = !canClose ? null : slide ? bar(dineIn ? 'Close table' : 'Complete order', view.closePaidTable, view.closePaidTable) : <Button title={dineIn ? 'Close table' : 'Complete order'} loading={busy === 'close'} disabled={!online} onPress={view.closePaidTable} style={[{ flex: 1 }, round]} />;
  else if (readyQty > 0) next = <Button title={`Deliver ready (${readyQty})`} loading={busy === 'deliver'} disabled={!online} onPress={view.deliver} style={[{ flex: 1 }, round]} />;
  else if (slide && !settled) next = locked(`${plural(openQty, 'item')} pending`);
  else if (slide && pending) next = locked('Waiting for a manager', 'clock');
  else if (settled && seesBills) next = slide ? bar(dineIn ? 'Close table' : 'Take payment', order.bill_requested_at ? view.openBill : view.askForBill, view.openBill) : <Button title="Bill & payment" after="arrow-right" disabled={off} onPress={view.openBill} style={[{ flex: 1 }, round]} />;
  else if (settled && canClose) next = slide ? bar(dineIn ? 'Close table' : 'Close order', view.handOver, view.askHandOver) : <Button title={dineIn ? 'Close table' : 'Close order'} disabled={off} onPress={view.askHandOver} style={[{ flex: 1 }, round]} />;

  return (
    <View>
      {!online ? <Why>Not connected. Buttons work again as soon as the connection is back.</Why> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {paidBill ? (
          seesBills ? <Button title="View bill" variant="secondary" disabled={!!busy} onPress={view.viewBill} style={[canClose ? { paddingHorizontal: 18 } : { flex: 1 }, round]} /> : null
        ) : (
          <Button title="Add items" icon="plus" variant={next || unavailable.length > 0 ? 'secondary' : 'primary'} disabled={off} onPress={() => view.addMore()} style={[next ? { paddingHorizontal: 18 } : { flex: 1 }, round]} />
        )}
        {next}
      </View>
    </View>
  );
}
