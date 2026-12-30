import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { useStaff } from '../../../../src/store/staff';
import { ago, clock, plural } from '../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { useDesk } from '../../../../src/lib/desk';
import { DeskStaff } from '../../../../src/screens/desk/Staff';
import { useNow } from '../../../../src/lib/useNow';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, Title } from '../../../../src/components/Txt';
import { Glyph } from '../../../../src/components/Glyph';
import { Button } from '../../../../src/components/Button';
import { BottomSheet } from '../../../../src/components/BottomSheet';
import { Box, SearchField } from '../../../../src/components/Lists';
import { ArrowDot, IconTile, Segments } from '../../../../src/components/Kit';
import { ListState } from '../../../../src/components/Feedback';
import { Avatar } from '../../../../src/components/Picture';

// The staff, a role at a time (board M11), with the drawing of each role's heading.
const GROUPS = [
  { key: 'manager', roles: ['admin', 'manager'], one: 'Manager', many: 'Managers', glyph: 'shield' },
  { key: 'waiter', roles: ['waiter'], one: 'Waiter', many: 'Waiters', glyph: 'cloche-base' },
  { key: 'chef', roles: ['chef'], one: 'Chef', many: 'Chefs', glyph: 'chef-hat' },
  { key: 'cashier', roles: ['cashier'], one: 'Cashier', many: 'Cashiers', glyph: 'payments' },
];
const groupOf = (person) => GROUPS.find((g) => g.roles.includes(person.role)) ?? GROUPS[0];

// "2 hours ago" reads as part of the sentence; a date such as "Oct 11" keeps its capital.
const seen = (text) => (/^[A-Z][a-z]{2} \d/.test(text) ? text : text.toLowerCase());
// 11 AM, 11:30 AM
const shortClock = (iso) => clock(iso).replace(':00 ', ' ');
const today = (iso) => new Date(iso).toDateString() === new Date().toDateString();

