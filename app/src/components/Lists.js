// List pieces used across the screens: a search box, a row for action sheets and menus, tick boxes
// and radio cards, a labelled line of a bill, tabs and filters.
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useTheme, useSurface, fonts } from '../theme';
import { Press } from '../theme/motion';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { Glyph } from './Glyph';
import { IconTile } from './Picture';
import { Count } from './Rows';

//   filter  { on, onPress }: a button at its end that opens the filters; `on` says how many are set.
//           Without one the field is a little lower (52) and less round.
//   short   a shorter hint for when the whole one would not fit
export function SearchField({ value, onChangeText, placeholder = 'Search', short, style, autoFocus, label, filter }) {
  const t = useTheme();
  const onCard = useSurface() === 'card';
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 380; // a little less space around the words on a narrow phone
  const [room, setRoom] = useState(0); // how wide the words may be
  // The hint, or the shorter one where it would not fit: it is never cut.
  const fits = (words) => !room || words.length * t.text(14).fontSize * fontScale * 0.52 <= room;
  const hint = fits(placeholder) || !short ? placeholder : short;
  const size = 15;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: filter ? 54 : 52, paddingLeft: narrow ? 14 : 16, paddingRight: filter ? 6 : 16, paddingVertical: 6, borderRadius: filter ? 18 : 16, backgroundColor: onCard ? t.c.fill : t.c.card }, onCard ? null : [t.edge, t.name === 'light' ? { boxShadow: '0px 6px 16px rgba(24, 24, 27, 0.04)' } : null], t.outline, style]}>
      <Glyph name="search" size={20} color="text" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={hint}
        placeholderTextColor={t.c.textSecondary}
        accessibilityLabel={label ?? placeholder}
        onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: 42, fontFamily: fonts[500], fontSize: t.text(value ? size : 14).fontSize, color: t.c.text, ...Platform.select({ web: { outlineStyle: 'none' } }) }}
      />
      {value ? (
        <Press scale={0.98} onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={20} color="textSecondary" />
        </Press>
      ) : null}
      {filter ? (
        <>
          <View style={{ width: 1, height: 28, backgroundColor: t.c.rule }} />
          <Press scale={0.98}
            onPress={filter.onPress}
            accessibilityRole="button"
            accessibilityLabel={filter.on ? `Filter · ${filter.on === true ? 'on' : `${filter.on} active`}` : 'Filter'}
            hitSlop={4}
            style={({ pressed }) => ({ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <View style={[{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primaryTint }, t.outline]}>
              <Glyph name="filter" size={20} color="primary" />
            </View>
            {/* How many filters are on: a small orange number on the button's corner. */}
            {filter.on ? (
              <View style={{ position: 'absolute', right: -4, top: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary, borderWidth: 2, borderColor: onCard ? t.c.fill : t.c.card }}>
                {filter.on === true ? null : (
                  <Txt size={10} weight={600} color="onPrimary" tabular allowFontScaling={false} style={{ lineHeight: 12 }}>
                    {filter.on}
                  </Txt>
                )}
              </View>
            ) : null}
          </Press>
        </>
      ) : null}
    </View>
  );
}

// One line of an action sheet or a menu: icon, title, an optional second line, an arrow.
// A disabled row stays visible and says why in its second line.
export function ActionRow({ icon, title, subtitle, tone = 'neutral', destructive, disabled, onPress, right, chevron = true, tile = true, colour: given }) {
  const t = useTheme();
  // The tone colours the icon tile only; every row title reads the same, except a destructive one.
  const colour = disabled ? 'textSecondary' : destructive ? 'error' : 'text';
  return (
    <Press scale={0.98}
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityState={{ disabled: !!disabled }}
      aria-disabled={!!disabled}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: tile ? t.d.row : 60,
        paddingVertical: 10,
        paddingHorizontal: 16,
        backgroundColor: pressed ? t.c.fill : 'transparent',
      })}
    >
      {icon ? tile ? <IconTile icon={icon} tone={destructive ? 'error' : tone} /> : <Icon name={icon} color={given ?? colour} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <H color={colour}>{title}</H>
        {subtitle ? <Small>{subtitle}</Small> : null}
      </View>
      {right}
      {chevron && onPress && !right ? <Icon name="chevron-right" size={20} color="textSecondary" /> : null}
    </Press>
  );
}

