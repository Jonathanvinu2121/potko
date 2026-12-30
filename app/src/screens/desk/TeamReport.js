// The Staff tab of the reports on a desktop: who is signed in now, when everybody was today or on the
// last seven days, what they did in the period and how much of it per hour.
import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { useAuth } from '../../store/auth';
import { clock, count, money, plural } from '../../lib/format';
import { hourName, hourSpan, minuteWords, moved, versus } from '../../lib/reports';
import { ROLE_LABEL } from '../../lib/roles';
import { Txt } from '../../components/Txt';
import { Person } from '../../components/Picture';
import { FootText, NoData, Numbers, ReportCard } from '../../components/DeskCharts';
import { Columns, DeskTable, Groove, TabText, Two } from '../../components/Desk';

const SHOW = [{ value: 'all', label: 'All' }, { value: 'waiter', label: 'Waiters' }, { value: 'chef', label: 'Chefs' }];
const SPAN = [{ value: 'today', label: 'Today' }, { value: 'week', label: '7 days' }];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const shortHour = (h) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
const hoursWord = (h) => (h == null ? '–' : `${count(h) === String(h) || h >= 100 ? count(h) : h} h`);

// The part of the day that is drawn, in minutes since the restaurant's day began: its services and
// whenever somebody was signed in, from one whole hour to another.
export function axisOf(day, spans, settings) {
  const [h, m] = (settings?.day_start ?? '05:00').split(':').map(Number);
  const begin = h * 60 + m;
  const since = (time) => { const [a, b] = time.split(':').map(Number); return (a * 60 + b - begin + 1440) % 1440; };
  const zero = Date.parse(day.from);
  const minute = (iso) => (Date.parse(iso) - zero) / 60000;
  const services = (settings?.services ?? []).flatMap((s) => [since(s.from), since(s.to) || 1440]);
  const marks = [...(services.length ? services : [since('10:00'), since('23:00')]), ...spans.flat().map(minute)];
  const from = Math.floor((Math.min(...marks) + m) / 60) * 60 - m;
  const to = Math.ceil((Math.max(...marks) + m) / 60) * 60 - m;
  const hours = Array.from({ length: Math.max(1, (to - from) / 60) }, (_, i) => ({ at: from + i * 60, hour: Math.floor(((begin + from) / 60 + i) % 24) }));
  return { from, to, hours, minute, place: (x) => `${Math.max(0, Math.min(100, ((x - from) / (to - from)) * 100))}%` };
}

function Times({ list, axis, now }) {
  const t = useTheme();
  const every = axis.hours.length > 9 ? 2 : 1;
  return (
    <View style={{ flex: 1, height: 34, justifyContent: 'center' }}>
      <View style={{ height: 26, borderRadius: 6, overflow: 'hidden', backgroundColor: t.c.fill }}>
        {axis.hours.map((h, i) => (i && i % every === 0 ? <View key={h.at} style={{ position: 'absolute', top: 0, bottom: 0, left: axis.place(h.at), borderLeftWidth: 1, borderStyle: 'dashed', borderColor: t.c.chair }} /> : null))}
        {list.map(([a, b]) => <View key={a} style={{ position: 'absolute', top: 4, height: 18, borderRadius: 4, left: axis.place(axis.minute(a)), width: `${Math.max(0.8, ((axis.minute(b) - axis.minute(a)) / (axis.to - axis.from)) * 100)}%`, backgroundColor: t.c.bar }} />)}
        {list.length ? null : <Txt size={12} weight={500} color="textSecondary" center style={{ lineHeight: 26 }}>Not in today</Txt>}
      </View>
      {now > axis.from && now < axis.to ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: axis.place(now), width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: t.c.ink }} /> : null}
    </View>
  );
}

