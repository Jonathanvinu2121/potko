// Small pieces the POTKO Restaurant POS design repeats on many pages.
import { Children, useEffect, useRef } from 'react';
import { Platform, ScrollView, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme, fonts } from '../theme';
import { Press } from '../theme/motion';
import { useTablet } from '../lib/tablet';
import { Txt } from './Txt';
import { Glyph, HIDDEN } from './Glyph';

// The round white button with an orange arrow at the end of a card: it opens what the card is about.
// Drawn only; the card itself is what is touched.
export function ArrowDot({ size = 30, on }) {
  const t = useTheme();
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.card }, on ? null : t.edge]}>
      <Glyph name="arrow-right" size={14} color={on ? 'onPrimary' : 'primary'} stroke={2.4} />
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
//   options  [{ value, label, line, said? }]: line is the colour (a token) of the bar; no line, no bar
//            (the tabs of a profile: Overview | Role & Access | Activity)
//   scroll   the row scrolls sideways inside its groove instead of sharing the width (many choices);
//            the chosen one is always brought into view
//   fit      each part grows from the width of its words instead of all being as wide
//   ink      the colour of the words that are not chosen
export function Segments({ options, value, onChange, scroll, fit, tall, ink = 'textSecondary' }) {
  const t = useTheme();
  const short = !!useTablet(); // the words are far apart there, and every bar is as long
  const strip = useRef(null);
  const at = useRef({}); // where each part of a scrolling row stands
  const room = useRef(0);
  const show = (moving) => {
    const me = at.current[value];
    if (me && room.current) strip.current?.scrollTo({ x: Math.max(0, me.x - (room.current - me.width) / 2), animated: moving });
  };
  useEffect(() => {
    if (scroll) show(true);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const groove = { borderRadius: tall ? 16 : 14, backgroundColor: t.c.track };
  const row = (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', gap: 2, padding: 4 }, scroll ? null : groove]}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            onLayout={scroll ? (e) => { at.current[option.value] = e.nativeEvent.layout; if (on) show(false); } : undefined}
            accessibilityRole="tab"
            accessibilityLabel={option.said ?? option.label}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [
              { height: tall ? (short ? 44 : 40) : 36, paddingHorizontal: scroll ? 12 : 6, borderRadius: tall ? 12 : 10, alignItems: 'center', justifyContent: 'center' },
              // Sharing the width: every choice the same width, as on the boards.
              scroll ? null : fit ? { flexGrow: 1 } : { flex: 1, minWidth: 0 },
              on ? [{ backgroundColor: t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null, t.outline] : pressed ? { backgroundColor: t.c.fill2 } : null,
            ]}
          >
            <View style={{ gap: 3 }}>
              <Txt size={tall ? (short ? 15 : 14) : 13} weight={on ? 600 : 500} color={on ? 'text' : ink} numberOfLines={1} allowFontScaling={false}>
                {option.label}
              </Txt>
              {option.line ? <View style={{ height: 3, borderRadius: 2, backgroundColor: t.c[option.line] ?? option.line, ...(short ? { width: 32, alignSelf: 'center' } : null) }} /> : null}
            </View>
          </Press>
        );
      })}
    </View>
  );
  if (!scroll) return row;
  return (
    <View onLayout={(e) => { room.current = e.nativeEvent.layout.width; show(false); }} style={[groove, { overflow: 'hidden' }]}>
      <ScrollView keyboardShouldPersistTaps="handled" ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
        {row}
      </ScrollView>
    </View>
  );
}

// Two halves of one page side by side in a grey groove (Bills | Approvals): a drawing and a word
// each, the chosen one in white with its drawing in orange, and a red count when something waits.
//   options  [{ value, label, glyph, badge }]
export function PageSwitch({ options, value, onChange, label }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: t.c.track }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityLabel={option.badge ? `${option.label}, ${option.badge} waiting` : option.label}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            style={({ pressed }) => [
              { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8, borderRadius: 12 },
              on ? [{ backgroundColor: t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null, t.outline] : pressed ? { backgroundColor: t.c.fill2 } : null,
            ]}
          >
            {option.glyph ? <Glyph name={option.glyph} size={18} color={on ? 'primary' : 'textSecondary'} /> : null}
            <Txt size={14} weight={on ? 600 : 500} color={on ? 'text' : 'textSecondary'} numberOfLines={1}>
              {option.label}
            </Txt>
            {option.badge ? (
              <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.name === 'dark' ? t.c.tabRed : t.c.errorText }}>
                <Txt size={11} weight={600} color="onError" tabular allowFontScaling={false}>
                  {option.badge}
                </Txt>
              </View>
            ) : null}
          </Press>
        );
      })}
    </View>
  );
}

