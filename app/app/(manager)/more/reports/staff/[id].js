import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { api } from '../../../../../src/lib/api';
import { clock, count, dayTime, duration, money } from '../../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../../src/lib/roles';
import { describe, when } from '../../../../../src/lib/audit';
import { bucketLabel, bucketName, isDay, periodDates, periodQuery } from '../../../../../src/lib/reports';
import { Screen } from '../../../../../src/components/Screen';
import { AppHeader } from '../../../../../src/components/AppHeader';
import { Txt, Small, Title } from '../../../../../src/components/Txt';
import { Chip } from '../../../../../src/components/Chip';
import { Timeline } from '../../../../../src/components/Bits';
import { ListState } from '../../../../../src/components/Feedback';
import { Avatar } from '../../../../../src/components/Picture';
import { Bars } from '../../../../../src/components/Charts';
import { RangeBar, Kpis, Kpi, Panel, Empty } from '../../../../../src/components/ReportBits';
import { useDesk } from '../../../../../src/lib/desk';
import { DeskStaffReport } from '../../../../../src/screens/desk/StaffReport';

// How long a session lasted, or has lasted so far.
const sessionLength = (s) => duration((new Date(s.ended_at ?? s.last_seen_at).getTime() - new Date(s.created_at).getTime()) / 60000);

export default function StaffReport() {
  return useDesk() ? <DeskStaffReport /> : <PhoneStaffReport />;
}

// More > Reports > Staff > one person: their numbers, trend, what they did and hours signed in,
// over a period that can be changed here.
function PhoneStaffReport() {
  const params = useLocalSearchParams();
  const id = Number(params.id);
  const [period, setPeriod] = useState(() =>
    params.range === 'custom' && isDay(String(params.from)) && isDay(String(params.to)) ? { range: 'custom', from: String(params.from), to: String(params.to) } : { range: params.range ? String(params.range) : '7d' }
  );
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const query = periodQuery(period);

  const load = () => {
    setError(null);
    api(`/reports/staff/${id}?${query}`)
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(load, [id, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const person = data?.person;
  const trend = data ? data.trend.map((row) => ({ label: bucketLabel(row.bucket, data.period.unit), hint: bucketName(row.bucket, data.period.unit), value: Number(row.value) || 0 })) : [];

  return (
    <Screen header={<AppHeader title="Staff Report" subtitle={data ? periodDates(data.period) : undefined} crumb={person?.name ?? 'Staff'} back />}>
      <RangeBar period={period} onChange={setPeriod} />
      <View style={{ gap: 12, paddingTop: 14 }}>
        {!data ? (
          <ListState loading={!error} error={error} onRetry={load} rows={4} rowHeight={96} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, paddingHorizontal: 4 }}>
              <Avatar name={person.name} imageId={person.image_id} role={person.deleted ? null : person.role} size={56} />
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120 }}>
                <Title>{person.name}</Title>
                <Small>
                  {ROLE_LABEL[person.role]}
                  {person.deleted ? ' · no longer on the staff list' : person.active ? '' : ' · inactive'}
                </Small>
              </View>
              <Chip tall label={person.hours == null ? 'Hours not recorded' : `${person.hours} h signed in`} icon="clock-outline" style={{ alignSelf: 'center' }} />
            </View>

            {person.role === 'chef' ? (
              <Kpis>
                <Kpi label="Dishes Prepared" value={count(person.items_prepared)} />
                <Kpi label="Tickets Completed" value={count(person.tickets_completed)} />
                <Kpi label="Avg Prep Time" value={person.avg_prep_minutes == null ? '—' : duration(person.avg_prep_minutes)} hint={person.avg_prep_minutes == null ? 'Not enough data' : undefined} />
              </Kpis>
            ) : (
              <Kpis>
                <Kpi label="Orders Handled" value={count(person.orders_handled)} />
                <Kpi label="Orders Served" value={count(person.orders_served)} />
                <Kpi label="Sales Handled" value={money(Math.round(person.sales_handled))} hint="Net sales of paid bills" />
                <Kpi label="Payments Collected" value={money(Math.round(person.payments_collected))} hint="Less refunds" />
              </Kpis>
            )}

            <Panel title={data.trend_label} icon="chart-bar" note="Cancelled, removed and voided work is not counted.">
              {trend.some((r) => r.value > 0) ? <Bars data={trend} format={count} /> : <Empty />}
            </Panel>

            <Panel title="Hours signed in" icon="clock-outline" note="From sign-in to sign-out on each device. A session still open counts up to when it was last seen.">
              {data.sessions.length === 0 ? <Empty text="No sessions in this period." /> : null}
              <View>
                {data.sessions.slice(0, 10).map((s) => (
                  <View key={s.id} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 6 }}>
                    <Txt style={{ flex: 1 }}>
                      {dayTime(s.created_at)} – {s.ended_at ? clock(s.ended_at) : 'still signed in'}
                    </Txt>
                    <Txt weight={600} tabular>
                      {sessionLength(s)}
                    </Txt>
                  </View>
                ))}
              </View>
            </Panel>

            <Panel title="Activity" icon="history" note={data.activity.length >= 60 ? 'The latest 60 actions in this period.' : undefined}>
              {data.activity.length === 0 ? <Empty text="Nothing recorded in this period." /> : <Timeline entries={data.activity.map((entry) => ({ key: entry.id, title: describe(entry), sub: when(entry.at) }))} />}
            </Panel>
          </>
        )}
      </View>
    </Screen>
  );
}
