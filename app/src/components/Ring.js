import { View } from 'react-native';
import { useTheme } from '../theme';
import { art } from '../theme/tokens';
import { Txt } from './Txt';

// Half of a ring (its left or right side), clipped out of a whole one.
function Half({ side, size, width, color }) {
  const whole = { position: 'absolute', top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: width, borderColor: color };
  return (
    <View style={{ position: 'absolute', top: 0, left: side === 'left' ? 0 : size / 2, width: size / 2, height: size, overflow: 'hidden' }}>
      <View style={[whole, { left: side === 'left' ? 0 : -size / 2 }]} />
    </View>
  );
}

// How much of a whole, as a ring with the number in the middle: tables in use. Made of plain views:
// a half ring is turned into each half of the circle as far as it goes.
//   pct  0 to 100
//   children  what stands in the middle, in place of the number in white
export function Ring({ pct, size = 108, width = 14, color, track, children }) {
  const t = useTheme();
  const ink = color ?? art.ink;
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  const cap = (deg) => (
    <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transform: [{ rotate: `${deg}deg` }] }}>
      <View style={{ position: 'absolute', left: (size - width) / 2, top: 0, width, height: width, borderRadius: width / 2, backgroundColor: ink }} />
    </View>
  );
  const turn = (deg, side) => (
    <View style={{ position: 'absolute', top: 0, left: side === 'right' ? size / 2 : 0, width: size / 2, height: size, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', top: 0, left: side === 'right' ? -size / 2 : 0, width: size, height: size, transform: [{ rotate: `${deg}deg` }] }}>
        <Half side={side === 'right' ? 'left' : 'right'} size={size} width={width} color={ink} />
      </View>
    </View>
  );
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: width, borderColor: track ?? art.peach }} />
      {value > 0 ? (
        <>
          {turn(Math.min(value, 50) * 3.6, 'right')}
          {value > 50 ? turn((value - 50) * 3.6, 'left') : null}
          {cap(0)}
          {cap(value * 3.6)}
        </>
      ) : null}
      {children ?? (
        <Txt size={30} weight={700} color="onPrimary" tabular allowFontScaling={false} numberOfLines={1} style={{ letterSpacing: t.text(30).letterSpacing, fontSize: value === 100 ? 22 : 30 }}>
          {value}%
        </Txt>
      )}
    </View>
  );
}
