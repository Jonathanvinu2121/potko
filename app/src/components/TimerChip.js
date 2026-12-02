import { View } from 'react-native';
import { useTheme } from '../theme';
import { minutesSince } from '../lib/useNow';
import { elapsed } from '../lib/format';
import { Txt, Small } from './Txt';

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

// The same at the right of a row in a list: quiet words while the wait is short, the coloured label
// when it is long.
//   plain  never coloured (nobody is waiting any more)
export function Age({ since, now, plain }) {
  const minutes = minutesSince(since, now);
  if (!plain && timerTone(minutes) !== 'neutral') return <TimerChip since={since} now={now} />;
  return <Small tabular>{elapsed(minutes)}</Small>;
}
