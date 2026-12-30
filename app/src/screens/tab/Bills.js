// A waiter's bills on a tablet (boards TabBills, TabBillsL): the list at the left, the chosen bill beside
// it, one button away from its payment. The round button on the panel's edge folds the list into a narrow
// row of tiles, so the bill can be shown to the guests across the whole page.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePlaceNames } from '../../lib/places';
import { useTheme } from '../../theme';
import { useAuth, useCan } from '../../store/auth';
import { toast } from '../../store/toast';
import { send } from '../../lib/ws';
import { useFold } from '../../lib/desk';
import { useTablet } from '../../lib/tablet';
import { minutesSince, useNow } from '../../lib/useNow';
import { BILL_STAGES, useWaiterBills } from '../../lib/useWaiterBills';
import { billState, sumsOf } from '../../lib/billState';
import { allSettled, amountDue, goodPayments, handedOver, isOpen, itemCount, liveItems, methodLabel, TYPE_LABEL } from '../../lib/orders';
import { clock, duration, elapsedShort, money, orderLabel, plural } from '../../lib/format';
import { round2 } from '../../lib/useBill';
import { TABLET_BILL, WAITER_PATHS } from '../../lib/paths';
import { printReceipt, shareReceipt } from '../../lib/receipt';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Button } from '../../components/Button';
import { ArrowDot } from '../../components/Kit';
import { VegMark } from '../../components/VegMark';
import { SearchField } from '../../components/Lists';
import { ListState } from '../../components/Feedback';
import { EmptyState } from '../../components/EmptyState';
import { dishName, extrasOf } from '../../components/OrderLines';
import { LinePills, SidePanel, StatePill, TabColumns, TabHead } from '../../components/Tab';

const WIDE = 560; // from here the preview is a table with a price for each dish
const DOT = { asked: 'primary', open: 'off', paid: 'success' };

const glyphOf = (order) => (order.type === 'delivery' ? 'scooter' : order.type === 'dine_in' ? 'receipt' : order.car_number ? 'car' : 'bag');
// A tile has room for one short word: the table, the end of a car's number, or the order's number.
const shortName = (order) => (order.type === 'dine_in' ? order.table_label : order.car_number ? `Car ${order.car_number.slice(-4)}` : `#${order.number}`);

// The square with the bill's drawing, green once it is paid.
function Mark({ order, size, radius }) {
  const t = useTheme();
  const paid = !isOpen(order);
  const glyph = glyphOf(order);
  return (
    <View style={[{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[paid ? 'successTint' : 'primaryTint'] }, t.outline]}>
      <Glyph name={glyph} size={Math.round(size * (glyph === 'scooter' ? 0.6 : 0.46))} color={paid ? 'success' : 'primary'} />
    </View>
  );
}

const said = (order) => `${orderLabel(order)}, order ${order.number}, ${money(order.total)}, ${billState(order).label}${order.pending_approvals.length ? ', a request is waiting' : ''}`;

