import { useEffect } from 'react';
import { Vibration, useWindowDimensions } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useAudioPlayer } from 'expo-audio';
import { useTheme, breakpoints } from '../../src/theme';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { useCan } from '../../src/store/auth';
import { useLive } from '../../src/store/live';
import { useSettings } from '../../src/store/settings';
import { on } from '../../src/lib/ws';
import { toast } from '../../src/store/toast';
import { isOpen, APPROVAL_TYPES } from '../../src/lib/orders';
import { tableName } from '../../src/lib/format';
import { NavBar } from '../../src/components/NavBar';
import { AboveTabBar, BesideRail } from '../../src/lib/tabBar';

// The manager workspace (manager, admin and cashier): four places and no more.
//   Overview              is the restaurant running normally, and what needs me
//   Tables                the floor and every order
//   Payments & Approvals  settling bills, and requests that need the PIN
//   More                  Tables, Menu, Staff, Reports, Settings
// A tab a person has no permission for is not shown (the server refuses it anyway).
export default function ManagerLayout() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const redirect = useRoleGuard('manager', 'admin', 'cashier');
  const seesOverview = useCan('overview.view');
  const decides = useCan('approvals.decide');
  const collects = useCan('payments.collect');
  const pending = useLive((s) => s.approvals.length);
  const bills = useLive((s) => s.orders.filter((o) => isOpen(o) && o.bill_requested_at).length);
  const wide = width >= breakpoints.tablet;
  const chime = useAudioPlayer(require('../../assets/new-order.wav'));

  // A new request needs the manager now, whichever section is open.
  useEffect(() => {
    if (redirect || !decides) return undefined;
    return on('approval.requested', (a) => {
      // Sound and vibration can be switched off on this device (Settings, System Preferences).
      if (useSettings.getState().sound) {
        try {
          chime.seekTo(0);
          chime.play();
        } catch {
          // the toast and the badge still show the request
        }
        Vibration.vibrate(300);
      }
      toast(`${a.requested_by_name} asks: ${APPROVAL_TYPES[a.type]?.label ?? a.type}${a.table_label ? ` on ${tableName(a.table_label)}` : ''}`, { icon: 'shield-account-outline', duration: 5000 });
    });
  }, [redirect, decides, chime]);

  if (redirect) return <Redirect href={redirect} />;

  const badge = (decides ? pending : 0) + (collects ? bills : 0);
  const hidden = { href: null };

  return (
    <AboveTabBar.Provider value={!wide}>
      <BesideRail.Provider value={wide}>
      <Tabs tabBar={(props) => <NavBar {...props} wide={wide} />} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: t.c.background } }}>
        <Tabs.Screen name="overview" options={{ title: 'Overview', tabBarIcon: 'home-outline', ...(seesOverview ? {} : hidden) }} />
        <Tabs.Screen name="orders" options={{ title: 'Tables', tabBarIcon: 'view-grid-outline' }} />
        <Tabs.Screen
          name="payments"
          options={{
            title: 'Payments',
            tabBarAccessibilityLabel: 'Payments and Approvals',
            tabBarIcon: 'cash-register',
            tabBarBadge: badge > 9 ? '9+' : badge > 0 ? badge : undefined,
            ...(collects || decides ? {} : hidden),
          }}
        />
        <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: 'dots-horizontal' }} />
      </Tabs>
      </BesideRail.Provider>
    </AboveTabBar.Provider>
  );
}
