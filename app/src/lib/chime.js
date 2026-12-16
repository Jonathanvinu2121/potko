import { useEffect, useState } from 'react';
import { Platform, Vibration } from 'react-native';

// A browser lets a page make a sound or vibrate only after someone has touched it (or pressed a key);
// before that every try is refused, with an error in the page. An app on a phone has no such rule.
export function soundAllowed() {
  if (Platform.OS !== 'web') return true;
  const activation = typeof navigator !== 'undefined' ? navigator.userActivation : null;
  return !activation || activation.hasBeenActive; // a browser that cannot tell: try anyway
}

// The chime (an expo-audio player) and a buzz of `buzz` ms, when this device may make them.
// Says whether it rang.
export function ring(player, buzz) {
  if (!soundAllowed()) return false;
  try {
    player.seekTo(0);
    player.play();
  } catch {
    // no sound is no reason to miss anything: the message and the screen still show it
  }
  if (Platform.OS !== 'web' || typeof navigator?.vibrate === 'function') Vibration.vibrate(buzz);
  return true;
}

// True while this browser page may not make sounds yet; turns false at the first touch or key.
// A screen nobody touches (the kitchen TV) uses it to ask for one touch.
export function useSoundBlocked() {
  const [blocked, setBlocked] = useState(() => !soundAllowed());
  useEffect(() => {
    if (!blocked || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const done = () => setBlocked(false);
    window.addEventListener('pointerdown', done);
    window.addEventListener('keydown', done);
    return () => {
      window.removeEventListener('pointerdown', done);
      window.removeEventListener('keydown', done);
    };
  }, [blocked]);
  return blocked;
}
