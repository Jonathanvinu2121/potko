import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../../../src/store/auth';
import { useDesk } from '../../../../src/lib/desk';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { staffId } from '../../../../src/lib/format';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { settingsFor, useSignOut } from '../../../../src/components/SettingsScreen';
import { Small, Title } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { ListRow } from '../../../../src/components/Rows';
import { Avatar, IconTile } from '../../../../src/components/Picture';

// The list of settings. On a desktop it is beside every one of them, so there the first one opens.
export default function Settings() {
  return useDesk() ? <Redirect href="/more/settings/profile" /> : <SettingsList />;
}

function SettingsList() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const [leaving, signOut] = useSignOut();
  return (
    <Screen narrow header={<AppHeader title="Settings" back />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 4, paddingBottom: 16 }}>
        <Avatar name={user?.name} imageId={user?.image_id} role={user?.role} size={64} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Title>{user?.name}</Title>
          <Small>
            {ROLE_LABEL[user?.role]} · {staffId(user?.login_id)}
          </Small>
        </View>
      </View>

      <View style={{ gap: 12 }}>
        <Group inset={78}>
          {settingsFor(user?.permissions).map((group) => (
            <ListRow key={group.path} left={<IconTile icon={group.icon} tone="primary" />} title={group.title} sub={group.text} chevron onPress={() => router.push(`/more/settings/${group.path}`)} />
          ))}
        </Group>
        <Group>
          <ListRow low left={<Icon name="logout" />} title={leaving ? 'Signing out…' : 'Sign Out'} disabled={leaving} onPress={signOut} style={{ minHeight: 60 }} />
        </Group>
        <Small center style={{ paddingHorizontal: 16 }}>
          Sign Out leaves this device only. To leave every device, use Account & Security.{'\n'}POTKO {Constants.expoConfig?.version ?? ''}
        </Small>
      </View>
    </Screen>
  );
}
