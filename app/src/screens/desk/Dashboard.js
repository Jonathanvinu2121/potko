// The office dashboard on a desktop (board A1): what to do next beside the title, the day at a glance,
// what is happening right now, sales by day and by hour, what sells, what needs somebody, the latest
// orders and who is working.
import { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { useMenu } from '../../store/menu';
import { useStaff } from '../../store/staff';
import { api } from '../../lib/api';
import { minutesSince } from '../../lib/useNow';
import { arrow, change, hourName, inWords } from '../../lib/reports';
import { useApprovals } from '../../lib/useApprovals';
import { MANAGER_PATHS } from '../../lib/paths';
import { clock, count, elapsed, money, moneyShort, orderLabel, plural } from '../../lib/format';
import { amountDue, isOpen, itemCount, orderStage } from '../../lib/orders';
import { ROLE_LABEL } from '../../lib/roles';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Skeleton } from '../../components/Skeleton';
import { ArrowDot } from '../../components/Kit';
import { GettingStarted } from '../../components/GettingStarted';
import { Columns, DeskButton, DeskLink, DeskTable, Face, Groove, Over, Panel, PeachTile, Pill, Share, TabText, Two } from '../../components/Desk';
import { Floor, Kitchen, Payments } from './LiveNow';

const TILE = { primary: ['primaryTint', 'primary'], error: ['errorTint', 'errorText'], warning: ['warningTint', 'warningText'], neutral: ['track', 'textSecondary'] };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayName = (bucket) => DAYS[new Date(`${bucket.slice(0, 10)}T12:00:00`).getDay()];
const hourAt = (bucket) => Number(bucket.slice(11, 13));

// One of the three large tiles of the day: it opens the page it is about.
function Glance({ glyph, title, value, spoken, note, tone, onPress }) {
  const t = useTheme();
  return (
    <Press
      scale={0.98}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}: ${spoken ?? value}${note ? `, ${inWords(note)}` : ''}`}
      style={({ hovered }) => [{ flex: 1, minWidth: 0, gap: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: t.radius.card, backgroundColor: hovered && onPress ? t.c.background : t.c.card }, t.lift, t.outline]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PeachTile glyph={glyph} />
        <Txt size={14} weight={600} numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </Txt>
        {onPress ? <ArrowDot /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <Txt size={32} weight={600} tabular numberOfLines={1} style={{ lineHeight: t.size(36), letterSpacing: -0.8 }}>
          {value}
        </Txt>
        {note ? <Pill label={note} tone={tone} /> : null}
      </View>
    </Press>
  );
}

function Small3({ label, value, spoken, note, tone = 'text' }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${spoken ?? value}${note ? `, ${inWords(note)}` : ''}`} style={[{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline]}>
      <View style={{ gap: 4, minWidth: 0 }}>
        <Txt size={12} weight={500} color="textSecondary">
          {label}
        </Txt>
        <Txt size={22} weight={600} tabular style={{ letterSpacing: -0.4 }}>
          {value}
        </Txt>
      </View>
      {note ? (
        <Txt size={12} weight={600} color={tone} tabular>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

function WeekSales({ week }) {
  if (!week) return <Panel title="Sales this week" sub="Daily net sales" style={{ flex: 1 }}><Skeleton height={206} radius={12} /></Panel>;
  const days = week.trend;
  const total = days.reduce((n, d) => n + Number(d.net_sales), 0);
  const grew = change(total, week.previous?.net_sales);
  const t = { today: days.length - 1 };
  return (
    <Panel
      title="Sales this week"
      sub="Daily net sales"
      style={{ flex: 1, minWidth: 0 }}
      gap={6}
      right={
        <Txt size={13} weight={600} tabular color="text">
          {moneyShort(total)} {grew ? <Txt size={13} weight={600} color={grew.up ? 'text' : 'errorText'}>{arrow(grew)}</Txt> : null}
        </Txt>
      }
    >
      <Columns
        format={moneyShort}
        bars={days.map((d, i) => ({
          key: d.bucket,
          label: dayName(d.bucket),
          value: d.net_sales,
          tone: i === t.today ? 'primary' : undefined,
          top: i === t.today ? moneyShort(d.net_sales) : undefined,
          said: `${dayName(d.bucket)}: ${money(Math.round(d.net_sales))}, ${plural(d.orders, 'bill')}`,
        }))}
      />
      <Foot left={`7-day average ${moneyShort(total / Math.max(1, days.length))}`} right="● Today" accent />
    </Panel>
  );
}

function Foot({ left, right, accent }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.line }}>
      <Txt size={12} weight={500} color="textSecondary" tabular numberOfLines={1}>
        {left}
      </Txt>
      {right ? (
        <Txt size={12} weight={accent ? 600 : 500} color={accent ? 'link' : 'textSecondary'} tabular numberOfLines={1}>
          {right}
        </Txt>
      ) : null}
    </View>
  );
}

