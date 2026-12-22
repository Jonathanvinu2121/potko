import { Image, View } from 'react-native';
import { useTheme } from '../theme';
import { fileUrl } from '../lib/api';
import { initials } from '../lib/format';
import { Txt } from './Txt';
import { Icon } from './Icon';

// Where a saved picture is loaded from. The login travels in the address everywhere: a browser
// cannot send a header with a picture, and Android's picture loader drops `headers` (checked on
// the emulator: the request arrived without a login and was refused, so every picture was blank).
export const pictureSource = (imageId) => ({ uri: fileUrl(`/images/${imageId}`) });

const LOOK = {
  primary: ['primaryTint', 'accent'],
  success: ['successTint', 'successText'],
  warning: ['warningTint', 'warningText'],
  error: ['errorTint', 'errorText'],
  ink: ['ink', 'onInk'],
  neutral: ['fill', 'text'],
  plain: ['fill2', 'textSecondary'],
};

// A square picture of a dish, category or area, or a quiet icon tile when there is none.
export function Picture({ imageId, icon = 'image-outline', size = 48, radius, tone = 'neutral', style }) {
  const t = useTheme();
  const r = radius ?? Math.round(size / 3);
  if (imageId) {
    return <Image source={pictureSource(imageId)} style={[{ width: size, height: size, borderRadius: r, backgroundColor: t.c.fill2 }, style]} accessibilityIgnoresInvertColors />;
  }
  const [bg, fg] = LOOK[tone] ?? LOOK.neutral;
  return (
    <View style={[{ width: size, height: size, borderRadius: r, backgroundColor: t.c[bg], alignItems: 'center', justifyContent: 'center' }, t.outline, style]}>
      <Icon name={icon} size={size >= 64 ? 28 : size >= 38 ? 24 : 18} color={fg} />
    </View>
  );
}

// What a person does is also their colour: admin red, manager black, cashier green, waiter orange, chef amber.
const ROLE_LOOK = { admin: ['errorTint', 'text'], manager: ['ink', 'onInk'], cashier: ['successTint', 'text'], waiter: ['primaryTint', 'text'], chef: ['warningTint', 'text'] };

// A person: their photo, or the first letter of their name.
export function Avatar({ name = '', imageId, role, size = 48 }) {
  const t = useTheme();
  if (imageId) return <Image source={pictureSource(imageId)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.c.fill2 }} accessibilityIgnoresInvertColors />;
  const [bg, fg] = ROLE_LOOK[role] ?? ['fill2', 'text'];
  // The letter's size and weight for the size of the circle (the boards: 26 → 11, 40 → 14, 64 → 24).
  const letter = size <= 28 ? [11, 600] : size < 36 ? [13, 700] : size <= 44 ? [14, 600] : size < 56 ? [17, 700] : size <= 70 ? [24, 600] : [30, 700];
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.c[bg], alignItems: 'center', justifyContent: 'center' }, t.outline]}>
      {name?.trim() ? (
        <Txt size={letter[0]} weight={letter[1]} color={fg} allowFontScaling={false}>
          {initials(name).slice(0, 1)}
        </Txt>
      ) : (
        <Icon name="account-outline" size={Math.round(size / 2)} color={fg} />
      )}
    </View>
  );
}

// A person's picture with a green dot while they are online. (The words beside it say it too.)
export function Person({ online, size = 48, on = 'card', ...rest }) {
  const t = useTheme();
  const dot = size > 60 ? 18 : 14;
  return (
    <View>
      <Avatar size={size} {...rest} />
      {online ? <View style={{ position: 'absolute', right: size > 60 ? 2 : -1, bottom: size > 60 ? 2 : -1, width: dot, height: dot, borderRadius: dot / 2, borderWidth: size > 60 ? 4 : 3, borderColor: t.c[on], backgroundColor: t.c.online }} /> : null}
    </View>
  );
}

// A rounded square with an icon: the entries on More, attention rows, settings groups.
export function IconTile({ icon, tone = 'neutral', size = 48, solid }) {
  const t = useTheme();
  const [bg, fg] = solid ? { success: ['success', 'onSolid'], error: ['error', 'onError'], primary: ['primary', 'onPrimary'], ink: ['ink', 'onInk'] }[tone] ?? ['ink', 'onInk'] : LOOK[tone] ?? LOOK.neutral;
  return (
    <View style={[{ width: size, height: size, borderRadius: Math.round(size / 3), backgroundColor: t.c[bg], alignItems: 'center', justifyContent: 'center' }, t.outline]}>
      <Icon name={icon} size={size >= 64 ? 28 : size >= 38 ? 24 : 18} color={fg} />
    </View>
  );
}