function BillRow({ order, now, chosen, onPress }) {
  const t = useTheme();
  const placeOf = usePlaceNames();
  const tall = useTablet() === 'tall'; // a card is narrower there: three chips have to share 310 px
  const paid = !isOpen(order);
  const state = billState(order);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={said(order)}
      accessibilityState={{ selected: chosen }}
      aria-pressed={chosen}
      style={({ pressed }) => [
        { gap: 12, padding: 16, borderRadius: 20, backgroundColor: pressed ? t.c.fill : t.c.card },
        chosen ? { borderWidth: 2, borderColor: t.c.primary, padding: 15 } : t.edge,
        t.name === 'light' ? { boxShadow: chosen ? '0px 6px 18px rgba(244, 102, 27, 0.12)' : '0px 4px 12px rgba(24, 24, 27, 0.04)' } : null,
        t.outline,
        chosen ? t.picked : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Mark order={order} size={44} radius={12} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Txt size={16} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
              {orderLabel(order)}
            </Txt>
            <Txt size={13} weight={600} color="textSecondary" tabular>
              #{order.number}
            </Txt>
          </View>
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {[plural(itemCount(order), 'item'), order.type === 'dine_in' ? placeOf(order.area_id) : order.car_number ? 'In-car' : TYPE_LABEL[order.type]].filter(Boolean).join(' · ')}
          </Txt>
        </View>
        <Txt size={18} weight={600} tabular style={{ letterSpacing: -0.3 }}>
          {money(order.total)}
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <StatePill big label={state.label} tone={state.tone} />
          {order.pending_approvals.length ? <StatePill big label={tall ? 'Approval' : 'Needs approval'} tone="warning" /> : null}
          <View
            accessibilityLabel={paid ? `Paid at ${clock(order.paid_at)}` : `Open for ${duration(minutesSince(order.created_at, now))}`}
            style={[{ minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c.track }, t.outline]}
          >
            <Glyph name="clock" size={12} color="textMid" />
            <Txt size={12} weight={600} color="textMid" tabular>
              {paid ? clock(order.paid_at) : elapsedShort(minutesSince(order.created_at, now))}
            </Txt>
          </View>
        </View>
        <ArrowDot size={30} />
      </View>
    </Pressable>
  );
}

// One bill in the folded list: its table and its amount, a dot in the colour of its state.
function RailTile({ order, chosen, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={said(order)}
      accessibilityState={{ selected: chosen }}
      aria-pressed={chosen}
      style={({ pressed }) => [
        { minHeight: 94, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 9, paddingHorizontal: 4, borderRadius: 18, backgroundColor: pressed ? t.c.fill : t.c.card },
        chosen ? { borderWidth: 2, borderColor: t.c.primary, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 3 } : t.edge,
        t.name === 'light' ? { boxShadow: chosen ? '0px 6px 18px rgba(244, 102, 27, 0.14)' : '0px 2px 8px rgba(24, 24, 27, 0.04)' } : null,
        t.outline,
        chosen ? t.picked : null,
      ]}
    >
      <View>
        <Mark order={order} size={38} radius={11} />
        <View style={{ position: 'absolute', right: -3, top: -3, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: t.c.card, backgroundColor: t.c[order.pending_approvals.length ? 'amber' : DOT[billState(order).key]] }} />
      </View>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Txt size={12} weight={600} numberOfLines={1}>
          {shortName(order)}
        </Txt>
        <Txt size={11} weight={500} color="textSecondary" tabular numberOfLines={1}>
          {money(order.total)}
        </Txt>
      </View>
    </Pressable>
  );
}

// The dishes: two lines each beside the list, a table with a price column across the page.
function Dishes({ order, table }) {
  const t = useTheme();
  const card = [{ borderRadius: 18, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset, paddingHorizontal: table ? 18 : 16 }, t.outline];
  const items = liveItems(order);
  const line = (n) => (n ? { borderTopWidth: 1, borderTopColor: t.c.line } : null);
  if (!items.length)
    return (
      <View style={[...card, { paddingVertical: 16 }]}>
        <Txt size={14} weight={500} color="textSecondary">
          No dishes on this bill.
        </Txt>
      </View>
    );
  if (!table)
    return (
      <View style={card}>
        {items.map((item, n) => (
          <View key={item.id} style={[{ flexDirection: 'row', gap: 10, paddingVertical: 12 }, line(n)]}>
            <VegMark veg={item.veg} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={14} weight={600}>
                {dishName(item)}
              </Txt>
              <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={2}>
                {[`${item.qty} × ${money(item.unit_price)}`, extrasOf(item)].filter(Boolean).join(' · ')}
              </Txt>
            </View>
            <Txt size={15} weight={600} tabular>
              {money(round2(item.qty * item.unit_price))}
            </Txt>
          </View>
        ))}
      </View>
    );
  const cell = (label, width) => (
    <Txt size={12} weight={600} color="textSecondary" style={width ? { width, textAlign: width === 56 ? 'center' : 'right' } : { flex: 1 }}>
      {label}
    </Txt>
  );
  return (
    <View style={card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 37, paddingTop: 2 }}>
        {cell('Item')}
        {cell('Qty', 56)}
        {cell('Price', 84)}
        {cell('Amount', 92)}
      </View>
      {items.map((item) => (
        <View key={item.id} style={[{ minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }, line(1)]}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <VegMark veg={item.veg} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt size={14} weight={600}>
                {dishName(item)}
              </Txt>
              {extrasOf(item) ? (
                <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>
                  {extrasOf(item)}
                </Txt>
              ) : null}
            </View>
          </View>
          <View style={{ width: 56, alignItems: 'center' }}>
            <View style={[{ minWidth: 32, height: 28, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, alignItems: 'center', justifyContent: 'center' }, t.outline]}>
              <Txt size={13} weight={600} tabular accessibilityLabel={`Quantity ${item.qty}`}>
                {item.qty}
              </Txt>
            </View>
          </View>
          <Txt size={14} weight={500} color="textSecondary" tabular style={{ width: 84, textAlign: 'right' }}>
            {money(item.unit_price)}
          </Txt>
          <Txt size={15} weight={600} tabular style={{ width: 92, textAlign: 'right' }}>
            {money(round2(item.qty * item.unit_price))}
          </Txt>
        </View>
      ))}
    </View>
  );
}

