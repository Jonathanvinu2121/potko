// The staff on a desktop (board Staff): everyone in one table, a role at a time, with who is signed in
// now and a switch for their access.
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../theme';
import { useAuth, useCan } from '../../store/auth';
import { useLive } from '../../store/live';
import { mayChange, useStaff } from '../../store/staff';
import { ago, clock, plural, staffId } from '../../lib/format';
import { ROLE_LABEL } from '../../lib/roles';
import { useNow } from '../../lib/useNow';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Avatar } from '../../components/Picture';
import { SearchField } from '../../components/Lists';
import { Toggle } from '../../components/Bits';
import { ListState } from '../../components/Feedback';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Chips, Labelled } from '../../components/DeskForm';
import { DeskButton, DeskTable, DropMenu, Groove, Panel, Pill, TabText } from '../../components/Desk';
import { useAccount } from './account';

const ROLES = [['all', 'All'], ['manager', 'Managers'], ['waiter', 'Waiters'], ['chef', 'Chefs'], ['cashier', 'Cashiers']];
const NONE = { shift: null, area: null };

function Filter({ visible, onClose, value, onApply, areas, countOf }) {
  const [draft, setDraft] = useState(value);
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) setDraft(value);
  }
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filter staff" footer={
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Clear" variant="secondary" disabled={!draft.shift && !draft.area} onPress={() => setDraft(NONE)} style={{ paddingHorizontal: 24 }} />
        <Button title={`Show ${plural(countOf(draft), 'person', 'people')}`} onPress={() => { onApply(draft); onClose(); }} style={{ flex: 1 }} />
      </View>
    }>
      <Labelled label="Now"><Chips label="Now" value={draft.shift} onChange={(shift) => setDraft((d) => ({ ...d, shift }))} options={[{ value: null, label: 'Everyone' }, { value: 'on', label: 'On shift' }, { value: 'off', label: 'Off shift' }, { value: 'no', label: 'Access off' }]} /></Labelled>
      {areas.length ? <Labelled label="Works in" hint="Waiters by their dining areas, chefs by their kitchens."><Chips label="Works in" value={draft.area} onChange={(area) => setDraft((d) => ({ ...d, area }))} options={[{ value: null, label: 'Anywhere' }, ...areas]} /></Labelled> : null}
    </BottomSheet>
  );
}

