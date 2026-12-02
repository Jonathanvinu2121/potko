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

// A table seen from above: a plate with three bowls, and four chairs.
export function TablePlate({ size = 240, style }) {
  const t = useTheme();
  const chair = t.c.primaryPressed;
  return (
    <Frame w={240} h={240} size={size} style={style}>
      <Shape x={86} y={10} w={68} h={28} r={14} color={chair} />
      <Shape x={86} y={202} w={68} h={28} r={14} color={chair} />
      <Shape x={10} y={86} w={28} h={68} r={14} color={chair} />
      <Shape x={202} y={86} w={28} h={68} r={14} color={chair} />
      <Round x={120} y={120} r={76} color={art.plate} />
      <View style={{ position: 'absolute', left: 56.5, top: 56.5, width: 127, height: 127, borderRadius: 63.5, borderWidth: 3, borderColor: art.rim }} />
      <Round x={96} y={104} r={25} color={art.bowl} />
      <Round x={96} y={104} r={17} color={art.curry} />
      <Round x={150} y={112} r={20} color={art.bowl} />
      <Round x={150} y={112} r={13} color={art.leaf} />
      <Round x={118} y={154} r={22} color={art.bowl} />
      <Round x={118} y={154} r={15} color={art.yolk} />
    </Frame>
  );
}

// A small plate: guests at a table.
export function PlateArt({ size = 44 }) {
  return (
    <Frame w={64} h={64} size={size}>
      <Round x={32} y={32} r={26} color={art.peach} />
      <Round x={32} y={32} r={18} color={art.plate} />
      <Round x={26} y={29} r={6} color={art.curry} />
      <Round x={38} y={30} r={5} color={art.leaf} />
      <Round x={32} y={40} r={5} color={art.yolk} />
    </Frame>
  );
}

export function BagArt({ size = 64 }) {
  const t = useTheme();
  return (
    <Frame w={64} h={64} size={size}>
      <View style={{ position: 'absolute', left: 10, top: 22, width: 44, height: 34, borderBottomWidth: 34, borderBottomColor: t.name === 'dark' ? art.peach : t.c.primaryTint, borderLeftWidth: 4, borderRightWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent' }} />
      <Shape x={13.5} y={22} w={37} h={8} color={t.c.primary} />
      <View style={{ position: 'absolute', left: 20.2, top: 8.2, width: 23.6, height: 20, borderWidth: 3.5, borderBottomWidth: 0, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderColor: t.c.ink }} />
      <Stroke from={[24, 43]} to={[30, 49]} w={3.5} color={art.ink} />
      <Stroke from={[30, 49]} to={[41, 37]} w={3.5} color={art.ink} />
    </Frame>
  );
}

export function CarArt({ size = 64 }) {
  const t = useTheme();
  return (
    <Frame w={64} h={64} size={size}>
      <Shape x={14} y={4} w={36} h={56} r={14} color={t.c.primary} />
      <Shape x={18} y={16} w={28} h={12} r={5} color={art.ink} />
      <Shape x={18} y={44} w={28} h={8} r={4} color={art.ink} />
      <Shape x={20} y={30} w={24} h={12} r={3} color={art.peach} />
      <Shape x={8} y={20} w={6} h={9} r={3} color={t.c.ink} />
      <Shape x={50} y={20} w={6} h={9} r={3} color={t.c.ink} />
    </Frame>
  );
}

// The places under More: tables, kitchens, menu, staff, reports, settings.
const HUB = {
  tables: (c) => (
    <>
      <Shape x={26} y={4} w={12} h={8} r={4} color={art.peach} />
      <Shape x={26} y={52} w={12} h={8} r={4} color={art.peach} />
      <Shape x={4} y={26} w={8} h={12} r={4} color={art.peach} />
      <Shape x={52} y={26} w={8} h={12} r={4} color={art.peach} />
      <Round x={32} y={32} r={17} color={c.primary} />
    </>
  ),
  kitchens: (c) => (
    <>
      <Stroke from={[25, 18]} to={[28, 9]} w={4} color={art.peach} />
      <Stroke from={[37, 18]} to={[40, 9]} w={4} color={art.peach} />
      <Shape x={12} y={28} w={40} h={26} color={c.primary} style={{ borderBottomLeftRadius: 10, borderBottomRightRadius: 10 }} />
      <Shape x={6} y={24} w={52} h={8} r={4} color={c.ink} />
    </>
  ),
  menu: (c) => (
    <>
      <Shape x={12} y={6} w={40} h={52} r={9} color={c.primary} />
      <Shape x={12} y={6} w={12} h={52} r={6} color={art.peach} />
      <Stroke from={[31, 20]} to={[45, 20]} w={4} color={art.ink} />
      <Stroke from={[31, 30]} to={[45, 30]} w={4} color={art.ink} />
      <Stroke from={[31, 40]} to={[39, 40]} w={4} color={art.ink} />
    </>
  ),
  staff: (c) => (
    <>
      <Round x={45} y={26} r={9} color={art.peach} />
      <Shape x={36} y={41} w={25} h={15} color={art.peach} style={{ borderTopLeftRadius: 12, borderTopRightRadius: 14 }} />
      <Round x={24} y={22} r={11} color={c.primary} />
      <Shape x={4} y={37} w={40} h={19} color={c.primary} style={{ borderTopLeftRadius: 19, borderTopRightRadius: 19 }} />
    </>
  ),
  reports: (c) => (
    <>
      <Shape x={8} y={34} w={12} h={22} r={5} color={art.peach} />
      <Shape x={26} y={22} w={12} h={34} r={5} color={c.primary} />
      <Shape x={44} y={8} w={12} h={48} r={5} color={c.ink} />
    </>
  ),
  settings: (c) => (
    <>
      <Shape x={6} y={14} w={52} h={10} r={5} color={art.peach} />
      <Round x={40} y={19} r={9} color={c.primary} />
      <Shape x={6} y={40} w={52} h={10} r={5} color={art.peach} />
      <Round x={22} y={45} r={9} color={c.ink} />
    </>
  ),
};
export function HubArt({ name, size = 58 }) {
  const t = useTheme();
  return (
    <Frame w={64} h={64} size={size}>
      {HUB[name](t.c)}
    </Frame>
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
