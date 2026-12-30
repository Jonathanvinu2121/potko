// The parts the office's desktop pages are built from (boards A1 to A9): white panels, tables, small
// state pills, the grey groove of choices, bars, and the 42-high buttons beside a page's title.
import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph, Mark } from './Glyph';
import { EmptyState } from './EmptyState';

// A white block with its own title.
//   sub    a quiet line under the title; right  words, a pill or a link at the end of the title
//   glyph  a peach square with a drawing before the title (the tiles of the day)
export function Panel({ title, sub, glyph, right, children, style, gap = 10, pad }) {
  const t = useTheme();
  return (
    <View style={[{ paddingVertical: pad ?? 16, paddingHorizontal: pad ?? 18, gap, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline, style]}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: sub ? 'flex-start' : 'center', gap: 12 }}>
          {glyph ? <PeachTile glyph={glyph} /> : null}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt size={15} weight={600} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Txt>
            {sub ? (
              <Txt size={12} weight={500} color="textSecondary" numberOfLines={2}>
                {sub}
              </Txt>
            ) : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function PeachTile({ glyph, size = 36, radius = 10, tone = 'primaryTint', color = 'primary', mark }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tone] ?? tone }}>
      <Mark name={glyph} size={mark ?? Math.round(size / 2)} color={color} />
    </View>
  );
}

// The buttons beside a page's title and inside panels: 42 high (44 to the finger).
//   variant  'primary' | 'plain' (white with a fine edge) | 'tint' | 'danger' | 'ink'
//   small    34 high, 12 px words (in a row of a list); tall: 48 high (the foot of a panel)
export function DeskButton({ title, glyph, after, onPress, variant = 'plain', small, tall, disabled, busy, label, style }) {
  const t = useTheme();
  const look = {
    primary: { bg: t.c.primary, over: t.c.primaryPressed, ink: 'onPrimary' },
    plain: { bg: t.c.card, over: t.c.fill, ink: 'text', edge: t.c.cardLine },
    tint: { bg: t.c.primaryTint, over: t.c.primaryLine, ink: 'orangeInk', edge: t.c.primaryLine },
    danger: { bg: t.c.card, over: t.c.errorTint, ink: 'errorText', edge: t.c.errorLine },
    ink: { bg: t.c.ink, over: t.c.textMid, ink: 'onInk' },
  }[variant];
  const off = disabled || busy;
  const height = small ? 34 : tall ? 48 : 42;
  return (
    <Press
      onPress={onPress}
      disabled={off}
      hitSlop={small ? 5 : 1}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      aria-disabled={!!off}
      style={({ pressed, hovered }) => [
        {
          minHeight: height,
          paddingHorizontal: title ? (small ? 12 : 18) : 0,
          width: title ? undefined : height,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: small ? 6 : 8,
          borderRadius: small ? 10 : 14,
          borderWidth: look.edge ? 1 : 0,
          borderColor: look.edge,
          backgroundColor: disabled ? t.c.fill : pressed || hovered ? look.over : look.bg,
          opacity: busy ? 0.6 : 1,
        },
        variant === 'primary' && !small && !disabled && t.name === 'light' ? { boxShadow: '0px 8px 18px rgba(244, 102, 27, 0.24)' } : null,
        t.outline,
        style,
      ]}
    >
      {glyph ? <Mark name={glyph} size={small ? 15 : 18} color={disabled ? 'hint' : look.ink} /> : null}
      {title ? (
        <Txt size={small ? 12 : 14} weight={600} color={disabled ? 'hint' : look.ink} numberOfLines={1}>
          {title}
        </Txt>
      ) : null}
      {after ? <Mark name={after} size={small ? 14 : 16} color={disabled ? 'hint' : look.ink} /> : null}
    </Press>
  );
}

// Orange words that open something: View all.
export function DeskLink({ title, onPress, label, tone = 'link', size = 13, arrow }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="link" accessibilityLabel={label ?? title} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}>
      {({ hovered }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt size={size} weight={600} color={tone} style={{ textDecorationLine: hovered ? 'underline' : 'none' }}>
            {title}
          </Txt>
          {arrow ? <Glyph name="arrow-right" size={14} color={t.c[tone] ?? t.c.link} /> : null}
        </View>
      )}
    </Press>
  );
}

