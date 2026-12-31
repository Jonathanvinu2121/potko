// The parts of a waiter's tablet pages (the Tab* boards; see lib/tablet): the first lines of a page,
// places as tabs across it, and the panel that stands beside a list.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, View } from 'react-native';
import { useTheme, Surface } from '../theme';
import { Enter, Press, Turn, useReducedMotion } from '../theme/motion';
import { useKeepInputVisible } from '../lib/keyboard';
import { Txt } from './Txt';
import { Glyph } from './Glyph';

// A page's name, and under it what to do on it or where you are.
//   right  at the end of the row (how many)
export function TabHead({ title, sub, right }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={24} weight={600} accessibilityRole="header" numberOfLines={1} style={{ lineHeight: Math.round(t.text(24).fontSize * 1.25), letterSpacing: -0.4 }}>
          {title}
        </Txt>
        {sub ? (
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} accessibilityLiveRegion="polite">
            {sub}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  );
}

// The head of a dialog about a table: its name on a tile, what the dialog is for, and the facts under it.
//   mark  'T4'; tint  the colour of its tile (a token)
//   sub   words, or a Txt's children
export function DialogHead({ mark, tint = 'fill', title, sub }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={[{ minWidth: 56, height: 56, paddingHorizontal: 8, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tint] }, t.outline]}>
        <Txt size={17} weight={600} numberOfLines={1}>
          {mark}
        </Txt>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={22} weight={600} accessibilityRole="header" numberOfLines={2} style={{ lineHeight: Math.round(t.text(22).fontSize * 1.25), letterSpacing: -0.3 }}>
          {title}
        </Txt>
        {sub ? (
          <Txt size={13} weight={500} color="textSecondary" tabular>
            {sub}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

// The bar with a page's buttons, under everything else on it.
export function FootBar({ children }) {
  const t = useTheme();
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20, backgroundColor: t.c.card }, t.lift, t.outline]}>{children}</View>;
}

// The state of an order in words with a dot before them: Not sent yet, Sent to kitchen. 26 high.
const STATES = { warning: ['warningTint', 'warningText'], success: ['successTint', 'successText'], primary: ['primaryTint', 'orangeInk'], error: ['errorTint', 'errorText'], neutral: ['fill', 'textSecondary'] };
export function StatePill({ label, tone = 'neutral', big }) {
  const t = useTheme();
  const [bg, ink] = STATES[tone];
  return (
    <View accessibilityLiveRegion="polite" style={[{ minHeight: big ? 30 : 26, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: big ? 12 : 10, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline]}>
      <View style={{ width: big ? 7 : 6, height: big ? 7 : 6, borderRadius: 4, backgroundColor: t.c[ink] }} />
      <Txt size={big ? 13 : 12} weight={600} color={ink} numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}

// Places as equal tabs across the page, a number after each name, and an orange line under the open one
// (the dining areas and how many tables are free there). More than fit: the row scrolls.
//   tabs  [{ value, label, count, said }]
export function PlaceTabs({ tabs, value, onChange, label, style }) {
  const t = useTheme();
  const row = useRef(null);
  const at = useRef({});
  const crowded = tabs.length > 5;
  useEffect(() => {
    const x = at.current[value];
    if (crowded && x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - 120), animated: true });
  }, [value, crowded]);
  const line = { borderBottomWidth: 1, borderBottomColor: t.c.rule };
  const list = tabs.map((tab) => {
    const on = tab.value === value;
    return (
      <Press
        key={String(tab.value)}
        scale={0.98}
        onPress={() => onChange(tab.value)}
        onLayout={(e) => {
          at.current[tab.value] = e.nativeEvent.layout.x;
        }}
        accessibilityRole="tab"
        accessibilityLabel={tab.said ?? tab.label}
        accessibilityState={{ selected: on }}
        aria-selected={on}
        style={({ pressed }) => [
          { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: -1, borderBottomWidth: 3, borderBottomColor: on ? t.c.primary : 'transparent', opacity: pressed ? 0.6 : 1 },
          crowded ? { minWidth: 150, paddingHorizontal: 16 } : { flex: 1, minWidth: 0, paddingHorizontal: 6 },
        ]}
      >
        <Txt size={15} weight={on ? 600 : 500} color={on ? 'text' : 'textSecondary'} numberOfLines={1} style={{ flexShrink: 1 }}>
          {tab.label}
        </Txt>
        {tab.count == null ? null : (
          <View style={[{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }, t.outline]}>
            <Txt size={11} weight={600} color="textSecondary" tabular allowFontScaling={false}>
              {tab.count}
            </Txt>
          </View>
        )}
      </Press>
    );
  });
  if (!crowded) return <View accessibilityRole="tablist" accessibilityLabel={label} style={[{ flexDirection: 'row' }, line, style]}>{list}</View>;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" ref={row} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label} style={[{ flexGrow: 0 }, line, style]} contentContainerStyle={{ flexGrow: 1 }}>
      {list}
    </ScrollView>
  );
}

