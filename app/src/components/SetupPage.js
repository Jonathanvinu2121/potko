// The frame of the set-up's steps (app/(setup)). On a phone: six round buttons over the form, and its main
// button at the foot. From 1000 points wide: the steps in a list under the restaurant's own board, and the
// form beside it. Saving goes on to the next step that is still open, and after the last one to the start.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme, Surface, fonts } from '../theme';
import { Press } from '../theme/motion';
import { STEPS, nextStep, stepNote, stepOf, stepState } from '../lib/setup';
import { Desk, useUnsaved } from '../lib/desk';
import { useSetup } from '../store/setup';
import { toast } from '../store/toast';
import { Screen } from './Screen';
import { AppHeader } from './AppHeader';
import { FieldScroll } from './FieldScroll';
import { StepWords, useDraft } from './DeskForm';
import { Shopfront } from './Shopfront';
import { ConfirmSheet } from './ConfirmSheet';
import { DeskButton } from './Desk';
import { Button } from './Button';
import { Why } from './Feedback';
import { Glyph } from './Glyph';
import { Small, Txt } from './Txt';

export const useWide = () => useWindowDimensions().width >= 1000;

// Around every sheet of the set-up: on a wide window it opens as a dialog in the middle, as in the office.
export function SetupDialog({ children }) {
  return <Desk.Provider value={useWide()}>{children}</Desk.Provider>;
}

// The set-up as the server has it. A page that comes to the front again looks again: something may have
// been changed on an ordinary page meanwhile, or by somebody else.
export function useSetupData() {
  const { data, load } = useSetup();
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false; // the layout has only just read it
      else load();
    }, [load])
  );
  return data;
}

// The form of a step. It starts from what the server has, and from there again when that changes while
// nothing is typed.
export function useStepDraft(from) {
  const data = useSetupData();
  const draft = useDraft(() => from(data));
  const { changed, begin } = draft;
  const seen = useRef(data);
  useEffect(() => {
    if (seen.current === data) return;
    seen.current = data;
    if (!changed.length) begin(from(data));
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, ...draft };
}

const said = (step, i, data) => {
  const state = stepState(step.key, data);
  return `Step ${i + 1} of ${STEPS.length}, ${step.title}${state === 'done' ? ', done' : state === 'later' ? ', left for later' : ''}`;
};

// The six steps in a row, joined by a line that turns green behind what is done.
function StepRow({ at, data, go }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Steps" style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 6 }}>
      {STEPS.map((step, i) => {
        const on = step.key === at;
        const done = stepState(step.key, data) === 'done';
        return (
          <Fragment key={step.key}>
            {i ? <View style={{ flex: 1, height: 2, backgroundColor: stepState(STEPS[i - 1].key, data) === 'done' ? t.c.success : t.c.chair }} /> : null}
            <Press onPress={() => go(step)} accessibilityRole="tab" accessibilityLabel={said(step, i, data)} accessibilityState={{ selected: on }} aria-selected={on} hitSlop={2} style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.card }, on ? null : t.edge, t.outline]}>
              <Glyph name={step.glyph} size={19} color={on ? 'onPrimary' : done ? 'text' : 'textSecondary'} />
              {done ? (
                <View style={{ position: 'absolute', right: -3, top: -3, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: t.c.background, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
                  <Glyph name="check" size={9} color="onSolid" stroke={3.4} />
                </View>
              ) : null}
            </Press>
          </Fragment>
        );
      })}
    </View>
  );
}

