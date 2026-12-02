import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTheme, breakpoints } from '../../src/theme';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { NavBar } from '../../src/components/NavBar';
import { AboveTabBar, BesideRail } from '../../src/lib/tabBar';
import { useLive } from '../../src/store/live';
import { on } from '../../src/lib/ws';
import { toast } from '../../src/store/toast';
import { isOpen, handedOver, unavailableItems } from '../../src/lib/orders';
import { approvalShort } from '../../src/lib/approvals';

// Waiter: exactly three tabs, at the bottom of a phone and at the left of a tablet.
export default function WaiterLayout() {
  const t = useTheme();
  const wide = useWindowDimensions().width >= breakpoints.tablet;
  const redirect = useRoleGuard('waiter');
  const readyCount = useLive((s) => s.readyCount);
  // An order with a dish the kitchen can't make needs the waiter: Replace or Remove.
  const alerts = useLive((s) => s.orders.filter((o) => isOpen(o) && !handedOver(o) && unavailableItems(o).length > 0).length);

  // The kitchen can't make something: tell the waiter at once, whichever tab is open.
  useEffect(() => {
    if (redirect) return;
    const stopDenied = on('chef.denied', ({ unavailable, reason }) =>
      toast(`Kitchen can’t make ${unavailable} ${unavailable === 1 ? 'item' : 'items'} · ${reason}`, { icon: 'alert-outline', tone: 'error', duration: 5000 })
    );
    // The manager's answer to a cancel, void, discount or refund request arrives the moment it is given.
    const stopDecided = on('approval.decided', (a) => {
      const what = approvalShort(a);
      const why = a.decision_reason || a.payload?.decision_reason ? ` · ${a.decision_reason || a.payload.decision_reason}` : '';
      if (a.status === 'approved') toast(`${what} approved by ${a.decided_by_name}`, { tone: 'success', duration: 5000 });
      else toast(`${what} rejected by ${a.decided_by_name}${why}`, { icon: 'close-circle-outline', tone: 'error', duration: 5000 });
    });
    return () => {
      stopDenied();
      stopDecided();
    };
  }, [redirect]);

  if (redirect) return <Redirect href={redirect} />;

  return (
    <AboveTabBar.Provider value={!wide}>
      <BesideRail.Provider value={wide}>
      <Tabs tabBar={(props) => <NavBar {...props} wide={wide} />} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: t.c.background } }}>
        <Tabs.Screen name="new-order" options={{ title: 'New Order', tabBarIcon: 'plus-circle-outline' }} />
        {/* Red: an order with a dish the kitchen can't make is waiting for the waiter. */}
        <Tabs.Screen name="given-orders" options={{ title: 'Given Orders', tabBarIcon: 'receipt-text-outline', tabBarBadge: alerts > 0 ? alerts : undefined }} />
        {/* Green: dishes ready to deliver. Hidden at 0, "9+" above 9. */}
        <Tabs.Screen
          name="ready"
          options={{ title: 'Ready', tabBarIcon: 'check-circle-outline', tabBarBadge: readyCount > 9 ? '9+' : readyCount > 0 ? readyCount : undefined, badgeTone: 'success' }}
        />
      </Tabs>
      </BesideRail.Provider>
    </AboveTabBar.Provider>
  );
}
