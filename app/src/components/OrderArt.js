// The drawings of the three ways to order (a laid table, a bag to deliver, a car to find) of the
// places under More and of the roles. Made of plain shapes, so they need no picture files.
import { View } from 'react-native';
import { useTheme } from '../theme';
import { art } from '../theme/tokens';
import { Stroke } from './Art';

function Shape({ x, y, w, h, r = 0, color, style }) {
  return <View style={[{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: r, backgroundColor: color }, style]} />;
}
function Round({ x, y, r, color }) {
  return <Shape x={x - r} y={y - r} w={r * 2} h={r * 2} r={r} color={color} />;
}
// Everything is drawn in a box of its own size and scaled as a whole.
function Frame({ w, h, size, children, style }) {
  const k = size / w;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={[{ width: size, height: h * k }, style]}>
      <View style={{ position: 'absolute', left: (size - w) / 2, top: (h * k - h) / 2, width: w, height: h, transform: [{ scale: k }] }}>{children}</View>
    </View>
  );
}

// The roles: a shield, a page of numbers, a chef's hat, a serving dome.
const ROLE = {
  admin: (c) => (
    <>
      <Shape x={10} y={9} w={22} h={48} color={art.peach} style={{ borderTopLeftRadius: 8, borderBottomLeftRadius: 22 }} />
      <Shape x={32} y={9} w={22} h={48} color={c.primary} style={{ borderTopRightRadius: 8, borderBottomRightRadius: 22 }} />
      <Stroke from={[22, 32]} to={[29, 39]} w={5} color={art.ink} />
      <Stroke from={[29, 39]} to={[42, 25]} w={5} color={art.ink} />
    </>
  ),
  manager: (c) => (
    <>
      <Shape x={8} y={10} w={48} h={46} r={12} color={art.peach} />
      <Shape x={8} y={10} w={48} h={16} r={8} color={c.primary} />
      <Shape x={17} y={34} w={8} h={14} r={3} color={art.ink} />
      <Shape x={29} y={30} w={8} h={18} r={3} color={art.ink} />
      <Shape x={41} y={38} w={8} h={10} r={3} color={art.ink} />
    </>
  ),
  chef: (c) => (
    <>
      <Round x={20} y={22} r={13} color={art.peach} />
      <Round x={32} y={17} r={12} color={art.peach} />
      <Round x={44} y={22} r={13} color={art.peach} />
      <Shape x={18} y={22} w={28} h={26} color={art.peach} />
      <Shape x={18} y={44} w={28} h={12} r={4} color={c.primary} />
      <Stroke from={[26, 31]} to={[26, 38]} w={3.5} color={art.ink} />
      <Stroke from={[32, 29]} to={[32, 38]} w={3.5} color={art.ink} />
      <Stroke from={[38, 31]} to={[38, 38]} w={3.5} color={art.ink} />
    </>
  ),
  waiter: (c) => (
    <>
      <Shape x={8} y={20} w={48} h={24} color={art.peach} style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24 }} />
      <Shape x={35} y={20.2} w={21} h={23.8} color={c.primary} style={{ borderTopRightRadius: 23, borderTopLeftRadius: 4 }} />
      <Shape x={4} y={44} w={56} h={8} r={4} color={c.ink} />
      <Round x={32} y={15} r={5} color={c.ink} />
    </>
  ),
};
export function RoleArt({ role, size = 58 }) {
  const t = useTheme();
  return (
    <Frame w={64} h={64} size={size}>
      {ROLE[role](t.c)}
    </Frame>
  );
}