// A row with a tick box. The whole row is the box.
//   left  something between the box and the words
export function Check({ label, sub, checked, onChange, disabled, left, right }) {
  const t = useTheme();
  return (
    <Press scale={0.98}
      onPress={() => onChange(!checked)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={sub ? `${label}. ${sub}` : label}
      accessibilityState={{ checked: !!checked, disabled: !!disabled }}
      aria-checked={!!checked}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 9, paddingHorizontal: 16, backgroundColor: pressed ? t.c.fill : 'transparent' })}
    >
      <Box checked={checked} disabled={disabled} />
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <H color={disabled && !checked ? 'textSecondary' : 'text'}>{label}</H>
        {sub ? <Small>{sub}</Small> : null}
      </View>
      {right}
    </Press>
  );
}

// One choice of a few as a row of a white card (boards M12b to M12d): the round mark, a drawing when
// there is one, the choice and a line under it. What belongs to the choice (the tables to pick) opens
// under it while it is chosen.
export function RadioRow({ title, sub, glyph, selected, onPress, disabled, children }) {
  const t = useTheme();
  return (
    <View>
      <Press scale={0.98}
        onPress={onPress}
        disabled={disabled || !onPress}
        accessibilityRole="radio"
        accessibilityLabel={sub ? `${title}. ${sub}` : title}
        accessibilityState={{ checked: !!selected, disabled: !!disabled }}
        aria-checked={!!selected}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? t.c.pressed : 'transparent', opacity: disabled ? 0.5 : 1 })}
      >
        <Box round big checked={selected} />
        {glyph ? <Glyph name={glyph} size={20} color="textSecondary" /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={15} weight={600}>
            {title}
          </Txt>
          {sub ? (
            <Txt size={12} weight={500} color="textSecondary">
              {sub}
            </Txt>
          ) : null}
        </View>
      </Press>
      {selected && children ? <View style={{ gap: 10, paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View> : null}
    </View>
  );
}

// A tick box as a row of a white card (board M12a): the box, the thing and a line under it.
export function TickRow({ title, sub, checked, onChange, disabled }) {
  const t = useTheme();
  return (
    <Press scale={0.98}
      onPress={() => onChange(!checked)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      accessibilityState={{ checked: !!checked, disabled: !!disabled }}
      aria-checked={!!checked}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? t.c.pressed : 'transparent', opacity: disabled ? 0.5 : 1 })}
    >
      <Box big checked={checked} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={15} weight={600}>
          {title}
        </Txt>
        {sub ? (
          <Txt size={12} weight={500} color="textSecondary">
            {sub}
          </Txt>
        ) : null}
      </View>
    </Press>
  );
}

// The tick box itself.
//   mixed  some of what it stands for is ticked (a floor with one of its areas): a dash
//   big    24 with a soft grey edge, as in the filter sheets of the design
export function Box({ checked, mixed, round, disabled, big }) {
  const t = useTheme();
  const edge = t.name === 'contrast' ? t.c.ink : big ? t.c.floorDot : t.c.headSoft;
  const fill = disabled ? t.c.off : t.c.primary;
  const size = big ? 24 : 22;
  if (round && big) {
    // the radio of the design: a grey ring, orange with a dot in it when chosen
    return (
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: checked ? fill : edge, backgroundColor: t.c.card, alignItems: 'center', justifyContent: 'center' }}>
        {checked ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: fill }} /> : null}
      </View>
    );
  }
  if (round) {
    return <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: checked ? 7 : 1, borderColor: checked ? fill : edge, backgroundColor: t.c.card }} />;
  }
  const on = checked || mixed;
  return (
    <View style={{ width: size, height: size, borderRadius: 7, borderWidth: on ? 0 : big ? 2 : 1, borderColor: edge, backgroundColor: on ? fill : t.c.card, alignItems: 'center', justifyContent: 'center' }}>
      {checked ? <Glyph name="check" size={14} color="onPrimary" stroke={3} /> : mixed ? <Glyph name="minus" size={12} color="onPrimary" stroke={2.6} /> : null}
    </View>
  );
}

