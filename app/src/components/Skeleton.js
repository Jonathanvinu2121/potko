import { useEffect, useRef } from 'react';
import { Animated, Platform } from 'react-native';
import { useTheme, useSurface } from '../theme';

// A block that gently pulses where content is still loading.
export function Skeleton({ height = 16, width = '100%', radius = 8, style }) {
  const t = useTheme();
  const surface = useSurface();
  const opacity = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const fade = (toValue) => Animated.timing(opacity, { toValue, duration: 700, useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([fade(1), fade(0.55)]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: surface === 'card' ? t.c.fill : t.c.fill2, opacity }, style]} />;
}
