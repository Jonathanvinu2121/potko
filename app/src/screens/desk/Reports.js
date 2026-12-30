// Reports on a desktop (boards A9): five reports over one chosen period, each number beside the same
// number of the period before. The server adds everything up; what is drawn here can be saved as a
// table for a spreadsheet.
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useAuth, useCan } from '../../store/auth';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useNow } from '../../lib/useNow';
import { count, money, money2, moneyShort, plural } from '../../lib/format';
import { TYPE_LABEL, methodLabel } from '../../lib/orders';
import { RANGES, axisLabel, axisName, busyHours, hourSpan, isDay, minuteWords, moved, periodDates, periodQuery, serviceWords, spanWords, versus } from '../../lib/reports';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { ListState } from '../../components/Feedback';
import { CustomDates } from '../../components/DateRange';
import { FootFacts, FootText, Legend, Mix, NoData, Numbers, Plot, ReportCard } from '../../components/DeskCharts';
import { Columns, DeskButton, DeskTable, Groove, PeachTile, Pill, TabText, Two } from '../../components/Desk';
import { reportTables, saveReport } from './reportTables';
import { Team } from './TeamReport';

const TABS = [['overview', 'Overview'], ['sales', 'Sales'], ['menu', 'Menu'], ['orders', 'Orders'], ['staff', 'Staff']];
// The overview is drawn from the other reports, so it can never say something else than they do.
const NEEDS = { overview: ['overview', 'sales', 'menu', 'orders'], sales: ['sales'], menu: ['menu'], orders: ['orders'], staff: ['staff'] };
const UNIT = { hour: 'hour', day: 'day', week: 'week', month: 'month' };
const TYPE_TONE = { dine_in: 'ink', takeaway: 'amber', delivery: 'rose' };
const METHOD_TONE = { upi: 'bar', card: 'barSoft', cash: 'barFaint', paytm: 'textSecondary', phonepe: 'barPast', other: 'chair' };
const METHOD_GLYPH = { upi: 'upi', card: 'card', cash: 'cash' };
const NOTHING = 'nothing earlier to compare with';
const WHOLE_DAY = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const share = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const shortCount = (n) => (n >= 1000 ? `${String(Math.round(n / 100) / 10)}k` : String(Math.round(n * 10) / 10));

// The steps of a chart, with the same step of the period before. Of a single day the quiet hours at
// both ends are left out, and the hours still to come have no value yet.
export function stepsOf(report, field) {
  const { unit, days } = report.period;
  const before = report.previous_trend;
  const now = report.trend;
  const rows = unit === 'hour' && before && before.length > now.length ? before : now;
  let steps = rows.map((row, i) => ({
    key: row.bucket,
    label: axisLabel(row.bucket, unit, days),
    name: axisName(row.bucket, unit),
    value: now[i] ? Number(now[i][field]) || 0 : null,
    past: before ? Number(before[i]?.[field]) || 0 : undefined,
  }));
  if (unit === 'hour') {
    const used = steps.map((s, i) => (s.value > 0 || s.past > 0 ? i : -1)).filter((i) => i >= 0);
    if (used.length) steps = steps.slice(Math.max(0, used[0] - 1), used[used.length - 1] + 2);
  }
  return steps;
}

// A number over the period with its total, how it moved and its best step.
function TrendCard({ report, now, before, field, kind, title, sub, format, short, whole, right, height, totalName = 'Total' }) {
  const steps = useMemo(() => stepsOf(report, field), [report, field]);
  const best = steps.reduce((b, s) => ((s.value ?? 0) > (b?.value ?? 0) ? s : b), null);
  const change = before == null ? null : moved(now, before);
  const any = best || steps.some((s) => s.past > 0);
  const word = UNIT[report.period.unit];
  return (
    <ReportCard title={title} sub={sub} style={{ flex: 2.15 }} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Legend kind={kind} past={!!report.previous_trend} />{right}</View>}>
      {any ? (
        <Plot kind={kind} steps={steps} format={format} short={short} whole={whole} height={height} said={`${title}: ${format(now)} in all${best ? `, most on ${best.name} with ${format(best.value)}` : ''}.`} />
      ) : (
        <NoData>No paid bills in this period yet.</NoData>
      )}
      <FootFacts facts={[[totalName, format(now)], ['Change', change ? `${change.text} ${versus(report.period)}` : '–'], [`Best ${word}`, best ? `${best.name} · ${format(best.value)}` : '–']]} />
    </ReportCard>
  );
}

