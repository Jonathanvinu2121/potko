import { View } from 'react-native';
import { useTheme } from '../theme';
import { minutesSince } from '../lib/useNow';
import { elapsed, elapsedShort } from '../lib/format';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// How long an order has been waiting: grey under 15 min, amber 15–25 min, red over 25 min.
// The minutes are always written out, so the colour is never the only signal.
export const timerTone = (minutes) => (minutes > 25 ? 'error' : minutes >= 15 ? 'warning' : 'neutral');

const LOOK = { neutral: ['fill', 'text'], warning: ['warningTint', 'warningText'], error: ['error', 'onError'] };

export function TimerChip({ since, now }) {
  const t = useTheme();
  const minutes = minutesSince(since, now);
  const [bg, fg] = LOOK[timerTone(minutes)];
  return (
    <View
      accessible
      accessibilityLabel={elapsed(minutes)}
      style={[{ flexDirection: 'row', alignItems: 'center', minHeight: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: t.c[bg] }, t.outline]}
    >
      <Txt weight={600} color={fg} tabular>
        {elapsed(minutes)}
      </Txt>
    </View>
  );
}

// The same on an order's card: a grey pill with a clock while the wait is short, amber and then red
// when it is long.
//   plain  never coloured (nobody is waiting any more)
const PILL = { neutral: ['track', 'textSecondary'], warning: ['primaryTint', 'orangeInk'], error: ['error', 'onError'] };

//   warnAt the minutes from which it turns orange (15 when left out)
export function Age({ since, now, plain, warnAt }) {
  const t = useTheme();
  const minutes = minutesSince(since, now);
  const tone = plain ? 'neutral' : minutes > 25 ? 'error' : minutes >= (warnAt ?? 15) ? 'warning' : 'neutral';
  const [bg, fg] = PILL[tone];
  return (
    <View
      accessible
      accessibilityLabel={`Waiting ${elapsed(minutes)}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline]}
    >
      <Glyph name="clock" size={13} color={fg} stroke={2.2} />
      <Txt size={12} weight={600} color={fg} tabular>
        {elapsedShort(minutes)}
      </Txt>
    </View>
  );
}