// The same as a list, under the board and the awning of the restaurant.
function StepList({ at, data, go, home }) {
  const t = useTheme();
  const row = (on) => ({ hovered }) => ({ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10, borderRadius: 11, backgroundColor: on ? t.c.primaryWash : hovered ? t.c.fill : 'transparent' });
  return (
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ width: 270, flexGrow: 0, alignSelf: 'flex-start', maxHeight: '100%', borderRadius: t.radius.card }}>
      <View style={[{ borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.c.card, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
        <Shopfront name={data.restaurant.name} />
        <View accessibilityRole="tablist" accessibilityLabel="Steps" style={{ gap: 2, padding: 8 }}>
          {STEPS.map((step, i) => {
            const on = step.key === at;
            return (
              <Press key={step.key} scale={0.99} onPress={() => go(step)} accessibilityRole="tab" accessibilityLabel={said(step, i, data)} accessibilityState={{ selected: on }} aria-selected={on} style={row(on)}>
                <StepWords n={i + 1} title={step.title} note={stepNote(step.key, data)} on={on} done={stepState(step.key, data) === 'done'} />
              </Press>
            );
          })}
        </View>
        <View style={{ padding: 8, borderTopWidth: 1, borderTopColor: t.c.line }}>
          <Press scale={0.99} onPress={home} accessibilityRole="button" accessibilityLabel="All steps, and opening for business" style={row(false)}>
            <View style={{ width: 28, alignItems: 'center' }}>
              <Glyph name="store" size={20} color="primary" />
            </View>
            <Txt size={14} weight={600} style={{ flex: 1 }}>{data.finished_at || !data.practice ? 'All steps' : 'Open for business'}</Txt>
            <Glyph name="chevron-right" size={16} color="textSecondary" />
          </Press>
        </View>
      </View>
    </ScrollView>
  );
}

//   step       its key in STEPS (lib/setup.js);  sub  what it is for, under its title
//   changed    something is typed and not saved;  problem  what still stops it from being saved, in words
//   note       said in the same place when nothing stops it: 12 dishes to add
//   first      what the main button does before the step can be saved: { title, busy, onPress }. On a phone
//              it is the only button above the keyboard, so it has to be the one that is needed next
//   onSave()   saves the step and resolves what the server answers (nothing: stay here)
export function StepPage({ step: key, sub, changed, problem, note, first, saveTitle = 'Save and continue', onSave, children }) {
  const t = useTheme();
  const router = useRouter();
  const wide = useWide();
  const { data, save, load } = useSetup();
  const [busy, setBusy] = useState(null); // 'save' | 'later'
  const [leaving, setLeaving] = useState(null); // { go }: asked first, because something is typed
  const step = stepOf(key);
  const n = STEPS.indexOf(step);
  const settled = stepState(key, data) === 'done' && !changed; // nothing here to save
  useUnsaved(changed && !busy);

  const home = () => router.dismissTo('/setting-up');
  const onward = (now) => {
    const to = nextStep(now, key);
    if (to) router.push(to.path);
    else home();
  };
  const run = async (what, act) => {
    if (busy) return;
    setBusy(what);
    try {
      const now = await act();
      if (now) onward(now);
    } catch (err) {
      if (err.code === 'setup_changed') load();
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
    } finally {
      setBusy(null);
    }
  };
  const later = () => run('later', () => save('PATCH', '', { step: key, state: 'later' }));
  const leave = (go) => (changed ? setLeaving({ go }) : go());
  const open = (to) => to.key !== key && leave(() => router.dismissTo(to.path));
  const back = () => leave(() => (router.canGoBack() ? router.back() : home()));

  const main = first
    ? { title: first.title, disabled: !!problem, onPress: first.onPress }
    : { title: settled ? (nextStep(data, key) ? 'Next' : 'Done') : saveTitle, disabled: !settled && !!problem, onPress: () => (settled ? onward(data) : run('save', onSave)) };
  const saving = first ? !!first.busy : busy === 'save';
  const header = (
    <AppHeader
      title={wide ? undefined : step.title}
      subtitle={wide ? undefined : sub}
      onBack={back}
      quietBack
      crumbs={[changed ? { label: 'Set up', onPress: () => leave(home) } : { label: 'Set up', href: '/setting-up' }, { label: step.short }]}
    />
  );
  const sheet = (
    <SetupDialog>
      <ConfirmSheet
        visible={!!leaving}
        title="Leave without saving?"
        text="What you typed on this step will be lost."
        confirmLabel="Leave"
        destructive
        onConfirm={() => { setLeaving(null); leaving.go(); }}
        onClose={() => setLeaving(null)}
      />
    </SetupDialog>
  );

  if (wide) {
    return (
      <Screen fixed header={header}>
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 }}>
          <StepList at={key} data={data} go={open} home={() => leave(home)} />
          <View style={[{ flex: 1, minWidth: 0, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
            <Surface.Provider value="card">
              <FieldScroll style={{ flex: 1 }} contentContainerStyle={{ gap: 20, paddingHorizontal: 26, paddingTop: 24, paddingBottom: 30 }}>
                <View style={{ gap: 4 }}>
                  <Txt size={20} weight={600} accessibilityRole="header">{step.title}</Txt>
                  <Txt size={14} weight={500} color="textSecondary">{sub}</Txt>
                </View>
                {children}
              </FieldScroll>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 26, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.c.line }}>
                <Txt size={13} weight={600} color="textSecondary" tabular accessibilityLiveRegion="polite" style={{ flex: 1 }}>
                  {(!settled && problem) || note || `Step ${n + 1} of ${STEPS.length}`}
                </Txt>
                <DeskButton tall glyph="chevron-left" title="Back" onPress={() => leave(() => (n ? router.dismissTo(STEPS[n - 1].path) : home()))} />
                {settled ? null : <DeskButton tall title="Later" label={`Leave ${step.title} for later`} busy={busy === 'later'} onPress={() => leave(later)} />}
                <DeskButton tall variant="primary" after={first ? undefined : 'chevron-right'} busy={saving} {...main} />
              </View>
            </Surface.Provider>
          </View>
        </View>
        {sheet}
      </Screen>
    );
  }
  return (
    <Screen
      narrow
      gap={14}
      header={header}
      footer={
        <View>
          <Why tone="textSecondary">{(!settled && problem) || note}</Why>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {settled ? null : <Button variant="secondary" title="Later" label={`Leave ${step.title} for later`} loading={busy === 'later'} onPress={() => leave(later)} style={{ paddingHorizontal: 22 }} />}
            <Button after={first ? undefined : 'arrow-right'} loading={saving} {...main} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      <StepRow at={key} data={data} go={open} />
      {children}
      {sheet}
    </Screen>
  );
}

// A part of a step in a box of its own.
//   bare  wide pages only: straight on the card, without a box (a plain form)
export function Block({ title, text, right, bare, gap = 16, children, style }) {
  const t = useTheme();
  const wide = useWide();
  const box = wide ? (bare ? null : [{ padding: 18, borderRadius: 18, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card }, t.outline]) : [{ padding: 16, borderRadius: t.radius.big, backgroundColor: t.c.card }, t.lift, t.outline];
  return (
    <Surface.Provider value="card">
      <View style={[{ gap }, box, style]}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={16} weight={600} accessibilityRole="header">{title}</Txt>
              {text ? <Small>{text}</Small> : null}
            </View>
            {right}
          </View>
        ) : null}
        {children}
      </View>
    </Surface.Provider>
  );
}

