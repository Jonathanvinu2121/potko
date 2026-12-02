import { useCallback, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { useStaff, mayChange } from '../../../../src/store/staff';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { ago, staffId } from '../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { useNow } from '../../../../src/lib/useNow';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { H, Small } from '../../../../src/components/Txt';
import { Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { Button } from '../../../../src/components/Button';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { SearchField, WordTabs } from '../../../../src/components/Lists';
import { ListState } from '../../../../src/components/Feedback';
import { Person } from '../../../../src/components/Picture';
import { ActionSheet, MoreButton } from '../../../../src/components/Forms';
import { ResetPasswordSheet } from '../../../../src/components/StaffSheets';

const FILTERS = [
  { key: 'all', label: 'All', roles: null },
  { key: 'manager', label: 'Managers', roles: ['admin', 'manager'] },
  { key: 'waiter', label: 'Waiters', roles: ['waiter'] },
  { key: 'chef', label: 'Chefs', roles: ['chef'] },
  { key: 'cashier', label: 'Cashiers', roles: ['cashier'] },
];

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// "2 hours ago" reads as part of the sentence; a date such as "Oct 11" keeps its capital.
const seen = (text) => (/^[A-Z][a-z]{2} \d/.test(text) ? text : text.toLowerCase());

// More > Staff: everyone who works here, who is signed in right now, and what each is assigned to.
export default function StaffList() {
  const router = useRouter();
  const now = useNow();
  const narrow = useWindowDimensions().width < 360;
  const me = useAuth((s) => s.user);
  const canManage = useCan('staff.manage');
  const { users, status, error, load } = useStaff();
  const live = useLive((s) => s.online);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [menu, setMenu] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind: 'logout' | 'delete', person }
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const isOnline = (person) => live[person.id] ?? person.online;
  const roles = FILTERS.find((f) => f.key === filter).roles;
  const text = query.trim().toLowerCase();
  const shown = users.filter((u) => (!roles || roles.includes(u.role)) && `${u.name} ${u.login_id} ${u.phone ?? ''}`.toLowerCase().includes(text));
  const countOf = (f) => (f.roles ? users.filter((u) => f.roles.includes(u.role)).length : users.length);

  const act = async () => {
    const { kind, person } = confirm;
    setBusy(true);
    try {
      if (kind === 'logout') {
        const { ended } = await api(`/users/${person.id}/logout`, { method: 'POST', body: {} });
        toast(ended ? `${person.name} is signed out everywhere` : `${person.name} was not signed in anywhere`, { tone: 'success' });
      } else {
        await api(`/users/${person.id}`, { method: 'DELETE' });
        toast(`${person.name} deleted`, { tone: 'success' });
      }
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const row = (person) => {
    const online = isOnline(person);
    const last = person.last_seen_at ?? person.last_login_at;
    const when = online ? 'Active now' : last ? `Seen ${seen(ago(last, now))}` : 'Never signed in';
    return (
      <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 84, paddingLeft: 16, paddingRight: 4 }}>
        <Pressable
          onPress={() => router.push(`/more/staff/${person.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${person.name}, ${ROLE_LABEL[person.role]}, ${online ? 'online' : 'offline'}${person.active ? '' : ', inactive'}. Open profile.`}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
        >
          <Person name={person.name} imageId={person.image_id} role={person.active ? person.role : null} online={person.active && online} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
              <H style={{ flexShrink: 1 }}>{person.name}</H>
              {person.id === me?.id ? <Small>(you)</Small> : null}
              {person.active ? null : <Chip label="Inactive" tone="error" />}
            </View>
            <Small>
              {ROLE_LABEL[person.role]} · {staffId(person.login_id)}
            </Small>
            {person.assignment ? <Small>{person.assignment}</Small> : null}
            {narrow ? <Small>{when}</Small> : null}
          </View>
          {narrow ? null : <Small style={{ width: 76, textAlign: 'right' }}>{when}</Small>}
        </Pressable>
        <MoreButton label={`Actions for ${person.name}`} onPress={() => setMenu(person)} />
      </View>
    );
  };

  return (
    <Screen narrow header={<AppHeader title="Staff Management" subtitle="Manage your team members" back />} footer={canManage ? <Button title="Add Staff" icon="plus" onPress={() => router.push('/more/staff/edit')} /> : null}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search" />
      <WordTabs options={FILTERS.map((f) => ({ value: f.key, label: `${f.label} ${countOf(f)}` }))} value={filter} onChange={setFilter} style={{ marginTop: 6 }} />

      <View style={{ paddingTop: 10 }}>
        {status === 'error' ? (
          <ListState error={error} onRetry={load} />
        ) : status !== 'ready' ? (
          <ListState loading rowHeight={76} rows={5} />
        ) : shown.length === 0 ? (
          <ListState empty art={users.length ? 'find' : 'people'} title={users.length ? 'Nobody matches' : 'No staff yet'} text={users.length ? 'Try another name or role.' : 'Add the first team member.'} />
        ) : (
          <Group inset={78}>{shown.map(row)}</Group>
        )}
      </View>

      <ActionSheet
        visible={!!menu}
        title={menu?.name}
        onClose={() => setMenu(null)}
        actions={menu ? [
          { icon: 'account-outline', title: 'View Details', onPress: () => router.push(`/more/staff/${menu.id}`) },
          mayChange(menu) ? { icon: 'pencil-outline', title: 'Edit Staff', onPress: () => router.push(`/more/staff/edit?id=${menu.id}`) } : null,
          mayChange(menu) ? { icon: 'lock-reset', title: 'Reset Password', onPress: () => setResetting(menu) } : null,
          mayChange(menu) ? { icon: 'logout', title: 'Log Out from All Devices', destructive: true, onPress: () => setConfirm({ kind: 'logout', person: menu }) } : null,
          mayChange(menu) && menu.id !== me?.id ? { icon: 'trash-can-outline', title: 'Delete Staff', destructive: true, onPress: () => setConfirm({ kind: 'delete', person: menu }) } : null,
        ] : []}
      />
      <ResetPasswordSheet person={resetting} onClose={() => setResetting(null)} onDone={load} />
      <ConfirmSheet
        visible={!!confirm}
        title={confirm?.kind === 'delete' ? `Delete ${confirm.person.name}?` : `Log ${confirm?.person.name ?? ''} out of every device?`}
        text={
          confirm?.kind === 'delete'
            ? 'They can no longer sign in and leave the staff list. Their name stays on the orders, payments and reports they were part of.'
            : 'Every phone and tablet they are signed in on goes back to the sign-in screen now. They can sign in again with their password.'
        }
        confirmLabel={confirm?.kind === 'delete' ? 'Delete Staff' : 'Log Out Everywhere'}
        destructive
        busy={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
    </Screen>
  );
}