const Row = ({ children, style }) => <View style={[{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }, style]}>{children}</View>;

function Thin({ pct, label }) {
  const t = useTheme();
  return (
    <View aria-label={label} style={{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: t.c.primaryTint }}>
      <View style={{ width: `${pct}%`, height: 4, borderRadius: 2, backgroundColor: t.c.bar }} />
    </View>
  );
}

function DishTable({ rows, by, onRow, sub, label }) {
  const most = Math.max(1, ...rows.map((r) => Number(r[by])));
  return (
    <DeskTable
      inset={18}
      headFill={sub}
      label={label}
      rows={rows}
      pad={sub ? 11 : 9}
      onRow={onRow}
      rowLabel={(r) => `${r.name}, ${r.category}, ${count(r.qty)} sold, ${money(r.revenue)}. Open the dish.`}
      empty="Nothing was sold in this period."
      columns={[
        { key: 'n', title: '#', width: 22, cell: (r, i) => <Txt size={13} weight={500} color="textSecondary" tabular>{i + 1}</Txt> },
        {
          key: 'dish', title: 'Dish', flex: 1,
          cell: (r) => (sub ? <Two title={r.name} sub={r.category} subColor="textSecondary" /> : (
            <View style={{ flex: 1, minWidth: 0, gap: 6, paddingRight: 12 }}>
              <Txt size={13} weight={600} numberOfLines={2}>{r.name}</Txt>
              <Thin pct={(Number(r[by]) / most) * 100} />
            </View>
          )),
        },
        { key: 'qty', title: 'Sold', width: 60, align: 'right', cell: (r) => <TabText size={13} weight={by === 'qty' ? 600 : 500}>{count(r.qty)}</TabText> },
        { key: 'revenue', title: 'Revenue', width: 92, align: 'right', cell: (r) => <TabText size={13} weight={by === 'revenue' ? 600 : 500}>{money(Math.round(r.revenue))}</TabText> },
      ]}
    />
  );
}
const BY = [{ value: 'qty', label: 'Quantity' }, { value: 'revenue', label: 'Revenue' }];

const methodParts = (sales) => sales.by_method.map((m) => ({ key: m.method, label: methodLabel(m.method), value: Math.max(0, m.amount - m.refunds), color: METHOD_TONE[m.method] ?? 'chair' }));
const typeParts = (rows, value, sub) => rows.map((x) => ({ key: x.type, label: TYPE_LABEL[x.type] ?? x.type, value: Number(x[value]), color: TYPE_TONE[x.type] ?? 'chair', sub: sub?.(x) }));

