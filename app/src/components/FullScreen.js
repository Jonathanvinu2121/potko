// In a browser: after signing in, and each time the app is started, POTKO asks to fill the screen. A
// browser only does that after a press, so it cannot happen by itself. Esc leaves; the small button at
// the top brings it back. Nothing is shown where a browser cannot do it (iPhone), in the Android app,
// or when the window already fills the screen (F11).
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { useAuth } from '../store/auth';
import { Txt } from './Txt';

const page = Platform.OS === 'web' && typeof document !== 'undefined' ? document : null;
const filled = () => !!page?.fullscreenElement || !!window.matchMedia?.('(display-mode: fullscreen)').matches;

export function FullScreen() {
  const t = useTheme();
  const signedIn = useAuth((s) => !!s.user);
  const [full, setFull] = useState(() => !!page && filled());
  const [asking, setAsking] = useState(true);

  useEffect(() => {
    if (!page) return undefined;
    const look = () => setFull(filled());
    page.addEventListener('fullscreenchange', look);
    window.addEventListener('resize', look);
    return () => {
      page.removeEventListener('fullscreenchange', look);
      window.removeEventListener('resize', look);
    };
  }, []);
  // The next person to sign in is asked too.
  useEffect(() => {
    if (!signedIn) setAsking(true);
  }, [signedIn]);

  if (!page?.fullscreenEnabled || !signedIn || full) return null;
  const go = () => {
    setAsking(false);
    page.documentElement.requestFullscreen().catch(() => {});
  };
  const button = (label, onPress, main) => (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ height: 32, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', backgroundColor: main ? t.c.primary : t.c.fill }}>
      <Txt size={13} weight={600} color={main ? 'onPrimary' : 'text'}>{label}</Txt>
    </Press>
  );
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', zIndex: 20 }}>
      {asking ? (
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingLeft: 16, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, boxShadow: `0px 12px 32px ${t.c.shadow}` }}>
          <Txt size={13} weight={600}>Use the whole screen?</Txt>
          {button('Go full screen', go, true)}
          {button('Not now', () => setAsking(false))}
        </View>
      ) : (
        <Press onPress={go} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go full screen" style={{ paddingHorizontal: 12, paddingBottom: 3, paddingTop: 1, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, backgroundColor: t.c.primary, opacity: 0.85 }}>
          <Txt size={11} weight={600} color="onPrimary">⛶ Full screen</Txt>
        </Press>
      )}
    </View>
  );
}
