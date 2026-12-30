import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { ago, dayTime } from '../../../../src/lib/format';
import { SettingsScreen } from '../../../../src/components/SettingsScreen';
import { useDesk } from '../../../../src/lib/desk';
import { H, Small } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { ListRow } from '../../../../src/components/Rows';
import { Section } from '../../../../src/components/Bits';
import { Button } from '../../../../src/components/Button';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { ListState } from '../../../../src/components/Feedback';
import { IconTile } from '../../../../src/components/Picture';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// Settings > Account & Security: my password, the devices I am signed in on, and leaving all of
// them at once. Admins also reach the full audit log from here.
export default function AccountSecurity() {
  const router = useRouter();
  const desk = useDesk();
  const canAudit = useCan('audit.view') && !desk; // on a desktop the log is in the list of settings
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'all' | a session
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api('/me/sessions')
        .then((data) => { setSessions(data.sessions); setError(null); })
        .catch((err) => setError(err.message)),
    []
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const open = (sessions ?? []).filter((s) => !s.ended_at);
  const others = open.filter((s) => !s.current);

  const act = async () => {
    setBusy(true);
    try {
      if (confirm === 'all') {
        // Every device, this one included: the server ends them all, then this screen signs out.
        await api('/me/logout-all', { method: 'POST', body: {} });
        setConfirm(null);
        await useAuth.getState().logout({ tellServer: false });
        toast('Signed out of every device', { icon: 'logout' });
        return;
      }
      await api(`/me/sessions/${confirm.id}/logout`, { method: 'POST' });
      toast('That device is signed out', { tone: 'success' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <SettingsScreen title="Account & Security" subtitle={desk ? 'Your password and the devices you are signed in on' : undefined} crumb="Security">
      <View style={{ gap: 12 }}>
        <Group inset={78}>
          <ListRow left={<IconTile icon="key-outline" tone="primary" />} title="Change Password" sub="Update your account password" chevron onPress={() => router.push('/more/settings/password')} />
          {canAudit ? <ListRow left={<IconTile icon="clipboard-text-clock-outline" tone="primary" />} title="Audit Log" sub="Everything that was changed, by whom and when" chevron onPress={() => router.push('/more/settings/audit')} /> : null}
        </Group>

        <Section title="Active Sessions" icon="cellphone-link" text="The devices you are signed in on." style={{ paddingTop: 8 }}>
          {!sessions ? (
            <ListState loading={!error} error={error} onRetry={load} rows={2} rowHeight={72} />
          ) : (
            <Group inset={78}>
              {open.map((session) => (
                <ListRow
                  key={session.id}
                  left={<IconTile icon={/android|iphone|ipad|ios/i.test(session.device || '') ? 'cellphone' : 'monitor'} tone={session.current ? 'primary' : 'neutral'} />}
                  title={
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
                      <H style={{ flexShrink: 1 }}>{session.device || 'Unknown device'}</H>
                      {session.current ? <Chip label="This device" tone="primary" /> : null}
                    </View>
                  }
                  sub={`Signed in ${dayTime(session.created_at)}${session.ip ? ` · ${session.ip}` : ''}`}
                  sub2={session.online ? 'Open now' : `Last used ${ago(session.last_seen_at).toLowerCase()}`}
                  right={session.current ? null : <Button title="Log Out" variant="link" onPress={() => setConfirm(session)} />}
                />
              ))}
            </Group>
          )}
          {sessions && others.length === 0 ? <Small style={{ paddingHorizontal: 8 }}>You are not signed in anywhere else.</Small> : null}
        </Section>

        <Group style={{ marginTop: 4 }}>
          <ListRow low left={<Icon name="logout" />} title="Log Out from All Devices" onPress={() => setConfirm('all')} style={{ minHeight: 60 }} />
        </Group>
        <Small style={{ paddingHorizontal: 8 }}>Log Out from All Devices ends every session, this one included. Sign Out in Settings leaves only this device.</Small>
      </View>

      <ConfirmSheet
        visible={!!confirm}
        title={confirm === 'all' ? 'Log out of every device?' : `Log out ${confirm?.device || 'that device'}?`}
        text={confirm === 'all' ? 'Every phone, tablet and browser you are signed in on goes back to the sign-in screen, this one too.' : 'It goes back to the sign-in screen now.'}
        confirmLabel={confirm === 'all' ? 'Log Out Everywhere' : 'Log Out'}
        destructive
        busy={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
    </SettingsScreen>
  );
}