// Ways to see one page, as small drawings in a grey groove (the floor plan or a list). The chosen
// one stands out in white, its drawing in orange.
//   options  [{ value, glyph, label }]
export function ViewToggle({ options, value, onChange, label = 'View' }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2, padding: 4, borderRadius: 12, backgroundColor: t.c.track }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: on }}
            aria-checked={on}
            hitSlop={{ top: 6, bottom: 6, left: 1, right: 1 }}
            style={({ pressed }) => [
              { width: 36, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
              on ? [{ backgroundColor: t.c.card }, t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null, t.outline] : pressed ? { backgroundColor: t.c.fill2 } : null,
            ]}
          >
            <Glyph name={option.glyph} size={17} color={on ? 'primary' : 'textSecondary'} />
          </Press>
        );
      })}
    </View>
  );
}

// A short code in capitals: a dish's Item ID (ITM-004) on grey, a category's (BRD) in an orange ring.
export function CodeChip({ code, tone = 'grey' }) {
  const t = useTheme();
  if (!code) return null;
  const ring = tone === 'peach';
  return (
    <View style={[{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: ring ? 7 : 8, paddingVertical: ring ? 1 : 3 }, ring ? { borderWidth: 1, borderColor: t.c.primaryEdge } : { backgroundColor: t.c.track }]}>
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

// A white card of rows with a fine line between them: the setup lists and the profile cards.
export function ListCard({ children, style }) {
  const t = useTheme();
  return (
    <View style={[{ borderRadius: t.radius.list, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline, style]}>
      {Children.toArray(children).map((row, i) => (
        <View key={row.key ?? i} style={i ? { borderTopWidth: 1, borderTopColor: t.c.line } : null}>
          {row}
        </View>
      ))}
    </View>
  );
}

// The heading of a group on the setup pages: a small peach square with its drawing, the name, and a
// count at the right (Ground Floor; Main Hall, 10 tables).
export function TileHead({ glyph, title, right }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={right ? `${title}, ${right}` : title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
      <IconTile glyph={glyph} glyphSize={17} size={30} radius={9} />
      <Txt size={15} weight={600} numberOfLines={1} style={{ flex: 1 }}>
        {title}
      </Txt>
      {right ? (
        <Txt size={12} weight={500} color="textSecondary">
          {right}
        </Txt>
      ) : null}
    </View>
  );
}

// A choice that turns peach with an orange ring when chosen: a discount (10%), a way to pay (Cash,
// with its drawing above the word), the way one part of a bill is paid. One of a group, so screen
// readers hear a radio button; it shares the row's width with the others.
//   glyph   a drawing above the word: a tile 76 high, three to a row
//   pill    round ends, 36 high (44 to the finger), five to a row; otherwise a box 46 high, three to a row
//   hug     round ends, 38 high and only as wide as its word (the staff form's roles and limits)
//   lead    a small drawing before the word (Custom, with a pencil)
//   multi   one of several that can all be chosen (tables): read as a tick box
export function Pick({ label, glyph, lead, selected, onPress, pill, hug, multi, disabled, style }) {
  const t = useTheme();
  const strong = t.name === 'contrast';
  const ring = selected ? { borderWidth: strong ? 3 : 2, borderColor: strong ? t.c.ink : t.c.primary } : (t.outline ?? { borderWidth: 1, borderColor: t.c.cardLine });
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      hitSlop={pill ? { top: 4, bottom: 4 } : undefined}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={{ checked: !!selected, disabled: !!disabled }}
      aria-checked={!!selected}
      style={({ pressed }) => [
        {
          flexGrow: hug ? 0 : 1,
          flexBasis: hug ? 'auto' : pill ? 56 : '30%',
          minHeight: glyph ? 76 : hug ? 38 : pill ? 36 : 46,
          flexDirection: lead ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingLeft: hug ? (lead ? 11 : 14) : 8,
          paddingRight: hug ? 14 : 8,
          borderRadius: glyph ? 18 : pill || hug ? t.radius.pill : t.radius.tile,
          backgroundColor: selected ? t.c.primaryTint : pressed ? t.c.fill : t.c.card,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        ring,
        style,
      ]}
    >
      {glyph ? <Glyph name={glyph} size={22} color={selected ? 'primary' : 'text'} /> : null}
      {lead ? <Glyph name={lead} size={15} color={selected ? 'primary' : 'text'} /> : null}
      <Txt size={pill || hug ? 13 : 14} weight={pill && !selected ? 500 : 600} color={selected ? 'orangeInk' : 'text'} center tabular={pill}>
        {label}
      </Txt>
    </Press>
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
