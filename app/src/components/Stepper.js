import { Pressable, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { Txt } from './Txt';
import { Icon } from './Icon';

// Quantity control: [−] 2 [+]
//   large  the big one in the middle of a sheet (how many guests)
//   tall   as high as the main button it stands beside
//   name   what is counted, for screen readers ("guests")
export function Stepper({ value, onChange, min = 1, max = 99, large, tall, name, compact }) {
  const t = useTheme();
  const surface = useSurface();
  const h = large ? 64 : tall ? t.d.button : 44;
  const w = large ? 72 : compact ? 40 : 44;

  const button = (icon, next, label) => {
    const disabled = next < min || next > max;
    return (
      <Pressable
        onPress={() => onChange(next)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        aria-disabled={disabled}
        hitSlop={compact ? 4 : 0}
        style={({ pressed }) => ({ width: w, height: h, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill2 : 'transparent' })}
      >
        <Icon name={icon} size={large ? 24 : 20} color={disabled ? 'off' : 'text'} />
      </Pressable>
    );
  };

  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', alignSelf: large ? 'center' : 'flex-start', borderRadius: large ? t.radius.card : tall ? t.radius.button : t.radius.small, backgroundColor: surface === 'card' ? t.c.fill : t.c.card, overflow: 'hidden' },
        t.outline,
      ]}
    >
      {button('minus', value - 1, name ? `Fewer ${name}` : 'One less')}
      <Txt size={large ? 30 : 17} weight={700} tabular center style={{ minWidth: large ? 72 : 24 }} accessibilityLabel={`${name ? `${name}: ` : 'Quantity '}${value}`}>
        {value}
      </Txt>
      {button('plus', value + 1, name ? `More ${name}` : 'One more')}
    </View>
  );
}
