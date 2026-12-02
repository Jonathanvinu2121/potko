// The drawings of empty screens, made of plain shapes so they need no picture files and follow the
// theme: a plate, a pot, a slip of paper, a table, a magnifier, a person, a serving dome.
import { View } from 'react-native';
import { useTheme } from '../theme';

// A bar with round ends from one point to another.
export function Stroke({ from, to, w, color }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) + w;
  return (
    <View
      style={{
        position: 'absolute',
        left: (from[0] + to[0]) / 2 - len / 2,
        top: (from[1] + to[1]) / 2 - w / 2,
        width: len,
        height: w,
        borderRadius: w / 2,
        backgroundColor: color,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }}
    />
  );
}
function Box({ x, y, w, h, r = 0, color, style }) {
  return <View style={[{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: r, backgroundColor: color }, style]} />;
}
function Ring({ x, y, r, w, color, fill }) {
  return <View style={{ position: 'absolute', left: x - r - w / 2, top: y - r - w / 2, width: (r + w / 2) * 2, height: (r + w / 2) * 2, borderRadius: r + w / 2, borderWidth: w, borderColor: color, backgroundColor: fill }} />;
}
// One tooth of the torn edge of a slip.
function Tooth({ x, y, w, h, color, half }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 0,
        height: 0,
        borderTopWidth: h,
        borderTopColor: color,
        borderLeftWidth: half === 'left' ? 0 : w / (half ? 1 : 2),
        borderRightWidth: half === 'right' ? 0 : w / (half ? 1 : 2),
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
      }}
    />
  );
}

const DRAW = {
  plate: (c) => (
    <>
      <Box x={31} y={18} w={88} h={88} r={44} color={c.card} />
      <Ring x={75} y={62} r={30} w={4} color={c.fill2} />
      <Box x={57} y={58} w={36} h={7} r={3.5} color={c.primary} />
    </>
  ),
  pot: (c) => (
    <>
      <Box x={37} y={60} w={76} h={52} color={c.card} style={{ borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }} />
      <Box x={28} y={54} w={94} h={11} r={5.5} color={c.ink} />
      <Stroke from={[60, 40]} to={[63, 31]} w={5} color={c.primary} />
      <Stroke from={[63, 31]} to={[66, 22]} w={5} color={c.primary} />
      <Stroke from={[78, 40]} to={[81, 31]} w={5} color={c.primary} />
      <Stroke from={[81, 31]} to={[84, 22]} w={5} color={c.primary} />
    </>
  ),
  slip: (c) => (
    <>
      <Box x={42} y={12} w={66} h={90} color={c.card} />
      <Tooth x={42} y={101.5} w={11} h={8} color={c.card} half="left" />
      <Tooth x={53} y={101.5} w={22} h={8} color={c.card} />
      <Tooth x={75} y={101.5} w={22} h={8} color={c.card} />
      <Tooth x={97} y={101.5} w={11} h={8} color={c.card} half="right" />
      <Box x={56} y={34} w={38} h={7} r={3.5} color={c.fill2} />
      <Box x={56} y={52} w={38} h={7} r={3.5} color={c.fill2} />
      <Box x={56} y={70} w={22} h={7} r={3.5} color={c.primary} />
    </>
  ),
  table: (c) => (
    <>
      <Box x={35} y={36} w={80} h={52} r={20} color={c.card} />
      <Box x={48} y={20} w={22} h={10} r={5} color={c.primary} />
      <Box x={80} y={20} w={22} h={10} r={5} color={c.chair} />
      <Box x={48} y={94} w={22} h={10} r={5} color={c.chair} />
      <Box x={80} y={94} w={22} h={10} r={5} color={c.chair} />
    </>
  ),
  find: (c) => (
    <>
      <Stroke from={[96, 82]} to={[114, 100]} w={9} color={c.ink} />
      <Ring x={68} y={54} r={34} w={7} color={c.ink} fill={c.card} />
      <Box x={51} y={50.5} w={34} h={7} r={3.5} color={c.primary} />
    </>
  ),
  people: (c) => (
    <>
      <Box x={36} y={68} w={78} h={36} color={c.card} style={{ borderTopLeftRadius: 36, borderTopRightRadius: 36 }} />
      <Box x={55} y={24} w={40} h={40} r={20} color={c.card} />
      <Box x={65} y={45} w={20} h={5} r={2.5} color={c.primary} />
    </>
  ),
  dome: (c) => (
    <>
      <Box x={22} y={41} w={106} h={55} color={c.card} style={{ borderTopLeftRadius: 53, borderTopRightRadius: 53 }} />
      <Box x={71} y={30} w={8} h={14} r={3} color={c.ink} />
      <Box x={66} y={17} w={18} h={18} r={9} color={c.primary} />
      <Box x={12} y={94} w={126} h={11} r={5.5} color={c.ink} />
      <Stroke from={[40, 78]} to={[54, 58]} w={6} color={c.fill2} />
    </>
  ),
  broken: (c) => (
    <>
      <Box x={29} y={16} w={92} h={92} r={46} color={c.card} />
      <Ring x={75} y={62} r={34} w={3} color={c.fill2} />
      <Stroke from={[75, 16]} to={[66, 40]} w={5} color={c.primary} />
      <Stroke from={[66, 40]} to={[82, 52]} w={5} color={c.primary} />
      <Stroke from={[82, 52]} to={[69, 70]} w={5} color={c.primary} />
      <Stroke from={[69, 70]} to={[79, 82]} w={5} color={c.primary} />
      <Stroke from={[79, 82]} to={[75, 108]} w={5} color={c.primary} />
    </>
  ),
};

// name: plate, pot, slip, table, find, people, dome, broken
export function Art({ name }) {
  const t = useTheme();
  // On white the parts that are white would vanish, so in high contrast they get a grey instead.
  const c = t.name === 'contrast' ? { ...t.c, card: t.c.fill2, fill2: t.c.chair } : t.c;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={{ width: 150, height: 126 }}>
      <View style={{ position: 'absolute', left: 68, top: name === 'slip' ? 112 : 107, width: 14, height: 14, borderRadius: 7, backgroundColor: c.fill2, transform: [{ scaleX: 8.6 }] }} />
      {(DRAW[name] ?? DRAW.plate)(c)}
    </View>
  );
}