// Net sales hour by hour: the busiest hours of the day in orange, of the evening in ink.
function HourSales({ today }) {
  if (!today) return <Panel title="Sales by hour" sub="Busy hours today" style={{ flex: 1 }}><Skeleton height={206} radius={12} /></Panel>;
  const all = today.trend;
  const first = all.findIndex((b) => Number(b.net_sales) > 0);
  const hours = all.slice(first < 0 ? Math.max(0, all.length - 8) : Math.min(first, Math.max(0, all.length - 6)));
  const best = (list) => list.reduce((a, b) => (Number(b.net_sales) > Number(a?.net_sales ?? 0) ? b : a), null);
  const isDinner = (b) => hourAt(b.bucket) >= 17 || hourAt(b.bucket) < 5;
  const lunch = best(hours.filter((b) => !isDinner(b)));
  const dinner = best(hours.filter(isDinner));
  const peak = best(hours);
  const near = (b, top) => top && Number(b.net_sales) >= Number(top.net_sales) * 0.8;
  const tone = (b) => (isDinner(b) ? (near(b, dinner) ? 'ink' : undefined) : near(b, lunch) ? 'primary' : undefined);
  const say = (b) => `${hourName(hourAt(b.bucket))} · ${moneyShort(b.net_sales)}`;
  const part = (h) => (h < 12 ? 'Morning' : h < 16 ? 'Lunch' : 'Afternoon');
  return (
    <Panel
      title="Sales by hour"
      sub="Busy hours today"
      style={{ flex: 1, minWidth: 0 }}
      gap={6}
      right={peak ? <Txt size={13} weight={600}>{`Peak ${hourName(hourAt(peak.bucket))} – ${hourName((hourAt(peak.bucket) + 1) % 24)}`}</Txt> : null}
    >
      <Columns
        format={moneyShort}
        bars={hours.map((b) => {
          const h = hourAt(b.bucket);
          return { key: b.bucket, label: `${h % 12 || 12}${h < 12 ? 'A' : 'P'}`, value: b.net_sales, tone: tone(b), said: `${hourName(h)}: ${money(Math.round(b.net_sales))}, ${plural(b.orders, 'bill')}` };
        })}
      />
      <Foot left={lunch ? `${part(hourAt(lunch.bucket))} peak ${say(lunch)}` : dinner ? '' : 'No bills paid yet today'} right={dinner ? `Dinner peak ${say(dinner)}` : null} />
    </Panel>
  );
}

