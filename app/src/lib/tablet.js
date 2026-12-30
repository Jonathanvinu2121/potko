// The waiter's tablet (the Tab* boards): a graphite frame with a rail of tabs at the left when the
// tablet lies down and a bar of tabs at the bottom when it stands, and in it every page as one light
// panel, most with a second panel beside the list (a table's order, the dishes on the tray, a bill).
// Only the waiter's layout says so: the chef's and the manager's pages keep their own.
import { createContext, useContext, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { breakpoints } from '../theme';

// How the tablet is held, 'wide' (lying down) or 'tall' (standing); null on a phone.
export const Tablet = createContext(null);
export const useTablet = () => useContext(Tablet);

const LOWEST = 560; // a phone lying down is as wide as a tablet, but nowhere near as high

// What the layout measures. The keyboard makes the window lower on some devices; that is no turn of
// the tablet, so a window that only got lower keeps what it was.
export function useTabletHeld() {
  const { width, height } = useWindowDimensions();
  const seen = useRef({ width: 0, height: 0 });
  if (width !== seen.current.width || height > seen.current.height) seen.current = { width, height };
  const high = seen.current.height;
  if (width < breakpoints.tablet || high < LOWEST) return null;
  return width > high ? 'wide' : 'tall';
}