// One choice out of a few, drawn as a card with a title and a line of explanation.
export function RadioCard({ title, text, icon, selected, onPress, disabled, children }) {
  const t = useTheme();
  const surface = useSurface();
  return (
    <View
      style={[
        { borderRadius: t.radius.card, borderWidth: 2.5, borderColor: selected ? t.c.ink : t.name === 'contrast' ? t.c.line : 'transparent', backgroundColor: surface === 'card' && !selected ? t.c.fill : t.c.card, overflow: 'hidden', opacity: disabled ? 0.5 : 1 },
        surface === 'card' ? null : t.lift,
      ]}
    >
      <Press scale={0.98}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityLabel={text ? `${title}. ${text}` : title}
        accessibilityState={{ checked: !!selected, disabled: !!disabled }}
        aria-checked={!!selected}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: t.d.row - 5, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? t.c.fill : 'transparent' })}
      >
        <Box checked={selected} round />
        {icon ? <Icon name={icon} size={22} color="textSecondary" /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <H>{title}</H>
          {text ? <Small>{text}</Small> : null}
        </View>
      </Press>
      {selected && children ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>{children}</View> : null}
    </View>
  );
}

// "Label ............ value" as on a bill. `strong` is the total line, `huge` the total of a receipt.
//   soft  both sides in quiet 14 px words, 30 apart (the lines above a bill's total)
export function Line({ label, value, strong, huge, tone = 'text', muted, soft }) {
  if (soft) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
        <Txt size={14} weight={500} color={tone === 'text' ? 'textSecondary' : tone} style={{ flex: 1 }}>
          {label}
        </Txt>
        <Txt size={14} weight={500} color={tone === 'text' ? 'textSecondary' : tone} tabular numberOfLines={1}>
          {value}
        </Txt>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: huge ? 'flex-end' : 'baseline', justifyContent: 'space-between', gap: 12, paddingVertical: strong || huge ? 2 : 4 }}>
      <Txt size={strong || huge ? 17 : 15} weight={strong || huge ? 600 : 400} color={strong || huge ? 'text' : 'textSecondary'} style={{ flex: 1, ...(huge ? { paddingBottom: 6 } : null) }}>
        {label}
      </Txt>
      <Txt size={huge ? 46 : strong ? 22 : 15} weight={strong || huge ? 700 : muted ? 500 : 600} color={tone} tabular numberOfLines={1} adjustsFontSizeToFit={huge}>
        {value}
      </Txt>
    </View>
  );
}