// Filters over a list, round, a coloured line under each word (Orders, Bills). 40 high.
//   options  [{ value, label, count, line, said }]   line  the colour of its line (a theme colour)
export function LinePills({ options, value, onChange, label, style }) {
  const t = useTheme();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label} style={[{ flexGrow: 0 }, style]} contentContainerStyle={{ gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="tab"
            accessibilityLabel={o.said ?? `${o.label}, ${o.count}`}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            style={({ pressed }) => [{ minHeight: 40, justifyContent: 'center', gap: 3, paddingHorizontal: 14, borderRadius: 999, backgroundColor: on ? t.c.ink : pressed ? t.c.fill : t.c.card }, on ? null : t.edge, t.outline]}
          >
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Txt size={13} weight={on ? 600 : 500} color={on ? 'onInk' : 'text'}>
                {o.label}
              </Txt>
              {o.count == null ? null : (
                <Txt size={13} weight={on ? 500 : 600} color={on ? 'onInk' : 'textSecondary'} tabular style={on ? { opacity: 0.7 } : null}>
                  {o.count}
                </Txt>
              )}
            </View>
            {o.line ? <View style={{ height: 3, borderRadius: 2, backgroundColor: t.c[on && o.line === 'quietLine' ? 'headMuted' : o.line] }} /> : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const RAIL = 80; // a folded list: tiles 76 wide

// A list with a panel beside it (Orders, Ready, Bills), each scrolling on its own. With the keyboard up
// there is no height left for the panel: the list takes the page. The panel is only out of sight then,
// so a dialog it has opened (a note being typed for a cancel request) stays open.
//   panel     draws the panel, given its width; none: the list alone
//   width     how wide the panel is on a lying tablet; on a narrower page it takes half of it
//   fold      { folded, onFold, rail, what }: a round button on the panel's edge folds the list into a
//             narrow row of tiles (drawn by rail), and the panel takes the rest of the page (Bills)
//   children  draws the list, given how many cards fit beside each other
export function TabColumns({ panel, width = 412, gap = 16, fold, style, children }) {
  const t = useTheme();
  const [box, setBox] = useState(null);
  const low = !!box && box.height < 300;
  const folded = !!fold?.folded && !!panel && !low;
  const side = panel && box ? (folded ? box.width - RAIL - gap : Math.min(width, Math.round(box.width * 0.52))) : 0;
  const left = box ? box.width - (side && !low ? side + gap : 0) : 0;
  return (
    <View
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setBox((was) => (was && Math.abs(was.width - w) < 1 && Math.abs(was.height - h) < 1 ? was : { width: w, height: h }));
      }}
      style={[{ flex: 1, minHeight: 0, flexDirection: 'row', gap, marginTop: 14 }, style]}
    >
      <ScrollView key={folded ? 'rail' : 'list'} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ padding: 2, paddingBottom: 12 }}>
        {!box ? null : folded ? fold.rail() : children(left >= 560 ? 2 : 1)}
      </ScrollView>
      {side ? (
        <View style={{ width: side, flexDirection: 'row', display: low ? 'none' : 'flex' }}>
          {panel(side)}
          {!fold ? null : <Press
            onPress={fold.onFold}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{ expanded: !folded }}
            accessibilityLabel={`${folded ? 'Show' : 'Fold'} ${fold.what}`}
            style={({ pressed }) => [
              { position: 'absolute', left: -gap / 2 - 17, top: 18, width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: t.c.panel, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.primaryPressed : t.c.primary },
              t.name === 'light' ? { boxShadow: '0px 4px 10px rgba(244, 102, 27, 0.30)' } : null,
            ]}
          >
            <Turn on={!folded}>
              <Glyph name="chevrons-right" size={14} color="onPrimary" />
            </Turn>
          </Press>}
        </View>
      ) : null}
    </View>
  );
}

