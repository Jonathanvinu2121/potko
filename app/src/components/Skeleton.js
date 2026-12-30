import { useEffect, useRef } from 'react';
import { Animated, Platform } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { useReducedMotion } from '../theme/motion';

// A block that gently pulses where content is still loading (it stays as it is with less motion).
export function Skeleton({ height = 16, width = '100%', radius = 8, style }) {
  const t = useTheme();
  const surface = useSurface();
  const opacity = useRef(new Animated.Value(0.55)).current;
  const still = useReducedMotion();

  useEffect(() => {
    if (still) {
      opacity.setValue(0.8);
      return undefined;
    }
    const fade = (toValue) => Animated.timing(opacity, { toValue, duration: 700, useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([fade(1), fade(0.55)]));
    loop.start();
    return () => loop.stop();
  }, [opacity, still]);

  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: surface === 'card' ? t.c.fill : t.c.fill2, opacity }, style]} />;
}