const PILLS = {
  neutral: ['fill', 'textSecondary', 'textSecondary'],
  strong: ['fill', 'text', 'text'],
  primary: ['primaryTint', 'orangeInk', 'primary'],
  success: ['successTint', 'successText', 'success'],
  error: ['errorTint', 'errorText', 'error'],
  warning: ['warningTint', 'warningText', 'warning'],
  info: ['infoTint', 'info', 'info'],
  ink: ['ink', 'onInk', 'onInk'],
};
// A state in a word or two: 24 high, 11 px. dot: a small mark before the words.
export function Pill({ label, tone = 'neutral', dot, glyph, style }) {
  const t = useTheme();
  const [bg, ink, mark] = PILLS[tone] ?? PILLS.neutral;
  return (
    <View style={[{ alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, backgroundColor: t.c[bg] }, t.outline, style]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c[mark] }} /> : null}
      {glyph ? <Glyph name={glyph} size={12} color={ink} /> : null}
      <Txt size={11} weight={600} color={ink} numberOfLines={1} tabular>
        {label}
      </Txt>
    </View>
  );
}

// Choices in a grey groove, 44 high: Top 5 | All items. line: a coloured bar under the word.
//   height  38 beside the tabs of a page, 34 in the title of a card
export function Groove({ options, value, onChange, label, style, choice, height = 44 }) {
  const t = useTheme();
  const inset = height < 40 ? 3 : 4;
  const radius = height < 36 ? 10 : height < 40 ? 12 : 14;
  return (
    <View accessibilityRole={choice ? 'radiogroup' : 'tablist'} accessibilityLabel={label} style={[{ alignSelf: 'flex-start', height, flexDirection: 'row', gap: 2, padding: inset, borderRadius: radius, backgroundColor: t.c.track }, t.outline, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole={choice ? 'radio' : 'tab'}
            accessibilityLabel={o.said ?? o.label}
            accessibilityState={choice ? { checked: on } : { selected: on }}
            {...(choice ? { 'aria-checked': on } : { 'aria-selected': on })}
            hitSlop={height < 44 ? { top: (44 - height) / 2, bottom: (44 - height) / 2 } : undefined}
            style={({ hovered }) => [
              { height: height - inset * 2, minWidth: 40, paddingHorizontal: o.label ? (height < 36 ? 11 : 14) : 10, flexDirection: 'row', gap: 7, borderRadius: radius - inset, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.card : hovered ? t.c.fill2 : 'transparent' },
              on && t.name === 'light' ? { boxShadow: '0px 2px 6px rgba(24, 24, 27, 0.08)' } : null,
              // High contrast: the chosen one is outlined; the others keep the room, so nothing shifts.
              t.outline ? [t.outline, on ? null : { borderColor: 'transparent' }] : null,
            ]}
          >
            {o.glyph ? <Glyph name={o.glyph} size={17} color={on ? 'primary' : 'textSecondary'} /> : null}
            {o.label ? (
              <View style={{ gap: 3 }}>
                <Txt size={height < 36 ? 12 : 13} weight={on || height < 36 ? 600 : 500} color={on ? 'text' : 'textMid'} numberOfLines={1} tabular>
                  {o.label}
                </Txt>
                {o.line ? <View style={{ height: 3, borderRadius: 2, backgroundColor: t.c[o.line] ?? o.line }} /> : null}
              </View>
            ) : null}
          </Press>
        );
      })}
    </View>
  );
}