// A low field in a row of several: a price, a dish, a number.
//   left   quiet words before what is typed: ₹
//   wrong  what is typed cannot be right
export function SmallField({ ref, left, wrong, style, words, ...input }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const strong = t.name === 'contrast';
  return (
    <View style={[{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 13, borderWidth: 2, borderColor: wrong ? t.c.error : focused ? t.c.ink : strong ? t.c.border : t.c.fill, backgroundColor: t.c.fill }, style]}>
      {left ? <Txt size={14} weight={600} color="textSecondary">{left}</Txt> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={t.c.textSecondary}
        aria-invalid={!!wrong}
        {...input}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); input.onBlur?.(); }}
        style={[{ flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0, paddingHorizontal: 0, fontFamily: fonts[600], fontSize: t.text(16).fontSize, color: t.c.text }, Platform.select({ web: { outlineStyle: 'none' } }), words]}
      />
    </View>
  );
}

// − 12 +, and the number can be typed.
export function Amount({ label, value, onChange, min = 0, max = 99 }) {
  const t = useTheme();
  const [typed, setTyped] = useState(null); // the words in the field while it is typed in
  const type = (words) => {
    const digits = words.replace(/\D/g, '').slice(0, String(max).length);
    setTyped(digits);
    if (digits) onChange(Math.max(min, Math.min(max, Number(digits))));
  };
  const key = (glyph, to, name) => {
    const off = to < min || to > max;
    return (
      <Press onPress={() => { setTyped(null); onChange(to); }} disabled={off} accessibilityRole="button" accessibilityLabel={`${name}: ${label}`} accessibilityState={{ disabled: off }} aria-disabled={off} style={({ pressed, hovered }) => [{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: !off && (pressed || hovered) ? t.c.fill2 : t.c.fill }, t.outline]}>
        <Glyph name={glyph} size={18} color={off ? 'off' : 'text'} />
      </Press>
    );
  };
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <Txt size={13} weight={600} style={{ paddingHorizontal: 4 }}>{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {key('minus', value - 1, 'Less')}
        <SmallField value={typed ?? String(value)} onChangeText={type} onBlur={() => setTyped(null)} selectTextOnFocus keyboardType="number-pad" inputMode="numeric" accessibilityLabel={label} style={{ flex: 1, minWidth: 0, paddingHorizontal: 4 }} words={{ textAlign: 'center' }} />
        {key('plus', value + 1, 'More')}
      </View>
    </View>
  );
}