// ---------- Overview ----------
function Overview({ data, openTab, may, router }) {
  const { overview, sales, menu, orders } = data;
  const [line, setLine] = useState('net_sales');
  const [mix, setMix] = useState('method');
  const [by, setBy] = useState('qty');
  const k = overview.kpis;
  const p = overview.previous;
  const vs = p ? versus(overview.period) : NOTHING;
  const turn = p?.table_turnover == null || k.table_turnover == null ? null : Math.round((k.table_turnover - p.table_turnover) * 100) / 100;
  const onOrders = line === 'orders';
  const hours = busyHours(orders.by_hour, orders.period);
  const taken = orders.totals.orders;
  const weekend = orders.by_day.slice(4).reduce((sum, d) => sum + d.orders, 0);
  return (
    <>
      <Numbers
        cols={3}
        cells={[
          { label: 'Net sales', value: money(Math.round(k.net_sales)), move: moved(k.net_sales, p?.net_sales), note: vs },
          { label: 'Orders', value: count(k.orders), move: moved(k.orders, p?.orders), note: vs },
          { label: 'Avg order value', value: money(Math.round(k.average_order)), move: moved(k.average_order, p?.average_order), note: vs },
          { label: 'Discounts given', value: money(Math.round(k.discounts)), move: moved(k.discounts, p?.discounts, { less: true }), note: vs },
          { label: 'Items sold', value: count(k.items_sold), move: moved(k.items_sold, p?.items_sold), note: 'dishes on paid bills' },
          { label: 'Table turnover', value: k.table_turnover == null ? '–' : `${k.table_turnover}×`, move: turn ? { text: `${turn > 0 ? '+' : '−'}${Math.abs(turn)}×`, good: turn > 0 } : null, note: k.table_turnover == null ? 'no tables set up' : 'parties per table per day' },
        ]}
      />
      <Row>
        <TrendCard
          report={overview}
          now={k[line]}
          before={p?.[line]}
          field={line}
          kind="line"
          title={onOrders ? 'Paid orders over time' : 'Net sales over time'}
          sub={`${onOrders ? 'Bills by when they were paid' : 'Paid bills after discounts, before tax'} · by ${UNIT[overview.period.unit]}`}
          format={onOrders ? count : (n) => money(Math.round(n))}
          short={onOrders ? shortCount : moneyShort}
          whole={onOrders}
          totalName={!onOrders && k.refunds > 0 ? 'Total, less refunds' : 'Total'}
          right={<Groove height={34} choice label="What the chart shows" value={line} onChange={setLine} options={[{ value: 'net_sales', label: 'Net sales' }, { value: 'orders', label: 'Orders' }]} />}
        />
        <ReportCard
          title="Sales mix"
          sub={mix === 'method' ? 'Money taken' : 'Net sales'}
          style={{ flex: 1 }}
          right={<Groove height={34} choice label="How sales are divided" value={mix} onChange={setMix} options={[{ value: 'method', label: 'Payment' }, { value: 'type', label: 'Order type' }]} />}
          foot={<FootText link="Sales report" onLink={() => openTab('sales')}>{plural(sales.totals.orders, 'paid bill')}</FootText>}
        >
          <Mix parts={mix === 'method' ? methodParts(sales) : typeParts(sales.by_type, 'net_sales')} format={(n) => money(Math.round(n))} />
        </ReportCard>
      </Row>
      <Row>
        <ReportCard
          title="Top dishes"
          style={{ flex: 1 }}
          right={<Groove height={34} choice label="Rank by" value={by} onChange={setBy} options={BY} />}
          foot={<FootText link="All dishes" onLink={() => openTab('menu')}>{plural(menu.totals.different_items, 'different dish', 'different dishes')} sold</FootText>}
        >
          <DishTable label="Top dishes" rows={(by === 'qty' ? menu.top_by_qty : menu.top_by_revenue).slice(0, 5)} by={by} onRow={may.menu ? (r) => router.push(`/more/menu/item?id=${r.id}`) : null} />
        </ReportCard>
        <ReportCard
          title="When it gets busy"
          sub="Share of orders"
          style={{ flex: 1 }}
          right={orders.peak_hour ? <Pill tone="primary" label={`Peak ${hourSpan(orders.peak_hour.hour)}`} /> : null}
          foot={<FootText link="Orders report" onLink={() => openTab('orders')}>{taken > 0 && orders.period.days >= 7 ? `Friday to Sunday brings ${share(weekend, taken)}% of orders` : plural(taken, 'order') + ' taken'}</FootText>}
        >
          {hours.length ? (
            <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 18, paddingVertical: 14 }}>
              <Columns soft height={214} format={(n) => `${share(n, taken)}%`} bars={hours.map((h) => ({ key: h.hour, value: h.orders, label: `${h.hour % 12 || 12}${h.hour < 12 ? 'a' : 'p'}`, tone: h.hour === orders.peak_hour?.hour ? 'bar' : undefined, said: `${hourSpan(h.hour)}: ${share(h.orders, taken)}% of orders, ${h.orders}` }))} />
            </View>
          ) : (
            <NoData>No orders in this period yet.</NoData>
          )}
        </ReportCard>
      </Row>
    </>
  );
}

// ---------- Sales ----------
function Sum({ label, value, tone, strong, big }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingTop: strong ? 12 : 0, borderTopWidth: strong ? 1 : 0, borderTopColor: t.c.line }}>
      <Txt size={big ? 15 : 14} weight={strong ? 600 : 500} color={strong ? 'text' : 'textMid'} style={{ flexShrink: 1 }}>{label}</Txt>
      <Txt size={big ? 15 : 14} weight={strong ? 600 : 500} color={tone} tabular>{value}</Txt>
    </View>
  );
}

