// Payments & checkout on a desktop (boards A3): the bills waiting to be paid in a column that folds
// away to a narrow rail, and the chosen bill beside it, from its dishes to the money.
import { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../theme';
import { Enter, Press } from '../../theme/motion';
import { useLive } from '../../store/live';
import { Pane, useFold } from '../../lib/desk';
import { MANAGER_PATHS } from '../../lib/paths';
import { money, orderLabel, plural } from '../../lib/format';
import { minutesSince, useNow } from '../../lib/useNow';
import { allSettled, amountDue, isOpen, liveItems, TYPE_LABEL } from '../../lib/orders';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { SearchField } from '../../components/Lists';
import { ListState } from '../../components/Feedback';
import { TableFilterSheet, NO_FILTER, filterCount } from '../../components/TableFilters';
import { FoldHandle, Groove, NoMatch, PeachTile, Pill, TextToggle } from '../../components/Desk';
import { BillScreen } from '../BillScreen';
import { DotLine } from './DeskBill';

const TILE = { dine_in: 'tables', takeaway: 'bag', delivery: 'delivery' };
const KEY = 'potko.paymentQueue'; // open or folded, remembered on this device
// Under 10 minutes grey, up to 20 amber, over 20 red.
const waitOf = (m) => (m > 20 ? ['error', 'errorText', 600] : m >= 10 ? ['warning', 'warningText', 600] : ['floorDot', 'textSecondary', 500]);
const waited = (m) => (m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`);
const since = (o) => o.bill_requested_at ?? o.created_at;
const shortName = (o) => (o.type === 'dine_in' ? o.table_label : (o.customer_name ?? o.car_number ?? `#${o.number}`).split(' ')[0].slice(0, 7));

const billPill = (o) => (o.paid_total > 0 ? ['Part paid', 'warning'] : o.handed_over_at ? ['Table closed', 'neutral'] : o.bill_requested_at ? ['Bill asked', 'primary'] : allSettled(o) ? ['All served', 'success'] : ['Being served', 'neutral']);

function Wait({ order, now }) {
  const t = useTheme();
  const m = minutesSince(since(order), now);
  const [dot, ink, weight] = waitOf(m);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[dot] }} />
      <Txt size={13} weight={weight} color={ink} tabular numberOfLines={1}>
        {waited(m)}
      </Txt>
    </View>
  );
}

function BillCard({ order, on, now, onPress }) {
  const t = useTheme();
  const [state, tone] = billPill(order);
  return (
    <Press
      scale={0.99}
      onPress={onPress}
      accessibilityRole="button"
      aria-current={on ? 'true' : undefined}
      accessibilityLabel={`${orderLabel(order)}, bill ${order.number}, ${money(amountDue(order))}, ${state}, ${waited(minutesSince(since(order), now))}`}
      style={({ hovered }) => [{ gap: 7, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card }, on ? null : t.lift]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <PeachTile glyph={TILE[order.type]} size={32} radius={9} mark={16} tone={on ? 'primaryTint' : 'fill'} color={on ? 'primary' : 'textMid'} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={14} weight={600} numberOfLines={2}>{orderLabel(order)}</Txt>
          <Txt size={12} weight={500} color="textSecondary" tabular>Bill #{order.number}</Txt>
        </View>
        <Txt size={15} weight={600} tabular>{money(amountDue(order))}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <DotLine size={12} facts={[order.guests ? plural(order.guests, 'guest') : null, TYPE_LABEL[order.type]]} />
        <Pill label={state} tone={tone} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 7, borderTopWidth: 1, borderTopColor: on ? t.c.primaryLine : t.c.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
          <DotLine size={12} facts={[order.waiter_name?.split(' ')[0], plural(liveItems(order).length, 'item')]} />
          <Wait order={order} now={now} />
        </View>
        <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1, borderColor: t.c.cardLine, backgroundColor: on ? t.c.primary : t.c.card }}>
          <Glyph name="arrow-right" size={16} color={on ? 'onPrimary' : 'text'} />
        </View>
      </View>
    </Press>
  );
}

