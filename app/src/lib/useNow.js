import { useEffect, useState, useSyncExternalStore } from 'react';
import { useDoor, useWhileShown } from './shown';

// The current time, refreshed every `everyMs`, so timers on screen keep moving. It rests while the page
// is not in front, and is right again when the page comes back.
export function useNow(everyMs = 30000) {
  const door = useDoor();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let told = Date.now();
    const tell = () => {
      if (!door.isOpen()) return;
      told = Date.now();
      setNow(told);
    };
    const timer = setInterval(tell, everyMs);
    const forget = door.onOpen(() => Date.now() - told >= everyMs && tell());
    return () => {
      clearInterval(timer);
      forget();
    };
  }, [door, everyMs]);
  return now;
}

// Whole minutes since an ISO time, never negative.
export const minutesSince = (iso, now = Date.now()) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));

// The time to the second, for timers that count seconds (the kitchen TV). One clock for all of them:
// a single interval, running only while something on screen is listening.
const listeners = new Set();
let ticking = null;
let second = Date.now();
const listen = (fn) => {
  listeners.add(fn);
  if (!ticking) {
    second = Date.now();
    ticking = setInterval(() => {
      second = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      clearInterval(ticking);
      ticking = null;
    }
  };
};
export const useSecond = () => useSyncExternalStore(useWhileShown(listen), () => second);