const SHARES = ['primary', 'ink', 'switchOff', 'floorDot'];
function TopDishes({ menu, onOpen }) {
  const t = useTheme();
  const [all, setAll] = useState('top');
  const list = menu ? (all === 'top' ? menu.top_by_qty.slice(0, 5) : (menu.all_items ?? menu.top_by_qty)) : [];
  const revenue = Number(menu?.totals?.revenue) || 0;
  const cats = menu?.categories ?? [];
  // Four lines at most: the largest three, and the rest together.
  const shares = cats.length > 4 ? [...cats.slice(0, 3), { category: 'Everything else', revenue: cats.slice(3).reduce((n, c) => n + Number(c.revenue), 0) }] : cats;
  return (
    <Panel
      title="Top dishes"
      sub="What sold most today"
      gap={6}
      style={{ flex: 2.1, minWidth: 0 }}
      right={<Groove label="How many dishes" options={[{ value: 'top', label: 'Top 5' }, { value: 'all', label: 'All items' }]} value={all} onChange={setAll} />}
    >
      {!menu ? <Skeleton height={300} radius={12} /> : (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <DeskTable
              label="Top dishes"
              rows={list}
              empty="Nothing served and paid for yet today."
              onRow={onOpen}
              rowLabel={(r) => `${r.name}, ${r.qty} sold, ${money(Math.round(r.revenue))}`}
              columns={[
                { key: 'n', title: '#', width: 22, cell: (r, i) => <Txt size={14} weight={600} color={i < 3 ? 'link' : 'textSecondary'} tabular>{i + 1}</Txt> },
                { key: 'dish', title: 'Dish', cell: (r) => <Two title={r.name} sub={r.category} /> },
                { key: 'orders', title: 'Sold', width: 56, align: 'right', cell: (r) => <TabText>{r.qty}</TabText> },
                { key: 'sales', title: 'Sales', width: 80, align: 'right', cell: (r) => <TabText weight={600}>{money(Math.round(r.revenue))}</TabText> },
              ]}
            />
          </View>
          <View style={{ width: 220, gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: t.c.line, backgroundColor: t.c.background }}>
            <Txt size={11} weight={600} color="textSecondary" allowFontScaling={false} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
              By category
            </Txt>
            {shares.length === 0 ? <Txt size={13} color="textSecondary">Fills as bills are paid.</Txt> : null}
            {shares.map((c, i) => {
              const pct = revenue ? Math.round((Number(c.revenue) / revenue) * 100) : 0;
              return <Share key={c.category} label={c.category} value={`${pct}% · ${moneyShort(c.revenue)}`} pct={pct} color={SHARES[i]} />;
            })}
            <View style={{ flex: 1 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.cardLine }}>
              <Txt size={12} weight={500} color="textSecondary">Items sold</Txt>
              <Txt size={12} weight={600} tabular>{count(menu.totals.items_sold)}</Txt>
            </View>
          </View>
        </View>
      )}
    </Panel>
  );
}

// What needs somebody: a request is decided right here; anything else opens its page.
function Attention({ rows, soldOut, onOpen, deciding, now }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 4);
  const mayMenu = useCan('menu.manage');
  return (
    <Panel title="Attention" style={{ flex: 1, minWidth: 0 }} right={<Pill label={rows.length ? `${rows.length} open` : 'All clear'} tone={rows.length ? 'error' : 'success'} />}>
      {rows.length === 0 ? (
        <View style={{ flexGrow: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <PeachTile glyph="check-circle" tone="successTint" color="successText" size={44} radius={14} />
          <Txt size={13} weight={500} color="textSecondary" center>
            No kitchen delays, no requests and no bills to settle.
          </Txt>
        </View>
      ) : null}
      {shown.map((row) => {
        const [bg, fg] = TILE[row.tone] ?? TILE.primary;
        const a = row.approval;
        return (
          <View key={row.key} style={[{ borderRadius: 16, backgroundColor: t.c.card, overflow: 'hidden' }, t.edge]}>
            <Press scale={0.99} onPress={() => onOpen(row)} accessibilityRole="button" accessibilityLabel={`${row.title}. ${row.sub}`} style={({ hovered }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 14, paddingBottom: a ? 8 : 12, backgroundColor: hovered ? t.c.background : 'transparent' })}>
              <PeachTile glyph={row.glyph} size={34} tone={bg} color={fg} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Txt size={14} weight={600} numberOfLines={2} style={{ flex: 1 }}>
                    {row.title}
                  </Txt>
                  {row.since ? (
                    <Txt size={11} weight={500} color="hint" tabular>
                      {elapsed(minutesSince(row.since, now))}
                    </Txt>
                  ) : null}
                </View>
                <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>
                  {row.short ?? row.sub}
                </Txt>
              </View>
            </Press>
            {a ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 60, paddingRight: 14, paddingBottom: 12 }}>
                <DeskButton small variant="primary" title={deciding.hasPin ? 'Approve' : 'Set PIN first'} label={`Approve: ${row.title}`} onPress={() => deciding.approve(a)} />
                <DeskButton small title="Decline" label={`Decline: ${row.title}`} onPress={() => deciding.decline(a)} />
              </View>
            ) : null}
          </View>
        );
      })}
      {rows.length > 4 ? <View style={{ alignItems: 'center', paddingVertical: 2 }}><DeskLink title={all ? 'Show less' : `Show all ${rows.length}`} onPress={() => setAll((v) => !v)} /></View> : null}
      {soldOut.length ? (
        <View style={{ gap: 8, marginTop: 'auto', paddingTop: 10, borderTopWidth: 1, borderTopColor: t.c.line }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={13} weight={600}>Sold out</Txt>
            <Txt size={13} weight={600} color="errorText">{plural(soldOut.length, 'item')}</Txt>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {soldOut.slice(0, 6).map((m) =>
              mayMenu ? (
                <Press key={m.id} onPress={() => onOpen({ to: `/more/menu/item?id=${m.id}` })} accessibilityRole="button" accessibilityLabel={`${m.name} is sold out. Open the dish`} hitSlop={6} style={({ hovered }) => ({ opacity: hovered ? 0.75 : 1 })}>
                  <Pill label={m.name} tone="error" />
                </Press>
              ) : (
                <Pill key={m.id} label={m.name} tone="error" />
              )
            )}
            {soldOut.length > 6 ? <Pill label={`+${soldOut.length - 6} more`} /> : null}
          </View>
        </View>
      ) : null}
    </Panel>
  );
}

