// The office's long forms on a desktop (boards A7c, A8 c to f, Edit staff): the sections in a list at
// the left, the form at the right.
//   editing  every section on one page; the list follows the scrolling, and a press on it goes there.
//            Save waits until something changed; Revert puts everything back
//   adding   one section at a time (Next, Back), and a Review at the end with a way back to each
// Leaving with changes asks first, as does closing the browser's tab.
import { Children, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { useReducedMotion, Press } from '../theme/motion';
import { plural } from '../lib/format';
import { useUnsaved } from '../lib/desk';
import { Screen } from './Screen';
import { AppHeader } from './AppHeader';
import { Txt } from './Txt';
import { FieldScroll } from './FieldScroll';
import { Glyph, Mark } from './Glyph';
import { Box } from './Lists';
import { SwitchMark } from './Forms';
import { ConfirmSheet } from './ConfirmSheet';
import { DeskButton, PeachTile, Pill } from './Desk';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// The values of a form, what they started from, and which of them changed.
export function useDraft(start) {
  const [base, setBase] = useState(start);
  const [form, setForm] = useState(start);
  const changed = useMemo(() => (form && base ? Object.keys(form).filter((k) => !same(form[k], base[k])) : []), [form, base]);
  return {
    form,
    base,
    changed,
    set: (changes) => setForm((f) => ({ ...f, ...changes })),
    revert: () => setForm(base),
    begin: (values) => { setBase(values); setForm(values); },
  };
}

const RoundBack = ({ onPress }) => {
  const t = useTheme();
  return (
    <Press onPress={onPress} hitSlop={3} accessibilityRole="button" accessibilityLabel="Back" style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card })}>
      <Glyph name="chevron-left" size={17} color="text" />
    </Press>
  );
};
// Back, then what the page is about: a drawing on peach, or a picture given as it is.
export function Lead({ glyph, picture, onBack }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <RoundBack onPress={onBack} />
      {picture ?? (glyph ? <PeachTile glyph={glyph} size={48} radius={14} mark={22} /> : null)}
    </View>
  );
}

// A step in the list at the left: its number (a tick once it is done), its name, what was entered.
export function StepWords({ n, title, note, on, done }) {
  const t = useTheme();
  return (
    <>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : done ? t.c.successTint : t.c.fill }}>
        {done && !on ? <Glyph name="check" size={14} color="successText" /> : <Txt size={13} weight={600} color={on ? 'onPrimary' : 'textMid'} allowFontScaling={false}>{n}</Txt>}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt size={14} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={1}>{title}</Txt>
        <Txt size={12} weight={500} color="textSecondary" numberOfLines={2} tabular>{note}</Txt>
      </View>
    </>
  );
}

