// The shopfront of the set-up: the board with the restaurant's name, a striped awning, and through the
// window a few tables and the sign on the door, which is turned to Open on the day the restaurant opens.
// Plain shapes, so they need no picture files.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import { useTheme, Surface } from '../theme';
import { Enter, glide, isStill } from '../theme/motion';
import { Stroke } from './Art';
import { HIDDEN } from './Glyph';
import { TableArt } from './TableGraphic';
import { Txt } from './Txt';

const native = Platform.OS !== 'web';
const move = (value, toValue, duration, easing) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: native });

// Stripes with round ends, as wide as what they hang over. An odd number, so both ends are orange.
function Awning({ width, height }) {
  const t = useTheme();
  const n = Math.max(5, Math.round(width / 60) * 2 + 1);
  return (
    <View style={{ flexDirection: 'row', height }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={[{ flex: 1, borderBottomLeftRadius: 999, borderBottomRightRadius: 999, backgroundColor: i % 2 ? t.c.primaryTint : t.c.primary }, t.outline]} />
      ))}
    </View>
  );
}

// The sign on its two strings. When its word changes it is turned over once.
//   lit    green: the restaurant is open
//   swing  it swings a little when the page opens
function DoorSign({ word, lit, width, swing }) {
  const t = useTheme();
  const [side, setSide] = useState({ word, lit });
  const turn = useRef(new Animated.Value(0)).current;
  const hang = useRef(new Animated.Value(swing && !isStill() ? 1 : 0)).current;
  useEffect(() => {
    if (!swing || isStill()) return;
    const to = (value, ms) => move(hang, value, ms, Easing.inOut(Easing.sin));
    Animated.sequence([Animated.delay(380), to(-0.7, 340), to(0.4, 320), to(-0.15, 280), to(0, 240)]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (side.word === word && side.lit === lit) return;
    const next = { word, lit };
    if (isStill()) return setSide(next);
    move(turn, 1, 240, Easing.in(Easing.quad)).start(() => {
      setSide(next);
      turn.setValue(-1);
      move(turn, 0, 380, Easing.out(Easing.back(1.6))).start();
    });
  }, [word, lit]); // eslint-disable-line react-hooks/exhaustive-deps

  const string = t.name === 'contrast' ? t.c.ink : t.c.quiet;
  const drop = Math.round(width * 0.24);
  return (
    <Animated.View style={{ width, paddingTop: drop, transformOrigin: 'top', transform: [{ rotate: hang.interpolate({ inputRange: [-1, 1], outputRange: ['-7deg', '7deg'] }) }] }}>
      <Stroke from={[width / 2, 0]} to={[width * 0.22, drop + 6]} w={2} color={string} />
      <Stroke from={[width / 2, 0]} to={[width * 0.78, drop + 6]} w={2} color={string} />
      <Animated.View
        style={[
          { minHeight: Math.round(width * 0.42), paddingHorizontal: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: side.lit ? t.c.success : t.c.ink },
          t.outline,
          { transform: [{ perspective: 700 }, { rotateX: turn.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-90deg', '0deg', '90deg'] }) }] },
        ]}
      >
        <Txt size={width > 150 ? 22 : 15} weight={600} color={side.lit ? 'onSolid' : 'onInk'} center allowFontScaling={false}>
          {side.word}
        </Txt>
      </Animated.View>
    </Animated.View>
  );
}

//   name    on the board. Without one it says what will stand there
//   sign    the words on the door; none: no window, only the board and the awning (over a form)
//   lit     the restaurant is open: the sign is green, and guests sit at the first table
//   tall    a wide page: everything larger, and the window fills the height it is given
//   opens   once, when the page opens: the awning comes down, the tables are set, the sign swings
export function Shopfront({ name, sign, lit, tall, opens }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const down = useRef(new Animated.Value(opens && !isStill() ? 0 : 1)).current;
  useEffect(() => {
    glide(down, 1, { duration: 460, easing: Easing.out(Easing.cubic) }).start();
  }, [down]);
  const cloth = tall ? 44 : 30;
  const side = tall ? 32 : 20;
  const signWidth = tall ? 184 : 124;
  const table = tall ? 118 : 84;
  // As many tables as there is room for beside the sign.
  const tables = [4, 2, 6].slice(0, Math.max(0, Math.floor((width - 2 * side - signWidth) / (table + 8))));
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={[name ? `The front of ${name}` : 'The front of a restaurant', sign ? `The sign on the door says ${sign}` : null].filter(Boolean).join('. ')}
      style={{ flexGrow: tall ? 1 : 0, overflow: 'hidden', backgroundColor: sign ? t.c.floor : 'transparent' }}
    >
      <View {...HIDDEN} style={{ zIndex: 2, minHeight: tall ? 76 : 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, backgroundColor: t.c.head }}>
        <Txt size={tall ? 24 : 18} weight={600} color={name ? 'headText' : 'headSoft'} center numberOfLines={1} allowFontScaling={false}>
          {name || 'Your restaurant'}
        </Txt>
      </View>
      <Animated.View {...HIDDEN} style={{ zIndex: 1, height: cloth, transform: [{ translateY: down.interpolate({ inputRange: [0, 1], outputRange: [-cloth, 0] }) }] }}>
        {width ? <Awning width={width} height={cloth} /> : null}
      </Animated.View>
      {sign ? (
        <View {...HIDDEN} style={{ flexGrow: 1, minHeight: tall ? 190 : 116, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: side }}>
          <Surface.Provider value="page">
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingBottom: tall ? 30 : 14 }}>
              {tables.map((seats, i) => (
                <Enter key={i} from="below" duration={opens ? 320 : 0} delay={opens ? 260 + i * 110 : 0}>
                  <TableArt label={`T${i + 1}`} seats={seats} shape={seats === 2 ? 'round' : 'square'} status={lit && !i ? 'order_placed' : 'free'} width={table} />
                </Enter>
              ))}
            </View>
          </Surface.Provider>
          <View style={{ marginTop: -4 }}>
            <DoorSign word={sign} lit={!!lit} width={signWidth} swing={opens} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
