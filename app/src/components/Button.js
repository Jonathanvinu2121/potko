import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { Txt, inkOf } from './Txt';
import { Icon } from './Icon';

// variant: 'primary' (the one main action on a screen: orange with dark words), 'secondary',
// 'success', 'destructive' or 'link' (words only).
//   label    spoken name for an icon-only button (title left empty)
//   amount   a second, lighter piece of the label: Confirm Payment  ₹861
//   spread   words at the right end, with `title` and `amount` at the left: 3 items · ₹660   Review Order →
//   after    an icon after the words
//   small    a lower button beside other things (Edit, Print Bill)
//   quiet    a link in grey
//   danger   a link in red
export function Button({ title, label, onPress, variant = 'primary', icon, after, amount, spread, small, quiet, danger, disabled, loading, style }) {
  const t = useTheme();
  const surface = useSurface();
  const blocked = disabled || loading;
  const link = variant === 'link';

  const looks = {
    primary: { bg: t.c.primary, pressedBg: t.c.primaryPressed, fg: 'onPrimary' },
    secondary: { bg: surface === 'card' ? t.c.fill : t.c.card, pressedBg: t.c.fill2, fg: 'text' },
    success: { bg: t.c.success, pressedBg: t.c.successPressed, fg: 'onSolid' },
    destructive: { bg: t.c.error, pressedBg: t.c.errorPressed, fg: 'onError' },
    link: { bg: 'transparent', pressedBg: t.c.fill, fg: danger ? 'error' : quiet ? 'textSecondary' : 'text' },
  }[variant];
  const fg = disabled ? 'hint' : looks.fg;
  const size = link || small ? 15 : 17;

  return (
    <Pressable
      onPress={onPress}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityLabel={label ?? [spread, title, amount].filter(Boolean).join(', ')}
      accessibilityState={{ disabled: !!blocked, busy: !!loading }}
      aria-disabled={!!blocked}
      aria-busy={!!loading}
      style={({ pressed }) => [
        {
          minHeight: link ? 44 : small ? 48 : t.d.button,
          borderRadius: link ? t.radius.small : small ? t.radius.control : t.radius.button,
          backgroundColor: disabled && !link ? t.c.fill : pressed ? looks.pressedBg : looks.bg,
          paddingHorizontal: link ? 8 : small ? 16 : 20,
          paddingVertical: link ? 4 : 8,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        variant === 'secondary' && surface !== 'card' && !disabled ? t.lift : null,
        link ? null : t.outline,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={t.c[inkOf(fg)]} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: spread ? 'space-between' : 'center', gap: 10, ...(spread ? { alignSelf: 'stretch' } : null) }}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          {title ? (
            <Txt size={size} weight={600} color={fg} center={!spread} style={{ flexShrink: 1 }}>
              {title}
              {amount ? (
                <Txt size={size} weight={500} color={fg} tabular>
                  {spread ? ' ' : '  '}
                  {amount}
                </Txt>
              ) : null}
            </Txt>
          ) : null}
          {spread ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt size={size} weight={600} color={fg}>
                {spread}
              </Txt>
              {after ? <Icon name={after} size={20} color={fg} /> : null}
            </View>
          ) : after ? (
            <Icon name={after} size={20} color={fg} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
