// Small pieces the POTKO Restaurant POS design repeats on many pages.
import { useRef } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme, fonts } from '../theme';
import { Txt } from './Txt';
import { Glyph, HIDDEN } from './Glyph';

// The round white button with an orange arrow at the end of a card: it opens what the card is about.
// Drawn only; the card itself is what is touched.
export function ArrowDot({ size = 30 }) {
  const t = useTheme();
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.card }, t.edge]}>
      <Glyph name="arrow-right" size={14} color="primary" stroke={2.4} />
    </View>
  );
}

// A rounded square with a drawing (or a few letters) in it, at the start of a card.
//   glyph, color   the drawing and its colour; text  letters instead (T5)
//   tone           the square's colour
export function IconTile({ glyph, glyphSize, color = 'primary', text, tone = 'primaryTint', size = 48, radius = 14, stroke }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tone] ?? tone }}>
      {text ? (
        <Txt size={14} weight={600} numberOfLines={1} allowFontScaling={false}>
          {text}
        </Txt>
      ) : (
        <Glyph name={glyph} size={glyphSize ?? Math.round(size * 0.46)} color={color} stroke={stroke} />
      )}
    </View>
  );
}

// A short upright line between two parts of a row.
export function Rule({ height = 40 }) {
  const t = useTheme();
  return <View style={{ width: 1, height, backgroundColor: t.c.rule }} />;
}

// Choices in a grey groove, each word with a short coloured bar under it (All 6, Free 2…). The
// chosen one stands out in white.
//   options  [{ value, label, line, said? }]: line is the colour (a token) of the bar
//   scroll   the row scrolls sideways instead of sharing the width (many choices)
//   ink      the colour of the words that are not chosen
export function Segments({ options, value, onChange, scroll, ink = 'textSecondary' }) {
  const t = useTheme();
  const row = (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: 14, backgroundColor: t.c.track }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityLabel={option.said ?? option.label}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [
              { flexGrow: scroll ? 0 : 1, height: 36, paddingHorizontal: scroll ? 12 : 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
              on ? [{ backgroundColor: t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null, t.outline] : pressed ? { backgroundColor: t.c.fill2 } : null,
            ]}
          >
            <View style={{ gap: 3 }}>
              <Txt size={13} weight={on ? 600 : 500} color={on ? 'text' : ink} numberOfLines={1} allowFontScaling={false}>
                {option.label}
              </Txt>
              <View style={{ height: 3, borderRadius: 2, backgroundColor: t.c[option.line] ?? option.line }} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scroll) return row;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
      {row}
    </ScrollView>
  );
}

// A short code in capitals: a dish's Item ID (ITM-004) on grey, a category's (BRD) in an orange ring.
export function CodeChip({ code, tone = 'grey' }) {
  const t = useTheme();
  if (!code) return null;
  const ring = tone === 'peach';
  return (
    <View style={[{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: ring ? 7 : 8, paddingVertical: ring ? 1 : 3 }, ring ? { borderWidth: 1, borderColor: t.c.primaryEdge } : { backgroundColor: t.c.line }]}>
      <Txt size={10.5} weight={600} color={ring ? 'orangeInk' : 'textSecondary'} numberOfLines={1} allowFontScaling={false} style={{ textTransform: 'uppercase' }}>
        {code}
      </Txt>
    </View>
  );
}

// The faint peach light in the far corner of a card (a category of the menu). It fills its card,
// which must clip it (overflow hidden).
let washes = 0;
export function Wash({ color }) {
  const t = useTheme();
  const id = useRef(`wash-${(washes += 1)}`).current;
  if (t.name === 'contrast') return null;
  return (
    <Svg width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none" {...HIDDEN}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0.55" stopColor={t.c.card} />
          <Stop offset="1" stopColor={color ?? t.c.cardWash} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

// A choice that turns peach with an orange ring when chosen: a discount (10%), a way to pay (Cash,
// with its drawing above the word), the way one part of a bill is paid. One of a group, so screen
// readers hear a radio button; it shares the row's width with the others.
//   glyph   a drawing above the word: a tile 76 high, three to a row
//   pill    round ends, 36 high (44 to the finger), five to a row; otherwise a box 46 high, three to a row
export function Pick({ label, glyph, selected, onPress, pill, disabled, style }) {
  const t = useTheme();
  const strong = t.name === 'contrast';
  const ring = selected ? { borderWidth: strong ? 3 : 2, borderColor: strong ? t.c.ink : t.c.primary } : (t.outline ?? { borderWidth: 1, borderColor: t.c.cardLine });
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={pill ? { top: 4, bottom: 4 } : undefined}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!selected, disabled: !!disabled }}
      aria-checked={!!selected}
      style={({ pressed }) => [
        {
          flexGrow: 1,
          flexBasis: pill ? 56 : '30%',
          minHeight: glyph ? 76 : pill ? 36 : 46,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingHorizontal: 8,
          borderRadius: glyph ? 18 : pill ? t.radius.pill : t.radius.tile,
          backgroundColor: selected ? t.c.primaryTint : pressed ? t.c.fill : t.c.card,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        ring,
        style,
      ]}
    >
      {glyph ? <Glyph name={glyph} size={22} color={selected ? 'primary' : 'text'} /> : null}
      <Txt size={pill ? 13 : 14} weight={pill && !selected ? 500 : 600} color={selected ? 'orangeInk' : 'text'} center tabular={pill}>
        {label}
      </Txt>
    </Pressable>
  );
}

// A field for an amount of money. The figure is typed without the rupee sign; onChangeText gets
// digits and a point only.
//   label  what the amount is: read out, and written at the left of a `bold` field
//   bold   white with an orange ring, the figure large at the right (the next part of a split bill);
//          otherwise grey, ₹ then the figure (Other amount)
//   error  the amount cannot be taken: the ring turns red
export function MoneyField({ value, onChangeText, label, placeholder, bold, error }) {
  const t = useTheme();
  const strong = t.name === 'contrast';
  const ring = bold ? { borderWidth: 2, borderColor: error ? t.c.error : strong ? t.c.ink : t.c.primary } : error ? { borderWidth: 1.5, borderColor: t.c.error } : t.outline;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: bold ? 6 : 8, minHeight: bold ? 56 : 48, paddingHorizontal: bold ? 16 : 14, borderRadius: bold ? 16 : 14, backgroundColor: bold ? t.c.card : t.c.fill }, ring]}>
      <Txt size={bold ? 13 : 14} weight={bold ? 500 : 600} color="textSecondary">
        {bold ? label : '₹'}
      </Txt>
      <TextInput
        value={bold ? (value ? `₹${value}` : '') : value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9.]/g, ''))}
        placeholder={placeholder}
        placeholderTextColor={t.c.textSecondary}
        keyboardType="decimal-pad"
        maxLength={10}
        accessibilityLabel={label}
        aria-invalid={!!error}
        style={{ flex: 1, minWidth: 0, minHeight: 44, textAlign: bold ? 'right' : 'left', fontFamily: fonts[bold ? 600 : 400], fontSize: t.text(bold ? 20 : 16).fontSize, color: t.c.text, ...Platform.select({ web: { outlineStyle: 'none' } }) }}
      />
    </View>
  );
}