//   sections  [{ key, glyph, title, heading?, sub?, note, body, problem? }]
//             note: its value in a word, in the list; problem: what is wrong there (shown on Save)
//   steps     adding: one section at a time.  review  [{ label, value, go: section key }]
//   first     the key of the section to open with
//   changes   how many things changed;  onSave() returns when it is done, onLeave() leaves the page
export function DeskForm({ title, crumbs, glyph, picture, sections, steps, review, first, changes, saving, onSave, onRevert, onLeave, saveTitle = 'Save changes', children }) {
  const t = useTheme();
  const still = useReducedMotion();
  const [at, setAt] = useState(sections[0].key);
  const [seen, setSeen] = useState(0); // adding: the furthest step reached
  const [asking, setAsking] = useState(false);
  const [shown, setShown] = useState(null); // the section whose problem is said
  const scroller = useRef(null);
  const tops = useRef({});
  const going = useRef(0); // while a press scrolls the form, the list does not follow the sections passed
  useUnsaved(changes && !saving);

  const all = steps ? [...sections, { key: 'review', title: 'Review', note: 'Check and save', sub: 'Check everything before you save' }] : sections;
  const n = Math.max(0, all.findIndex((s) => s.key === at));
  const here = all[n];
  const wrong = sections.find((s) => s.problem);
  const go = (key) => {
    setAt(key);
    if (steps) return scroller.current?.scrollTo({ y: 0, animated: false });
    going.current = Date.now() + 900;
    scroller.current?.scrollTo({ y: Math.max(0, (tops.current[key] ?? 0) - 4), animated: !still });
  };
  const follow = (e) => {
    if (steps || Date.now() < going.current) return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    // At the very end the last section is the one read, though it never reaches the top.
    const end = contentOffset.y + layoutMeasurement.height >= contentSize.height - 8;
    const now = end ? sections[sections.length - 1] : [...sections].reverse().find((s) => (tops.current[s.key] ?? 0) <= contentOffset.y + 140) ?? sections[0];
    if (now.key !== at) setAt(now.key);
  };
  // Opened for one of its sections (Edit beside the chefs): there, once the form has its height.
  useEffect(() => {
    if (!first || steps || !sections.some((x) => x.key === first)) return undefined;
    const timer = setTimeout(() => go(first), 80);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (wrong) {
      setShown(wrong.key);
      return go(wrong.key);
    }
    setShown(null);
    return onSave();
  };
  const next = () => {
    if (here.problem) return setShown(here.key);
    setShown(null);
    setSeen(Math.max(seen, n + 1));
    return go(all[n + 1].key);
  };
  const leave = () => (changes && !saving ? setAsking(true) : onLeave());

  const problem = (s) =>
    shown === s.key && s.problem ? (
      <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 12, backgroundColor: t.c.errorTint }}>
        <Glyph name="alert" size={17} color="errorText" />
        <Txt size={13} weight={600} color="errorText" style={{ flex: 1 }}>{s.problem}</Txt>
      </View>
    ) : null;

  return (
    <Screen
      fixed
      header={
        <AppHeader
          title={title}
          onBack={leave}
          quietBack
          crumbs={crumbs.map((c, i) => (changes && i < crumbs.length - 1 ? { label: c.label, onPress: leave } : c))}
          lead={<Lead glyph={glyph} picture={picture} onBack={leave} />}
          tag={steps ? null : (
            <View accessibilityLiveRegion="polite" style={{ paddingTop: 4 }}>
              <Pill dot label={changes ? plural(changes, 'unsaved change') : 'No changes yet'} tone={changes ? 'warning' : 'neutral'} />
            </View>
          )}
          right={
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {!steps && changes ? <DeskButton glyph="restore" title="Revert" onPress={() => { setShown(null); onRevert(); }} /> : null}
              <DeskButton glyph="close" title="Cancel" onPress={leave} />
              {steps ? null : <DeskButton variant="primary" glyph="check" title={saveTitle} disabled={!changes} busy={saving} onPress={save} />}
            </View>
          }
        />
      }
    >
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 }}>
        <View accessibilityRole="tablist" accessibilityLabel="Sections" style={[{ width: steps ? 270 : 250, alignSelf: 'flex-start', gap: 2, padding: 8, borderRadius: 16, backgroundColor: t.c.card, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
          {all.map((s, i) => {
            const on = s.key === here.key;
            const done = steps && i < Math.max(seen, n) && !s.problem;
            const open = !steps || i <= Math.max(seen, n);
            return (
              <Press key={s.key} scale={0.99} disabled={!open} onPress={() => go(s.key)} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: !open }} aria-selected={on} accessibilityLabel={`${s.title}${s.note ? `, ${s.note}` : ''}${s.problem && !steps ? ', needs attention' : ''}`} style={({ hovered }) => ({ minHeight: steps ? 56 : 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10, borderRadius: 11, backgroundColor: on ? t.c.primaryWash : hovered ? t.c.fill : 'transparent' })}>
                {steps ? <StepWords n={i + 1} title={s.title} note={s.note} on={on} done={done} /> : (
                  <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.fill }}>
                    <Mark name={s.glyph} size={16} color={on ? 'onPrimary' : 'textMid'} />
                  </View>
                )}
                {steps ? null : (
                  <>
                    <Txt size={14} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={1}>{s.title}</Txt>
                    <Txt size={12} weight={500} color="textSecondary" numberOfLines={2} tabular style={{ flex: 1, minWidth: 0, textAlign: 'right' }}>{s.note}</Txt>
                  </>
                )}
              </Press>
            );
          })}
        </View>
        <View style={[{ flex: 1, minWidth: 0, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          <FieldScroll scroller={scroller} onScroll={follow} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 24, paddingBottom: 30 }}>
            {steps ? (
              <View key={here.key} style={{ gap: 20 }}>
                <View style={{ gap: 4 }}>
                  <Txt size={20} weight={600} accessibilityRole="header">{here.heading ?? here.title}</Txt>
                  {here.sub ? <Txt size={14} weight={500} color="textSecondary">{here.sub}</Txt> : null}
                </View>
                {problem(here)}
                {here.key === 'review' ? <Review rows={review} go={go} /> : here.body}
              </View>
            ) : (
              sections.map((s, i) => (
                <View key={s.key} onLayout={(e) => { tops.current[s.key] = e.nativeEvent.layout.y + 24; }} style={i ? { marginTop: 30, paddingTop: 30, borderTopWidth: 1, borderTopColor: t.c.line } : null}>
                  <View style={{ gap: 20 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <PeachTile glyph={s.glyph} tone="primaryWash" color="orangeInk" />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Txt size={17} weight={600} accessibilityRole="header">{s.heading ?? s.title}</Txt>
                        {s.sub ? <Txt size={13} weight={500} color="textSecondary">{s.sub}</Txt> : null}
                      </View>
                    </View>
                    {problem(s)}
                    {s.body}
                  </View>
                </View>
              ))
            )}
          </FieldScroll>
          {steps ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 26, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.c.line }}>
              <Txt size={13} weight={600} color="textSecondary" tabular style={{ flex: 1 }}>Step {n + 1} of {all.length}</Txt>
              {n ? <DeskButton glyph="chevron-left" title="Back" onPress={() => go(all[n - 1].key)} /> : null}
              {here.key === 'review' ? <DeskButton variant="primary" glyph="check" title={saveTitle} busy={saving} onPress={save} /> : <DeskButton variant="primary" after="chevron-right" title="Next" onPress={next} />}
            </View>
          ) : null}
        </View>
      </View>
      <ConfirmSheet visible={asking} title="Leave without saving?" text={steps ? 'What you entered here will be lost.' : `${plural(changes || 1, 'change')} will be lost.`} confirmLabel="Leave" destructive onConfirm={() => { setAsking(false); onLeave(); }} onClose={() => setAsking(false)} />
      {children}
    </Screen>
  );
}