// Tabs across the top of a screen: Payments | Approvals, Floor View | List View.
// options: [{ value, label, short?, icon?, badge? }]   short: the word used when the whole ones do not fit
//   underline  words with an orange line under the open one; the row scrolls when it is long
//   choice     it picks a setting rather than a page (screen readers hear radio buttons)
//   low        36 high choices in a 44 high groove, 14 px words (in a sheet: Percentage | Fixed amount)
export function Tabs({ options, value, onChange, underline, choice, low, style }) {
  const t = useTheme();
  const { fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const px = t.text(15).fontSize * Math.min(fontScale, 2) * 0.56;
  const need = options.reduce((w, o) => w + String(o.label).length * px + (o.badge ? 30 : 0) + (o.icon ? 24 : 0) + 16, 8);
  const narrow = room > 0 && need > room; // the whole words would not fit
  if (underline) return <WordTabs options={options} value={value} onChange={onChange} style={style} />;
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} accessibilityRole={choice ? 'radiogroup' : 'tablist'} style={[{ flexDirection: 'row', padding: 4, borderRadius: low ? t.radius.tile : t.radius.control, backgroundColor: t.c.fill }, t.outline, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Press scale={0.98}
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            hitSlop={low ? { top: 4, bottom: 4 } : undefined}
            accessibilityRole={choice ? 'radio' : 'tab'}
            accessibilityLabel={`${option.label}${option.badge ? `, ${option.badge}` : ''}`}
            accessibilityState={choice ? { checked: selected } : { selected }}
            aria-selected={choice ? undefined : selected}
            aria-checked={choice ? selected : undefined}
            style={({ pressed }) => [
              { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 44, minHeight: low ? 36 : Math.max(44, t.d.control - 8), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: narrow ? 4 : 6, paddingHorizontal: narrow ? 4 : 6, borderRadius: low ? 10 : t.radius.control - 4, opacity: pressed ? 0.75 : 1 },
              selected ? { backgroundColor: t.c.card, ...(t.name === 'contrast' ? { borderWidth: 2, borderColor: t.c.ink } : { boxShadow: `0px 1px 3px ${t.c.shadow}` }) } : null,
            ]}
          >
            {option.icon ? <Icon name={option.icon} size={18} color={selected ? 'text' : 'textSecondary'} /> : null}
            <Txt size={low ? 14 : 15} weight={600} color={selected ? 'text' : 'textSecondary'} numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1 }}>
              {(narrow && option.short) || option.label}
            </Txt>
            {option.badge ? <Count value={option.badge} small quiet={!selected && !option.alert} /> : null}
          </Press>
        );
      })}
    </View>
  );
}

// Words in a row, the open one underlined. Long rows scroll and keep the open one in view.
//   options: [{ value, label }]; onChange may be refused per option with option.disabled
export function WordTabs({ options, value, onChange, style, edge = 16 }) {
  const t = useTheme();
  const row = useRef(null);
  const at = useRef({});
  useEffect(() => {
    const x = at.current[value];
    if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - 60), animated: true });
  }, [value]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={[{ flexGrow: 0, marginHorizontal: -edge }, style]}
      contentContainerStyle={{ paddingHorizontal: edge, gap: 24 }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Press scale={0.98}
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            disabled={option.disabled}
            onLayout={(e) => {
              const x = e.nativeEvent.layout.x;
              at.current[option.value] = x;
              if (selected) row.current?.scrollTo({ x: Math.max(0, x - 60), animated: false });
            }}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled: !!option.disabled }}
            aria-selected={selected}
            hitSlop={{ top: 4, bottom: 4, left: 12, right: 12 }}
            style={({ pressed }) => ({ height: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Txt size={16} weight={600} color={selected ? 'text' : option.disabled ? 'hint' : 'textSecondary'} numberOfLines={1} allowFontScaling={false}>
              {option.label}
            </Txt>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: selected ? t.c.primary : 'transparent' }} />
          </Press>
        );
      })}
    </ScrollView>
  );
}

// A row of choice chips that scrolls sideways, flush with the edges of the page.
export function ChipRow({ children, edge = 16, style }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={[{ flexGrow: 0, marginHorizontal: -edge }, style]} contentContainerStyle={{ paddingHorizontal: edge, gap: 8 }}>
      {children}
    </ScrollView>
  );
}

// A green dot and "Online", or grey and "Offline". The word is always there.
export function Presence({ online }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: online ? t.c.online : t.c.off }} />
      <Txt size={13} weight={600} color={online ? 'successText' : 'textSecondary'}>
        {online ? 'Online' : 'Offline'}
      </Txt>
    </View>
  );
}