function Sales({ data: { sales }, openTab, may, router }) {
  const s = sales.totals;
  const p = sales.previous;
  const vs = p ? versus(sales.period) : NOTHING;
  const spark = (field) => sales.trend.map((r) => r[field]);
  const taken = sales.by_method.reduce((sum, m) => sum + m.amount - m.refunds, 0);
  // Money of bills that are only partly paid, or whose first part was paid in an earlier period.
  const other = Math.round((s.collected - (s.billed - s.refunds)) * 100) / 100;
  const whole = (n) => money(Math.round(n));
  return (
    <>
      <Numbers
        cells={[
          { label: 'Gross sales', value: whole(s.gross), spark: spark('gross'), move: moved(s.gross, p?.gross), note: vs },
          { label: 'Discounts given', value: whole(s.discounts), spark: spark('discounts'), move: moved(s.discounts, p?.discounts, { less: true }), note: vs },
          { label: 'Net sales', value: whole(s.net_sales), spark: spark('net_sales'), move: moved(s.net_sales, p?.net_sales), note: vs },
          { label: 'Collected', value: whole(s.collected), spark: spark('collected'), move: moved(s.collected, p?.collected), note: vs },
        ]}
      />
      <Row>
        <TrendCard report={sales} now={s.net_sales} before={p?.net_sales} field="net_sales" kind="bars" height={240} title={`Net sales by ${UNIT[sales.period.unit]}`} sub="Paid bills after discounts, before tax" format={whole} short={moneyShort} totalName={s.refunds > 0 ? 'Total, less refunds' : 'Total'} />
        <ReportCard title="How the bills add up" sub={`${plural(s.orders, 'paid bill')}, ${sales.period.range === 'custom' ? periodDates(sales.period) : sales.period.label.toLowerCase()}`} style={{ flex: 1 }} foot={<FootText link={may.payments ? 'View bills' : null} onLink={() => router.push('/payments')}>Cancelled and voided dishes are not in gross sales</FootText>}>
          <View style={{ gap: 12, paddingVertical: 18, paddingHorizontal: 18 }}>
            <Sum label="Gross sales" value={money2(s.gross)} />
            <Sum label="Discounts" value={s.discounts > 0 ? `− ${money2(s.discounts)}` : money2(0)} tone={s.discounts > 0 ? 'error' : 'text'} />
            {s.service_charge > 0 ? <Sum label="Service charge" value={`+ ${money2(s.service_charge)}`} /> : null}
            <Sum strong label="Taxable value" value={money2(s.taxable)} />
            {sales.tax_lines.length ? sales.tax_lines.map((x) => <Sum key={x.label} label={x.label} value={`+ ${money2(x.amount)}`} />) : <Sum label="Tax" value={`+ ${money2(s.tax)}`} />}
            {Number(s.round_off) ? <Sum label="Round off" value={money2(s.round_off)} /> : null}
            <Sum strong label="Billed" value={money2(s.billed)} />
            {s.refunds > 0 ? <Sum label="Refunds" value={`− ${money2(s.refunds)}`} tone="error" /> : null}
            {other ? <Sum label={other > 0 ? 'Part payments of open bills' : 'Paid before this period'} value={`${other > 0 ? '+' : '−'} ${money2(Math.abs(other))}`} /> : null}
            <Sum strong big label="Collected" value={money2(s.collected)} />
          </View>
        </ReportCard>
      </Row>
      <Row>
        <ReportCard title="Payment methods" sub="Money taken by each method, less its refunds" style={{ flex: 1.85 }} foot={<FootText link={may.payments ? 'View payments' : null} onLink={() => router.push('/payments')}>Total collected <Txt size={12} weight={600} tabular>{money(s.collected)}</Txt></FootText>}>
          <DeskTable
            inset={18}
            headFill
            label="Payment methods"
            rows={sales.by_method}
            keyOf={(m) => m.method}
            pad={12}
            empty="No payments in this period yet."
            columns={[
              { key: 'method', title: 'Method', flex: 1, cell: (m) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><PeachTile glyph={METHOD_GLYPH[m.method] ?? 'payments'} tone="fill" color="textMid" size={36} mark={18} /><Two title={methodLabel(m.method)} sub={`${share(m.amount - m.refunds, taken)}% of the money taken`} subColor="textSecondary" /></View> },
              { key: 'payments', title: 'Payments', width: 84, align: 'right', cell: (m) => <TabText>{count(m.payments)}</TabText> },
              { key: 'refunds', title: 'Refunds', width: 96, align: 'right', cell: (m) => <TabText color={m.refunds > 0 ? 'error' : 'textSecondary'}>{m.refunds > 0 ? `− ${money(m.refunds)}` : '–'}</TabText> },
              { key: 'amount', title: 'Collected', width: 116, align: 'right', cell: (m) => <TabText weight={600}>{money(Math.round((m.amount - m.refunds) * 100) / 100)}</TabText> },
            ]}
          />
        </ReportCard>
        <ReportCard title="By order type" sub="Share of net sales" style={{ flex: 1 }} foot={<FootText link="Orders report" onLink={() => openTab('orders')}>{plural(s.orders, 'paid bill')}</FootText>}>
          <Mix parts={typeParts(sales.by_type, 'net_sales', (x) => `${plural(x.orders, 'bill')} · avg ${whole(x.net_sales / Math.max(1, x.orders))}`)} format={whole} />
        </ReportCard>
      </Row>
    </>
  );
}