function Week({ hours, most }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
      {hours.map((h, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
          <View style={{ alignSelf: 'stretch', height: 26, justifyContent: 'flex-end', borderRadius: 5, overflow: 'hidden', backgroundColor: t.c.fill }}>
            <View style={{ height: `${((h ?? 0) / most) * 100}%`, backgroundColor: t.c.bar }} />
          </View>
          <Txt size={11} weight={500} color="textSecondary" tabular numberOfLines={1} allowFontScaling={false}>{h ? h : '–'}</Txt>
        </View>
      ))}
    </View>
  );
}

const spoken = (p, week, days) =>
  week ? `hours on the last seven days: ${p.week.map((h, i) => `${days[i]} ${h ?? 0}`).join(', ')}` : p.today.length ? `signed in today ${p.today.map(([a, b]) => `${clock(a)} to ${clock(b)}`).join(', ')}` : 'not in today';

function status(p) {
  if (p.deleted) return ['no longer on the staff list', 'textSecondary'];
  if (!p.active) return ['access switched off', 'textSecondary'];
  if (p.online) return ['Signed in', 'successText'];
  return [p.today.length ? `Left ${clock(p.today[p.today.length - 1][1])}` : 'Not in today', 'textSecondary'];
}

const perHour = (p) => (p.hours > 0 ? (p.role === 'chef' ? p.items_prepared : p.sales_handled) / p.hours : null);

