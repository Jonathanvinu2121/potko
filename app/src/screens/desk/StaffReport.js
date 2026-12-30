// One person's report on a desktop: their numbers, their work step by step, when they were signed in
// and what they did, over a period that can be changed here.
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { useCan } from '../../store/auth';
import { api } from '../../lib/api';
import { useLeave } from '../../lib/desk';
import { clock, count, dayTime, duration, money, plural } from '../../lib/format';
import { describe, when } from '../../lib/audit';
import { ROLE_LABEL } from '../../lib/roles';
import { minuteWords, periodDates, periodQuery } from '../../lib/reports';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { ListState } from '../../components/Feedback';
import { Timeline } from '../../components/Bits';
import { Avatar } from '../../components/Picture';
import { Lead } from '../../components/DeskForm';
import { FootFacts, NoData, Numbers, Plot, ReportCard } from '../../components/DeskCharts';
import { DeskButton, Pill } from '../../components/Desk';
import { CustomButton, PeriodGroove, periodOf, stepsOf } from './Reports';

const minutes = (s) => (new Date(s.ended_at ?? s.last_seen_at).getTime() - new Date(s.created_at).getTime()) / 60000;

const cellsOf = (p) => {
  const hours = { label: 'Hours signed in', value: p.hours == null ? '–' : `${p.hours} h`, note: p.hours == null ? 'not recorded' : 'two devices at once count once' };
  const each = (n, unit) => (p.hours > 0 ? `${unit(n / p.hours)} per hour` : 'no hours to divide by');
  const rupees = (n) => money(Math.round(n));
  if (p.role === 'chef') return [
    { label: 'Dishes prepared', value: count(p.items_prepared), note: each(p.items_prepared, count) },
    { label: 'Tickets completed', value: count(p.tickets_completed), note: 'KOTs they finished' },
    { label: 'Avg prep time', value: p.avg_prep_minutes == null ? '–' : minuteWords(p.avg_prep_minutes), note: p.avg_prep_minutes == null ? 'nothing cooked yet' : 'from the KOT to ready' },
    hours,
  ];
  return [
    { label: 'Orders handled', value: count(p.orders_handled), note: `${count(p.orders_served)} served` },
    { label: 'Sales handled', value: rupees(p.sales_handled), note: each(p.sales_handled, rupees) },
    { label: 'Payments collected', value: rupees(p.payments_collected), note: 'less refunds' },
    hours,
  ];
};

export function DeskStaffReport() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const id = Number(params.id);
  const [period, setPeriod] = useState(() => periodOf(params, '7d'));
  const [data, setData] = useState(null);
  const [shown, setShown] = useState(null); // the period the numbers belong to
  const [error, setError] = useState(null);
  const seesStaff = useCan('staff.view');
  const query = periodQuery(period);
  const leave = useLeave('/more/reports?tab=staff');
  const load = useCallback(() => {
    let left = false;
    setError(null);
    api(`/reports/staff/${id}?${query}`)
      .then((r) => { if (!left) { setData(r); setShown(query); } })
      .catch((err) => !left && setError(err.message));
    return () => { left = true; };
  }, [id, query]);
  useFocusEffect(load);
  const choose = (next) => { setPeriod(next); router.setParams({ range: next.range, from: next.from, to: next.to }); };
  const waiting = !!data && shown !== query;
  const person = data?.person;
  const steps = data ? stepsOf(data, 'value') : [];
  const total = steps.reduce((sum, s) => sum + (s.value ?? 0), 0);
  const best = steps.reduce((b, s) => ((s.value ?? 0) > (b?.value ?? 0) ? s : b), null);
  const unit = data?.period.unit;
  const word = person?.role === 'chef' ? ['dish', 'dishes'] : ['order'];
  return (
    <Screen
      wide
      header={
        <AppHeader
          title={person?.name ?? 'Staff report'}
          crumbs={[{ label: 'Reports', href: '/more/reports' }, { label: person?.name ?? 'Staff' }]}
          onBack={leave}
          quietBack
          lead={<Lead onBack={leave} picture={person ? <Avatar name={person.name} imageId={person.image_id} role={person.deleted ? null : person.role} size={44} /> : null} />}
          tag={person ? <Pill tone="strong" label={`${ROLE_LABEL[person.role]}${person.deleted ? ', no longer on the staff list' : person.active ? '' : ', access off'}`} style={{ alignSelf: 'center' }} /> : null}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {data && period.range !== 'custom' ? <Txt size={13} weight={500} color="textSecondary" tabular style={{ marginRight: 6 }}>{periodDates(data.period)}</Txt> : null}
              <CustomButton period={period} onChange={choose} />
              {seesStaff && person && !person.deleted ? <DeskButton glyph="user" title="Profile" label={`Open the profile of ${person.name}`} onPress={() => router.push(`/more/staff/${id}`)} /> : null}
            </View>
          }
        />
      }
    >
      <View style={{ gap: 16 }}>
        <PeriodGroove period={period} onChange={choose} />
        {!data || (error && waiting) ? (
          <ListState loading={!error} error={error} onRetry={load} rows={4} rowHeight={132} />
        ) : (
          <View aria-busy={waiting} style={{ gap: 16, opacity: waiting ? 0.5 : 1 }}>
            <Numbers cells={cellsOf(person)} />
            <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
              <ReportCard title={data.trend_label} sub={`By ${unit}. Cancelled and voided work is not counted.`} style={{ flex: 2.15 }}>
                {total > 0 ? <Plot kind="bars" whole height={350} steps={steps} format={(n) => plural(n, ...word)} short={count} said={`${data.trend_label}: ${count(total)} in all, most on ${best.name} with ${count(best.value)}.`} /> : <NoData />}
                <FootFacts facts={[['Total', plural(total, ...word)], [`Best ${unit}`, best ? `${best.name} · ${count(best.value)}` : '–']]} />
              </ReportCard>
              <ReportCard title="Signed in" sub="From sign-in to sign-out on each device" style={{ flex: 1 }}>
                {data.sessions.length ? (
                  <View style={{ paddingVertical: 8 }}>
                    {data.sessions.slice(0, 9).map((s) => (
                      <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, paddingHorizontal: 18 }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Txt size={13} weight={600} tabular>{dayTime(s.created_at)} – {s.ended_at ? clock(s.ended_at) : 'still signed in'}</Txt>
                          {s.device ? <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>{s.device}</Txt> : null}
                        </View>
                        <Txt size={13} weight={600} tabular>{duration(minutes(s))}</Txt>
                      </View>
                    ))}
                    {data.sessions.length > 9 ? <Txt size={12} weight={500} color="textSecondary" style={{ paddingHorizontal: 18, paddingVertical: 7 }}>and {plural(data.sessions.length - 9, 'earlier one')}</Txt> : null}
                  </View>
                ) : <NoData>Not signed in during this period.</NoData>}
              </ReportCard>
            </View>
            <ReportCard title="What they did" sub={data.activity.length >= 60 ? 'The latest 60 actions of this period' : 'Everything recorded in this period, latest first'}>
              {data.activity.length ? <View style={{ paddingHorizontal: 18, paddingVertical: 14, borderRadius: t.radius.card }}><Timeline entries={data.activity.map((entry) => ({ key: entry.id, title: describe(entry), sub: when(entry.at) }))} /></View> : <NoData>Nothing recorded in this period.</NoData>}
            </ReportCard>
          </View>
        )}
      </View>
    </Screen>
  );
}
