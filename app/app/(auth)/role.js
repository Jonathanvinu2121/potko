import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Redirect, useIsFocused, useRouter } from 'expo-router';
import { useTheme } from '../../src/theme';
import { useAuth } from '../../src/store/auth';
import { ROLES, ROLE_LABEL, roleInfo, homeFor } from '../../src/lib/roles';
import { staffId } from '../../src/lib/format';
import { useServer } from '../../src/lib/server';
import { api } from '../../src/lib/api';
import { toast } from '../../src/store/toast';
import { ServerLine } from '../../src/components/ServerSheet';
import { Screen } from '../../src/components/Screen';
import { GuestHeader } from '../../src/components/AppHeader';
import { H, Small, Title, Txt } from '../../src/components/Txt';
import { Icon } from '../../src/components/Icon';
import { Group } from '../../src/components/Card';
import { ListRow } from '../../src/components/Rows';
import { Button } from '../../src/components/Button';
import { RoleArt } from '../../src/components/OrderArt';
import { Avatar } from '../../src/components/Picture';

// S1 Role select: tap one of four cards, then Continue.
// One line on each card. A cashier has no card of their own: they work in the manager's workspace.
const CARD_HINT = { admin: 'Owner, full access', manager: 'Managers and cashiers', chef: 'Kitchen screens', waiter: 'Orders and tables' };

export default function RoleSelect() {
  const t = useTheme();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const [selected, setSelected] = useState(null);
  const server = useServer((s) => s.url);
  const focused = useIsFocused();
  const [dev, setDev] = useState(null); // developer mode: the people who can be signed in as with one tap
  const [devBusy, setDevBusy] = useState(null);

  // Developer mode exists only on a test server on the developer's own computer; everywhere else
  // the server answers "off" and nothing extra is shown.
  useEffect(() => {
    let current = true;
    setDev(null);
    api('/auth/dev', { timeout: 6000 })
      .then((r) => current && setDev(r.enabled ? r.users : null))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [server]);

  // A server with no restaurant yet (just handed over) opens the first-run set-up instead.
  useEffect(() => {
    let current = true;
    api('/auth/setup', { timeout: 75000 })
      .then((r) => current && r.needed && router.replace('/setup'))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [server, router]);

  const devSignIn = async (person) => {
    setDevBusy(person.id);
    try {
      await useAuth.getState().devLogin(person.id);
      toast(`Signed in as ${person.name}`);
      router.replace(homeFor(person.role));
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error' });
    } finally {
      setDevBusy(null);
    }
  };

  // Someone already signed in who lands here (the back button, an old link) goes to their home.
  if (user && focused) return <Redirect href={homeFor(user.role)} />;

  return (
    <Screen
      narrow
      header={<GuestHeader title="Welcome to POTKO" subtitle="Select how you’ll use the restaurant workspace today." trail={[{ label: 'Welcome', icon: 'home' }]} />}
      footer={
        <View style={{ gap: 8 }}>
          <Button
            title={selected ? `Continue as ${roleInfo(selected).label}` : 'Continue'}
            disabled={!selected}
            onPress={() => router.push({ pathname: '/login', params: { role: selected } })}
          />
          <Small center>You can switch roles after signing out</Small>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 4 }} accessibilityRole="radiogroup">
        {ROLES.map((role) => {
          const active = role.key === selected;
          return (
            <Pressable
              key={role.key}
              onPress={() => setSelected(role.key)}
              accessibilityRole="radio"
              accessibilityLabel={`${role.label}. ${CARD_HINT[role.key]}`}
              accessibilityState={{ checked: active }}
              aria-checked={active}
              style={({ pressed }) => [
                {
                  flexBasis: '45%',
                  flexGrow: 1,
                  minHeight: 160,
                  justifyContent: 'space-between',
                  gap: 14,
                  paddingTop: 16,
                  paddingHorizontal: 16,
                  paddingBottom: 14,
                  borderRadius: t.radius.hero,
                  backgroundColor: pressed ? t.c.fill : t.c.card,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
                t.lift ?? t.outline,
                // the ring takes the place of the hairline and a little padding, so nothing moves
                active ? { borderWidth: 2.5, borderColor: t.c.ink, paddingTop: 14.5, paddingHorizontal: 14.5, paddingBottom: 12.5 } : null,
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <RoleArt role={role.key} />
                {active ? (
                  <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.ink }}>
                    <Icon name="check-bold" size={16} color="onInk" />
                  </View>
                ) : null}
              </View>
              <View>
                <Title>{role.label}</Title>
                <Small>{CARD_HINT[role.key]}</Small>
              </View>
            </Pressable>
          );
        })}
      </View>

      {dev ? (
        <View style={{ marginTop: 20, gap: 12, padding: 16, borderRadius: t.radius.card, backgroundColor: t.c.warningTint, ...t.outline }}>
          <View>
            <H color="warning">Developer mode</H>
            <Txt size={13} weight={500} color="warning">
              Tap a person to sign in without a password. Only on this test server.
            </Txt>
          </View>
          <Group inset={70}>
            {dev.map((person) => (
              <ListRow
                key={person.id}
                left={<Avatar name={person.name} role={person.role} size={40} />}
                title={person.name}
                sub={`${ROLE_LABEL[person.role]} · ${staffId(person.login_id)}`}
                right={devBusy === person.id ? <ActivityIndicator size="small" color={t.c.textSecondary} /> : null}
                chevron={devBusy !== person.id}
                disabled={!!devBusy}
                label={`Sign in as ${person.name}, ${ROLE_LABEL[person.role]}`}
                onPress={() => devSignIn(person)}
                style={{ paddingVertical: 8, minHeight: 60 }}
              />
            ))}
          </Group>
        </View>
      ) : null}

      <ServerLine style={{ marginTop: 14 }} />
    </Screen>
  );
}
