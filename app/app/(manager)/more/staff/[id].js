import { useCallback, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useAuth } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { mayChange } from '../../../../src/store/staff';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { dayTime, plural, staffId } from '../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { accountEvent } from '../../../../src/lib/audit';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, Small, Title } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Chip } from '../../../../src/components/Chip';
import { Button } from '../../../../src/components/Button';
import { Card, Group } from '../../../../src/components/Card';
import { ListRow } from '../../../../src/components/Rows';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { Timeline } from '../../../../src/components/Bits';
import { Tabs } from '../../../../src/components/Lists';
import { ListState } from '../../../../src/components/Feedback';
import { IconTile, Person } from '../../../../src/components/Picture';
import { ResetPasswordSheet, LoginCodeSheet } from '../../../../src/components/StaffSheets';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// The last 30 days, in the phone's own time.
function lastMonth() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 29);
  return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(new Date().toISOString())}`;
}

// One fact about the person: an icon, what it is, and its value (a long one stands under it).
function Fact({ icon, label, value }) {
  const t = useTheme();
  const tight = useWindowDimensions().width < 380 || t.text(15).fontSize > 15;
  const under = String(value).length > (tight ? 18 : 30);
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, minHeight: 54, paddingVertical: 15, paddingHorizontal: 16 }}>
      <View style={{ height: 22, justifyContent: 'center' }}>
        <Icon name={icon} size={20} color="textSecondary" />
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: under ? 'column' : 'row', gap: under ? 2 : 14 }}>
        <Txt color="textSecondary" style={{ flexShrink: 1 }}>
          {label}
        </Txt>
        <Txt weight={600} style={under ? null : { flex: 1, textAlign: 'right' }}>
          {value}
        </Txt>
      </View>
    </View>
  );
}

// One thing that can be done with the account.
function Act({ icon, title, color = 'text', tone, disabled, onPress }) {
  return <ListRow low left={<Icon name={icon} color={disabled ? 'textSecondary' : color} />} title={title} tone={tone} disabled={disabled} chevron={!disabled} onPress={onPress} style={{ minHeight: 60 }} />;
}

const TONE = { success: 'success', error: 'error', warning: 'warning', primary: 'primary' };
const PAYMENT = { take: 'Can take payment', close: 'Close table only', none: 'No access' };

// More > Staff > one person: who they are, what they may use, and what has happened to the account.
export default function StaffProfile() {
  const router = useRouter();
  const narrow = useWindowDimensions().width < 360;
  const id = Number(useLocalSearchParams().id);
  const me = useAuth((s) => s.user);
  const seesReports = !!me?.permissions?.['reports.view'];
  const otpRoles = useAuth((s) => s.restaurant?.settings?.otp_roles);
  const liveOnline = useLive((s) => s.online[id]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const [resetting, setResetting] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'logout' | 'revoke' | 'delete'
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(null);

  // Reads again whenever the screen comes back into view.
  const load = useCallback(
    () =>
      api(`/users/${id}?${lastMonth()}`)
        .then((result) => { setData(result); setError(null); })
        .catch((err) => setError(err.message)),
    [id]
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!data) {
    return (
      <Screen narrow header={<AppHeader title="Staff Profile" back />}>
        <ListState loading={!error} error={error} onRetry={() => load()} rows={4} rowHeight={84} />
      </Screen>
    );
  }

  const person = data.user;
  const online = liveOnline ?? person.online;
  const editable = mayChange(person);
  const openSessions = data.sessions.filter((s) => !s.ended_at);
  const access = data.assigned;
  const payment = PAYMENT[person.payment_access ?? (person.can_collect_payment ? 'take' : 'close')];
  const edit = (step) => () => router.push(`/more/staff/edit?id=${id}${step ? `&step=${step}` : ''}`);

  const act = async () => {
    setBusy(true);
    try {
      if (confirm === 'delete') {
        await api(`/users/${id}`, { method: 'DELETE' });
        toast(`${person.name} deleted`, { tone: 'success' });
        setConfirm(null);
        router.back();
        return;
      }
      if (confirm === 'revoke') {
        await api(`/users/${id}`, { method: 'PATCH', body: { active: false } });
        toast(`${person.name} can no longer sign in`, { tone: 'success' });
        await load();
        return;
      }
      const { ended } = await api(`/users/${id}/logout`, { method: 'POST', body: {} });
      toast(ended ? `${person.name} is signed out everywhere` : 'Nothing was signed in', { tone: 'success' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const makeCode = () => api(`/users/${id}/otp`, { method: 'POST' }).then(setCode).catch(fail);
  const restore = () =>
    api(`/users/${id}`, { method: 'PATCH', body: { active: true } })
      .then(() => {
        toast(`${person.name} can sign in again`, { tone: 'success' });
        return load();
      })
      .catch(fail);

  const editButton = editable ? <Button title="Edit" icon="pencil-outline" variant="secondary" small onPress={edit()} style={narrow ? { alignSelf: 'flex-start' } : null} /> : null;
  const accessRow = (icon, title, sub, step) => <ListRow key={title} left={<IconTile icon={icon} />} title={title} sub={sub} chevron={editable} onPress={editable ? edit(step) : undefined} />;

  return (
    <Screen narrow header={<AppHeader title="Staff Profile" crumb={person.name} back />}>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', paddingHorizontal: 4, paddingBottom: 16 }}>
        <Person name={person.name} imageId={person.image_id} role={person.active ? person.role : null} size={76} online={person.active && online} on="background" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8, flexWrap: 'wrap' }}>
            <Title accessibilityLabel={`${person.name}, ${person.active ? (online ? 'online' : 'offline') : 'access off'}`}>{person.name}</Title>
            {person.active ? null : <Chip label="Access off" tone="error" />}
          </View>
          <Small>
            {ROLE_LABEL[person.role]} · {staffId(person.login_id)}
          </Small>
          {person.phone ? <Small tabular>{person.phone}</Small> : null}
          {person.email ? <Small>{person.email}</Small> : null}
          <Small>Joined {new Date(person.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</Small>
          {narrow && editButton ? <View style={{ paddingTop: 10 }}>{editButton}</View> : null}
        </View>
        {narrow ? null : editButton}
      </View>

      <Tabs options={[{ value: 'overview', label: 'Overview' }, { value: 'access', label: 'Role & Access' }, { value: 'activity', label: 'Activity' }]} value={tab} onChange={setTab} />

      <View style={{ gap: 12, paddingTop: 14 }}>
        {/* Role & Access: what this person may reach, one row per step of Edit. The role itself is
            set once; changing it is a small option at the end, not the first thing offered. */}
        {tab === 'access' ? (
          <>
            <Group inset={78}>
              {person.role === 'waiter' ? accessRow('layers-outline', 'Dining Area Access', access.everywhere ? 'All dining areas' : access.areas.map((a) => a.name).join(', '), 'areas') : null}
              {person.role === 'waiter' ? accessRow('table-furniture', 'Table Access', access.areas.some((a) => a.mode === 'tables') ? 'Chosen tables' : 'All tables', 'tables') : null}
              {person.role === 'waiter' ? accessRow('cash-multiple', 'Payment Permission', payment, 'payment') : null}
              {person.role === 'waiter' || person.role === 'cashier'
                ? accessRow('tag-outline', 'Price Visibility', person.role === 'waiter' && person.permissions['bills.view'] === false ? 'Never sees prices or bills' : person.permissions['prices.view'] === false ? 'Cannot see prices' : 'Can see prices', 'prices')
                : null}
              {person.role === 'chef' ? accessRow('pot-steam-outline', 'Kitchen Access', access.terminals.map((k) => k.name).join(', ') || 'None yet', 'terminals') : null}
              {person.role === 'manager'
                ? accessRow('chart-bar', 'Business Numbers & Approvals', [person.permissions['reports.view'] === false ? 'No business numbers' : 'Sees business numbers', person.permissions['approvals.decide'] === false ? 'cannot approve' : 'approves with PIN'].join(' · '), 'business')
                : null}
              {person.role === 'admin' ? <ListRow left={<IconTile icon="shield-crown-outline" tone="primary" />} title="Full access" sub="An admin can do everything" /> : null}
            </Group>
            {editable && person.id !== me?.id ? <Button title="Change role" variant="link" quiet onPress={edit('role')} style={{ alignSelf: 'center' }} /> : null}
          </>
        ) : null}

        {tab === 'overview' ? (
          <>
            <Group inset={50}>
              <Fact icon="account-outline" label="Role" value={ROLE_LABEL[person.role]} />
              {person.role === 'waiter' ? <Fact icon="layers-outline" label="Access Floors" value={access.everywhere ? 'All floors' : access.areas.map((a) => a.name).join(', ')} /> : null}
              {person.role === 'waiter' ? <Fact icon="table-furniture" label="Table Access" value={access.areas.some((a) => a.mode === 'tables') ? access.areas.map((a) => (a.mode === 'tables' ? `${a.tables.join(', ')} (${a.name})` : `All of ${a.name}`)).join('; ') : 'All tables'} /> : null}
              {person.role === 'waiter' ? <Fact icon="cash-multiple" label="Payment" value={payment} /> : null}
              {person.role === 'chef' ? <Fact icon="pot-steam-outline" label="Assigned Kitchens" value={access.terminals.map((k) => k.name).join(', ') || 'None yet'} /> : null}
              {person.role === 'waiter' || person.role === 'cashier' ? <Fact icon="percent-outline" label="Discount Limit" value={`Up to ${person.discount_limit}% without approval`} /> : null}
              {person.permissions['approvals.decide'] ? <Fact icon="shield-key-outline" label="Approval PIN" value={person.has_pin ? 'Set' : 'Not set yet'} /> : null}
              <Fact icon="login" label="Last Login" value={person.last_login_at ? dayTime(person.last_login_at) : 'Never'} />
            </Group>

            {seesReports && ['waiter', 'chef', 'cashier'].includes(person.role) ? (
              <Group>
                <Act icon="chart-bar" title="See their numbers in Reports" onPress={() => router.push(`/more/reports/staff/${id}`)} />
              </Group>
            ) : null}

            {editable ? (
              <Group inset={54}>
                {person.id === me?.id ? null : person.active ? (
                  <Act icon="account-cancel-outline" title="Switch Off Access" onPress={() => setConfirm('revoke')} />
                ) : (
                  <Act icon="account-check-outline" color="success" title="Restore Access" onPress={restore} />
                )}
                <Act icon="logout" title="Log Out from All Devices" disabled={openSessions.length === 0} onPress={() => setConfirm('logout')} />
                <Act icon="lock-reset" title="Reset Password" onPress={() => setResetting(true)} />
                {otpRoles?.includes(person.role) ? <Act icon="numeric" title="One-time login code" onPress={makeCode} /> : null}
                {person.id !== me?.id ? <Act icon="trash-can-outline" color="error" tone="error" title="Delete Staff" onPress={() => setConfirm('delete')} /> : null}
              </Group>
            ) : null}
          </>
        ) : null}

        {tab === 'activity' ? (
          data.activity.length === 0 ? (
            <ListState empty art="slip" title="Nothing recorded yet" text="Sign-ins and changes to this account will appear here." />
          ) : (
            <>
              <Card style={{ paddingTop: 18, paddingBottom: 18 }}>
                <Timeline
                  entries={data.activity.map((entry) => {
                    const event = accountEvent(entry);
                    return {
                      key: entry.id,
                      title: event.title,
                      sub: `${dayTime(entry.at)}${entry.new?.device ? ` · ${entry.new.device}` : ''}`,
                      sub2: entry.user_id && entry.user_id !== person.id ? entry.by_name === ROLE_LABEL[entry.by_role] ? `By ${entry.by_name}` : `By ${ROLE_LABEL[entry.by_role] ?? 'staff'} (${entry.by_name})` : null,
                      tone: TONE[event.tone],
                    };
                  })}
                />
              </Card>
              <Small style={{ paddingHorizontal: 8 }}>The latest {plural(data.activity.length, 'entry', 'entries')}. The full record is in Settings, Audit log.</Small>
            </>
          )
        ) : null}
      </View>

      <ResetPasswordSheet person={resetting ? person : null} onClose={() => setResetting(false)} onDone={() => load()} />
      <LoginCodeSheet code={code} onClose={() => setCode(null)} />
      <ConfirmSheet
        visible={!!confirm}
        title={confirm === 'delete' ? `Delete ${person.name}?` : confirm === 'revoke' ? `Switch off ${person.name}’s access?` : `Log ${person.name} out of every device?`}
        text={
          confirm === 'delete'
            ? 'They can no longer sign in and leave the staff list. Their name stays on the orders, payments and reports they were part of.'
            : confirm === 'revoke'
              ? 'They are signed out now and cannot sign in until you restore their access. Nothing is deleted.'
              : 'The screen goes back to sign-in now. They can sign in again with their password.'
        }
        confirmLabel={confirm === 'delete' ? 'Delete Staff' : confirm === 'revoke' ? 'Switch Off Access' : 'Log Out'}
        destructive
        busy={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
    </Screen>
  );
}