// ---------- Menu ----------
const FEW = 10; // as many slow sellers as there are top items beside them
function Menu({ data: { menu }, may, router }) {
  const t = useTheme();
  const [by, setBy] = useState('qty');
  const [slow, setSlow] = useState('least');
  const [all, setAll] = useState(false);
  const p = menu.previous;
  const vs = p ? versus(menu.period) : NOTHING;
  const { items_sold: sold, revenue, different_items: different, on_menu: onMenu, bills } = menu.totals;
  const never = menu.never_ordered;
  const list = slow === 'least' ? menu.least_ordered : never;
  const shown = all ? list : list.slice(0, FEW);
  const top = Math.max(1, ...menu.categories.map((c) => c.revenue));
  const open = may.menu ? (r) => router.push(`/more/menu/item?id=${r.id}`) : null;
  const toMenu = () => router.push('/more/menu');
  const perBill = (items, n) => (n > 0 ? items / n : null);
  const rows = [];
  for (let i = 0; i < menu.categories.length; i += 3) rows.push(menu.categories.slice(i, i + 3));
  return (
    <>
      <Numbers
        cells={[
          { label: 'Items sold', value: count(sold), spark: menu.trend.map((r) => r.items), move: moved(sold, p?.items_sold), note: vs },
          { label: 'Menu revenue', value: money(Math.round(revenue)), spark: menu.trend.map((r) => r.revenue), move: moved(revenue, p?.revenue), note: p ? vs : 'before discounts and tax' },
          { label: 'Items per bill', value: bills ? perBill(sold, bills).toFixed(1) : '–', spark: menu.trend.map((r) => perBill(r.items, r.bills)), move: bills && p ? moved(perBill(sold, bills), perBill(p.items_sold, p.bills)) : null, note: vs },
          { label: 'Different dishes', value: `${count(different)} of ${count(Math.max(onMenu, different))}`, spark: menu.trend.map((r) => r.dishes), note: never.length ? `${count(never.length)} never ordered` : 'every dish sold at least once' },
        ]}
      />
      <Row>
        <ReportCard title="Top items" sub={by === 'qty' ? 'Ranked by quantity sold' : 'Ranked by revenue, before discounts and tax'} style={{ flex: 1.6 }} right={<Groove height={34} choice label="Rank by" value={by} onChange={setBy} options={BY} />} foot={<FootText link={may.menu ? 'Open menu' : null} onLink={toMenu}>{plural(onMenu, 'dish', 'dishes')} on the menu</FootText>}>
          <DishTable sub label="Top items" rows={by === 'qty' ? menu.top_by_qty : menu.top_by_revenue} by={by} onRow={open} />
        </ReportCard>
        <ReportCard
          title="Slow sellers"
          sub={slow === 'least' ? 'Fewest sold first' : 'On the menu, not sold once'}
          style={{ flex: 1 }}
          right={<Groove height={34} choice label="Which dishes" value={slow} onChange={(v) => { setSlow(v); setAll(false); }} options={[{ value: 'least', label: 'Least ordered' }, { value: 'never', label: `Never (${never.length})` }]} />}
          foot={list.length > FEW ? <FootText link={all ? 'Show fewer' : `Show all ${list.length}`} onLink={() => setAll(!all)} stay>{all ? plural(list.length, 'dish', 'dishes') : `${FEW} of ${list.length} dishes`}</FootText> : <FootText link={may.menu ? 'Open menu' : null} onLink={toMenu}>{slow === 'least' ? 'Dishes sold in this period' : 'Dishes nobody ordered in this period'}</FootText>}
        >
          {shown.length ? (
            <View style={{ paddingVertical: 8 }}>
              {shown.map((r) => (
                <Press key={r.id} scale={0.99} disabled={!open} onPress={() => open(r)} accessibilityRole={open ? 'button' : undefined} accessibilityLabel={`${r.name}, ${r.category}, ${slow === 'least' ? `${r.qty} sold` : 'not sold'}`} style={({ hovered }) => ({ minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 18, backgroundColor: hovered && open ? t.c.background : 'transparent' })}>
                  <View style={{ flex: 1, minWidth: 0 }}><Two title={r.name} sub={`${r.category}${r.available === false ? ' · switched off' : ''}`} subColor="textSecondary" /></View>
                  <Pill tone={slow === 'least' ? 'strong' : 'warning'} label={slow === 'least' ? `${count(r.qty)} sold` : 'Not sold'} style={{ alignSelf: 'center' }} />
                </Press>
              ))}
            </View>
          ) : (
            <NoData>{slow === 'least' ? 'Nothing was sold in this period.' : 'Every dish on the menu sold at least once.'}</NoData>
          )}
        </ReportCard>
      </Row>
      <ReportCard title="Category performance" sub="Share of menu revenue">
        {rows.length ? rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', borderTopWidth: r ? 1 : 0, borderTopColor: t.c.line }}>
            {[...row, ...Array(3 - row.length).fill(null)].map((c, i) => (c ? (
              <View key={c.category} accessible accessibilityLabel={`${c.category}: ${money(c.revenue)}, ${share(c.revenue, revenue)}% of revenue, ${count(c.qty)} sold`} style={{ flex: 1, minWidth: 0, gap: 10, paddingVertical: 16, paddingHorizontal: 18, borderLeftWidth: i ? 1 : 0, borderLeftColor: t.c.line }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Txt size={13} weight={500} color="textMid" numberOfLines={1} style={{ flexShrink: 1 }}>{c.category}</Txt>
                  <Txt size={13} weight={500} color="textSecondary" tabular>{share(c.revenue, revenue)}%</Txt>
                </View>
                <Txt size={18} weight={600} tabular>{money(Math.round(c.revenue))}</Txt>
                <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: t.c.primaryTint }}><View style={{ width: `${(c.revenue / top) * 100}%`, height: 6, borderRadius: 3, backgroundColor: t.c.bar }} /></View>
              </View>
            ) : <View key={`x${i}`} style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: t.c.line }} />))}
          </View>
        )) : <NoData>Nothing was sold in this period.</NoData>}
      </ReportCard>
    </>
  );
}