// A bill on the folded queue: its table and amount; pointing at it shows the rest beside it.
function RailBill({ order, on, now, onPress }) {
  const t = useTheme();
  const [over, setOver] = useState(false);
  const [dot] = waitOf(minutesSince(since(order), now));
  return (
    <View style={{ zIndex: over ? 5 : 0 }}>
      <Press onPress={onPress} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} onFocus={() => setOver(true)} onBlur={() => setOver(false)} accessibilityRole="button" aria-current={on ? 'true' : undefined} accessibilityLabel={`${orderLabel(order)}, ${money(amountDue(order))}, waiting ${waited(minutesSince(since(order), now))}`} style={{ width: 72, height: 60, borderRadius: 14, borderWidth: on ? 1.5 : 1, borderColor: on ? t.c.primary : t.c.cardLine, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? t.c.primaryWash : t.c.card }}>
        <View style={{ position: 'absolute', top: 8, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: t.c[dot] }} />
        <Txt size={14} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={1}>{shortName(order)}</Txt>
        <Txt size={11} weight={500} color="textSecondary" tabular>{money(amountDue(order))}</Txt>
      </Press>
      {over ? (
        <View style={{ position: 'absolute', left: 84, top: 0, width: 260, gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, boxShadow: `0px 12px 32px ${t.c.shadow}`, pointerEvents: 'none' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PeachTile glyph={TILE[order.type]} size={32} radius={9} tone="fill" color="textMid" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt size={14} weight={600} numberOfLines={2}>{orderLabel(order)}</Txt>
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>Bill #{order.number} · {order.waiter_name}</Txt>
            </View>
            <Txt size={15} weight={600} tabular>{money(amountDue(order))}</Txt>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.line }}>
            <Txt size={12} weight={500} color="textSecondary">{plural(liveItems(order).length, 'item')} · {TYPE_LABEL[order.type]}</Txt>
            <Wait order={order} now={now} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

//   first  the bill to open with (its own address, /payments/bill/12)
export function DeskPayments({ first }) {
  const t = useTheme();
  const now = useNow();
  const orders = useLive((s) => s.orders);
  const areas = useLive((s) => s.areas);
  const floors = useLive((s) => s.floors);
  const tables = useLive((s) => s.tables);
  const synced = useLive((s) => s.synced);
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const [newest, setNewest] = useState(false);
  const [filter, setFilter] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [chosen, setChosen] = useState(first ?? null);
  const [folded, fold] = useFold(KEY);
  const [high, setHigh] = useState(632); // the height the queue has
  const queueWidth = useWindowDimensions().width < 1440 ? 280 : 320;
  useEffect(() => {
    if (first) setChosen(first);
  }, [first]);

  const words = query.trim().toLowerCase();
  const queue = orders.filter((o) => isOpen(o) && (o.bill_requested_at || o.paid_total > 0));
  const within = (choice) =>
    queue.filter((o) => (!choice.areaIds || choice.areaIds.includes(o.type === 'dine_in' ? o.area_id : null)) && (!words || [orderLabel(o), o.table_label, `#${o.number}`, o.waiter_name, o.customer_name, o.customer_phone].some((x) => x != null && String(x).toLowerCase().includes(words))));
  const found = within(filter);
  const bills = found.filter((o) => type === 'all' || o.type === type).sort((a, b) => (newest ? -1 : 1) * (new Date(since(a)) - new Date(since(b))));
  // The chosen bill stays while it is being paid, even after it has left the queue. A bill opened by its
  // address that nobody asked for yet stands beside the queue too.
  const open = (chosen && orders.some((o) => o.id === chosen) ? chosen : null) ?? bills[0]?.id ?? null;
  const count = (key) => found.filter((o) => key === 'all' || o.type === key).length;
  const picked = areas.filter((a) => filter.areaIds?.includes(a.id));
  const areaName = picked.length === 1 ? picked[0].name : picked.length ? `${picked.length} areas` : 'All areas';
  // The folded queue shows as many bills as fit under each other, always with the open one among them.
  const at = bills.findIndex((o) => o.id === open);
  const room = Math.max(1, Math.floor((high - 40 - 48) / 68));
  const from = Math.max(0, Math.min(at - Math.floor(room / 2), bills.length - room));
  const turn = (by) => (at >= 0 && bills[at + by] ? () => setChosen(bills[at + by].id) : undefined);

  return (
    <Screen fixed tight header={<AppHeader title="Payments & checkout" crumbs={[{ label: 'Payments & checkout' }]} />}>
      <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search table, bill, waiter or phone" short="Search" filter={areas.length > 1 ? { on: filterCount(filter), onPress: () => setFiltering(true) } : undefined} style={{ flex: 1, minHeight: 40, paddingVertical: 0, borderRadius: 13 }} />
          {areas.length > 1 ? (
            <Press onPress={() => setFiltering(true)} accessibilityRole="button" accessibilityLabel={`Dining area: ${areaName}. Change`} style={({ hovered }) => [{ height: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 13, backgroundColor: hovered ? t.c.fill : t.c.card }, t.edge, t.outline]}>
              <Glyph name="tables" size={15} color="primary" />
              <Txt size={13} weight={600}>{areaName}</Txt>
              <Glyph name="chevron-down" size={14} color="textSecondary" />
            </Press>
          ) : null}
        </View>
        <Groove label="Kind of order" value={type} onChange={setType} height={34} options={['all', 'dine_in', 'takeaway', 'delivery'].map((k) => ({ value: k, label: `${k === 'all' ? 'All' : TYPE_LABEL[k]} ${count(k)}` }))} />
        {!synced ? (
          <ListState loading rowHeight={150} />
        ) : !open ? (
          queue.length ? <NoMatch title="No bills match" onClear={() => { setQuery(''); setType('all'); setFilter(NO_FILTER); }} /> : <ListState empty art="slip" title="No bills waiting" text="A bill joins this queue when a waiter asks for it." />
        ) : (
          <View onLayout={(e) => setHigh(e.nativeEvent.layout.height)} style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 14 }}>
            {folded ? (
              <Enter key="rail" style={{ width: 72, gap: 8, zIndex: 4 }}>
                <View style={{ height: 32, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Txt size={13} weight={600}>Queue</Txt>
                  <Pill label={String(bills.length)} tone="primary" style={{ minHeight: 20, paddingHorizontal: 6 }} />
                </View>
                {bills.slice(from, from + room).map((o) => <RailBill key={o.id} order={o} on={o.id === open} now={now} onPress={() => setChosen(o.id)} />)}
                <Press onPress={() => fold(false)} accessibilityRole="button" accessibilityLabel="Show payment queue" style={({ hovered }) => ({ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: hovered ? t.c.chair : 'transparent' })}>
                  <Glyph name="chevron-right" size={18} color="hint" />
                </Press>
              </Enter>
            ) : (
              <Enter key="queue" style={{ width: queueWidth, minHeight: 0, gap: 6 }}>
                <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10 }}>
                  <Txt size={14} weight={600} accessibilityRole="header" style={{ flex: 1 }}>Payment queue ({bills.length})</Txt>
                  <TextToggle title={newest ? 'Newest first' : 'Oldest first'} label={`${newest ? 'Newest' : 'Oldest'} first. Change the order`} up={!newest} onPress={() => setNewest((v) => !v)} />
                </View>
                <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingRight: 6, paddingBottom: 8 }}>
                  {bills.map((o) => <BillCard key={o.id} order={o} on={o.id === open} now={now} onPress={() => setChosen(o.id)} />)}
                  {bills.length === 0 ? <Txt size={13} weight={500} color="textSecondary" style={{ padding: 4 }}>No bills are waiting.</Txt> : null}
                </ScrollView>
              </Enter>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <FoldHandle folded={folded} onPress={() => fold(!folded)} what="payment queue" />
              <View style={[{ flex: 1, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
                <Pane.Provider value>
                  <BillScreen key={open} orderId={open} paths={MANAGER_PATHS} onLeave={() => setChosen(null)} queue={folded ? { at: at + 1, of: bills.length, before: turn(-1), after: turn(1) } : undefined} />
                </Pane.Provider>
              </View>
            </View>
          </View>
        )}
      </View>
      <TableFilterSheet visible={filtering} onClose={() => setFiltering(false)} value={filter} onApply={setFilter} floors={floors} areas={areas} tables={tables} kinds={false} noun="bill" countOf={(choice) => within(choice).length} perArea={(id) => queue.filter((o) => o.type === 'dine_in' && o.area_id === id).length} />
    </Screen>
  );
}
