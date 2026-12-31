// Which page is in front. The router keeps the pages behind it loaded: the other tabs, and the page you
// came from. Live data (store/live.js) and clocks (lib/useNow.js) rest in a page nobody sees, so a change
// in the restaurant draws one page, not all of them. The moment a page comes to the front it shows what
// is true then.
//
// The layouts are always awake: sounds, badges and messages that must come at any time belong there.
import { createContext, createElement, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { useIsFocused, usePathname } from 'expo-router';

// A door between something that changes and those who show it.
export function makeDoor(open = true) {
  const waiting = new Set();
  const onOpen = (look) => {
    waiting.add(look);
    return () => waiting.delete(look);
  };
  return {
    isOpen: () => open,
    // Everybody behind it looks again when it opens.
    set(next) {
      if (next === open) return;
      open = next;
      if (open) [...waiting].forEach((look) => waiting.has(look) && look()); // one may leave because of another
    },
    // Calls `look` each time it opens, until the function it returns is called.
    onOpen,
    // `subscribe`, silent while the door is closed.
    behind: (subscribe) => (tell) => {
      const stop = subscribe(() => open && tell());
      const forget = onOpen(tell);
      return () => {
        stop();
        forget();
      };
    },
  };
}

const Door = createContext(makeDoor()); // outside a page it is always open
export const useDoor = () => useContext(Door);

// For useSyncExternalStore: `subscribe` (always the same function), silent while this page is not in front.
export function useWhileShown(subscribe) {
  const door = useDoor();
  return useMemo(() => door.behind(subscribe), [door, subscribe]);
}

// The address of a page. The router tells every loaded page the address in front, so a page that is still
// sliding away would read the address of the one that comes in. And it tells the new address a moment after
// the page has changed: a page that comes back does not take over the address it was covered by.
//   was      { mine, theirs }: this page's own address, and the last one seen while it was behind
//   address  the address in front
export const ownAddress = (was, inFront, address) => {
  if (!inFront) return { mine: was.mine, theirs: address };
  return address === was.theirs ? was : { mine: address, theirs: null };
};

// For whatever is drawn in a page. A bar around the pages (DeskShell, KitchenBar) wants `usePathname`.
export function useOwnPathname() {
  const inFront = useIsFocused();
  const address = usePathname();
  const own = useRef({ mine: address, theirs: null });
  own.current = ownAddress(own.current, inFront, address);
  return own.current.mine;
}

// In a browser a tab behind the one in front is only covered by it: the Tab key would still walk through its
// buttons, and a screen reader would read it out. Hidden like this it keeps the place it was scrolled to.
const BEHIND = { flex: 1, visibility: 'hidden' };
const IN_FRONT = { flex: 1 };

function Page({ children }) {
  const inFront = useIsFocused();
  const [door] = useState(() => makeDoor(inFront));
  // Before it is painted: the old picture is never seen.
  useLayoutEffect(() => door.set(inFront), [door, inFront]);
  const page = Platform.OS === 'web' ? createElement(View, { style: inFront ? IN_FRONT : BEHIND }, children) : children;
  return createElement(Door.Provider, { value: door }, page);
}

// For a navigator with pages in it: <Stack screenLayout={whileShown} … />
export const whileShown = ({ children }) => createElement(Page, null, children);