export function DeskStaff() {
  const t = useTheme();
  const router = useRouter();
  const now = useNow();
  const me = useAuth((s) => s.user);
  const canManage = useCan('staff.manage');
  const { users, areas, terminals, status, error, load } = useStaff();
  const live = useLive((s) => s.online);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [filter, setFilter] = useState(NONE);
  const [filtering, setFiltering] = useState(false);
  const account = useAccount({ onChange: load });
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onShift = (u) => u.active && (live[u.id] ?? u.online);
  const inRole = (u, key) => key === 'all' || u.role === key || (key === 'manager' && u.role === 'admin');
  const worksIn = (u, key) => {
    const [kind, id] = [key[0], Number(key.slice(1))];
    if (kind === 'k') return (u.terminals ?? []).includes(id);
    const given = Object.keys(u.access?.areas ?? {});
    return u.role === 'waiter' && (!given.length || given.includes(String(id)));
  };
  const words = query.trim().toLowerCase();
  const fits = (u, f) => (!words || `${u.name} ${u.login_id} ${u.phone ?? ''} ${u.email ?? ''}`.toLowerCase().includes(words)) && (!f.shift || (f.shift === 'no' ? !u.active : u.active && (f.shift === 'on') === !!onShift(u))) && (!f.area || worksIn(u, f.area));
  const found = users.filter((u) => fits(u, filter));
  const rank = (u) => (!u.active ? 2 : onShift(u) ? 0 : 1);
  const rows = found.filter((u) => inRole(u, role)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const on = users.filter(onShift).length;
  const lastOf = (u) => {
    const at = u.last_seen_at ?? u.last_login_at;
    if (onShift(u)) return u.last_login_at && new Date(u.last_login_at).toDateString() === new Date().toDateString() ? `Since ${clock(u.last_login_at)}` : 'Now';
    return at ? ago(at, now) : 'Never';
  };
  const menuOf = (u) => [
    { label: 'View details', glyph: 'eye', onPress: () => router.push(`/more/staff/${u.id}`) },
    ...(canManage && mayChange(u)
      ? [
          { label: 'Edit staff', glyph: 'pencil', onPress: () => router.push(`/more/staff/edit?id=${u.id}`) },
          { label: 'Reset password', glyph: 'lock', onPress: () => account.reset(u) },
          { label: 'Log out everywhere', glyph: 'sign-out', disabled: !onShift(u), onPress: () => account.logout(u) },
          ...(u.id === me?.id ? [] : [
            { label: u.active ? 'Switch off access' : 'Restore access', glyph: u.active ? 'user-off' : 'user', onPress: () => account.toggle(u) },
            { label: 'Delete staff', glyph: 'trash', tone: 'danger', onPress: () => account.remove(u) },
          ]),
        ]
      : []),
  ];

  return (
    <Screen header={<AppHeader title="Staff" crumbs={[{ label: 'Staff' }]} />}>
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><SearchField value={query} onChangeText={setQuery} placeholder="Search staff by name or ID" filter={{ on: (filter.shift ? 1 : 0) + (filter.area ? 1 : 0), onPress: () => setFiltering(true) }} /></View>
          {canManage ? <DeskButton variant="primary" glyph="plus" title="Add staff" onPress={() => router.push('/more/staff/edit')} style={{ minHeight: 54 }} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Groove label="Which role" value={role} onChange={setRole} options={ROLES.map(([value, label]) => ({ value, label: `${label} ${found.filter((u) => inRole(u, value)).length}` }))} />
          <View accessible accessibilityLabel={`${on} on shift, ${users.length - on} off`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c.online }} />
            <Txt size={13} weight={600} tabular>{on} on shift <Txt size={13} weight={500} color="textSecondary">· {users.length - on} off</Txt></Txt>
          </View>
        </View>
        {status === 'error' ? (
          <ListState error={error} onRetry={load} />
        ) : status !== 'ready' ? (
          <ListState loading rowHeight={62} rows={7} />
        ) : (
          <Panel style={{ paddingVertical: 4, paddingHorizontal: 20 }}>
            <DeskTable
              label="Staff"
              rows={rows}
              empty={users.length ? 'Nobody matches. Try another name, role or filter.' : 'No staff yet. Add the first team member.'}
              onRow={(u) => router.push(`/more/staff/${u.id}`)}
              rowLabel={(u) => `Open ${u.name}, ${ROLE_LABEL[u.role]}, ${!u.active ? 'access off' : onShift(u) ? 'on shift' : 'off shift'}`}
              columns={[
                { key: 'name', title: 'Staff member', flex: 1.6, cell: (u) => (
                  <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: u.active ? 1 : 0.6 }}>
                    <Avatar name={u.name} imageId={u.image_id} role={u.active ? u.role : null} size={36} />
                    <Txt size={14} weight={600} numberOfLines={2} style={{ flexShrink: 1, minWidth: 0 }}>{u.name}</Txt>
                    {u.id === me?.id ? <Txt size={13} weight={500} color="textSecondary">You</Txt> : null}
                  </View>
                ) },
                { key: 'role', title: 'Role · ID', flex: 1, cell: (u) => <TabText color="textMid" numberOfLines={2}>{`${ROLE_LABEL[u.role]} · ${staffId(u.login_id)}`}</TabText> },
                { key: 'area', title: 'Works in', flex: 1.3, cell: (u) => <TabText color="textMid" numberOfLines={3}>{u.assignment || (['admin', 'manager'].includes(u.role) ? 'Whole restaurant' : u.role === 'cashier' ? 'Counter' : 'Nothing yet')}</TabText> },
                { key: 'status', title: 'Status', width: 104, cell: (u) => (u.active ? <Pill dot label={onShift(u) ? 'On shift' : 'Off shift'} tone={onShift(u) ? 'success' : 'neutral'} /> : <Pill label="Access off" tone="error" />) },
                { key: 'last', title: 'Last active', flex: 0.9, cell: (u) => <TabText size={13} color="textSecondary">{lastOf(u)}</TabText> },
                { key: 'access', title: 'Access', width: 64, cell: (u) => (canManage && mayChange(u) && u.id !== me?.id ? <Toggle quiet label={`Access for ${u.name}`} value={u.active} onChange={() => account.toggle(u)} /> : <TabText size={13} color="textSecondary">{u.active ? 'On' : 'Off'}</TabText>) },
                { key: 'more', title: '', width: 40, align: 'right', cell: (u) => <DropMenu boxed size={36} label={`Actions for ${u.name}`} options={menuOf(u)} /> },
              ]}
            />
          </Panel>
        )}
      </View>
      <Filter visible={filtering} onClose={() => setFiltering(false)} value={filter} onApply={setFilter} areas={[...areas.map((a) => ({ value: `a${a.id}`, label: a.name })), ...terminals.map((k) => ({ value: `k${k.id}`, label: k.name }))]} countOf={(f) => users.filter((u) => fits(u, f) && inRole(u, role)).length} />
      {account.sheets}
    </Screen>
  );
}
