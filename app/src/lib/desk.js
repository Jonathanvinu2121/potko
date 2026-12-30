// The office on a desktop screen (the Admin boards A1 to A9): a sidebar, a white bar with the trail,
// and pages laid out for a wide screen. It is for the people of the manager workspace (manager, admin,
// cashier) from 1180 points wide; narrower screens keep the phone and tablet pages.
import { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRouter } from 'expo-router';

export const DESK_WIDTH = 1180;

// True for every page inside the desktop workspace (set by the manager layout).
export const Desk = createContext(false);
export const useDesk = () => useContext(Desk);

// A page shown inside a panel of another one (a bill beside the payment queue): Screen then draws
// only its content and its buttons, without a bar of its own.
export const Pane = createContext(false);
export const usePane = () => useContext(Pane);

// Fields inside a white panel of the office: 48 high with a fine grey edge (TextField's plain look).
export const PlainFields = createContext(false);

// The places of the sidebar, in the boards' order. A place is shown to the people who may use it.
//   needs  any one of these permissions; under: the smaller places below it while it is open
export const DESK_PLACES = [
  { path: '/overview', label: 'Dashboard', glyph: 'home', needs: ['overview.view'] },
  { path: '/orders', label: 'Orders', glyph: 'clipboard', needs: [] },
  {
    path: '/payments',
    label: 'Payments & checkout',
    glyph: 'payments',
    needs: ['payments.collect', 'approvals.decide'],
    under: [
      { path: '/payments', label: 'Payments', needs: ['payments.collect'] },
      { path: '/payments/approvals', label: 'Approvals', needs: ['approvals.decide'], counts: true },
    ],
  },
  { heading: 'Management' },
  { path: '/more/tables', label: 'Tables & floors', glyph: 'tables', needs: ['tables.manage'] },
  { path: '/more/kitchens', label: 'Kitchens', glyph: 'kitchen', needs: ['tables.manage', 'menu.manage', 'staff.manage'] },
  { path: '/more/menu', label: 'Menu', glyph: 'menu-card', needs: ['menu.manage'] },
  { path: '/more/staff', label: 'Staff', glyph: 'users', needs: ['staff.view', 'staff.manage'] },
  { path: '/more/reports', label: 'Reports', glyph: 'bars', needs: ['reports.view'] },
  { path: '/more/settings', label: 'Settings', glyph: 'sliders', needs: [] },
];

export const allowed = (place, permissions) => !place.needs?.length || place.needs.some((p) => permissions?.[p]);
export const isUnder = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

// Which small place of Payments a page belongs to: a request's own page is part of Approvals.
export const underPlace = (pathname) => (isUnder(pathname, '/payments/approvals') || isUnder(pathname, '/payments/approval') ? '/payments/approvals' : '/payments');

// The trail on the desktop: the restaurant, then the places as the sidebar names them. "More" is a
// page of the phone only.
const NAMES = { '/overview': 'Dashboard', '/orders': 'Orders & floor', '/more/tables': 'Tables & floors' };
export function deskTrail(trail, pathname) {
  return trail
    .filter((c) => c.href !== '/more')
    .map((c, i, all) => {
      const name = NAMES[c.href ?? (i === all.length - 1 ? pathname : '')];
      return name ? { ...c, label: name } : c;
    });
}

// Leaving a page: back to the page it was opened from. Opened by a link, or after a reload, only the
// first page of its tab lies under it (the phone's More, the waiter's New Order); then to the page above it.
export function useLeave(above) {
  const router = useRouter();
  const navigation = useNavigation();
  return () => {
    const { routes, index } = navigation.getState();
    const under = routes[index - 1];
    if (under && !(under.name === 'index' && /^\/(more|new-order)\//.test(above))) router.back();
    else router.replace(above);
  };
}

// While there are changes that are not saved, the browser asks before the page is closed or reloaded.
export function useUnsaved(changes) {
  useEffect(() => {
    if (!changes || typeof window === 'undefined' || !window.addEventListener) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes]);
}

// A list beside what is open that folds away to a narrow rail; how it was left is remembered.
export function useFold(key) {
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(key).then((v) => setFolded(v === 'closed')).catch(() => {});
  }, [key]);
  const fold = (v) => {
    setFolded(v);
    AsyncStorage.setItem(key, v ? 'closed' : 'open').catch(() => {});
  };
  return [folded, fold];
}
