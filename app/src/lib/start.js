// The way in, before anybody has signed in: what the server says of itself (GET /auth/start), the
// restaurant this device belongs to, and the first page that follows from the two.
// One server can hold many restaurants. Each has a code of six digits, because people of two restaurants
// may have the same Staff ID. A device remembers its restaurant, so the code is typed once.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import { mayBeAsleep, serverUrl } from './server';

const KEY = 'potko.restaurant';

//   server  { restaurants: 0, 1 or 2 (several), signup: 'open' | 'code' | 'closed', ready, demo, web,
//             sample: { code, name } of the restaurant to look around in }; null: no answer yet
//   known   { code, name } of the restaurant this device belongs to; asks: its server wants the code
export const useStart = create(() => ({ server: null, known: null }));

// App start, and a new server address: the restaurant remembered for that server.
export async function loadKnown() {
  useStart.setState({ server: null, known: null });
  const saved = await AsyncStorage.getItem(KEY).then((text) => JSON.parse(text)).catch(() => null);
  if (saved?.server === serverUrl() && saved.code) useStart.setState({ known: { code: saved.code, name: saved.name, asks: !!saved.asks } });
}

export async function remember(restaurant) {
  if (!restaurant?.code) return; // a server older than the codes
  const { server, known: before } = useStart.getState();
  const known = { code: restaurant.code, name: restaurant.name, asks: server ? asksCode(server) : !!before?.asks };
  if (before && before.code === known.code && before.name === known.name && before.asks === known.asks) return;
  useStart.setState({ known });
  await AsyncStorage.setItem(KEY, JSON.stringify({ server: serverUrl(), ...known })).catch(() => {});
}

export async function forget() {
  useStart.setState({ known: null });
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

export async function askServer(timeout) {
  let server;
  try {
    server = await api('/auth/start', { timeout });
  } catch (err) {
    if (err.status !== 404) throw err;
    // A server older than this app holds one restaurant, or none yet.
    const { needed, ready } = await api('/auth/setup', { timeout });
    server = { restaurants: needed ? 0 : 1, signup: needed ? 'code' : 'closed', ready, demo: false, web: false };
  }
  useStart.setState({ server });
  return server;
}

// For a page that only shows what follows from the answer (the code, the link): one question for all of them.
let asking = null;
export function knowServer() {
  if (useStart.getState().server) return;
  asking ??= askServer().catch(() => {}).finally(() => { asking = null; });
}

// Looks a restaurant up by its code: { code, name }. Throws no_restaurant when there is none.
export const findRestaurant = (code, timeout) => api(`/auth/restaurant/${readCode(code)}`, { timeout });

// Is the restaurant this device belongs to still there? The demo forgets everything when it restarts.
// Resolves the name of one that is gone, which the device then forgets too.
export async function checkKnown() {
  const { known } = useStart.getState();
  if (!known) return null;
  try {
    await remember(await findRestaurant(known.code));
  } catch (err) {
    if (err.code !== 'no_restaurant' || useStart.getState().known?.code !== known.code) return null;
    await forget();
    return known.name;
  }
  return null;
}

// People choose their role first. Only where a restaurant has to be chosen or made does something come before.
export function firstPage(server, known, asleep = false) {
  if (!server) return asleep ? '/start' : '/role';
  if (server.restaurants === 0) return '/start';
  return known || !asksCode(server) ? '/role' : '/start';
}

// Do people here have to say which restaurant they belong to?
export const asksCode = (server) => !!server && (server.restaurants > 1 || server.signup !== 'closed');
// The same before the server has answered: as it was the last time.
export const codeWanted = ({ server, known }) => (server ? asksCode(server) : !!known?.asks);

// A device that knows its restaurant waits for nobody. Otherwise the server is asked, for a moment only:
// one that has to wake up first is waited for on the start page, which goes on to the roles by itself
// where there is nothing to choose.
export async function whereToStart() {
  const { known } = useStart.getState();
  if (known) return '/role';
  return firstPage(await askServer(2500).catch(() => null), known, mayBeAsleep(serverUrl()));
}

export const readCode = (text) => String(text ?? '').replace(/\D/g, '').slice(0, 6);
export const showCode = (code) => String(code ?? '').replace(/^(\d{3})(\d+)$/, '$1 $2');
// The address that opens the app at a restaurant's sign-in, where the server also serves the app.
export const joinLink = (server, code) => (server?.web ? `${serverUrl()}/join/${code}` : null);