export const STAGE = {
  bill_requested: ['Bill asked', 'primary'],
  payment_pending: ['Part paid', 'warning'],
  new: ['Sent', 'neutral'],
  accepted: ['Accepted', 'neutral'],
  preparing: ['Cooking', 'neutral'],
  partly_ready: ['Partly ready', 'success'],
  ready: ['Ready', 'success'],
  delivered: ['Served', 'strong'],
  paid: ['Paid', 'success'],
  closed: ['Closed', 'neutral'],
  cancelled: ['Cancelled', 'error'],
};
function RecentOrders({ orders, now, onOpen, onAll }) {
  const rows = orders.filter((o) => o.status !== 'merged').sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
  return (
    <Panel title="Recent orders" sub="Live from waiter phones and tablets" gap={4} right={<DeskLink title="View all" label="View all orders" onPress={onAll} />}>
      <DeskTable
        label="Recent orders"
        rows={rows}
        empty="No orders yet today."
        onRow={onOpen}
        rowLabel={(o) => `Order ${o.number}, ${orderLabel(o)}, ${money(o.total)}, ${(STAGE[orderStage(o).key] ?? ['Open'])[0]}`}
        columns={[
          { key: 'no', title: 'Order', width: 70, cell: (o) => <TabText size={13} weight={600}>#{o.number}</TabText> },
          { key: 'table', title: 'Table', flex: 1.6, cell: (o) => <Two title={orderLabel(o)} sub={o.type === 'dine_in' ? ['Dine-in', o.guests ? plural(o.guests, 'guest') : o.area_name].filter(Boolean).join(' · ') : 'Counter'} /> },
          { key: 'waiter', title: 'Waiter', cell: (o) => <TabText>{o.waiter_name?.split(' ')[0]}</TabText> },
          { key: 'items', title: 'Items', width: 80, cell: (o) => <TabText size={13} color="textSecondary">{plural(itemCount(o), 'item')}</TabText> },
          { key: 'time', title: 'Time', flex: 1.3, cell: (o) => <TabText size={13} color="textSecondary">{`${clock(o.created_at)}${isOpen(o) ? ` · ${elapsed(minutesSince(o.created_at, now))}` : ''}`}</TabText> },
          { key: 'amount', title: 'Amount', width: 90, align: 'right', cell: (o) => <TabText weight={600}>{money(o.total)}</TabText> },
          { key: 'status', title: 'Status', width: 110, align: 'right', cell: (o) => { const [label, tone] = STAGE[orderStage(o).key] ?? ['Open', 'neutral']; return <Pill label={label} tone={tone} />; } },
        ]}
      />
    </Panel>
  );
}

function StaffNow({ users, today, orders, onOpen, onAll }) {
  const person = (u) => {
    const mine = orders.filter((o) => isOpen(o) && o.waiter_id === u.id && o.type === 'dine_in');
    const day = [...(today?.waiters ?? []), ...(today?.counter ?? [])].find((r) => r.id === u.id);
    return { ...u, tables: u.role === 'waiter' ? mine.length : null, orders: day?.orders_handled ?? null, sales: day?.sales_handled ?? null };
  };
  const rows = users.filter((u) => u.active && u.role !== 'admin').map(person).sort((a, b) => Number(b.online) - Number(a.online) || (b.sales ?? 0) - (a.sales ?? 0));
  const on = rows.filter((r) => r.online).length;
  const shown = rows.slice(0, Math.max(5, Math.min(on, 8)));
  const none = <TabText color="hint">–</TabText>;
  return (
    <Panel title="Staff on shift" sub="Tables, orders and sales today" gap={4} right={<DeskLink title={`${on} signed in`} label={`${on} signed in. Open Staff`} onPress={onAll} />}>
      <DeskTable
        label="Staff on shift"
        rows={shown}
        empty="Nobody has been added yet."
        onRow={onOpen}
        rowLabel={(u) => `${u.name}, ${ROLE_LABEL[u.role]}, ${u.online ? 'signed in' : 'away'}`}
        columns={[
          { key: 'who', title: 'Staff', flex: 2.2, cell: (u) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}><Face name={u.name} tone={u.online ? 'primaryTint' : 'fill'} /><Two title={u.name} sub={[ROLE_LABEL[u.role], typeof u.assignment === 'string' ? u.assignment : null].filter(Boolean).join(' · ')} /></View> },
          { key: 'tables', title: 'Tables', width: 80, align: 'center', cell: (u) => (u.tables == null ? none : <TabText weight={600}>{u.tables}</TabText>) },
          { key: 'orders', title: 'Orders', width: 80, align: 'center', cell: (u) => (u.orders == null ? none : <TabText>{u.orders}</TabText>) },
          { key: 'sales', title: 'Sales', width: 100, align: 'right', cell: (u) => (u.sales == null ? none : <TabText weight={600}>{money(Math.round(u.sales))}</TabText>) },
          { key: 'status', title: 'Status', width: 110, align: 'right', cell: (u) => <Pill dot label={u.online ? 'On shift' : 'Away'} tone={u.online ? 'success' : 'neutral'} /> },
        ]}
      />
    </Panel>
  );
}