// Which roles are shown (the filter button). What is applied is the roles picked, none meaning
// every role; the sheet ticks every role shown and works on a copy, so closing it changes nothing.
function RoleSheet({ visible, onClose, value, onApply, counts }) {
  const t = useTheme();
  const here = GROUPS.filter((g) => counts[g.key]);
  const every = here.map((g) => g.key);
  const [picked, setPicked] = useState(value.length ? value : every);
  useEffect(() => {
    if (visible) setPicked(value.length ? value : here.map((g) => g.key));
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = here.filter((g) => picked.includes(g.key)).reduce((n, g) => n + counts[g.key], 0);
  const toggle = (key) => setPicked((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  const apply = () => {
    onApply(every.every((k) => picked.includes(k)) ? [] : picked);
    onClose();
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      divided
      title={
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Title accessibilityRole="header">Filters</Title>
            <Txt size={13} weight={500} color="textSecondary">
              Pick who you want to see
            </Txt>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={4}
            style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill2 : t.c.fill })}
          >
            <Glyph name="close" size={18} color="text" />
          </Pressable>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Reset" variant="secondary" onPress={() => setPicked(every)} style={{ paddingHorizontal: 24 }} />
          <View style={{ flex: 1 }}>
            <Button title={picked.length ? `Show ${plural(shown, 'person', 'people')}` : 'Tick a role'} disabled={!picked.length} onPress={apply} />
          </View>
        </View>
      }
    >
      <View style={{ gap: 12 }}>
        <Txt size={16} weight={600} accessibilityRole="header">
          Roles
        </Txt>
        <View style={[{ borderRadius: t.radius.list, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          {here.map((g, i) => {
            const on = picked.includes(g.key);
            return (
              <Pressable
                key={g.key}
                onPress={() => toggle(g.key)}
                accessibilityRole="checkbox"
                accessibilityLabel={`${g.many}, ${plural(counts[g.key], 'person', 'people')}`}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line, backgroundColor: pressed ? t.c.fill : 'transparent' })}
              >
                <IconTile glyph={g.glyph} glyphSize={18} stroke={2.2} size={36} radius={10} tone={on ? 'primaryTint' : 'fill'} color={on ? 'primary' : 'textSecondary'} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt size={15} weight={600}>
                    {g.many}
                  </Txt>
                  <Txt size={12} weight={500} color="textSecondary" tabular>
                    {plural(counts[g.key], 'person', 'people')}
                  </Txt>
                </View>
                <Box checked={on} big />
              </Pressable>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

// More > Staff (board M11): everyone who works here, a role at a time: who is on shift (signed in
// now) and since when, who is off and when they were last seen, and what each is assigned to.
// A person opens their profile, where everything about the account is done.
export default function StaffListPage() {
  return useDesk() ? <DeskStaff /> : <StaffList />;
}

function StaffList() {
  const t = useTheme();
  const router = useRouter();
  const now = useNow();
  const me = useAuth((s) => s.user);
  const canManage = useCan('staff.manage');
  const { users, status, error, load } = useStaff();
  const live = useLive((s) => s.online);
  const [query, setQuery] = useState('');
  const [shift, setShift] = useState('all');
  const [roles, setRoles] = useState([]); // group keys; empty = every role
  const [filtering, setFiltering] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onShift = (person) => person.active && (live[person.id] ?? person.online);
  const text = query.trim().toLowerCase();
  const found = users.filter((u) => `${u.name} ${u.login_id} ${u.phone ?? ''}`.toLowerCase().includes(text) && (roles.length === 0 || roles.includes(groupOf(u).key)));
  const onCount = found.filter(onShift).length;
  const shown = found.filter((u) => shift === 'all' || (shift === 'on') === onShift(u));
  const counts = Object.fromEntries(GROUPS.map((g) => [g.key, users.filter((u) => g.roles.includes(u.role)).length]));
  // On shift first, then off, then those whose access is off; by name within each.
  const rank = (u) => (!u.active ? 2 : onShift(u) ? 0 : 1);
  const sorted = [...shown].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  // Since 11 AM · Main Hall; Seen 2 hours ago; a chef: their kitchens.
  const lineOf = (person) => {
    if (!person.active) return 'Access switched off';
    if (person.role === 'chef') return person.assignment;
    const last = person.last_seen_at ?? person.last_login_at;
    if (!onShift(person)) return last ? `Seen ${seen(ago(last, now))}` : 'Never signed in';
    const since = person.last_login_at && today(person.last_login_at) ? `Since ${shortClock(person.last_login_at)}` : 'Signed in';
    return person.assignment ? `${since} · ${person.assignment}` : since;
  };
  const pill = (person) => {
    const look = !person.active ? ['errorTint', 'errorText', 'Access off'] : onShift(person) ? ['successTint', 'successText', 'On shift'] : ['track', 'textSecondary', 'Off'];
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 24, paddingHorizontal: 9, borderRadius: t.radius.pill, backgroundColor: t.c[look[0]] }}>
        {person.active && onShift(person) ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c.online }} /> : null}
        <Txt size={11} weight={600} color={look[1]} numberOfLines={1}>
          {look[2]}
        </Txt>
      </View>
    );
  };
  const row = (person, i) => (
    <Pressable
      key={person.id}
      onPress={() => router.push(`/more/staff/${person.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${person.name}${person.id === me?.id ? ' (you)' : ''}, ${ROLE_LABEL[person.role]}, ${!person.active ? 'access off' : onShift(person) ? 'on shift' : 'off'}. ${lineOf(person)}. Open profile.`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line, backgroundColor: pressed ? t.c.pressed : 'transparent' })}
    >
      <Avatar name={person.name} imageId={person.image_id} role={person.active ? person.role : null} size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
          <Txt size={15} weight={600} numberOfLines={2} color={person.active ? 'text' : 'textSecondary'} style={{ flexShrink: 1, minWidth: 0 }}>
            {person.name}
          </Txt>
          {person.id === me?.id ? (
            <Txt size={12} weight={500} color="textSecondary">
              (you)
            </Txt>
          ) : null}
        </View>
        <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>
          {lineOf(person)}
        </Txt>
      </View>
      {pill(person)}
      <ArrowDot size={32} />
    </Pressable>
  );

  return (
    <Screen narrow header={<AppHeader title="Staff" back />} footer={canManage ? <Button title="Add staff" icon="plus" onPress={() => router.push('/more/staff/edit')} /> : null}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search staff" filter={{ on: roles.length, onPress: () => setFiltering(true) }} />
      <View style={{ paddingTop: 14 }}>
        <Segments
          options={[
            { value: 'all', label: `All ${found.length}`, line: 'textSecondary' },
            { value: 'on', label: `On shift ${onCount}`, line: 'online', said: `On shift, ${onCount}` },
            { value: 'off', label: `Off ${found.length - onCount}`, line: 'switchOff', said: `Off, ${found.length - onCount}` },
          ]}
          value={shift}
          onChange={setShift}
        />
      </View>

      <View style={{ gap: 14, paddingTop: 14 }}>
        {status === 'error' ? (
          <ListState error={error} onRetry={load} />
        ) : status !== 'ready' ? (
          <ListState loading rowHeight={66} rows={5} />
        ) : sorted.length === 0 ? (
          <ListState
            empty
            art={users.length ? 'find' : 'people'}
            title={!users.length ? 'No staff yet' : text || roles.length ? 'Nobody matches' : shift === 'on' ? 'Nobody is on shift' : 'Everyone is on shift'}
            text={!users.length ? 'Add the first team member.' : text || roles.length ? 'Try another name or role.' : shift === 'on' ? 'People show here while they are signed in.' : undefined}
          />
        ) : (
          GROUPS.map((g) => {
            const people = sorted.filter((u) => g.roles.includes(u.role));
            if (!people.length) return null;
            return (
              <View key={g.key} style={{ gap: 10 }}>
                <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, minHeight: 30 }}>
                  <IconTile glyph={g.glyph} glyphSize={17} stroke={2.2} size={30} radius={9} />
                  <Txt size={15} weight={600} style={{ flex: 1 }}>
                    {people.length === 1 ? g.one : g.many}
                  </Txt>
                  <Txt size={12} weight={500} color="textSecondary" tabular>
                    {plural(people.length, 'person', 'people')}
                  </Txt>
                </View>
                <View style={[{ borderRadius: t.radius.list, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>{people.map(row)}</View>
              </View>
            );
          })
        )}
      </View>

      <RoleSheet visible={filtering} onClose={() => setFiltering(false)} value={roles} onApply={setRoles} counts={counts} />
    </Screen>
  );
}