// Cards side by side, those of one row equally high.
export function CardGrid({ items, columns, gap = 10, render }) {
  const rows = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={{ gap }}>
      {rows.map((row) => (
        <View key={row[0].key ?? row[0].id} style={{ flexDirection: 'row', gap }}>
          {row.map((item) => (
            <View key={item.key ?? item.id} style={{ flex: 1, minWidth: 0 }}>
              {render(item)}
            </View>
          ))}
          {row.length < columns ? <View style={{ flex: columns - row.length, marginLeft: gap * (columns - row.length - 1) }} /> : null}
        </View>
      ))}
    </View>
  );
}

// Cards of unlike heights in columns, read across: the first two side by side, the third under the first.
export function CardColumns({ items, columns, gap = 12, render }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      {Array.from({ length: columns }, (_, c) => (
        <View key={c} style={{ flex: 1, minWidth: 0, gap }}>
          {items.filter((_item, i) => i % columns === c).map((item) => (
            <View key={item.id}>{render(item)}</View>
          ))}
        </View>
      ))}
    </View>
  );
}

// How far along something is: an orange bar 6 high that grows to its new length in 0.25 s.
//   part  0 to 1
export function Progress({ part, label, tone = 'primary', style }) {
  const t = useTheme();
  const still = useReducedMotion();
  const at = Math.max(0, Math.min(1, part));
  const v = useRef(new Animated.Value(at)).current;
  useEffect(() => {
    if (still) v.setValue(at);
    else Animated.timing(v, { toValue: at, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [at, still, v]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(at * 100) }}
      style={[{ height: 6, borderRadius: 3, backgroundColor: t.c.track, overflow: 'hidden' }, t.outline, style]}
    >
      <Animated.View style={{ height: '100%', borderRadius: 3, backgroundColor: t.c[tone], width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

// The round red cross of a panel and of every dialog.
export function Cross({ onPress, label = 'Close', style }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.errorLine : t.c.errorTint }, t.outline, style]}>
      <Glyph name="close" size={14} color="errorText" stroke={2.2} />
    </Press>
  );
}

// The white panel beside a list: its name with a way to close it, what it shows, which scrolls on its
// own, and its buttons always in reach at the foot.
//   head   in place of the name (a name of its own drawing, a badge); headStyle  its row, when it is not one
//   note   between what it shows and its buttons (the totals)
//   pad    the space round what it shows
export function SidePanel({ title, head, headStyle, onClose, closeLabel = 'Close preview', width, note, foot, pad = 16, style, children }) {
  const t = useTheme();
  const keepVisible = useKeepInputVisible();
  return (
    <Enter from="right" style={{ width, minHeight: 0 }}>
      <View
        accessibilityLabel={title}
        style={[
          { flex: 1, borderRadius: 22, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, overflow: 'hidden' },
          t.name === 'light' ? { boxShadow: '0px 12px 32px rgba(24, 24, 27, 0.10)' } : null,
          t.outline,
          style,
        ]}
      >
        <Surface.Provider value="card">
          {title || head ? (
            <View style={{ minHeight: 67, flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 13, paddingBottom: 13, paddingLeft: 20, paddingRight: 16, borderBottomWidth: 1, borderBottomColor: t.c.line, ...headStyle }}>
              {head ?? (
                <Txt size={15} weight={600} color="textSecondary" style={{ flex: 1 }}>
                  {title}
                </Txt>
              )}
              {onClose ? <Cross onPress={onClose} label={closeLabel} /> : null}
            </View>
          ) : null}
          <ScrollView {...keepVisible} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ padding: pad }}>
            {children}
          </ScrollView>
          {note}
          {foot ? <View style={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 17, borderTopWidth: 1, borderTopColor: t.c.line }}>{foot}</View> : null}
        </Surface.Provider>
      </View>
    </Enter>
  );
}