// What it comes to, and what of it is paid already.
function Sums({ order }) {
  const t = useTheme();
  const takings = goodPayments(order);
  const row = (key, label, value, tone = 'textMid', strong) => (
    <View key={key} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={14} weight={strong ? 600 : 500} color={tone} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt size={14} weight={strong ? 600 : 500} color={tone} tabular>
        {value}
      </Txt>
    </View>
  );
  return (
    <View style={[{ paddingVertical: 6, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: t.c.insetLine, backgroundColor: t.c.inset }, t.outline]}>
      {sumsOf(order).map((l) => row(l.key, l.label, l.value, l.tone))}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56, borderTopWidth: 1, borderTopColor: t.c.cardLine }}>
        <Txt size={16} weight={600}>
          Total amount
        </Txt>
        <Txt size={26} weight={600} tabular style={{ letterSpacing: -0.5 }}>
          {money(order.total)}
        </Txt>
      </View>
      {takings.length ? (
        <View style={{ borderTopWidth: 1, borderTopColor: t.c.cardLine }}>
          {takings.map((p) => row(p.id, `${p.kind === 'refund' ? 'Given back · ' : ''}${methodLabel(p.method)} · ${clock(p.created_at)}`, `${p.kind === 'refund' ? '−' : ''}${money(p.amount)}`, p.kind === 'refund' ? 'errorText' : 'successText'))}
          {isOpen(order) ? row('due', 'Still to pay', money(amountDue(order)), 'text', true) : null}
        </View>
      ) : null}
    </View>
  );
}

function BillPreview({ order, width, now, onEdit, onPay }) {
  const t = useTheme();
  const collects = useCan('payments.collect');
  const closes = useCan('tables.close');
  const restaurant = useAuth((s) => s.restaurant);
  const [busy, setBusy] = useState(null);
  const paid = !isOpen(order);
  const seated = order.status === 'paid' && !handedOver(order);
  const dineIn = order.type === 'dine_in';
  const state = billState(order, now);
  const cooking = !paid && !allSettled(order);
  const asked = order.pending_approvals.length > 0;
  const act = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(null);
    }
  };
  const button = { height: 56, borderRadius: 18 };
  const print = (variant, style) => <Button title="Print receipt" icon="printer" variant={variant} loading={busy === 'print'} onPress={() => act('print', () => printReceipt(order, restaurant))} style={{ ...button, ...style }} />;
  const end = () =>
    act('close', async () => {
      await send('order.close', { orderId: order.id });
      toast(dineIn ? `${orderLabel(order)} closed and free again` : `${orderLabel(order)} completed`, { tone: 'success' });
    });

  const foot = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {!paid ? (
        <>
          <Button title="Edit order" variant="secondary" onPress={onEdit} style={{ ...button, paddingHorizontal: width < 380 ? 14 : 18 }} />
          <Button title={asked ? 'Open the request' : collects && !cooking ? 'Proceed to payment' : 'Open bill'} after="arrow-right" onPress={onPay} style={{ ...button, flex: 1, paddingHorizontal: 8 }} />
        </>
      ) : seated && closes ? (
        <>
          {print('secondary', { paddingHorizontal: 16 })}
          <Button title={dineIn ? 'Close table' : 'Complete order'} icon="check" variant="success" loading={busy === 'close'} onPress={end} style={{ ...button, flex: 1, paddingHorizontal: 12 }} />
        </>
      ) : (
        print('primary', { flex: 1 })
      )}
    </View>
  );

  return (
    <SidePanel title="Bill preview" width={width} foot={foot}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <Txt size={24} weight={600} accessibilityRole="header" style={{ flex: 1, letterSpacing: -0.4 }}>
          {orderLabel(order)}
        </Txt>
        <StatePill label={state.label} tone={state.tone} />
      </View>
      <Txt size={13} weight={500} color="textSecondary" tabular style={{ marginTop: 4 }}>
        {[`Order #${order.number}`, dineIn || order.car_number ? (dineIn ? TYPE_LABEL.dine_in : 'In-car') : null, order.guests ? plural(order.guests, 'guest') : null, order.customer_phone].filter(Boolean).join(' · ')}
      </Txt>
      <Txt size={12} weight={500} color="textSecondary" tabular style={{ marginTop: 3 }}>
        {[`Opened ${clock(order.created_at)}`, paid ? `Paid ${clock(order.paid_at)}` : duration(minutesSince(order.created_at, now)), order.waiter_name].filter(Boolean).join(' · ')}
      </Txt>
      <View style={{ gap: 16, marginTop: 16 }}>
        {asked || cooking ? (
          <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: t.c.warningTint }, t.outline]}>
            <Glyph name={asked ? 'lock' : 'cloche'} size={16} color="warningText" />
            <Txt size={13} weight={600} color="warningText" style={{ flex: 1 }}>
              {asked ? 'A request on this bill waits for a manager.' : 'Some dishes are not served yet. The bill is paid after that.'}
            </Txt>
          </View>
        ) : null}
        <Dishes order={order} table={width >= WIDE} />
        <Sums order={order} />
        {paid ? <Button title="Send receipt" icon="send" variant="link" small loading={busy === 'share'} onPress={() => act('share', async () => ((await shareReceipt(order, restaurant)) === 'copied' ? toast('Receipt copied', { tone: 'success' }) : null))} style={{ alignSelf: 'center' }} /> : null}
      </View>
    </SidePanel>
  );
}

