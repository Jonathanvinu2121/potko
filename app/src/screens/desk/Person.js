// One person on a desktop (board Staff detail): who they are and their account at the left; what they
// may do, what they do now and what happened on the account at the right.
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { Press } from '../../theme/motion';
import { useAuth } from '../../store/auth';
import { useLive } from '../../store/live';
import { mayChange } from '../../store/staff';
import { api } from '../../lib/api';
import { useLeave } from '../../lib/desk';
import { activityDays, lastMonth, PAYMENT } from '../../lib/staffActivity';
import { clock, dayTime, elapsed, money, plural, staffId } from '../../lib/format';
import { isOpen, orderStage } from '../../lib/orders';
import { openTickets } from '../../lib/kitchen';
import { ROLE_LABEL } from '../../lib/roles';
import { useNow } from '../../lib/useNow';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Person } from '../../components/Picture';
import { SwitchMark } from '../../components/Forms';
import { ListState } from '../../components/Feedback';
import { DeskButton, DeskLink, Over, PeachTile, Pill } from '../../components/Desk';
import { Lead } from '../../components/DeskForm';
import { STAGE } from './Dashboard';
import { PanelTabs } from './DeskBill';
import { useAccount } from './account';

const Card = ({ children, style }) => {
  const t = useTheme();
  return <View style={[{ borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline, style]}>{children}</View>;
};
const CardHead = ({ title, sub, right }) => {
  const t = useTheme();
  return (
    <View style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={15} weight={600} accessibilityRole="header">{title}</Txt>
        {sub ? <Txt size={12} weight={500} color="textSecondary">{sub}</Txt> : null}
      </View>
      {right}
    </View>
  );
};
// Two columns of what is set: a drawing, its name and its value.
function Pairs({ rows }) {
  const t = useTheme();
  const lines = [];
  for (let i = 0; i < rows.length; i += 2) lines.push(rows.slice(i, i + 2));
  return (
    <View style={{ paddingVertical: 6, paddingHorizontal: 18, paddingBottom: 10 }}>
      {lines.map((pair, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 28 }}>
          {[0, 1].map((n) => (
            <View key={n} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
              {pair[n] ? (
                <>
                  <PeachTile glyph={pair[n].glyph} size={36} radius={10} tone="primaryWash" color="orangeInk" />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Txt size={12} weight={500} color="textSecondary">{pair[n].label}</Txt>
                    <Txt size={15} weight={600}>{pair[n].value}</Txt>
                  </View>
                </>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
function Line({ glyph, title, sub, tone = 'text', tile = 'fill', right, onPress, disabled, role, checked }) {
  const t = useTheme();
  const body = (
    <>
      <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tile] }}><Glyph name={glyph} size={15} color={disabled ? 'textSecondary' : tone} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={13} weight={600} color={disabled ? 'textSecondary' : tone}>{title}</Txt>
        {sub ? <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>{sub}</Txt> : null}
      </View>
      {right}
    </>
  );
  const look = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 9, paddingHorizontal: 18 };
  if (!onPress) return <View accessible accessibilityLabel={`${title}: ${sub}`} style={look}>{body}</View>;
  return (
    <Press scale={0.99} onPress={onPress} disabled={disabled} accessibilityRole={role ?? 'button'} accessibilityLabel={title} accessibilityState={{ disabled: !!disabled, ...(role === 'switch' ? { checked } : null) }} {...(role === 'switch' ? { 'aria-checked': checked } : null)} style={({ hovered }) => ({ ...look, backgroundColor: hovered && !disabled ? t.c.background : 'transparent' })}>
      {body}
    </Press>
  );
}

export function DeskPerson({ id }) {
  const t = useTheme();
  const router = useRouter();
  const now = useNow();
  const me = useAuth((s) => s.user);
  const seesReports = !!me?.permissions?.['reports.view'];
  const seesPrices = me?.permissions?.['prices.view'] !== false;
  const liveOnline = useLive((s) => s.online[id]);
  const orders = useLive((s) => s.orders);
  const [data, setData] = useState(null);
  const [today, setToday] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const load = useCallback(() => api(`/users/${id}?${lastMonth()}`).then((r) => { setData(r); setError(null); }).catch((err) => setError(err.message)), [id]);
  const leave = useLeave('/more/staff');
  const account = useAccount({ onChange: load, onDeleted: leave });
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  const role = data?.user.role;
  useEffect(() => {
    if (seesReports && ['waiter', 'chef', 'cashier'].includes(role)) api(`/reports/staff/${id}?range=today`).then((r) => setToday(r.person)).catch(() => {});
  }, [id, role, seesReports, orders]);

  const crumbs = [{ label: 'Staff', href: '/more/staff' }, { label: data?.user.name ?? 'Profile' }];
  if (!data) {
    return (
      <Screen header={<AppHeader title="Staff" crumbs={crumbs} lead={<Lead glyph="user" onBack={leave} />} onBack={leave} quietBack />}>
        <ListState loading={!error} error={error} onRetry={load} rows={4} rowHeight={84} />
      </Screen>
    );
  }
  const person = data.user;
  const online = person.active && (liveOnline ?? person.online);
  const editable = mayChange(person);
  const self = person.id === me?.id;
  const open = data.sessions.filter((s) => !s.ended_at).length;
  const access = data.assigned;
  const edit = (part) => router.push(`/more/staff/edit?id=${id}${part ? `&step=${part}` : ''}`);
  const payment = PAYMENT[person.payment_access ?? (person.can_collect_payment ? 'take' : 'close')];
  const areasText = access.everywhere ? 'All dining areas' : access.areas.map((a) => a.name).join(', ') || 'None';
  const tablesText = access.areas.some((a) => a.mode === 'tables') ? access.areas.map((a) => (a.mode === 'tables' ? `${a.tables.join(', ')} (${a.name})` : `All of ${a.name}`)).join('; ') : 'All tables';
  const priceText = role === 'waiter' && person.permissions['bills.view'] === false ? 'Never sees prices or bills' : person.permissions['prices.view'] === false ? 'Hides dish prices' : 'Sees prices and bills';
  const limit = `Up to ${person.discount_limit ?? person.discount_limit_pct ?? 0}%`;
  const kitchens = access.terminals.map((k) => k.name).join(', ') || 'None yet';
  const settings = [
    { part: 'role', group: 'Role', glyph: 'user', label: 'Role', hint: 'What they do here', value: ROLE_LABEL[role], locked: self },
    ...(role === 'waiter'
      ? [
          { part: 'areas', group: 'Work area', glyph: 'layers', label: 'Dining areas', hint: 'Where they take orders', value: areasText },
          { part: 'areas', group: 'Work area', glyph: 'table', label: 'Tables', hint: 'Which tables they see', value: tablesText },
          { part: 'payment', group: 'Payments & prices', glyph: 'money', label: 'Payment', hint: 'Whether they take the money', value: payment },
        ]
      : []),
    ...(role === 'chef' ? [{ part: 'terminals', group: 'Work area', glyph: 'kitchen', label: 'Kitchens', hint: 'Whose tickets they see', value: kitchens }] : []),
    ...(role === 'waiter' || role === 'cashier'
      ? [
          { part: 'prices', group: 'Payments & prices', glyph: 'tag', label: 'Prices and bills', hint: 'What amounts show', value: priceText },
          { part: 'prices', group: 'Payments & prices', glyph: 'percent', label: 'Discount', hint: 'Without asking a manager', value: limit },
        ]
      : []),
    ...(role === 'manager'
      ? [
          { part: 'business', group: 'Office', glyph: 'bars', label: 'Business numbers', hint: 'Dashboard, sales and reports', value: person.permissions['reports.view'] === false ? 'Hidden' : 'Sees them' },
          { part: 'business', group: 'Office', glyph: 'shield', label: 'Approvals', hint: 'Discounts, cancels, voids and refunds', value: person.permissions['approvals.decide'] === false ? 'Cannot approve' : person.has_pin ? 'Approves with PIN' : 'Approves, but has no PIN yet' },
        ]
      : []),
    ...(role === 'admin' ? [{ group: 'Office', glyph: 'shield', label: 'Access', hint: 'An admin can do everything', value: 'Full access', locked: true }, { group: 'Office', glyph: 'lock', label: 'Approval PIN', hint: 'Set under Settings by the person', value: person.has_pin ? 'Set' : 'Not set yet', locked: true }] : []),
  ];
  const serving = role === 'waiter' ? orders.filter((o) => isOpen(o) && o.waiter_id === id) : [];
  const cooking = role === 'chef' ? access.terminals.map((k) => ({ ...k, tickets: openTickets(orders, k.id, now) })) : [];
  const numbers = !today
    ? []
    : role === 'chef'
      ? [[today.items_prepared, today.items_prepared === 1 ? 'dish made' : 'dishes made'], [today.tickets_completed, today.tickets_completed === 1 ? 'ticket' : 'tickets'], [today.avg_prep_minutes == null ? '–' : `${Math.round(today.avg_prep_minutes) || '<1'} min`, 'per dish']]
      : role === 'cashier'
        ? [[money(today.payments_collected), 'collected']]
        : [[today.orders_handled, today.orders_handled === 1 ? 'order' : 'orders'], [money(today.sales_handled), 'sales'], [money(today.payments_collected), 'collected']];
  const days = activityDays(data);
  const status = !person.active ? ['Access off', 'error'] : online ? ['On shift', 'success'] : ['Off shift', 'neutral'];

  return (
    <Screen
      fixed
      header={
        <AppHeader
          title={person.name}
          crumbs={crumbs}
          onBack={leave}
          quietBack
          lead={<Lead onBack={leave} />}
          right={
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {seesReports && ['waiter', 'chef', 'cashier'].includes(role) ? <DeskButton glyph="bars" title="Reports" label={`See ${person.name} in Reports`} onPress={() => router.push(`/more/reports/staff/${id}`)} /> : null}
              {editable ? <DeskButton variant="primary" glyph="pencil" title="Edit staff" onPress={() => edit()} /> : null}
            </View>
          }
        />
      }
    >
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 }}>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ width: 300, flexGrow: 0 }} contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
          <Card>
            <View style={{ height: 64, backgroundColor: t.c.primaryTint }} />
            <View style={{ marginTop: -36, paddingHorizontal: 18, paddingBottom: 18, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                <View style={{ borderRadius: 40, borderWidth: 4, borderColor: t.c.card }}><Person name={person.name} imageId={person.image_id} role={person.active ? role : null} size={68} online={online} /></View>
                <Pill dot label={status[0]} tone={status[1]} style={{ marginBottom: 6 }} />
              </View>
              <View style={{ gap: 6 }}>
                <Txt size={20} weight={600}>{person.name}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Pill label={ROLE_LABEL[role]} tone="strong" />
                  <Txt size={13} weight={500} color="textSecondary" numberOfLines={2} style={{ flex: 1 }}>{person.assignment || (self ? 'This is you' : '')}</Txt>
                </View>
              </View>
            </View>
            <View style={{ borderTopWidth: 1, borderTopColor: t.c.line, paddingBottom: 8 }}>
              <Over style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 }}>Contact</Over>
              <Line glyph="phone" title="Phone" sub={person.phone || 'Not given'} />
              <Line glyph="mail" title="Email" sub={person.email || 'Not given'} />
              <Line glyph="badge" title="Staff ID" sub={staffId(person.login_id)} />
              <Line glyph="calendar" title="Joined" sub={new Date(person.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} />
              <Line glyph="sign-in" title="Last sign-in" sub={person.last_login_at ? dayTime(person.last_login_at) : 'Never'} />
            </View>
          </Card>
          {editable ? (
            <Card style={{ paddingBottom: 6 }}>
              <Over style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 }}>Account</Over>
              {self ? null : <Line glyph="shield" title="App access" sub={person.active ? 'Can sign in' : 'Cannot sign in'} role="switch" checked={person.active} onPress={() => account.toggle(person)} right={<SwitchMark value={person.active} />} />}
              <Line glyph="sign-out" title="Log out everywhere" sub={open ? `Signed in on ${plural(open, 'device')}` : 'Not signed in anywhere'} disabled={!open} onPress={() => account.logout(person)} right={open ? <Glyph name="chevron-right" size={16} color="textSecondary" /> : null} />
              <Line glyph="lock" title="Reset password" sub="You set a new one and tell them" onPress={() => account.reset(person)} right={<Glyph name="chevron-right" size={16} color="textSecondary" />} />
              {account.mayCode(person) ? <Line glyph="key" title="One-time login code" sub="For a single sign-in" onPress={() => account.code(person)} right={<Glyph name="chevron-right" size={16} color="textSecondary" />} /> : null}
              {self ? null : <View style={{ marginTop: 4, borderTopWidth: 1, borderTopColor: t.c.line, paddingTop: 4 }}><Line glyph="trash" title="Delete staff" tone="errorText" tile="errorTint" onPress={() => account.remove(person)} /></View>}
            </Card>
          ) : null}
        </ScrollView>
        <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
          <PanelTabs label="About this person" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview' }, { value: 'access', label: 'Role & access' }, { value: 'activity', label: 'Activity' }]} />
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
            {tab === 'overview' ? (
              <>
                <Card>
                  <CardHead title="Access at a glance" right={<DeskLink title={editable ? 'Manage access' : 'See access'} onPress={() => setTab('access')} />} />
                  <Pairs rows={settings} />
                </Card>
                {numbers.length ? (
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 14, paddingHorizontal: 18 }}>
                    <Over>Today</Over>
                    {numbers.map(([value, label]) => (
                      <View key={label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingLeft: 20, borderLeftWidth: 1, borderLeftColor: t.c.line }}>
                        <Txt size={16} weight={600} tabular>{value}</Txt>
                        <Txt size={12} weight={500} color="textSecondary">{label}</Txt>
                      </View>
                    ))}
                    <View style={{ flex: 1 }} />
                    <DeskLink title="Full report" onPress={() => router.push(`/more/reports/staff/${id}`)} />
                  </Card>
                ) : null}
                {role === 'waiter' ? (
                  <Card>
                    <CardHead title="Serving now" right={<Pill dot label={plural(serving.length, 'open order')} tone={serving.length ? 'success' : 'neutral'} />} />
                    {serving.length ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 14 }}>
                        {serving.map((o) => {
                          const [label, tone] = STAGE[orderStage(o).key] ?? ['Open', 'neutral'];
                          return (
                            <Press key={o.id} onPress={() => router.push(`/orders/${o.id}`)} accessibilityRole="button" accessibilityLabel={`Open order ${o.number}, ${o.table_label ?? 'no table'}, ${label}`} style={({ hovered }) => ({ width: '31.5%', minWidth: 190, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: hovered ? t.c.chair : t.c.cardLine })}>
                              <View style={{ minWidth: 42, height: 42, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }}>{o.table_label ? <Txt size={13} weight={600} numberOfLines={1}>{o.table_label}</Txt> : <Glyph name="bag" size={18} color="textMid" />}</View>
                              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                                <Txt size={14} weight={600} tabular>{seesPrices ? money(o.total) : `#${o.number}`}</Txt>
                                <Pill dot label={label} tone={tone} />
                              </View>
                            </Press>
                          );
                        })}
                      </View>
                    ) : <Txt size={13} weight={500} color="textSecondary" style={{ padding: 18 }}>No open orders right now.</Txt>}
                  </Card>
                ) : null}
                {role === 'chef' && cooking.length ? (
                  <Card>
                    <CardHead title="In their kitchens now" />
                    {cooking.map((k, i) => <Line key={k.id} glyph="kitchen" title={k.name} sub={k.tickets.length ? `${plural(k.tickets.length, 'open KOT')} · longest ${elapsed(Math.max(...k.tickets.map((x) => x.minutes)))}` : 'Nothing waiting'} onPress={() => router.push(`/more/kitchens/screen?id=${k.id}`)} right={<Glyph name="chevron-right" size={16} color="textSecondary" />} tile={i % 2 ? 'fill' : 'fill'} />)}
                  </Card>
                ) : null}
              </>
            ) : null}
            {tab === 'access' ? (
              <Card style={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 8 }}>
                <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <Over style={{ flex: 1 }}>Setting</Over>
                  <Over style={{ flex: 1 }}>Current</Over>
                  <View style={{ width: 88 }} />
                </View>
                {[...new Set(settings.map((s) => s.group))].map((group) => (
                  <View key={group} style={{ paddingTop: 14, paddingBottom: 2, borderTopWidth: 1, borderTopColor: t.c.line }}>
                    <Over>{group}</Over>
                    {settings.filter((s) => s.group === group).map((s) => (
                      <View key={s.label} style={{ minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 6 }}>
                        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <PeachTile glyph={s.glyph} size={36} radius={9} tone="fill" color="textMid" />
                          <View style={{ flex: 1, gap: 2 }}>
                            <Txt size={14} weight={600}>{s.label}</Txt>
                            <Txt size={13} weight={500} color="textSecondary">{s.hint}</Txt>
                          </View>
                        </View>
                        <Txt size={14} weight={600} style={{ flex: 1, minWidth: 0 }}>{s.value}</Txt>
                        <View style={{ width: 88, alignItems: 'flex-end' }}>{editable && !s.locked ? <DeskButton small title="Change" label={`Change ${s.label.toLowerCase()}`} onPress={() => edit(s.part)} /> : null}</View>
                      </View>
                    ))}
                  </View>
                ))}
              </Card>
            ) : null}
            {tab === 'activity' ? (
              <Card>
                <CardHead title="Activity" sub="Sign-ins, requests and changes to this account in the last 30 days" />
                {days.length === 0 ? <Txt size={13} weight={500} color="textSecondary" style={{ padding: 18 }}>Nothing recorded yet.</Txt> : null}
                {days.map((d) => (
                  <View key={d.day} style={{ paddingHorizontal: 18, paddingTop: 14 }}>
                    <Over style={{ paddingBottom: 6 }}>{d.day}</Over>
                    {d.list.map((e, i) => (
                      <View key={e.key} accessible accessibilityLabel={`${e.title}, ${clock(e.at)}`} style={{ flexDirection: 'row', gap: 14, paddingVertical: 9 }}>
                        <View style={{ width: 34, alignItems: 'center' }}>
                          {i < d.list.length - 1 ? <View style={{ position: 'absolute', top: 34, bottom: -18, width: 1, backgroundColor: t.c.cardLine }} /> : null}
                          <PeachTile glyph={e.look.glyph} size={30} radius={9} mark={15} tone={e.look.tone} color={e.look.color} />
                        </View>
                        <Txt size={13} weight={600} style={{ flex: 1, paddingTop: 6 }}>{e.title}</Txt>
                        <Txt size={12} weight={500} color="textSecondary" tabular style={{ paddingTop: 7 }}>{clock(e.at)}</Txt>
                      </View>
                    ))}
                  </View>
                ))}
                <View style={{ height: 14 }} />
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </View>
      {account.sheets}
    </Screen>
  );
}