function Review({ rows, go }) {
  const t = useTheme();
  return (
    <View>
      {rows.map((r) => (
        <View key={r.label} style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: t.c.line }}>
          <Txt size={13} weight={600} color="textSecondary" style={{ width: 160 }}>{r.label}</Txt>
          <Txt size={15} weight={600} style={{ flex: 1, minWidth: 0 }}>{r.value}</Txt>
          <Press onPress={() => go(r.go)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Edit ${r.label}`}>
            {({ hovered }) => <Txt size={13} weight={600} color="link" style={{ textDecorationLine: hovered ? 'underline' : 'none' }}>Edit</Txt>}
          </Press>
        </View>
      ))}
    </View>
  );
}

// ---- What stands in a form ----

// Fields side by side, each as wide as the other.
export const Side = ({ children, cols = 2, gap = 20 }) => {
  const list = Children.toArray(children);
  const rows = [];
  for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols));
  return (
    <View style={{ gap: 18 }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap }}>
          {Array.from({ length: cols }, (_, c) => <View key={c} style={{ flex: 1, minWidth: 0 }}>{row[c] ?? null}</View>)}
        </View>
      ))}
    </View>
  );
};

export const Label = ({ children, note }) => (
  <Txt size={12} weight={600} color="textSecondary">
    {children}
    {note ? <Txt size={12} weight={500} color="textSecondary"> · {note}</Txt> : null}
  </Txt>
);
export const Labelled = ({ label, note, hint, children }) => (
  <View style={{ gap: 10 }}>
    <Label note={note}>{label}</Label>
    {children}
    {hint ? <Txt size={12} weight={500} color="textSecondary">{hint}</Txt> : null}
  </View>
);

const line = (t) => [{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }, t.outline];
const Words = ({ title, text }) => (
  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
    <Txt size={14} weight={600}>{title}</Txt>
    {text ? <Txt size={12} weight={500} color="textSecondary">{text}</Txt> : null}
  </View>
);

// A switch with what it does; the whole box is the switch.
export function SwitchCard({ title, text, value, onChange, disabled }) {
  const t = useTheme();
  return (
    <Press scale={0.995} onPress={() => onChange(!value)} disabled={disabled} accessibilityRole="switch" accessibilityLabel={text ? `${title}. ${text}` : title} accessibilityState={{ checked: !!value, disabled: !!disabled }} aria-checked={!!value} style={({ hovered }) => [line(t), hovered && !disabled && !t.outline ? { borderColor: t.c.chair } : null]}>
      <Words title={title} text={text} />
      <SwitchMark value={value} disabled={disabled} />
    </Press>
  );
}

// − 12 min +
export function Count({ value, onChange, min = 1, max = 99, unit, name, step = 1, wide }) {
  const t = useTheme();
  const key = (glyph, to, label) => {
    const off = to < min || to > max;
    return (
      <Press onPress={() => onChange(to)} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} aria-disabled={off} style={({ hovered }) => ({ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered && !off ? t.c.fill : t.c.card })}>
        <Glyph name={glyph} size={17} color={off ? 'off' : 'text'} />
      </Press>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {key('minus', value - step, `Less: ${name}`)}
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${name}: ${value}${unit ? ` ${unit}` : ''}`} style={{ minWidth: wide || unit ? 96 : 56, height: 44, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.background }}>
        <Txt size={16} weight={600} tabular>{value}{unit ? ` ${unit}` : ''}</Txt>
      </View>
      {key('plus', value + step, `More: ${name}`)}
    </View>
  );
}
export function CountCard({ title, text, ...count }) {
  const t = useTheme();
  return (
    <View style={line(t)}>
      <Words title={title} text={text} />
      <Count name={title} {...count} />
    </View>
  );
}

// A choice as a card with a drawing: a kitchen, a role, a dining area.
//   tall   the drawing above the words, and a tick in the corner; multi: several may be chosen
export function PickCard({ glyph, title, text, on, onPress, disabled, tall, multi, style }) {
  const t = useTheme();
  const tile = (
    <View style={{ width: tall ? 38 : 36, height: tall ? 38 : 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.fill }}>
      <Mark name={glyph} size={18} color={on ? 'onPrimary' : 'textMid'} />
    </View>
  );
  return (
    <Press scale={0.99} onPress={onPress} disabled={disabled} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityLabel={text ? `${title}, ${text}` : title} accessibilityState={{ checked: !!on, disabled: !!disabled }} aria-checked={!!on} style={({ hovered }) => [{ minHeight: tall ? 112 : 64, flexDirection: tall ? 'column' : 'row', alignItems: tall ? 'flex-start' : 'center', gap: 12, paddingVertical: tall ? 14 : 10, paddingHorizontal: 14, borderRadius: 13, borderWidth: on ? 1.5 : 1, margin: on ? 0 : 0.5, borderColor: on ? t.c.primary : hovered && !disabled ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card, opacity: disabled ? 0.55 : 1 }, t.outline, style]}>
      {tile}
      <View style={tall ? { gap: 2, alignSelf: 'stretch' } : { flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={14} weight={600} numberOfLines={2}>{title}</Txt>
        {text ? <Txt size={12} weight={500} color="textSecondary">{text}</Txt> : null}
      </View>
      {tall && on ? (
        <View style={{ position: 'absolute', right: 10, top: 10, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }}>
          <Glyph name="check" size={12} color="onPrimary" />
        </View>
      ) : null}
    </Press>
  );
}

// A tick box as a card: an add-on, a chef.
export function TickCard({ title, text, on, onPress, disabled, left, right }) {
  const t = useTheme();
  return (
    <Press scale={0.99} onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityLabel={text ? `${title}, ${text}` : title} accessibilityState={{ checked: !!on, disabled: !!disabled }} aria-checked={!!on} style={({ hovered }) => [line(t), { borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card }]}>
      <Box checked={on} disabled={disabled} />
      {left}
      <Words title={title} text={text} />
      {right}
    </Press>
  );
}

// Small choices in a row: the category of a dish, the tables of a waiter.
export function Chips({ options, value, onChange, label, multi, round }) {
  const t = useTheme();
  const has = (v) => (multi ? value.includes(v) : value === v);
  return (
    <View accessibilityRole={multi ? undefined : 'radiogroup'} accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = has(o.value);
        return (
          <Press key={String(o.value)} disabled={o.disabled} onPress={() => onChange(multi ? (on ? value.filter((x) => x !== o.value) : [...value, o.value]) : o.value)} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityLabel={o.said ?? o.label} accessibilityState={{ checked: on, disabled: !!o.disabled }} aria-checked={on} style={({ hovered }) => [{ minHeight: 40, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: round ? 20 : 12, borderWidth: on ? 1.5 : 1, margin: on ? 0 : 0.5, borderColor: on ? t.c.primary : hovered ? t.c.chair : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card, opacity: o.disabled ? 0.5 : 1 }, t.outline]}>
            {o.left}
            <Txt size={14} weight={600} color={on ? 'orangeInk' : 'textMid'} numberOfLines={1}>{o.label}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

// A dashed button that adds one more.
export function AddLine({ title, onPress, small, disabled }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={title} style={({ hovered }) => ({ alignSelf: small ? 'flex-start' : 'stretch', minHeight: small ? 40 : 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: hovered ? t.c.textSecondary : t.c.chair, opacity: disabled ? 0.45 : 1, backgroundColor: t.c.card })}>
      <Glyph name="plus" size={16} color="text" />
      <Txt size={small ? 13 : 14} weight={600}>{title}</Txt>
    </Press>
  );
}