// A table: a row of small capitals, then a row for each thing with a fine line above it.
//   columns  [{ key, title, width | flex, align, cell(row, index), head? }]   head: drawn instead of the title
//   onRow(row), rowLabel(row)  the whole row opens what it is about
//   dim(row)  a row that is switched off is quieter; on(row) the row that is open beside the table
export function DeskTable({ columns, rows, keyOf = (r) => r.id, onRow, rowLabel, dim, on, empty, pad = 11, label, headPad = 10, inset = 0, headFill }) {
  const t = useTheme();
  const cell = (c) => ({ flex: c.width ? undefined : (c.flex ?? 1), width: c.width, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: c.align === 'right' ? 'flex-end' : c.align === 'center' ? 'center' : 'flex-start' });
  return (
    <View role="table" aria-label={label}>
      <View role="row" style={{ flexDirection: 'row', gap: 12, paddingVertical: headPad, paddingHorizontal: inset, backgroundColor: headFill ? t.c.background : undefined }}>
        {columns.map((c) => (
          <View key={c.key} role="columnheader" style={cell(c)}>
            {c.head ?? <Txt size={11} weight={600} color="textSecondary" numberOfLines={1} allowFontScaling={false} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
              {c.title}
            </Txt>}
          </View>
        ))}
      </View>
      {rows.length === 0 && empty ? (
        <View style={{ paddingVertical: 28, alignItems: 'center', borderTopWidth: 1, borderTopColor: t.c.line }}>
          <Txt size={13} weight={500} color="textSecondary" center>
            {empty}
          </Txt>
        </View>
      ) : null}
      {rows.map((row, i) => {
        const cells = columns.map((c) => (
          <View key={c.key} role="cell" style={cell(c)}>
            {c.cell(row, i)}
          </View>
        ));
        const base = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: pad, paddingHorizontal: inset, borderTopWidth: 1, borderTopColor: t.c.line, opacity: dim?.(row) ? 0.6 : 1 };
        const here = on?.(row);
        return onRow ? (
          <Press
            key={keyOf(row)}
            scale={0.995}
            onPress={() => onRow(row)}
            role="row"
            tabIndex={0}
            accessibilityLabel={rowLabel?.(row)}
            aria-selected={on ? !!here : undefined}
            style={({ hovered, pressed }) => [base, { backgroundColor: here ? t.c.primaryWash : hovered || pressed ? t.c.background : 'transparent' }]}
          >
            {cells}
          </Press>
        ) : (
          <View key={keyOf(row)} role="row" dataSet={{ row: '' }} style={base}>
            {cells}
          </View>
        );
      })}
    </View>
  );
}

// Two lines in a cell of a table: the thing, and a quiet line about it.
export function Two({ title, sub, size = 14, color, subColor = 'hint' }) {
  return (
    <View style={{ minWidth: 0, flexShrink: 1, gap: 1 }}>
      <Txt size={size} weight={600} color={color} numberOfLines={2}>
        {title}
      </Txt>
      {sub ? (
        <Txt size={12} weight={500} color={subColor} numberOfLines={1} tabular>
          {sub}
        </Txt>
      ) : null}
    </View>
  );
}

export const TabText = (p) => <Txt size={14} weight={500} tabular numberOfLines={1} {...p} />;

// A person's first letter in a circle, for the rows of a table.
export function Face({ name, size = 32, tone = 'primaryTint' }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c[tone] }}>
      <Txt size={size > 34 ? 14 : 12} weight={600} allowFontScaling={false}>
        {(name ?? '?').trim().charAt(0).toUpperCase()}
      </Txt>
    </View>
  );
}

// Columns side by side (Sales this week, Sales by hour): grey, the ones that matter in colour. Point
// at one (or reach it with the keyboard) to read its number above it.
//   bars  [{ key, label, value, tone?, said, top? }]   top: words that always stand above the bar
//   soft  pale orange instead of grey (the reports)
export function Columns({ bars, height = 170, format, soft }) {
  const t = useTheme();
  const [over, setOver] = useState(null);
  const most = Math.max(1, ...bars.map((b) => Number(b.value) || 0));
  const room = height - 18 - 20 - 18; // the words above, and the label under a bar
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: bars.length > 16 ? 4 : 8, paddingTop: 18 }}>
      {bars.map((b, i) => {
        const h = Math.max(3, Math.round(((Number(b.value) || 0) / most) * room));
        const words = over === i ? (format ? format(b.value) : String(b.value)) : b.top;
        return (
          <Press
            key={b.key}
            scale={1}
            onPress={() => setOver(i)}
            onHoverIn={() => setOver(i)}
            onHoverOut={() => setOver(null)}
            onFocus={() => setOver(i)}
            onBlur={() => setOver(null)}
            accessibilityRole="image"
            accessibilityLabel={b.said}
            style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}
          >
            {words ? (
              <Txt size={11} weight={600} color="link" tabular numberOfLines={1} style={{ width: 64, textAlign: 'center', marginHorizontal: -20 }}>
                {words}
              </Txt>
            ) : null}
            <View style={{ width: '100%', maxWidth: 56, height: h, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: t.c[b.tone ?? (soft ? 'barSoft' : over === i ? 'chair' : 'fill2')] }} />
            <Txt size={11} weight={b.tone ? 600 : 500} color={b.tone ? 'text' : 'hint'} numberOfLines={1} style={{ minWidth: 28, marginHorizontal: -6, textAlign: 'center' }}>
              {b.label}
            </Txt>
          </Press>
        );
      })}
    </View>
  );
}

