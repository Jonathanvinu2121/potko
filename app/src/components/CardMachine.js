import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';
import { useReducedMotion } from '../theme/motion';
import { Txt } from './Txt';

const AREA = '0 0 300 300'; // the drawing's own measure; every layer uses it

// The card's way to the machine and back (from 15% to 40% of the round, and from 60% to 85%), as points
// on the board's curve, so it also starts and stops softly where only straight lines can be drawn.
const curve = Easing.bezier(0.4, 0, 0.2, 1);
const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
const there = [...steps.map((s) => [0.15 + s * 0.25, curve(s)]), ...steps.map((s) => [0.6 + s * 0.25, 1 - curve(s)])];
const path = { inputRange: [0, ...there.map((p) => p[0]), 1], outputs: [0, ...there.map((p) => p[1]), 0] };

// A card being held to the card machine, over and over (board TabPaymentL): the card goes to the
// machine, its waves light up and rings go out. Still when the person asked for less motion.
//   amount  what the machine's screen says
export function CardMachine({ size = 210, amount }) {
  const t = useTheme();
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    if (still) return undefined;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2800, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [still, v]);
  const k = size / 300;
  const layer = { position: 'absolute', top: 0, left: 0, width: size, height: size };
  const at = (inputRange, outputRange) => v.interpolate({ inputRange, outputRange });
  const wave = (d, late) => (
    <Animated.View key={d} style={[layer, { opacity: still ? 1 : at([0, 0.35 + late, 0.45 + late, 0.75 + late, 1], [0.15, 0.15, 1, 0.15, 0.15]) }]}>
      <Svg width={size} height={size} viewBox={AREA}>
        <Path d={d} fill="none" stroke={t.c.primary} strokeWidth={5} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
  const ring = (late) => (
    <Animated.View key={late} style={[layer, { opacity: still ? 0 : at([0, 0.38 + late, 0.45 + late, 1], [0, 0, 0.35, 0]), transform: [{ scale: at([0, 0.38 + late, 1], [0.7, 0.7, 1.9]) }] }]}>
      <Svg width={size} height={size} viewBox={AREA}>
        <Circle cx={150} cy={150} r={70} fill="none" stroke={t.c.primary} strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="A card held to the card machine" style={{ width: size, height: size, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox={AREA} style={layer}>
        <Defs>
          <RadialGradient id="cardGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={t.c.primaryTint} />
            <Stop offset="1" stopColor={t.c.primaryTint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={150} cy={160} r={140} fill="url(#cardGlow)" />
      </Svg>
      {[0, 0.125, 0.25].map(ring)}
      <Svg width={size} height={size} viewBox={AREA} style={layer}>
        <Defs>
          <LinearGradient id="cardDevice" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={t.c.deviceTop} />
            <Stop offset="1" stopColor={t.c.device} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={150} cy={272} rx={70} ry={8} fill={t.c.device} opacity={0.08} />
        <Rect x={96} y={96} width={108} height={172} rx={22} fill="url(#cardDevice)" />
        <Rect x={110} y={112} width={80} height={56} rx={10} fill={t.c.deviceScreen} />
        {[180, 200, 220].flatMap((y) => [114, 140, 166].map((x) => <Rect key={`${x}-${y}`} x={x} y={y} width={20} height={13} rx={4} fill={t.c.deviceKey} />))}
        <Rect x={114} y={240} width={72} height={13} rx={4} fill={t.c.success} />
        <Circle cx={150} cy={104} r={3} fill={t.c.primary} />
      </Svg>
      <View style={{ position: 'absolute', left: 110 * k, top: 112 * k, width: 80 * k, height: 56 * k, alignItems: 'center', justifyContent: 'center' }}>
        <Txt size={8} weight={600} color="headSoft" allowFontScaling={false} style={{ letterSpacing: 1, lineHeight: 10 }}>
          PAY
        </Txt>
        <Txt size={13} weight={700} color="onSolid" tabular numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false} style={{ maxWidth: 76 * k }}>
          {amount}
        </Txt>
      </View>
      {wave('M140 72a14 14 0 0 1 20 0', 0)}
      {wave('M132 62a26 26 0 0 1 36 0', 0.054)}
      {wave('M124 52a38 38 0 0 1 52 0', 0.107)}
      <Animated.View
        style={[
          layer,
          {
            transform: [
              { translateX: v.interpolate({ inputRange: path.inputRange, outputRange: path.outputs.map((n) => n * -62 * k) }) },
              { translateY: v.interpolate({ inputRange: path.inputRange, outputRange: path.outputs.map((n) => n * 38 * k) }) },
            ],
          },
        ]}
      >
        <Svg width={size} height={size} viewBox={AREA}>
          <Defs>
            <LinearGradient id="cardFace" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={t.c.primary} stopOpacity={0.86} />
              <Stop offset="1" stopColor={t.c.primaryPressed} />
            </LinearGradient>
          </Defs>
          <G transform="rotate(-14 220 70)">
            <Rect x={168} y={28} width={104} height={66} rx={10} fill={t.c.paper} />
            <Rect x={168} y={28} width={104} height={66} rx={10} fill="url(#cardFace)" />
            <Rect x={182} y={46} width={20} height={15} rx={3} fill={t.c.primarySoft} />
            <Path d="M182 53h20M192 46v15" stroke={t.c.primaryPressed} strokeWidth={1} opacity={0.5} />
            <Rect x={182} y={72} width={46} height={5} rx={2.5} fill={t.c.onSolid} opacity={0.7} />
            <Circle cx={250} cy={76} r={7} fill={t.c.onSolid} opacity={0.45} />
            <Circle cx={258} cy={76} r={7} fill={t.c.onSolid} opacity={0.3} />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}