export function TabBills() {
  const t = useTheme();
  const router = useRouter();
  const wide = useTablet() === 'wide';
  const now = useNow();
  const list = useWaiterBills();
  const { synced, bills, visible, stage, query, failed } = list;
  const [folded, fold] = useFold('potko.tab.bills');
  // The chosen bill stays chosen while the list moves under it; it changes when somebody taps another,
  // narrows the list or searches.
  const [openId, setOpenId] = useState(null);
  const first = visible[0]?.id ?? null;
  useEffect(() => {
    if (openId === null && first !== null) setOpenId(first);
  }, [openId, first]);
  useEffect(() => {
    if (openId !== null && first !== null && !visible.some((o) => o.id === openId)) setOpenId(first);
  }, [stage, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const opened = bills.find((o) => o.id === openId) ?? null;
  useEffect(() => {
    if (openId !== null && !opened && synced) setOpenId(null); // cancelled or merged meanwhile
  }, [openId, opened, synced]);

  const waiting = bills.filter((o) => billState(o).key === 'asked').length;
  const open = bills.filter(isOpen).length;
  const pick = (order) => () => setOpenId(order.id);

  return (
    <Screen fixed header={<AppHeader crumbs={[{ label: 'Tables', href: '/new-order/tables' }, { label: 'Bills' }]} />}>
      <TabHead
        title="Bills"
        right={
          synced ? (
            <Txt size={12} weight={500} color="textSecondary" tabular>
              {waiting ? `${waiting} waiting to pay` : `${open} open`}
            </Txt>
          ) : null
        }
      />
      <SearchField value={query} onChangeText={list.setQuery} placeholder="Search table, order or guest" label="Search bills" style={{ marginTop: 12 }} />
      <LinePills
        label="State of the bill"
        options={BILL_STAGES.map((s) => ({ value: s.key, label: s.label, count: list.count(s.key), line: s.line }))}
        value={stage}
        onChange={list.setStage}
        style={{ marginTop: 12 }}
      />
      <TabColumns
        width={wide ? 400 : 368}
        panel={opened ? (width) => <BillPreview key={opened.id} order={opened} width={width} now={now} onEdit={() => router.navigate(WAITER_PATHS.order(opened.id))} onPay={() => router.push(TABLET_BILL(opened.id))} /> : null}
        fold={{
          folded,
          onFold: () => fold(!folded),
          what: 'the bill list',
          rail: () => (
            <View accessibilityLabel="Bill list" style={{ gap: 8 }}>
              {visible.map((o) => (
                <RailTile key={o.id} order={o} chosen={o.id === openId} onPress={pick(o)} />
              ))}
            </View>
          ),
        }}
      >
        {() =>
          !synced ? (
            <ListState loading rows={4} rowHeight={120} />
          ) : (
            <View style={{ gap: 10 }}>
              {visible.map((o) => (
                <BillRow key={o.id} order={o} now={now} chosen={o.id === openId} onPress={pick(o)} />
              ))}
              {!visible.length ? (
                <EmptyState
                  art="slip"
                  title={!bills.length ? 'No bills yet' : list.searching ? 'No bill matches' : 'Nothing here right now'}
                  text={!bills.length ? 'The bill of every table you serve is here, from its first order until the day ends.' : list.searching ? 'Try a table, an order number or a guest.' : 'Choose another state to see the rest.'}
                />
              ) : null}
              {failed && (stage === 'all' || stage === 'paid') ? (
                <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 16, paddingRight: 8, borderRadius: 16, backgroundColor: t.c.card }, t.edge, t.outline]}>
                  <Txt size={13} weight={500} color="textSecondary" style={{ flex: 1 }}>
                    The bills paid earlier today could not be loaded.
                  </Txt>
                  <Button title="Try again" variant="link" small onPress={list.reload} />
                </View>
              ) : null}
            </View>
          )
        }
      </TabColumns>
    </Screen>
  );
}
