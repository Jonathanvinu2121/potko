// The rows that fill a Group, the small title above a Group, and the marks rows carry.
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { Mark } from './Glyph';

// One row: something at the left, a name with one or two lines under it, something at the right.
//   left     an icon tile, a table number, a photo
//   title    words, or an element
//   sub      words (or an element) under the name; sub2 a second line
//   right    an element at the right
//   chevron  an arrow at the right: the row opens something
//   tone     'error' for a red name
//   low      a lower row (a list of plain words)
// A row that cannot be used says why in `sub` and is greyed.
export function ListRow({ left, title, sub, sub2, right, onPress, onLongPress, chevron, tone, disabled, low, top, dim, label, children, style, titleLines, subLines }) {
  const t = useTheme();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string' ? (
          <H color={disabled ? 'textSecondary' : tone ?? 'text'} numberOfLines={titleLines}>
            {title}
          </H>
        ) : (
          title
        )}
        {typeof sub === 'string' ? sub ? <Small numberOfLines={subLines}>{sub}</Small> : null : sub}
        {typeof sub2 === 'string' ? sub2 ? <Small>{sub2}</Small> : null : sub2}
        {children}
      </View>
      {right}
      {chevron ? <Icon name="chevron-right" size={20} color="textSecondary" /> : null}
    </>
  );
  const look = {
    flexDirection: 'row',
    alignItems: top ? 'flex-start' : 'center',
    gap: 14,
    minHeight: low ? Math.max(52, t.d.row - 8) : t.d.row,
    paddingVertical: low ? 10 : 12,
    paddingHorizontal: 16,
    opacity: dim ? 0.6 : 1,
  };
  if (!onPress && !onLongPress) return <View style={[look, style]}>{body}</View>;
  return (
    <Press scale={0.98}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label ?? [typeof title === 'string' ? title : null, typeof sub === 'string' ? sub : null].filter(Boolean).join('. ')}
      accessibilityState={{ disabled: !!disabled }}
      aria-disabled={!!disabled}
      style={({ pressed }) => [look, { backgroundColor: pressed ? t.c.fill : 'transparent' }, style]}
    >
      {body}
    </Press>
  );
}

// The title of a part of a page: an orange icon, bold words, and perhaps a link at the right.
//   icon  a name        link  { title, onPress, label, icon }: "View All →"
//   badge  a number beside the words        text  a line that explains it
export function Head({ title, icon, badge, right, link, text, style }) {
  const t = useTheme();
  return (
    <View style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
        {icon ? (
          <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }}>
            <Mark name={icon} size={17} color="primary" />
          </View>
        ) : null}
        <Txt size={15} weight={600} accessibilityRole="header" style={badge ? { flexShrink: 1 } : { flex: 1 }}>
          {title}
        </Txt>
        {badge ? (
          <>
            {badge}
            <View style={{ flex: 1 }} />
          </>
        ) : null}
        {link ? (
          <Press scale={0.98}
            onPress={link.onPress}
            accessibilityRole="button"
            accessibilityLabel={link.label ?? link.title}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginVertical: -6, marginRight: -4, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}
          >
            <Txt size={14} weight={600} color="link">
              {link.title}
            </Txt>
            {link.icon === null ? null : <Mark name={link.icon ?? 'arrow-right'} size={16} color="link" />}
          </Press>
        ) : null}
        {typeof right === 'string' ? (
          <Txt size={13} weight={500} color="textSecondary">
            {right}
          </Txt>
        ) : (
          right
        )}
      </View>
      {text ? <Small>{text}</Small> : null}
    </View>
  );
}

// The small title above a group: a dining area, a day.
export function Sec({ title, right, style, first }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 4, paddingTop: first ? 0 : 12, paddingBottom: 0 }, style]}>
      <Txt size={13} weight={600} color="textSecondary" style={{ flex: 1 }}>
        {title}
      </Txt>
      {typeof right === 'string' ? <Small>{right}</Small> : right}
    </View>
  );
}

const TILE = {
  plain: { bg: 'fill', fg: 'text' },
  primary: { bg: 'primaryTint', fg: 'text' },
  warning: { bg: 'warningTint', fg: 'text' },
  success: { bg: 'success', fg: 'onSolid' },
  ink: { bg: 'ink', fg: 'onInk' },
  error: { bg: 'errorTint', fg: 'errorText' },
  seated: { bg: 'card', fg: 'text', ring: 'primary' },
  soft: { bg: 'successTint', fg: 'successText' },
  off: { bg: 'fill', fg: 'hint' },
};

// The square at the left of a row: a table's number (coloured by its state) or an icon.
//   tone  plain, primary, warning, success, ink, error, seated
export function Tile({ text, icon, tone = 'plain', size = 48, iconSize = 24 }) {
  const t = useTheme();
  const look = TILE[tone] ?? TILE.plain;
  const grown = Math.max(size, t.size(size));
  // Tiles in a list are all as wide, so the names beside them start at one line: a label of up to six
  // characters (T1, T10, T6.1, VIP1) fits by getting smaller; only a longer one (T7 + T6) widens it.
  const long = String(text ?? '').length;
  const words = size >= 56 && long <= 4 ? 22 : long <= 4 ? 17 : long <= 5 ? 15 : 13;
  return (
    <View
      style={[
        { width: long > 6 ? undefined : grown, minWidth: grown, height: grown, paddingHorizontal: long > 6 ? 8 : 0, borderRadius: Math.round(grown / 3), alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[look.bg] },
        look.ring ? { borderWidth: 2.5, borderColor: t.c[look.ring] } : t.outline,
      ]}
    >
      {icon ? (
        <Icon name={icon} size={iconSize} color={look.fg} />
      ) : (
        <Txt size={words} weight={700} color={look.fg} tabular numberOfLines={1} allowFontScaling={false}>
          {text}
        </Txt>
      )}
    </View>
  );
}

// A coloured dot with words: what state something is in. The words are always there.
export const DOT = { neutral: 'textSecondary', primary: 'primary', warning: 'warning', success: 'success', error: 'error', ink: 'ink' };
export const WORD = { neutral: 'textSecondary', primary: 'orangeInk', warning: 'warningText', success: 'successText', error: 'errorText', ink: 'text' };
export function Dot({ tone = 'neutral', size = 8, style }) {
  const t = useTheme();
  return <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.c[DOT[tone] ?? tone] }, style]} />;
}
export function StateWord({ tone = 'neutral', children, style, icon }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 7 }, style]}>
      {icon ? <Icon name={icon} size={16} color={WORD[tone]} /> : <Dot tone={tone} />}
      <Txt size={13} weight={600} color={WORD[tone] ?? tone} style={{ flexShrink: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

// How many: a round orange number ("2" beside a dish that is in the order). quiet: grey.
export function Count({ value, quiet, small }) {
  const t = useTheme();
  const h = small ? 20 : 26;
  return (
    <View style={[{ minWidth: h, height: h, paddingHorizontal: small ? 5 : 8, borderRadius: h / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? t.c.fill2 : t.c.primary }, small ? { borderWidth: 2, borderColor: t.c.card } : null, t.outline]}>
      <Txt size={small ? 11 : 13} weight={600} color={quiet ? 'text' : 'onPrimary'} tabular allowFontScaling={false}>
        {value}
      </Txt>
    </View>
  );
}
