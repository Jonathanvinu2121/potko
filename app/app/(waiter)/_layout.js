import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTheme, breakpoints } from '../../src/theme';
import { whileShown } from '../../src/lib/shown';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { NavBar } from '../../src/components/NavBar';
import { AboveTabBar, BesideRail, backBehavior } from '../../src/lib/tabBar';
import { Tablet, useTabletHeld } from '../../src/lib/tablet';
import { useSeesBills } from '../../src/lib/prices';
import { useLive } from '../../src/store/live';
import { on } from '../../src/lib/ws';
import { news } from '../../src/store/toast';
import { isOpen, handedOver, unavailableItems } from '../../src/lib/orders';
import { approvalShort } from '../../src/lib/approvals';

// Waiter: three tabs at the bottom of a phone. A tablet has them in a rail at the left (lying down) or
// at the bottom (standing), with a fourth, Bills, for a waiter who sees bills: there is room there to
// keep a bill beside the list. On a phone a bill opens from its order.
export default function WaiterLayout() {
  const t = useTheme();
  const held = useTabletHeld();
  const rail = useWindowDimensions().width >= breakpoints.tablet && !held; // a phone lying down has no height to spare
  const seesBills = useSeesBills();
  const redirect = useRoleGuard('waiter');
  const readyCount = useLive((s) => s.readyCount);
  // An order with a dish the kitchen can't make needs the waiter: Replace or Remove.
  const alerts = useLive((s) => s.orders.filter((o) => isOpen(o) && !handedOver(o) && unavailableItems(o).length > 0).length);

  // The kitchen can't make something: tell the waiter at once, whichever tab is open.
  useEffect(() => {
    if (redirect) return;
    const stopDenied = on('chef.denied', ({ unavailable, reason }) =>
      news(`Kitchen can’t make ${unavailable} ${unavailable === 1 ? 'item' : 'items'} · ${reason}`, { icon: 'alert-outline', tone: 'error', duration: 5000 })
    );
    // The manager's answer to a cancel, void, discount or refund request arrives the moment it is given.
    const stopDecided = on('approval.decided', (a) => {
      if (a.status === 'withdrawn') return; // their own doing, and said where they did it
      const what = approvalShort(a);
      const why = a.decision_reason || a.payload?.decision_reason ? ` · ${a.decision_reason || a.payload.decision_reason}` : '';
      if (a.status === 'approved') news(`${what} approved by ${a.decided_by_name}`, { tone: 'success', duration: 5000 });
      else news(`${what} rejected by ${a.decided_by_name}${why}`, { icon: 'close-circle-outline', tone: 'error', duration: 5000 });
    });
    return () => {
      stopDenied();
      stopDecided();
    };
  }, [redirect]);

  if (redirect) return <Redirect href={redirect} />;

  return (
    <Tablet.Provider value={held}>
    <AboveTabBar.Provider value={!held && !rail}>
    <BesideRail.Provider value={rail}>
      <Tabs backBehavior={backBehavior} screenLayout={whileShown} tabBar={(props) => <NavBar {...props} wide={rail} />} screenOptions={{ headerShown: false, tabBarPosition: rail || held === 'wide' ? 'left' : 'bottom', sceneStyle: { backgroundColor: held ? t.c.head : t.c.background } }}>
        <Tabs.Screen name="new-order" options={{ title: held ? 'New order' : 'New Order', tabBarIcon: 'plus-circle' }} />
        {/* Red: an order with a dish the kitchen can't make is waiting for the waiter. */}
        <Tabs.Screen name="given-orders" options={{ title: 'Orders', tabBarIcon: 'receipt', tabBarBadge: alerts > 0 ? alerts : undefined }} />
        {/* Green: dishes ready to deliver. Hidden at 0, "9+" above 9. */}
        <Tabs.Screen
          name="ready"
          options={{ title: 'Ready', tabBarIcon: 'check-circle', tabBarBadge: readyCount > 9 ? '9+' : readyCount > 0 ? readyCount : undefined, badgeTone: 'success' }}
        />
        <Tabs.Screen name="bills" options={{ title: 'Bills', tabBarIcon: 'payments', tabBarItemStyle: held && seesBills ? undefined : { display: 'none' } }} />
      </Tabs>
    </BesideRail.Provider>
    </AboveTabBar.Provider>
    </Tablet.Provider>
  );
}
