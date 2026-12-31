// The set-up and the office are two parts of the app that lead into each other. Going across opens the
// other part on top, or goes back to it when it is still open underneath, so they never pile up.
import { useNavigationContainerRef, useRouter } from 'expo-router';

// The parts that are open, the one in front last: (auth), (manager), (setup).
export const partsOf = (state) => {
  const first = state?.routes?.[0];
  if (first?.state && !first.name.startsWith('(')) return partsOf(first.state); // the router's own frame around them
  return (state?.routes ?? []).map((route) => route.name);
};

export function useAcross() {
  const router = useRouter();
  const root = useNavigationContainerRef();
  return (href) => {
    const part = href.startsWith('/setting-up') ? '(setup)' : '(manager)';
    const open = partsOf(root.getRootState());
    if (open.includes(part) && open[open.length - 1] !== part) router.dismissTo(href);
    else router.push(href);
  };
}
