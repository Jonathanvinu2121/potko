import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Txt, inkOf } from './Txt';
import { Mark } from './Glyph';

// variant: 'primary' (the one main action on a screen: saffron with white words), 'secondary' (white
// with a fine grey edge), 'soft' (filled grey: Cancel at the foot of a phone's sheet), 'tint' (peach with orange words: Apply discount), 'success', 'destructive'
// (solid red), 'danger' (red words on white with a red edge: Decline) or 'link' (orange words only).
//   label    spoken name for an icon-only button (title left empty)
//   amount   what it comes to, after a dot: Send to Kitchen · ₹740
//   spread   words at the right end, with `title` and `amount` at the left: 3 items · ₹660   Review Order →
//   after    an icon after the words
//   small    a lower button beside other things (48 high: Cancel, Mark served)
//   fine     14 px words (two buttons side by side in a page: Edit order, Apply discount)
//   quiet    a link in grey
//   danger   a link in red
export function Button({ title, label, onPress, variant = 'primary', icon, iconSize = 18, after, amount, spread, small, fine, quiet, danger, disabled, loading, style }) {
  const t = useTheme();
  const blocked = disabled || loading;
  const link = variant === 'link';

  const looks =
    {
      primary: { bg: t.c.primary, pressedBg: t.c.primaryPressed, fg: 'onPrimary' },
      secondary: { bg: t.c.card, pressedBg: t.c.fill, fg: 'text', edge: t.c.cardLine },
      soft: { bg: t.c.fill, pressedBg: t.c.line, fg: 'text' },
      tint: { bg: t.c.primaryTint, pressedBg: t.c.primaryLine, fg: 'orangeInk', edge: t.c.primaryLine },
      success: { bg: t.c.success, pressedBg: t.c.successPressed, fg: 'onSolid' },
      destructive: { bg: t.c.error, pressedBg: t.c.errorPressed, fg: 'onError' },
      danger: { bg: t.c.card, pressedBg: t.c.errorTint, fg: 'errorText', edge: t.c.errorLine },
      link: { bg: 'transparent', pressedBg: t.c.fill, fg: danger ? 'errorText' : quiet ? 'textSecondary' : 'orangeInk' },
    }[variant] ?? { bg: t.c.primary, pressedBg: t.c.primaryPressed, fg: 'onPrimary' };
  const fg = disabled ? 'hint' : looks.fg;
  const size = link || fine ? 14 : 16;
  const words = amount ? `${title} · ${amount}` : title;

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
          borderRadius: link ? t.radius.small : small ? 14 : t.radius.button,
          backgroundColor: disabled && !link ? t.c.fill : pressed ? looks.pressedBg : looks.bg,
          borderWidth: looks.edge && !disabled ? 1 : 0,
          borderColor: looks.edge,
          paddingHorizontal: link ? 8 : 16,
          paddingVertical: link ? 4 : 8,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        link ? null : t.outline,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={t.c[inkOf(fg)]} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: spread ? 'space-between' : 'center', gap: iconSize > 18 ? 12 : 10, ...(spread ? { alignSelf: 'stretch' } : null) }}>
          {icon ? <Mark name={icon} size={iconSize} color={fg} /> : null}
          {title ? (
            <Txt size={size} weight={600} color={fg} center={!spread} tabular={!!amount} style={{ flexShrink: 1 }}>
              {words}
            </Txt>
          ) : null}
          {spread ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt size={size} weight={600} color={fg}>
                {spread}
              </Txt>
              {after ? <Mark name={after} size={18} color={fg} /> : null}
            </View>
          ) : after ? (
            <Mark name={after} size={18} color={fg} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