// ---------- Orders ----------
function Taken({ label, text, n, amount }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${count(n)}, ${money(amount)}. ${text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: n > 0 ? t.c.error : t.c.floorDot }} />
      <View style={{ flex: 1, minWidth: 0 }}><Two title={label} sub={text} subColor="textSecondary" /></View>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Txt size={14} weight={600} tabular>{count(n)}</Txt>
        <Txt size={12} weight={500} color="textSecondary" tabular>{money(Math.round(amount))}</Txt>
      </View>
    </View>
  );
}

function Orders({ data: { orders }, may, router }) {
  const p = orders.previous;
  const vs = p ? versus(orders.period) : NOTHING;
  const { orders: taken, cancelled } = orders.totals;
  const hours = busyHours(orders.by_hour, orders.period);
  const quietest = hours.length > 2 ? hours.reduce((a, h) => (h.orders < a.orders ? h : a)) : null;
  const services = orders.services.filter((s) => s.orders > 0).sort((a, b) => b.orders - a.orders).slice(0, 2).sort((a, b) => a.from.localeCompare(b.from));
  const days = orders.period.days > 1;
  const weekend = orders.by_day.slice(4).reduce((sum, d) => sum + d.orders, 0);
  const off = orders.taken_off;
  const said = `Orders by hour: ${count(taken)} in all${orders.peak_hour ? `, most from ${hourSpan(orders.peak_hour.hour)}` : ''}.`;
  return (
    <>
      <Numbers
        cells={[
          { label: 'Orders taken', value: count(taken), spark: orders.trend.map((r) => r.orders), move: moved(taken, p?.orders), note: cancelled ? `${count(cancelled)} cancelled, not counted` : p ? vs : 'none cancelled' },
          { label: 'Peak hour', value: orders.peak_hour ? hourSpan(orders.peak_hour.hour) : '–', spark: hours.map((h) => h.orders), note: orders.peak_hour ? `${share(orders.peak_hour.orders, taken)}% of orders` : 'no orders yet' },
          { label: 'Avg prep time', value: orders.prep ? minuteWords(orders.prep.minutes) : '–', spark: orders.trend.map((r) => r.prep), move: orders.prep && p?.prep ? moved(orders.prep.minutes, p.prep.minutes, { less: true, minutes: true }) : null, note: orders.prep ? (p?.prep ? vs : `over ${plural(orders.prep.dishes, 'dish', 'dishes')}`) : 'nothing cooked yet' },
          { label: 'Avg table time', value: orders.table_time ? minuteWords(orders.table_time.minutes) : '–', spark: orders.trend.map((r) => r.table_time), move: orders.table_time && p?.table_time ? moved(orders.table_time.minutes, p.table_time.minutes, { less: true, minutes: true }) : null, note: orders.table_time ? (p?.table_time ? vs : `over ${plural(orders.table_time.tables, 'paid table')}`) : 'no table paid yet' },
        ]}
      />
      <Row>
        <ReportCard title="Orders by hour" sub="When orders were taken, on the restaurant’s clock" style={{ flex: 2.15 }}>
          {hours.length ? <Plot kind="bars" whole steps={hours.map((h) => ({ key: h.hour, label: `${h.hour % 12 || 12}${h.hour < 12 ? 'a' : 'p'}`, name: hourSpan(h.hour), value: h.orders }))} format={(n) => plural(n, 'order')} short={shortCount} said={said} /> : <NoData>No orders in this period yet.</NoData>}
          {hours.length ? <FootFacts facts={[...services.map((s) => [`${s.name}, ${serviceWords(s.from, s.to)}`, `${share(s.orders, taken)}% of orders`]), ['Quietest', quietest ? `${hourSpan(quietest.hour)} · ${quietest.orders}` : '–']]} /> : null}
        </ReportCard>
        <ReportCard title="Order types" sub="Share of orders, cancelled left out" style={{ flex: 1 }} foot={<FootText link="Floor" onLink={() => router.push('/orders')}>{plural(orders.by_type.reduce((sum, x) => sum + x.paid, 0), 'paid bill')}</FootText>}>
          <Mix parts={typeParts(orders.by_type, 'orders', (x) => (x.paid ? `avg bill ${money(Math.round(x.net_sales / x.paid))}` : 'none paid yet'))} format={count} />
        </ReportCard>
      </Row>
      <Row>
        {days ? (
          <ReportCard title="By day of the week" sub="Orders" style={{ flex: 1 }} right={orders.peak_day ? <Pill tone="primary" label={`Busiest ${WHOLE_DAY[orders.peak_day.day] ?? orders.peak_day.day}`} /> : null} foot={<FootText>{taken > 0 ? `Friday to Sunday brings ${share(weekend, taken)}% of orders` : 'No orders in this period yet'}</FootText>}>
            {taken > 0 ? (
              <View style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
                <Columns soft height={204} format={count} bars={orders.by_day.map((d) => ({ key: d.day, value: d.orders, label: d.day, tone: d.day === orders.peak_day?.day ? 'bar' : undefined, said: `${d.day}: ${plural(d.orders, 'order')}` }))} />
              </View>
            ) : <NoData>No orders in this period yet.</NoData>}
          </ReportCard>
        ) : null}
        <ReportCard title="Cancelled and voided" sub="Not counted as sales" style={{ flex: 1 }} foot={<FootText link={may.approvals ? 'Approvals' : null} onLink={() => router.push('/payments/approvals')}>Voids of cooked dishes and refunds are approved first</FootText>}>
          <View style={{ gap: 18, padding: 18 }}>
            <Taken label="Cancelled orders" text="The whole order was called off" n={off.cancelled.count} amount={off.cancelled.amount} />
            <Taken label="Voided dishes" text="Taken off after the KOT was sent" n={off.voided.count} amount={off.voided.amount} />
            <Taken label="Refunded bills" text="Money given back after payment" n={off.refunded.count} amount={off.refunded.amount} />
          </View>
        </ReportCard>
      </Row>
    </>
  );
}

