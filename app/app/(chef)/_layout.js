import { useEffect, useRef } from 'react';
import { Vibration, View, useWindowDimensions } from 'react-native';
import { Redirect, Stack, usePathname } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import { useTheme, breakpoints } from '../../src/theme';
import { useRoleGuard } from '../../src/lib/useRoleGuard';
import { useLive } from '../../src/store/live';
import { useAuth } from '../../src/store/auth';
import { useSettings } from '../../src/store/settings';
import { kitchenLabel, lineTerminals } from '../../src/lib/kitchen';
import { toast } from '../../src/store/toast';
import { on } from '../../src/lib/ws';
import { AboveTabBar, BesideRail } from '../../src/lib/tabBar';
import { KitchenBar } from '../../src/components/KitchenBar';

// Dishes waiting to be started at this chef's own terminals.
const sentCount = (order) => {
  const terminals = useAuth.getState().user?.terminals ?? [];
  return order.items.filter((i) => i.status === 'sent' && lineTerminals(i).some((t) => terminals.includes(t))).length;
};

export default function ChefLayout() {
  const t = useTheme();
  const redirect = useRoleGuard('chef');
  const wide = useWindowDimensions().width >= breakpoints.tablet;
  const chime = useAudioPlayer(require('../../assets/new-order.wav'));
  // The kitchen TV fills the screen: no sections bar, and its own banner instead of the toast.
  const tv = usePathname() === '/display';
  const onTv = useRef(tv);
  onTv.current = tv;

  // Sound, vibration and a toast whenever something new needs the chef, whichever kitchen screen
  // is open: a new order, or more dishes on an order already in the kitchen.
  // It compares each update of the live orders with the one before, so the first load is silent and
  // an order that arrived while the connection was down still rings when it comes back.
  // (Browsers only allow sound after the first tap on the page.)
  useEffect(() => {
    if (redirect) return;
    return useLive.subscribe((state, before) => {
      if (!before.synced || state.orders === before.orders) return;
      for (const order of state.orders) {
        const was = before.orders.find((o) => o.id === order.id);
        let text = null;
        if (!was && sentCount(order) > 0) text = `New order · ${kitchenLabel(order)}`;
        else if (was && sentCount(order) > sentCount(was)) text = `More items · ${kitchenLabel(order)}`;
        if (!text) continue;
        // Sound and vibration can be switched off on this device; the toast always shows.
        if (useSettings.getState().sound) {
          try {
            chime.seekTo(0);
            chime.play();
          } catch {
            // no sound is not a reason to miss the order: the toast and the board still show it
          }
          Vibration.vibrate(400);
        }
        if (!onTv.current) toast(text, { icon: 'bell-ring-outline', duration: 4000 });
      }
    });
  }, [redirect, chime]);

  // A party that changes table mid-meal: the ticket shows the new table at once, and this says so.
  useEffect(() => {
    if (redirect) return;
    return on('order.moved', ({ number, from, to }) => toast(`Order #${number} moved: ${from} to ${to}`, { icon: 'swap-horizontal', duration: 5000 }));
  }, [redirect]);

  if (redirect) return <Redirect href={redirect} />;
  // The kitchen's sections stay at the bottom (a tablet: at the left) under every kitchen page.
  const bar = tv ? null : wide ? 'rail' : 'bottom';
  return (
    <AboveTabBar.Provider value={bar === 'bottom'}>
      <BesideRail.Provider value={bar === 'rail'}>
        <View style={{ flex: 1, flexDirection: bar === 'rail' ? 'row' : 'column', backgroundColor: t.c.background }}>
          {bar === 'rail' ? <KitchenBar wide /> : null}
          <View style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.background } }} />
          </View>
          {bar === 'bottom' ? <KitchenBar /> : null}
        </View>
      </BesideRail.Provider>
    </AboveTabBar.Provider>
  );
}
