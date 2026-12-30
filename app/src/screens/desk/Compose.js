// Taking an order on a desktop: the menu at the left, the order at the right. The same page takes a
// new order (how it is served, the table or the customer, who serves it) and adds dishes to one that
// is already with the kitchen (orderId).
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useLive } from '../../store/live';
import { useMenu } from '../../store/menu';
import { useAuth } from '../../store/auth';
import { lineTotal, totals, useDraft } from '../../store/draft';
import { api } from '../../lib/api';
import { send } from '../../lib/ws';
import { toast } from '../../store/toast';
import { money, orderLabel, plural, tableName } from '../../lib/format';
import { isOpen } from '../../lib/orders';
import { useNow } from '../../lib/useNow';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { FieldScroll } from '../../components/FieldScroll';
import { Glyph } from '../../components/Glyph';
import { VegMark } from '../../components/VegMark';
import { Picture } from '../../components/Picture';
import { Stepper } from '../../components/Stepper';
import { SearchField } from '../../components/Lists';
import { Chip } from '../../components/Chip';
import { TextField } from '../../components/TextField';
import { PlainFields } from '../../lib/desk';
import { ListState } from '../../components/Feedback';
import { EmptyState } from '../../components/EmptyState';
import { BottomSheet } from '../../components/BottomSheet';
import { FloorPlan } from '../../components/FloorPlan';
import { CodeChip } from '../../components/Kit';
import { ItemSheet, lineFor, quickAddable } from '../../components/ItemSheet';
import { DeskButton, DropButton, Groove } from '../../components/Desk';

const TYPES = [
  { value: 'dine_in', label: 'Dine-in', glyph: 'tables' },
  { value: 'takeaway', label: 'Takeaway', glyph: 'bag' },
  { value: 'delivery', label: 'Delivery', glyph: 'delivery' },
];