const PARTS = { overview: Overview, sales: Sales, menu: Menu, orders: Orders };

// What is asked for, and what was asked for last: the old numbers stay, quieter, until the new ones
// are here. Everything is read again when the page comes back to the front.
function useReport(tab, query) {
  const [shown, setShown] = useState({}); // tab -> { query, data }
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    let left = false;
    setError(null);
    Promise.all(NEEDS[tab].map((name) => api(`/reports/${name}?${query}`)))
      .then((list) => !left && setShown((s) => ({ ...s, [tab]: { query, data: Object.fromEntries(NEEDS[tab].map((name, i) => [name, list[i]])) } })))
      .catch((err) => !left && setError(err.message));
    return () => { left = true; };
  }, [tab, query]);
  useFocusEffect(load);
  const at = shown[tab];
  const mine = at?.query === query;
  return { data: mine || !error ? at?.data : null, waiting: !!at && !mine, error: mine ? null : error, load };
}

export const periodOf = (params, usual) =>
  params.range === 'custom' && isDay(String(params.from)) && isDay(String(params.to)) ? { range: 'custom', from: String(params.from), to: String(params.to) } : { range: RANGES.some((r) => r.key === params.range && r.key !== 'custom') ? String(params.range) : usual };

// The period of a report: the usual ones in a groove, any other on a calendar.
export function PeriodGroove({ period, onChange }) {
  return <Groove choice height={38} label="Period" value={period.range} onChange={(range) => onChange({ range })} options={RANGES.filter((r) => r.key !== 'custom').map((r) => ({ value: r.key, label: r.label }))} />;
}
export function CustomButton({ period, onChange }) {
  const [open, setOpen] = useState(false);
  const own = period.range === 'custom';
  return (
    <>
      <DeskButton glyph="calendar" variant={own ? 'tint' : 'plain'} title={own ? spanWords(period.from, period.to) : 'Custom'} label={own ? `Period: ${spanWords(period.from, period.to)}. Change it.` : 'Choose your own dates'} onPress={() => setOpen(true)} />
      <CustomDates visible={open} onClose={() => setOpen(false)} from={period.from} to={period.to} onPick={(days) => onChange({ range: 'custom', ...days })} />
    </>
  );
}

