import { create } from 'zustand';

let timer = null;

export const useToast = create(() => ({ current: null }));

// Shows one message at the bottom of the screen. Every action ends with one of these.
//   toast('Table 5 is yours')
//   toast('Item removed', { action: { label: 'Undo', onPress }, duration: 4000 })
export function toast(text, { icon = 'check-circle-outline', tone = 'neutral', action, duration = 2500 } = {}) {
  clearTimeout(timer);
  useToast.setState({ current: { key: Date.now(), text, icon, tone, action } });
  timer = setTimeout(hideToast, duration);
}

// Says what somebody else just did (the kitchen, a manager). It never pushes an Undo away: it waits
// until that is used or has had its time.
let waiting = null;
export function news(text, options) {
  if (useToast.getState().current?.action) waiting = [text, options];
  else toast(text, options);
}

export function hideToast() {
  clearTimeout(timer);
  const next = waiting;
  waiting = null;
  if (next) toast(...next);
  else useToast.setState({ current: null });
}

// How far from the bottom of the window a toast stands: above the tab bar and the main button of the
// screen in front, which says so itself (see Screen). On a desktop the foot of a page is where its
// panels keep their buttons, so there it hangs under the bar at the top, over the page's title row:
// top is that distance, left the width of the sidebar.
export const useToastRoom = create(() => ({ bottom: 160, top: null, left: 0 }));
