import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../../../src/store/auth';
import { toast } from '../../../../src/store/toast';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { staffId } from '../../../../src/lib/format';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Small, Title } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { ListRow } from '../../../../src/components/Rows';
import { Avatar, IconTile } from '../../../../src/components/Picture';

// The six groups of Settings. Tables, Menu, Staff, Reports and Approvals have their own places
// and are not repeated here.
const GROUPS = [
  { path: 'profile', title: 'Restaurant Profile', text: 'Name, logo, address and contact', icon: 'storefront-outline' },
  { path: 'appearance', title: 'Appearance', text: 'Theme, text size and layout', icon: 'palette-outline' },
  { path: 'pin', title: 'Manager PIN', text: 'Set or change your approval PIN', icon: 'lock-outline', needs: ['approvals.decide', 'refunds.issue'] },
  { path: 'security', title: 'Account & Security', text: 'Password, signed-in devices, log out everywhere', icon: 'shield-check-outline' },
  { path: 'devices', title: 'POS & Devices', text: 'Printers, payment methods, tax and billing', icon: 'printer-pos-outline' },
  { path: 'preferences', title: 'System Preferences', text: 'Sound, service hours and other basics', icon: 'tune-variant' },
];

export default function Settings() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const [leaving, setLeaving] = useState(false);
  const permissions = user?.permissions ?? {};
  const shown = GROUPS.filter((g) => !g.needs || g.needs.some((p) => permissions[p]));

  const signOut = async () => {
    setLeaving(true);
    await useAuth.getState().logout();
    toast('Signed out', { icon: 'logout' });
  };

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
          {shown.map((group) => (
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