// The dishes: a search, the categories down the side, and a card for each dish.
function Dishes({ onOpen }) {
  const t = useTheme();
  const { categories, items, status, error, load } = useMenu();
  const lines = useDraft((s) => s.lines);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('all');
  const [veg, setVeg] = useState('all');
  useEffect(() => {
    load();
  }, [load]);
  const words = query.trim().toLowerCase();
  const shown = useMemo(
    () => items.filter((i) => (words ? `${i.name} ${i.code}`.toLowerCase().includes(words) : open === 'all' || i.category_id === open) && (veg === 'all' || !!i.veg === (veg === 'veg'))),
    [items, words, open, veg]
  );
  const add = (item) => {
    if (!quickAddable(item) || item.sizes?.length > 0) return onOpen(item);
    useDraft.getState().addLine(lineFor(item));
  };
  const count = (id) => items.filter((i) => id === 'all' || i.category_id === id).length;
  return (
    <View style={{ flex: 1, minWidth: 0, minHeight: 0, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search a dish or its Item ID" />
        </View>
        <Groove label="Veg or non-veg" value={veg} onChange={setVeg} options={[{ value: 'all', label: 'All' }, { value: 'veg', label: 'Veg' }, { value: 'non', label: 'Non-veg' }]} />
      </View>
      {status === 'error' ? (
        <ListState error={error} onRetry={load} />
      ) : status !== 'ready' ? (
        <ListState loading rows={6} rowHeight={72} />
      ) : (
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 16 }}>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ width: 188, flexGrow: 0 }} contentContainerStyle={{ gap: 4, paddingBottom: 12 }} accessibilityRole="tablist" accessibilityLabel="Categories">
            {[{ id: 'all', name: 'All dishes' }, ...categories].map((c) => {
              const on = !words && c.id === open;
              return (
                <Press key={c.id} onPress={() => { setOpen(c.id); setQuery(''); }} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }} style={({ hovered }) => ({ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? t.c.primaryTint : hovered ? t.c.fill : 'transparent' })}>
                  <Txt size={13} weight={on ? 600 : 500} color={on ? 'orangeInk' : 'text'} numberOfLines={2} style={{ flex: 1 }}>
                    {c.name}
                  </Txt>
                  <Txt size={12} weight={500} color="textSecondary" tabular>
                    {count(c.id)}
                  </Txt>
                </Press>
              );
            })}
          </ScrollView>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 20, paddingRight: 4 }}>
            {shown.length === 0 ? <ListState empty art="find" title="No dish matches" text="Try another name, Item ID or category." /> : null}
            {shown.map((item) => {
              const n = lines.reduce((k, l) => k + (l.itemId === item.id ? l.qty : 0), 0);
              const price = !(item.open_price && !(item.price > 0));
              return (
                <Press
                  key={item.id}
                  scale={0.98}
                  disabled={!item.available}
                  onPress={() => add(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${item.name}, ${item.code}${price ? `, ${money(item.price)}` : ''}${item.available ? '' : ', unavailable'}${n ? `, ${n} in the order` : ''}`}
                  style={({ hovered }) => [{ flexGrow: 1, flexBasis: 200, maxWidth: 300, minHeight: 112, padding: 13, gap: 8, justifyContent: 'space-between', borderRadius: 18, borderWidth: 1, borderColor: n ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: n ? t.c.primaryWash : t.c.card, opacity: item.available ? 1 : 0.55 }, t.outline]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    {item.image_id ? <Picture imageId={item.image_id} size={40} radius={10} /> : null}
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <VegMark veg={item.veg} size={15} />
                        <CodeChip code={item.code} />
                      </View>
                      <Txt size={14} weight={600} numberOfLines={2}>
                        {item.name}
                      </Txt>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Txt size={15} weight={600} color={item.available ? 'text' : 'errorText'} tabular>
                      {!item.available ? 'Unavailable' : price ? money(item.price) : 'Open price'}
                    </Txt>
                    {item.available ? (
                      <View style={{ minWidth: 32, height: 32, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: n ? t.c.primary : t.c.primaryTint }}>
                        {n ? (
                          <Txt size={13} weight={600} color="onPrimary" tabular>
                            {n}
                          </Txt>
                        ) : (
                          <Glyph name="plus" size={15} color="primary" />
                        )}
                      </View>
                    ) : null}
                  </View>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// Choosing the table on the plan of its area. Only free tables can be taken.
function TablePicker({ visible, onClose, onPick, busyId }) {
  const now = useNow();
  const areas = useLive((s) => s.areas).filter((a) => a.active);
  const tables = useLive((s) => s.tables);
  const userId = useAuth((s) => s.user?.id);
  const [areaId, setAreaId] = useState(null);
  const area = areaId ?? areas.find((a) => tables.some((x) => x.area_id === a.id && x.status === 'free'))?.id ?? areas[0]?.id;
  // A table I am holding already (the page was closed before the order was sent) is free to me.
  const mine = (x) => x.status === 'occupied' && !x.order_id && x.locked_by === userId;
  const here = tables.filter((x) => x.active && x.area_id === area).map((x) => (mine(x) ? { ...x, status: 'free' } : x));
  const free = (x) => x.status === 'free';
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Choose a table" subtitle="Free tables are lit. The table is held for you while you take the order." wide>
      <View style={{ gap: 14 }}>
        {areas.length > 1 ? <Groove label="Dining area" value={area} onChange={setAreaId} options={areas.map((a) => ({ value: a.id, label: a.name }))} /> : null}
        <FloorPlan brief roomy tables={here} now={now} onPress={(x) => (free(x) ? onPick(x) : toast(`${tableName(x.label)} is not free.`, { icon: 'information-outline' }))} dim={(x) => !free(x)} busyId={busyId} />
      </View>
    </BottomSheet>
  );
}

function Line({ line, onEdit }) {
  const t = useTheme();
  const more = [...(line.addons || []).map((a) => a.name), ...line.customisations, line.note, line.allergyNote ? `Allergy: ${line.allergyNote}` : null].filter(Boolean).join(' · ');
  const name = `${line.name}${line.size ? ` (${line.size})` : ''}`;
  return (
    <View style={{ paddingVertical: 11, gap: 8, borderTopWidth: 1, borderTopColor: t.c.line }}>
      <Press onPress={onEdit} scale={0.99} accessibilityRole="button" accessibilityLabel={`Change ${name}`} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'flex-start', gap: 8, opacity: hovered ? 0.7 : 1 })}>
        <View style={{ paddingTop: 3 }}>
          <VegMark veg={line.veg} size={14} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={14} weight={600}>
            {name}
          </Txt>
          {more ? (
            <Txt size={12} weight={500} color="textSecondary">
              {more}
            </Txt>
          ) : null}
        </View>
        <Txt size={14} weight={600} tabular>
          {money(lineTotal(line))}
        </Txt>
      </Press>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Stepper compact value={line.qty} onChange={(qty) => useDraft.getState().updateLine(line.key, { qty })} />
        <Press onPress={() => useDraft.getState().removeLine(line.key)} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.errorTint : 'transparent' })}>
          <Glyph name="trash" size={17} color="errorText" />
        </Press>
      </View>
    </View>
  );
}

export function Compose({ orderId, tableId }) {
  const t = useTheme();
  const router = useRouter();
  const me = useAuth((s) => s.user);
  const order = useLive((s) => (orderId ? s.orders.find((o) => o.id === orderId) : null));
  const tables = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const items = useMenu((s) => s.items);
  const draft = useDraft();
  const [sheetItem, setSheetItem] = useState(null);
  const [editing, setEditing] = useState(null);
  const [picking, setPicking] = useState(false);
  const [holding, setHolding] = useState(null);
  const [sending, setSending] = useState(false);
  const [waiters, setWaiters] = useState([]);
  const [waiterId, setWaiterId] = useState('me');
  const [recent, setRecent] = useState([]);
  const adding = !!orderId;

  const hold = async (table) => {
    setHolding(table.id);
    try {
      const held = await send('table.lock', { tableId: table.id });
      const s = useDraft.getState();
      s.releaseTable(held.id);
      s.setDetails({ type: 'dine_in', table: { id: held.id, label: held.label } });
      setPicking(false);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setHolding(null);
    }
  };

  // A page left half-way gives its table back; nothing was sent, so nothing is lost but the list.
  useEffect(() => {
    if (adding) return undefined;
    useDraft.getState().start('dine_in');
    api('/users?role=waiter').then((d) => setWaiters((d.users ?? d).filter((u) => u.role === 'waiter' && u.active !== false))).catch(() => {});
    return () => {
      const s = useDraft.getState();
      if (!s.addTo) {
        s.releaseTable();
        s.clear();
      }
    };
  }, [adding]);
  const asked = tableId ? tables.find((x) => x.id === tableId) : null;
  // Free, or held by me already (the page was reloaded before the order was sent).
  const wanted = !!asked && (asked.status === 'free' || (asked.status === 'occupied' && !asked.order_id && asked.locked_by === me?.id));
  const [took, setTook] = useState(false);
  useEffect(() => {
    if (adding || !wanted || took) return;
    setTook(true);
    hold(asked);
  }, [adding, wanted, took]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (order && useDraft.getState().addTo?.orderId !== order.id) useDraft.getState().startAdd(order);
  }, [order]);
  const type = draft.type ?? 'dine_in';
  useEffect(() => {
    if (adding || type === 'dine_in') return;
    api(`/orders/recent-customers?type=${type}`).then((d) => setRecent(d.customers)).catch(() => setRecent([]));
  }, [adding, type]);

  const crumbs = adding ? [{ label: 'Orders & floor', href: '/orders' }, { label: order ? orderLabel(order) : 'Order', href: `/orders/${orderId}` }, { label: 'Add items' }] : [{ label: 'Orders & floor', href: '/orders' }, { label: 'New order' }];
  if (adding && synced && (!order || !isOpen(order))) {
    return (
      <Screen header={<AppHeader title="Add items" crumbs={crumbs} />}>
        <EmptyState art="slip" title="Nothing can be added" text="This order is paid or closed." />
      </Screen>
    );
  }

  const lines = !adding || draft.addTo?.orderId === orderId ? draft.lines : [];
  const { count, subtotal } = totals(lines);
  const table = draft.table;
  const missing = adding ? null : type === 'dine_in' ? (table ? null : 'Choose a table.') : type === 'delivery' ? (draft.customerName.trim() ? null : 'Type the customer’s name.') : draft.customerName.trim() || draft.carNumber.trim() ? null : 'Type a name or a car number.';
  const why = !count ? 'Choose the dishes from the menu.' : missing;

  const sendIt = async () => {
    setSending(true);
    try {
      const sent = await send(
        adding ? 'order.addItems' : 'order.create',
        {
          ...(adding
            ? { orderId }
            : {
                type,
                tableId: type === 'dine_in' ? table.id : undefined,
                guests: type === 'dine_in' ? draft.guests ?? seats : undefined,
                customerName: draft.customerName.trim(),
                customerPhone: draft.customerPhone.trim(),
                deliveryAddress: type === 'delivery' ? draft.deliveryAddress.trim() : '',
                carNumber: type === 'takeaway' ? draft.carNumber.trim().toUpperCase() : '',
                waiterId: waiterId === 'me' ? undefined : waiterId,
              }),
          items: lines.map((l) => ({ menuItemId: l.itemId, price: l.openPrice ?? undefined, size: l.size, qty: l.qty, customisations: l.customisations, addons: (l.addons || []).map(({ group, name }) => ({ group, name })), note: l.note, allergyNote: l.allergyNote })),
        },
        draft.clientId // the same id on a retry, so the kitchen never gets the order twice
      );
      useDraft.getState().clear();
      toast(adding ? `${plural(count, 'item')} sent to the kitchen` : `Sent to the kitchen · Order #${sent.number} · ${orderLabel(sent)}`, { tone: 'success' });
      if (adding && router.canGoBack()) router.back();
      else router.replace(`/orders/${sent.id}`);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
      if (err.code === 'item_unavailable' || err.code === 'unknown_item') useMenu.getState().load();
      if (err.code === 'table_not_yours') useDraft.getState().setDetails({ table: null });
    } finally {
      setSending(false);
    }
  };

  const changeType = (next) => {
    draft.releaseTable();
    draft.setDetails({ type: next, table: null, guests: null });
  };
  const seats = table ? tables.find((x) => x.id === table.id)?.seats ?? 2 : 2;
  const field = (key) => ({ value: draft[key], onChangeText: (v) => draft.setDetails({ [key]: v }) });

  return (
    <Screen fixed header={<AppHeader title={adding ? `Add items · ${order ? orderLabel(order) : ''}` : 'New order'} crumbs={crumbs} />}>
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 16 }}>
        <Dishes onOpen={setSheetItem} />
        <View style={[{ width: 372, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          <FieldScroll style={{ flex: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }}>
            {adding ? (
              <View style={{ gap: 2 }}>
                <Txt size={18} weight={600} accessibilityRole="header">
                  {order ? orderLabel(order) : 'Order'}
                </Txt>
                <Txt size={13} weight={500} color="textSecondary">
                  {order ? `Order #${order.number} · ${plural(order.items.length, 'dish', 'dishes')} already with the kitchen` : ''}
                </Txt>
              </View>
            ) : (
              <>
                <Groove choice label="Kind of order" value={type} onChange={changeType} options={TYPES} />
                {type === 'dine_in' ? (
                  <>
                    <Press onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={table ? `${tableName(table.label)}. Change the table` : 'Choose a table'} style={({ hovered }) => ({ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderStyle: table ? 'solid' : 'dashed', borderColor: table ? t.c.primary : t.c.dashed, backgroundColor: table ? t.c.primaryWash : hovered ? t.c.fill : t.c.card })}>
                      <Glyph name="tables" size={19} color="primary" />
                      <Txt size={15} weight={600} style={{ flex: 1 }}>
                        {table ? tableName(table.label) : 'Choose a table'}
                      </Txt>
                      {table ? <Txt size={13} weight={600} color="link">Change</Txt> : <Glyph name="chevron-right" size={16} color="textSecondary" />}
                    </Press>
                    {table ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Txt size={13} weight={600}>Guests</Txt>
                        <Stepper compact value={draft.guests ?? seats} onChange={(guests) => draft.setDetails({ guests })} />
                      </View>
                    ) : null}
                  </>
                ) : (
                  <View style={{ gap: 10 }}>
                    <PlainFields.Provider value>
                      {type === 'takeaway' ? <TextField label="Car number" {...field('carNumber')} placeholder="PB10AB1234" autoCapitalize="characters" maxLength={20} /> : null}
                      <TextField label="Customer name" optional={type === 'takeaway' ? 'or the car number' : undefined} {...field('customerName')} placeholder="e.g. Rahul Mehta" autoCapitalize="words" maxLength={80} />
                      <TextField label="Phone" optional {...field('customerPhone')} placeholder="98765 43210" keyboardType="phone-pad" maxLength={20} />
                      {type === 'delivery' ? <TextField label="Delivery address" optional {...field('deliveryAddress')} placeholder="House, street, landmark" autoCapitalize="sentences" multiline maxLength={200} /> : null}
                    </PlainFields.Provider>
                    {recent.length ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {recent.slice(0, 4).map((c, i) => (
                          <Chip key={i} label={c.car_number || c.customer_name} onPress={() => draft.setDetails({ customerName: c.customer_name || '', customerPhone: c.customer_phone || '', deliveryAddress: c.delivery_address || '', carNumber: c.car_number || '' })} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                )}
                {waiters.length ? (
                  <View style={{ gap: 6 }}>
                    <Txt size={13} weight={600}>Served by</Txt>
                    <DropButton label="Served by" glyph="user" value={waiterId} onChange={setWaiterId} options={[{ value: 'me', label: `${me?.name ?? 'Me'} (you)` }, ...waiters.map((w) => ({ value: w.id, label: w.name, note: w.online ? 'Online' : undefined }))]} />
                  </View>
                ) : null}
              </>
            )}
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 10 }}>
                <Txt size={15} weight={600} accessibilityRole="header">{adding ? 'To send' : 'Order'}</Txt>
                <Txt size={12} weight={500} color="textSecondary" tabular>{plural(count, 'item')}</Txt>
              </View>
              {lines.map((line) => <Line key={line.key} line={line} onEdit={() => setEditing(line)} />)}
              {count === 0 ? (
                <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.cardLine }}>
                  <Glyph name="cloche" size={26} color="hint" />
                  <Txt size={13} weight={500} color="textSecondary" center>Dishes you choose appear here.</Txt>
                </View>
              ) : null}
            </View>
          </FieldScroll>
          <View style={{ gap: 10, padding: 18, borderTopWidth: 1, borderTopColor: t.c.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <View>
                <Txt size={14} weight={600}>Items total</Txt>
                <Txt size={12} weight={500} color="textSecondary">Tax is added on the bill</Txt>
              </View>
              <Txt size={24} weight={600} tabular>{money(subtotal)}</Txt>
            </View>
            <DeskButton tall variant="primary" glyph="send" title="Send to kitchen" disabled={!!why} busy={sending} onPress={sendIt} />
            {why ? <Txt size={12} weight={500} color="textSecondary" center>{why}</Txt> : null}
          </View>
        </View>
      </View>
      <TablePicker visible={picking} onClose={() => setPicking(false)} onPick={hold} busyId={holding} />
      <ItemSheet item={sheetItem} onClose={() => setSheetItem(null)} onDone={() => {}} />
      <ItemSheet item={editing ? items.find((m) => m.id === editing.itemId) ?? null : null} line={editing} onClose={() => setEditing(null)} onDone={() => {}} />
    </Screen>
  );
}