export function Team({ data, now, open }) {
  const t = useTheme();
  const settings = useAuth((s) => s.restaurant?.settings);
  const [show, setShow] = useState('all');
  const [span, setSpan] = useState('today');
  const week = span === 'week';
  const team = [...data.waiters, ...data.chefs];
  const here = team.filter((p) => p.active && !p.deleted);
  const on = here.filter((p) => p.online).length;
  const p = data.previous;
  const vs = p ? versus(data.period) : 'nothing earlier to compare with';
  const spark = (field) => (data.trend ?? []).map((r) => r[field]);
  const axis = axisOf(data.day, team.map((x) => x.today).flat(), settings);
  const at = (now - Date.parse(data.day.from)) / 60000;
  const every = axis.hours.length > 9 ? 2 : 1;
  const rows = team.filter((x) => show === 'all' || x.role === show);
  const most = Math.max(8, ...rows.flatMap((x) => x.week.map((h) => h ?? 0)));
  const days = data.week_days.map((d) => WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]);

  // How many were signed in at some moment of each hour, up to now.
  const crowd = axis.hours.filter((h) => h.at < Math.max(at, axis.from + 60)).map((h) => ({ ...h, people: team.filter((x) => x.today.some(([a, b]) => axis.minute(a) < h.at + 60 && axis.minute(b) > h.at)).length }));
  const peak = Math.max(0, ...crowd.map((h) => h.people));
  const first = crowd.findIndex((h) => h.people === peak);
  let last = first;
  while (crowd[last + 1]?.people === peak) last += 1;
  const sellers = data.waiters.filter((w) => w.hours > 0).map((w) => ({ ...w, per: perHour(w) })).sort((a, b) => b.per - a.per);
  const top = Math.max(1, ...sellers.map((w) => w.per));
  return (
    <>
      <Numbers
        cells={[
          { label: 'Signed in now', value: `${on} of ${here.length}`, spark: spark('people'), note: `waiters and chefs, at ${clock(new Date(now).toISOString())}` },
          { label: 'Hours signed in', value: hoursWord(data.team.hours), spark: spark('hours'), move: moved(data.team.hours, p?.hours, { neither: true }), note: vs },
          { label: 'Sales per waiter hour', value: data.team.sales_per_hour == null ? '–' : money(Math.round(data.team.sales_per_hour)), spark: spark('sales_per_hour'), move: moved(data.team.sales_per_hour, p?.sales_per_hour), note: data.team.sales_per_hour == null ? 'no waiter hours yet' : vs },
          { label: 'Avg prep time', value: data.team.prep_minutes == null ? '–' : minuteWords(data.team.prep_minutes), spark: spark('prep'), move: moved(data.team.prep_minutes, p?.prep_minutes, { less: true, minutes: true }), note: data.team.prep_minutes == null ? 'nothing cooked yet' : vs },
        ]}
      />
      <ReportCard
        title="Team performance"
        sub={`${plural(rows.length, 'person', 'people')} · work and hours of the chosen period`}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Groove height={34} choice label="Who is shown" value={show} onChange={setShow} options={SHOW} />
            <View style={{ width: 1, height: 20, backgroundColor: t.c.cardLine }} />
            <Groove height={34} choice label="Times shown" value={span} onChange={setSpan} options={SPAN} />
          </View>
        }
        foot={
          <>
            <Txt size={12} weight={500} color="textSecondary" style={{ flex: 1 }}>Hours signed in are shown so a short shift isn’t read as poor work.</Txt>
            <View style={{ width: 12, height: 8, borderRadius: 2, backgroundColor: t.c.bar }} />
            <Txt size={12} weight={500} color="textSecondary">Signed in</Txt>
            {week ? null : <View style={{ width: 2, height: 12, borderRadius: 1, marginLeft: 8, backgroundColor: t.c.ink }} />}
            {week ? null : <Txt size={12} weight={500} color="textSecondary">Now</Txt>}
          </>
        }
      >
        <DeskTable
          inset={18}
          label="Team performance"
          rows={rows}
          pad={12}
          empty="Nobody to show yet."
          onRow={(x) => open(x.id)}
          rowLabel={(x) => `${x.name}, ${ROLE_LABEL[x.role]}, ${status(x)[0]}, ${spoken(x, week, days)}, ${x.hours ?? 0} hours in the period, ${x.role === 'chef' ? `${plural(x.items_prepared, 'dish', 'dishes')}` : `${plural(x.orders_handled, 'order')}, ${money(Math.round(x.sales_handled))} sales`}. Open report.`}
          columns={[
            {
              key: 'person', title: 'Staff', width: 226,
              cell: (x) => {
                const [words, ink] = status(x);
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                    <Person name={x.name} role={x.deleted ? null : x.role} online={x.online} size={36} />
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <Txt size={14} weight={600} numberOfLines={2}>{x.name}</Txt>
                      <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>{ROLE_LABEL[x.role]} · <Txt size={12} weight={x.online ? 600 : 500} color={ink}>{words}</Txt></Txt>
                    </View>
                  </View>
                );
              },
            },
            {
              key: 'times', flex: 1, title: week ? 'Last seven days' : 'Today',
              head: (
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt size={11} weight={600} color="textSecondary" allowFontScaling={false} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>{week ? 'Hours of the last 7 days' : 'Signed in today'}</Txt>
                  <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ height: 14, flexDirection: 'row', gap: 6 }}>
                    {week
                      ? days.map((d, i) => <Txt key={i} size={11} weight={500} color="textSecondary" center allowFontScaling={false} style={{ flex: 1 }}>{d}</Txt>)
                      : axis.hours.map((h, i) => (i % every === 0 ? <Txt key={h.at} size={11} weight={500} color="textSecondary" allowFontScaling={false} style={{ position: 'absolute', left: axis.place(h.at), marginLeft: i ? -10 : 0 }}>{shortHour(h.hour)}</Txt> : null))}
                  </View>
                </View>
              ),
              cell: (x) => (week ? <Week hours={x.week} most={most} /> : <Times list={x.today} axis={axis} now={at} />),
            },
            { key: 'hours', title: 'Hours', width: 70, align: 'right', cell: (x) => <TabText>{hoursWord(x.hours)}</TabText> },
            { key: 'work', title: 'Work done', width: 86, align: 'right', cell: (x) => <Right value={count(x.role === 'chef' ? x.items_prepared : x.orders_handled)} unit={x.role === 'chef' ? 'dishes' : 'orders'} /> },
            { key: 'result', title: 'Result', width: 104, align: 'right', cell: (x) => (x.role === 'chef' ? <Right value={x.avg_prep_minutes == null ? '–' : minuteWords(x.avg_prep_minutes)} unit="avg prep" /> : <Right value={money(Math.round(x.sales_handled))} unit="sales" />) },
            { key: 'per', title: 'Per hour', width: 86, align: 'right', cell: (x) => { const v = perHour(x); return <Right value={v == null ? '–' : x.role === 'chef' ? count(v) : money(Math.round(v))} unit={x.role === 'chef' ? 'dishes / h' : 'sales / h'} color={v == null ? 'textSecondary' : 'link'} />; } },
          ]}
        />
      </ReportCard>
      <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
        <ReportCard title="Signed in by hour" sub="Today, waiters and chefs" style={{ flex: 1 }} foot={<FootText>{peak ? `Most at once: ${peak}, ${last > first ? `from ${hourName(crowd[first].hour)} to ${hourName((crowd[last].hour + 1) % 24)}` : hourSpan(crowd[first].hour)}` : 'Nobody has signed in today yet'}</FootText>}>
          {peak ? (
            <View style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
              <Columns soft height={184} format={(n) => String(n)} bars={crowd.map((h) => ({ key: h.at, value: h.people, label: shortHour(h.hour), tone: h.people === peak ? 'bar' : undefined, said: `${hourSpan(h.hour)}: ${plural(h.people, 'person', 'people')} signed in` }))} />
            </View>
          ) : <NoData>Nobody has signed in today yet.</NoData>}
        </ReportCard>
        <ReportCard title="Sales per hour signed in" sub="Waiters, in the chosen period" style={{ flex: 1 }} foot={<FootText>{data.team.sales_per_hour == null ? 'No waiter was signed in during this period' : `Team average ${money(Math.round(data.team.sales_per_hour))} per hour`}</FootText>}>
          {sellers.length ? (
            <View style={{ gap: 16, padding: 18 }}>
              {sellers.map((w) => (
                <View key={w.id} accessible accessibilityLabel={`${w.name}: ${money(Math.round(w.per))} per hour`} style={{ gap: 7 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Txt size={13} weight={600} numberOfLines={2} style={{ flexShrink: 1, minWidth: 0 }}>{w.name}</Txt>
                    <Txt size={13} weight={600} tabular>{money(Math.round(w.per))} / h</Txt>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.c.primaryTint }}><View style={{ width: `${(w.per / top) * 100}%`, height: 8, borderRadius: 4, backgroundColor: t.c.bar }} /></View>
                </View>
              ))}
            </View>
          ) : <NoData>No hours of a waiter in this period.</NoData>}
        </ReportCard>
      </View>
      {data.counter.length ? (
        <ReportCard title="Counter" sub="Payments taken by cashiers and managers, less refunds">
          <DeskTable
            inset={18}
            label="Counter"
            rows={data.counter}
            onRow={(x) => open(x.id)}
            rowLabel={(x) => `${x.name}, ${ROLE_LABEL[x.role]}, collected ${money(x.payments_collected)}. Open report.`}
            columns={[
              { key: 'person', title: 'Staff', flex: 1, cell: (x) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Person name={x.name} role={x.role} online={x.online} size={36} /><Two title={x.name} sub={ROLE_LABEL[x.role]} subColor="textSecondary" /></View> },
              { key: 'hours', title: 'Hours', width: 90, align: 'right', cell: (x) => <TabText>{hoursWord(x.hours)}</TabText> },
              { key: 'amount', title: 'Collected', width: 130, align: 'right', cell: (x) => <TabText weight={600}>{money(x.payments_collected)}</TabText> },
            ]}
          />
        </ReportCard>
      ) : null}
    </>
  );
}

function Right({ value, unit, color = 'text' }) {
  return (
    <View style={{ alignItems: 'flex-end', gap: 1 }}>
      <Txt size={14} weight={600} color={color} tabular numberOfLines={1}>{value}</Txt>
      <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>{unit}</Txt>
    </View>
  );
}
