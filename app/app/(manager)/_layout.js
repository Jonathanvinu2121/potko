import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { Redirect, usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useAudioPlayer } from 'expo-audio';
import { useTheme, breakpoints } from '../../src/theme';
import { whileShown } from '../../src/lib/shown';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { useCan } from '../../src/store/auth';
import { useLive } from '../../src/store/live';
import { useSettings } from '../../src/store/settings';
import { on } from '../../src/lib/ws';
import { ring } from '../../src/lib/chime';
import { news } from '../../src/store/toast';
import { isOpen, APPROVAL_TYPES } from '../../src/lib/orders';
import { tableName } from '../../src/lib/format';
import { NavBar } from '../../src/components/NavBar';
import { AboveTabBar, BesideRail, backBehavior } from '../../src/lib/tabBar';
import { DESK_WIDTH, Desk } from '../../src/lib/desk';

// The manager workspace (manager, admin and cashier): four places and no more.
//   Overview              is the restaurant running normally, and what needs me
//   Tables                the floor and every order
//   Payments & Approvals  settling bills, and requests that need the PIN
//   More                  Tables, Menu, Staff, Reports, Settings
// On a desktop (from 1180 points wide) the four give way to a sidebar with every place in it (DeskShell).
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
  // A kitchen's screen opened from the office fills the window, as it fills the TV in that kitchen.
  const tv = usePathname() === '/more/kitchens/screen';
  const chime = useAudioPlayer(require('../../assets/new-order.wav'));

  // A new request needs the manager now, whichever section is open.
  useEffect(() => {
    if (redirect || !decides) return undefined;
    return on('approval.requested', (a) => {
      // Sound and vibration can be switched off on this device (Settings, System Preferences); the
      // toast and the badge show the request either way.
      if (useSettings.getState().sound) ring(chime, 300);
      news(`${a.requested_by_name} asks: ${APPROVAL_TYPES[a.type]?.label ?? a.type}${a.table_label ? ` on ${tableName(a.table_label)}` : ''}`, { icon: 'shield-account-outline', duration: 5000 });
    });
  }, [redirect, decides, chime]);

  if (redirect) return <Redirect href={redirect} />;

  const badge = (decides ? pending : 0) + (collects ? bills : 0);
  const hidden = { href: null };

  return (
    <AboveTabBar.Provider value={!wide && !tv}>
      <BesideRail.Provider value={wide && !tv}>
      <Desk.Provider value={width >= DESK_WIDTH}>
      <Tabs backBehavior={backBehavior} screenLayout={whileShown} tabBar={(props) => (tv ? null : <NavBar {...props} wide={wide} />)} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: t.c.background } }}>
        <Tabs.Screen name="overview" options={{ title: 'Overview', tabBarIcon: 'home', ...(seesOverview ? {} : hidden) }} />
        <Tabs.Screen name="orders" options={{ title: 'Tables', tabBarIcon: 'tables' }} />
        <Tabs.Screen
          name="payments"
          options={{
            title: 'Payments',
            tabBarAccessibilityLabel: 'Payments and Approvals',
            tabBarIcon: 'payments',
            tabBarBadge: badge > 9 ? '9+' : badge > 0 ? badge : undefined,
            ...(collects || decides ? {} : hidden),
          }}
        />
        <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: 'dots' }} />
      </Tabs>
      </Desk.Provider>
      </BesideRail.Provider>
    </AboveTabBar.Provider>
  );
}
