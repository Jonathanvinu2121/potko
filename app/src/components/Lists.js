// List pieces used across the screens: a search box, a row for action sheets and menus, tick boxes
// and radio cards, a labelled line of a bill, tabs and filters.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useTheme, useSurface, fonts } from '../theme';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { IconTile } from './Picture';
import { Count } from './Rows';

//   filter  { on, onPress }: a button at its end that opens the filters; `on` says how many are set
//   short   a shorter hint for when the whole one would not fit
export function SearchField({ value, onChangeText, placeholder = 'Search', short, style, autoFocus, label, filter }) {
  const t = useTheme();
  const onCard = useSurface() === 'card';
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 380; // a little less space around the words on a narrow phone
  const [room, setRoom] = useState(0); // how wide the words may be
  // 17 when the hint fits, else 15, else the shorter hint: it is never cut.
  const fits = (words, size) => !room || words.length * t.text(size).fontSize * fontScale * 0.5 <= room;
  const [hint, size] = fits(placeholder, 17) ? [placeholder, 17] : fits(placeholder, 15) || !short ? [placeholder, 15] : [short, 15];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: narrow ? 10 : 12, minHeight: t.d.control, paddingLeft: narrow ? 14 : 16, paddingRight: 6, borderRadius: t.radius.control, backgroundColor: onCard ? t.c.fill : t.c.card }, onCard ? null : t.lift, t.outline, style]}>
      <Icon name="magnify" size={22} color="textSecondary" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={hint}
        placeholderTextColor={t.c.hint}
        accessibilityLabel={label ?? placeholder}
        onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: t.d.control, fontFamily: fonts[400], fontSize: t.text(size).fontSize, color: t.c.text, ...Platform.select({ web: { outlineStyle: 'none' } }) }}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={20} color="textSecondary" />
        </Pressable>
      ) : null}
      {filter ? (
        <>
          <View style={{ width: 1, height: 24, marginHorizontal: -4, backgroundColor: t.c.fill2 }} />
          <Pressable
            onPress={filter.onPress}
            accessibilityRole="button"
            accessibilityLabel={filter.on ? `Filter, ${filter.on} on` : 'Filter'}
            style={({ pressed }) => ({ width: 48, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <View style={[{ width: 44, height: 38, borderRadius: t.radius.small, alignItems: 'center', justifyContent: 'center', backgroundColor: filter.on ? t.c.ink : t.c.primaryTint }, t.outline]}>
              <Icon name="filter-outline" size={22} color={filter.on ? 'onInk' : 'text'} />
            </View>
            {filter.on ? (
              <View style={{ position: 'absolute', right: -2, top: -3, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary, borderWidth: 1.5, borderColor: onCard ? t.c.fill : t.c.card }}>
                <Txt size={13} weight={700} color="onPrimary" tabular allowFontScaling={false} style={{ lineHeight: 17 }}>
                  {filter.on}
                </Txt>
              </View>
            ) : null}
          </Pressable>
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
    <Pressable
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
    </Pressable>
  );
}

// A row with a tick box. The whole row is the box.
//   left  something between the box and the words
export function Check({ label, sub, checked, onChange, disabled, left, right }) {
  const t = useTheme();
  return (
    <Pressable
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
    </Pressable>
  );
}

export function Box({ checked, round, disabled }) {
  const t = useTheme();
  if (round) {
    return <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: checked ? 8 : 2, borderColor: checked ? t.c.ink : t.c.off, backgroundColor: checked ? t.c.card : 'transparent' }} />;
  }
  const fill = disabled ? t.c.off : t.c.success;
  return (
    <View style={{ width: 26, height: 26, borderRadius: 9, borderWidth: 2, borderColor: checked ? fill : t.c.off, backgroundColor: checked ? fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {checked ? <Icon name="check-bold" size={16} color="onSolid" /> : null}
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
      <Pressable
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
      </Pressable>
      {selected && children ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>{children}</View> : null}
    </View>
  );
}

// "Label ............ value" as on a bill. `strong` is the total line, `huge` the total of a receipt.
export function Line({ label, value, strong, huge, tone = 'text', muted }) {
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
export function Tabs({ options, value, onChange, underline, choice, style }) {
  const t = useTheme();
  const { fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const px = t.text(15).fontSize * Math.min(fontScale, 2) * 0.56;
  const need = options.reduce((w, o) => w + String(o.label).length * px + (o.badge ? 30 : 0) + (o.icon ? 24 : 0) + 16, 8);
  const narrow = room > 0 && need > room; // the whole words would not fit
  if (underline) return <WordTabs options={options} value={value} onChange={onChange} style={style} />;
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} accessibilityRole={choice ? 'radiogroup' : 'tablist'} style={[{ flexDirection: 'row', padding: 4, borderRadius: t.radius.control, backgroundColor: t.c.fill }, t.outline, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole={choice ? 'radio' : 'tab'}
            accessibilityLabel={`${option.label}${option.badge ? `, ${option.badge}` : ''}`}
            accessibilityState={choice ? { checked: selected } : { selected }}
            aria-selected={choice ? undefined : selected}
            aria-checked={choice ? selected : undefined}
            style={({ pressed }) => [
              { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 44, minHeight: Math.max(44, t.d.control - 8), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: narrow ? 4 : 6, paddingHorizontal: narrow ? 4 : 6, borderRadius: t.radius.control - 4, opacity: pressed ? 0.75 : 1 },
              selected ? { backgroundColor: t.c.card, ...(t.name === 'contrast' ? { borderWidth: 2, borderColor: t.c.ink } : { boxShadow: `0px 1px 3px ${t.c.shadow}` }) } : null,
            ]}
          >
            {option.icon ? <Icon name={option.icon} size={18} color={selected ? 'text' : 'textSecondary'} /> : null}
            <Txt size={15} weight={600} color={selected ? 'text' : 'textSecondary'} numberOfLines={1} allowFontScaling={false} style={{ flexShrink: 1 }}>
              {(narrow && option.short) || option.label}
            </Txt>
            {option.badge ? <Count value={option.badge} small quiet={!selected && !option.alert} /> : null}
          </Pressable>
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
      contentContainerStyle={{ paddingHorizontal: edge - 7 }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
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
            style={({ pressed }) => ({ minHeight: 44, minWidth: 44, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Txt size={15} weight={600} color={selected ? 'text' : option.disabled ? 'hint' : 'textSecondary'} numberOfLines={1} allowFontScaling={false}>
              {option.label}
            </Txt>
            <View style={{ position: 'absolute', left: 11, right: 11, bottom: 4, height: 3, borderRadius: 2, backgroundColor: selected ? t.c.primary : 'transparent' }} />
          </Pressable>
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