export function DeskReports() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [tab, setTab] = useState(() => (TABS.some(([key]) => key === params.tab) ? String(params.tab) : 'overview'));
  const [period, setPeriod] = useState(() => periodOf(params, '30d'));
  const query = periodQuery(period);
  const { data, waiting, error, load } = useReport(tab, query);
  const restaurant = useAuth((s) => s.restaurant);
  const now = useNow(60000);
  const may = { menu: useCan('menu.manage'), payments: useCan('payments.collect'), approvals: useCan('approvals.decide') };
  // The address remembers what is open, for a reload and for the way back from a person's report.
  const openTab = (next) => { setTab(next); router.setParams({ tab: next }); };
  const choose = (next) => { setPeriod(next); router.setParams({ range: next.range, from: next.from, to: next.to }); };
  const Part = PARTS[tab];
  const main = data?.[tab];
  const save = () => saveReport(tab, main.period, restaurant, reportTables[tab](data, restaurant)).catch((err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 }));
  return (
    <Screen
      wide
      header={
        <AppHeader
          title="Reports"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {main && period.range !== 'custom' ? <Txt size={13} weight={500} color="textSecondary" tabular style={{ marginRight: 6 }}>{periodDates(main.period)}</Txt> : null}
              <CustomButton period={period} onChange={choose} />
              <DeskButton glyph="download" title="Export" label="Export this report for a spreadsheet" disabled={!main || waiting} onPress={save} />
            </View>
          }
        />
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, borderBottomWidth: 1, borderBottomColor: t.c.cardLine }}>
          <View accessibilityRole="tablist" accessibilityLabel="Reports" style={{ flexDirection: 'row', gap: 24 }}>
            {TABS.map(([key, label]) => (
              <Press key={key} onPress={() => openTab(key)} accessibilityRole="tab" aria-selected={tab === key} accessibilityState={{ selected: tab === key }} hitSlop={{ left: 8, right: 8, top: 4 }} style={{ height: 40, justifyContent: 'center', borderBottomWidth: 2.5, borderBottomColor: tab === key ? t.c.primary : 'transparent', marginBottom: -1 }}>
                {({ hovered }) => <Txt size={14} weight={600} color={tab === key || hovered ? 'text' : 'textSecondary'}>{label}</Txt>}
              </Press>
            ))}
          </View>
          <View style={{ paddingBottom: 8 }}><PeriodGroove period={period} onChange={choose} /></View>
        </View>
        {data ? (
          <View aria-busy={waiting} style={{ gap: 16, opacity: waiting ? 0.5 : 1 }}>
            {Part ? <Part data={data} openTab={openTab} may={may} router={router} /> : <Team data={data.staff} now={now} open={(id) => router.push(`/more/reports/staff/${id}?${query}`)} />}
          </View>
        ) : (
          <ListState loading={!error} error={error} onRetry={load} rows={4} rowHeight={132} />
        )}
      </View>
    </Screen>
  );
}