//   data       GET /overview; busy, all  tables in use; seated  guests at the tables now
//   attention  what needs the manager, as the overview lists it, most pressing first
//   paidCount  how many bills are paid: the reports are read again when it changes
export function Dashboard({ data, busy, all, seated, attention, now, delayAfter, paidCount }) {
  const router = useRouter();
  const wide = useWindowDimensions().width >= 1500;
  const reports = useCan('reports.view');
  const collects = useCan('payments.collect');
  const decides = useCan('approvals.decide');
  const takes = useCan('orders.manage');
  const seesStaff = useCan('staff.view');
  const orders = useLive((s) => s.orders);
  const menuItems = useMenu((s) => s.items);
  const users = useStaff((s) => s.users);
  const loadStaff = useStaff((s) => s.load);
  const deciding = useApprovals();
  const [week, setWeek] = useState(null);
  const [day, setDay] = useState(null);
  const [menu, setMenu] = useState(null);
  const [sales, setSales] = useState(null);
  const [staff, setStaff] = useState(null);

  useEffect(() => {
    if (!reports) return;
    const read = (path, set) => api(path).then(set).catch(() => {});
    read('/reports/overview?range=7d', setWeek);
    read('/reports/overview?range=today', setDay);
    read('/reports/menu?range=today&all=1', setMenu);
    read('/reports/sales?range=today', setSales);
    read('/reports/staff?range=today', setStaff);
  }, [reports, paidCount]);
  useEffect(() => {
    if (seesStaff) loadStaff();
  }, [seesStaff, loadStaff]);

  const bills = useMemo(() => orders.filter((o) => isOpen(o) && (o.bill_requested_at || o.paid_total > 0)), [orders]);
  const due = bills.reduce((n, o) => n + amountDue(o), 0);
  const today = data?.today;
  const before = data?.previous;
  const pct = all ? Math.round((busy / all) * 100) : 0;
  const grew = today ? change(today.orders, before?.orders) : null;
  const salesMove = today ? change(today.net_sales, before?.net_sales) : null;
  const avgMove = today ? change(today.average_order, before?.average_order) : null;
  const go = (path) => () => router.navigate(path);
  const row = { flexDirection: 'row', gap: 14 };

  return (
    <Screen
      wide
      header={
        <AppHeader
          title="Dashboard"
          right={
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {takes ? <DeskButton variant="primary" glyph="plus" title="New order" onPress={go('/orders/new')} /> : null}
              <DeskButton glyph="tables" title="Open floor" onPress={go('/orders')} />
              <DeskButton glyph="kitchen" title="Kitchen queue" onPress={go('/more/kitchens')} />
              {collects || decides ? <DeskButton glyph="payments" title="Review payments" onPress={go(collects ? '/payments' : '/payments/approvals')} /> : null}
            </View>
          }
        />
      }
    >
      <View style={{ gap: 14 }}>
        <GettingStarted />
        <Over style={{ marginTop: 4 }}>Today at a glance</Over>
        {!today ? (
          <>
            <Skeleton height={118} radius={20} />
            <Skeleton height={74} radius={20} />
          </>
        ) : (
          <>
            <View style={row}>
              <Glance glyph="clipboard" title="Orders today" value={count(today.orders)} note={grew ? `${arrow(grew)} ${grew.flat ? 'as' : 'vs'} yesterday` : data.last_hour?.orders ? `${data.last_hour.orders} in the last hour` : null} tone={grew && !grew.up ? 'error' : 'strong'} onPress={go('/orders')} />
              <Glance glyph="tables" title="Tables busy" value={`${pct}%`} note={`${busy} / ${all} tables`} onPress={go('/orders')} />
              {collects ? <Glance glyph="payments" title="Waiting to pay" value={moneyShort(due)} spoken={money(due)} note={plural(bills.length, 'bill')} tone={bills.length ? 'primary' : 'neutral'} onPress={go('/payments')} /> : null}
            </View>
            <View style={row}>
              <Small3 label="Net sales" value={moneyShort(today.net_sales)} spoken={money(Math.round(today.net_sales))} note={salesMove && arrow(salesMove)} tone={salesMove && !salesMove.up ? 'errorText' : 'text'} />
              <Small3 label="Guests" value={count(today.guests)} note={`${count(seated)} now`} tone="textSecondary" />
              <Small3 label="Avg order" value={moneyShort(today.average_order)} spoken={money(Math.round(today.average_order))} note={avgMove && arrow(avgMove)} tone={avgMove && !avgMove.up ? 'errorText' : 'text'} />
            </View>
          </>
        )}

        {reports ? (
          <View style={row}>
            <WeekSales week={week} />
            <HourSales today={day} />
          </View>
        ) : null}

        <View style={[row, { alignItems: 'stretch' }]}>
          {reports ? <TopDishes menu={menu} onOpen={(r) => router.push(`/more/menu/item?id=${r.id}`)} /> : null}
          <Attention rows={attention.filter((a) => !a.key.startsWith('stock-'))} soldOut={menuItems.filter((m) => !m.available)} onOpen={(r) => router.push(r.to)} deciding={deciding} now={now} />
        </View>

        <Over style={{ marginTop: 8 }}>Right now</Over>
        <View style={[row, { alignItems: 'flex-start' }]}>
          <View style={{ flex: wide ? 2 : 1.6, minWidth: 0 }}>
            <Floor now={now} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}>
            <Kitchen now={now} delayAfter={delayAfter} />
            {reports ? <Payments sales={sales} /> : null}
          </View>
        </View>

        <RecentOrders orders={[...orders]} now={now} onOpen={(o) => router.push(MANAGER_PATHS.order(o.id))} onAll={go('/orders')} />
        {seesStaff ? <StaffNow users={users} today={staff} orders={orders} onOpen={(u) => router.push(`/more/staff/${u.id}`)} onAll={go('/more/staff')} /> : null}
      </View>
      {deciding.sheets}
    </Screen>
  );
}