// A share of a whole: its name, how much, and a thin bar.
export function Share({ label, value, pct, color = 'primary', height = 6 }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Txt size={13} weight={500} numberOfLines={2} style={{ flexShrink: 1 }}>
          {label}
        </Txt>
        <Txt size={13} weight={600} tabular numberOfLines={1} style={{ flexShrink: 0 }}>
          {value}
        </Txt>
      </View>
      <View style={{ height, borderRadius: height / 2, backgroundColor: t.c.track, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height, borderRadius: height / 2, backgroundColor: t.c[color] ?? color }} />
      </View>
    </View>
  );
}

// Small capitals above a group: TODAY AT A GLANCE.
export const Over = ({ children, style }) => (
  <Txt size={12} weight={600} color="textSecondary" allowFontScaling={false} style={[{ letterSpacing: 0.6, textTransform: 'uppercase' }, style]}>
    {children}
  </Txt>
);

// Opens a small list under whatever was pressed: open(event) places it, and the list closes on a
// choice, a press outside it, or Escape.
export function DropList({ at, onClose, options, value, width = 240, label }) {
  const t = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  if (!at) return null;
  const tall = Math.min(options.length * 44 + 12, 380);
  const left = Math.max(12, Math.min(at.right != null ? at.right - width : at.x, W - width - 12));
  const top = at.y + tall > H - 12 ? Math.max(12, (at.above ?? at.y) - tall - 8) : at.y;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close the list" onPress={onClose} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, cursor: 'default' }} />
      <View accessibilityRole="menu" accessibilityLabel={label} style={[{ position: 'absolute', left, top, width, maxHeight: tall, borderRadius: 16, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card, boxShadow: `0px 12px 32px ${t.c.shadow}`, overflow: 'hidden' }, t.outline]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 6 }}>
          {options.map((o) => {
            const on = value !== undefined && o.value === value;
            const ink = o.tone === 'danger' ? 'errorText' : on ? 'orangeInk' : 'text';
            return (
              <Press
                key={String(o.value ?? o.label)}
                disabled={o.disabled}
                onPress={() => {
                  onClose();
                  o.onPress?.();
                }}
                accessibilityRole={value === undefined ? 'menuitem' : Platform.OS === 'web' ? 'menuitemradio' : 'radio'}
                accessibilityLabel={o.note ? `${o.label}, ${o.note}` : o.label}
                aria-checked={value !== undefined ? on : undefined}
                style={({ hovered, pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 10, opacity: o.disabled ? 0.45 : 1, backgroundColor: on ? t.c.primaryTint : hovered || pressed ? t.c.fill : 'transparent' })}
              >
                {o.glyph ? <Mark name={o.glyph} size={17} color={o.tone === 'danger' ? 'errorText' : on ? 'primary' : 'textSecondary'} /> : null}
                <Txt size={14} weight={on ? 600 : 500} color={ink} numberOfLines={1} style={{ flex: 1 }}>
                  {o.label}
                </Txt>
                {o.note ? (
                  <Txt size={12} weight={500} color="textSecondary" tabular>
                    {o.note}
                  </Txt>
                ) : null}
                {on ? <Glyph name="check" size={15} color="primary" /> : null}
              </Press>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

// Where the list goes: under the thing pressed.
function useDrop(end) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  const open = () => ref.current?.measureInWindow((x, y, w, h) => setAt({ x, y: y + h + 6, above: y, right: end ? x + w : null, w }));
  return [ref, at, open, () => setAt(null)];
}

// A button that names the choice made and opens the others: Main Hall ⌄.
//   tall   as high as the search field beside it (54)
export function DropButton({ glyph, value, options, onChange, label, tall, width, style, placeholder = 'Choose' }) {
  const t = useTheme();
  const [ref, at, open, close] = useDrop(tall);
  const chosen = options.find((o) => o.value === value);
  return (
    <View ref={ref} collapsable={false} style={style}>
      <Press onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${chosen?.label ?? placeholder}`} accessibilityState={{ expanded: !!at }} style={({ hovered }) => [{ height: tall ? 54 : 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: tall ? 16 : 13, borderWidth: 1, borderColor: hovered || at ? t.c.chair : t.c.cardLine, backgroundColor: t.c.card }, tall ? t.lift : null, t.outline]}>
        {glyph ? <Mark name={glyph} size={18} color="primary" /> : null}
        <Txt size={14} weight={600} color={chosen ? 'text' : 'hint'} numberOfLines={1} style={{ flex: 1 }}>
          {chosen?.label ?? placeholder}
        </Txt>
        <Glyph name="chevron-down" size={15} color="textSecondary" />
      </Press>
      <DropList at={at} onClose={close} label={label} value={value ?? null} width={Math.max(width ?? 240, at?.w ?? 0)} options={options.map((o) => ({ ...o, onPress: () => onChange(o.value) }))} />
    </View>
  );
}

// The three dots of a row or a card, and what can be done with it. boxed: a fine edge round them.
export function DropMenu({ label, options, size = 36, width = 220, boxed }) {
  const t = useTheme();
  const [ref, at, open, close] = useDrop(true);
  return (
    <View ref={ref} collapsable={false}>
      <Press onPress={open} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: !!at }} style={({ hovered }) => ({ width: size, height: size, borderRadius: boxed ? 11 : 10, borderWidth: boxed ? 1 : 0, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered || at ? t.c.fill : boxed ? t.c.card : 'transparent' })}>
        <Glyph name="kebab" size={18} color={boxed ? 'text' : 'textSecondary'} />
      </Press>
      <DropList at={at} onClose={close} label={label} options={options.filter(Boolean)} width={width} />
    </View>
  );
}

// The round orange handle on the edge of a panel: folds the list beside it away, and back.
//   what  the list it folds: "payment queue"
export function FoldHandle({ folded, onPress, what }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: !folded }} accessibilityLabel={`${folded ? 'Show' : 'Hide'} the ${what}`} style={({ hovered }) => ({ position: 'absolute', left: folded ? -14 : -24, top: 0, zIndex: 3, width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: t.c.background, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.primaryPressed : t.c.primary, transform: hovered ? [{ scale: 1.08 }] : undefined })}>
      <Glyph name={folded ? 'chevron-right' : 'chevron-left'} size={14} color="onPrimary" />
    </Press>
  );
}

// Quiet words that change a list or fold a part: Newest first ⌄, Collapse ⌃.
//   label  what a screen reader says; up  the chevron points up
//   expanded  given when it folds something
export function TextToggle({ title, label, up, expanded, onPress }) {
  return (
    <Press onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} accessibilityState={expanded === undefined ? undefined : { expanded }}>
      {({ hovered }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt size={13} weight={500} color={hovered ? 'text' : 'textSecondary'}>
            {title}
          </Txt>
          <Glyph name={up ? 'chevron-up' : 'chevron-down'} size={14} color={hovered ? 'text' : 'textSecondary'} />
        </View>
      )}
    </Press>
  );
}

// A list whose search or filter leaves nothing: says so, with one press that shows everything again.
export function NoMatch({ title, text = 'Try other words, or show the whole list again.', onClear }) {
  return (
    <EmptyState art="find" title={title} text={text}>
      <DeskButton glyph="restore" title="Show all" onPress={onClear} />
    </EmptyState>
  );
}
