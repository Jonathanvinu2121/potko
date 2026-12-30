// The first and last day of a report, chosen on a calendar. One tap gives the first day, the next one
// the last; the usual periods are one tap. With the keyboard the arrow keys move from day to day.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { dayString, dayWords } from '../lib/reports';
import { plural } from '../lib/format';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Chip } from './Chip';
import { Glyph } from './Glyph';
import { Txt } from './Txt';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const LONGEST = 400; // what the server adds up at once

// Days are written YYYY-MM-DD and counted in UTC, so a change of clocks can never lose one.
const at = (day) => new Date(`${day}T00:00:00Z`);
const said = (date) => date.toISOString().slice(0, 10);
const plus = (day, n) => said(new Date(at(day).getTime() + n * 86400000));
const first = (day) => `${day.slice(0, 8)}01`;
const monthPlus = (day, n) => { const d = at(first(day)); return said(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))); };
const weekday = (day) => (at(day).getUTCDay() + 6) % 7; // Monday 0
const between = (from, to) => Math.round((at(to) - at(from)) / 86400000) + 1;

const quick = (today) => {
  const month = first(today);
  const last = plus(month, -1);
  return [
    ['Yesterday', plus(today, -1), plus(today, -1)],
    ['This week', plus(today, -weekday(today)), today],
    ['This month', month, today],
    ['Last month', first(last), last],
  ];
};

function Arrow({ name, label, onPress, disabled }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={({ hovered }) => ({ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : 'transparent', opacity: disabled ? 0.35 : 1 })}>
      <Glyph name={name} size={18} color="text" />
    </Press>
  );
}

function Side({ label, day, on, onPress }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="radio" accessibilityLabel={`${label}: ${day ? dayWords(day) : 'not chosen yet'}`} accessibilityState={{ checked: on }} aria-checked={on} style={{ flex: 1, minHeight: 56, justifyContent: 'center', gap: 2, paddingHorizontal: 14, borderRadius: 14, borderWidth: on ? 1.5 : 1, margin: on ? 0 : 0.5, borderColor: on ? t.c.primary : t.c.cardLine, backgroundColor: on ? t.c.primaryWash : t.c.card }}>
      <Txt size={12} weight={500} color="textSecondary">{label}</Txt>
      <Txt size={15} weight={600} color={day ? 'text' : 'hint'} tabular>{day ? dayWords(day) : 'Tap a day'}</Txt>
    </Press>
  );
}

//   from, to   what is chosen now (YYYY-MM-DD), if anything
//   onPick({ from, to })
export function CustomDates({ visible, onClose, from, to, onPick }) {
  const t = useTheme();
  const today = dayString();
  const [a, setA] = useState(from ?? null);
  const [b, setB] = useState(to ?? null);
  const [side, setSide] = useState('from');
  const [month, setMonth] = useState(first(to ?? today));
  const [cursor, setCursor] = useState(to ?? today); // the day the arrow keys stand on
  const cells = useRef({});
  const moved = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setA(from ?? null);
    setB(to ?? null);
    setSide('from');
    setMonth(first(to ?? today));
    setCursor(to ?? today);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (moved.current) cells.current[cursor]?.focus?.();
    moved.current = false;
  }, [cursor, month]);

  const choose = (day) => {
    setCursor(day);
    if (side === 'to' && a && day >= a) {
      setB(day);
      setSide('from');
    } else {
      setA(day);
      setB(null);
      setSide('to');
    }
  };
  const key = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.nativeEvent.key];
    if (!step) return;
    e.preventDefault?.();
    const next = plus(cursor, step);
    if (next > today) return;
    moved.current = true;
    setCursor(next);
    setMonth(first(next));
  };
  const days = Array.from({ length: between(month, plus(monthPlus(month, 1), -1)) }, (_, i) => plus(month, i));
  const blanks = weekday(month);
  const grid = [...Array(blanks).fill(null), ...days];
  while (grid.length % 7) grid.push(null);
  const long = a && b ? between(a, b) : 0;
  const words = !a ? 'Choose the first day.' : !b ? 'Now choose the last day.' : long > LONGEST ? 'Choose up to 13 months at a time.' : plural(long, 'day');
  const stop = days.includes(cursor) ? cursor : days[0]; // the one day the Tab key reaches
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Custom dates" footer={<Button title="Show report" disabled={!a || !b || long > LONGEST} onPress={() => { onClose(); onPick({ from: a, to: b }); }} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {quick(today).map(([label, x, y]) => <Chip key={label} label={label} selected={a === x && b === y} onPress={() => { setA(x); setB(y); setSide('from'); setMonth(first(y)); setCursor(y); }} />)}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Which day to choose" style={{ flexDirection: 'row', gap: 10 }}>
        <Side label="First day" day={a} on={side === 'from'} onPress={() => setSide('from')} />
        <Side label="Last day" day={b} on={side === 'to'} onPress={() => setSide(a ? 'to' : 'from')} />
      </View>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Arrow name="chevron-left" label="The month before" onPress={() => setMonth(monthPlus(month, -1))} />
          <Txt size={15} weight={600} accessibilityLiveRegion="polite">{MONTHS[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}</Txt>
          <Arrow name="chevron-right" label="The month after" disabled={monthPlus(month, 1) > today} onPress={() => setMonth(monthPlus(month, 1))} />
        </View>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', paddingVertical: 6 }}>
          {WEEK.map((d) => <Txt key={d} size={12} weight={600} color="textSecondary" center style={{ flex: 1 }}>{d.slice(0, 2)}</Txt>)}
        </View>
        <View onKeyDown={key}>
          {Array.from({ length: grid.length / 7 }, (_, r) => (
            <View key={r} style={{ flexDirection: 'row' }}>
              {grid.slice(r * 7, r * 7 + 7).map((day, c) => {
                if (!day) return <View key={`x${c}`} style={{ flex: 1, height: 44 }} />;
                const end = day === a || day === b;
                const inside = a && b && day >= a && day <= b;
                const later = day > today;
                return (
                  <View key={day} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    {inside && a !== b ? <View style={{ position: 'absolute', top: 3, bottom: 3, left: day === a ? '50%' : 0, right: day === b ? '50%' : 0, backgroundColor: t.c.primaryTint }} /> : null}
                    <Press
                      ref={(el) => { cells.current[day] = el; }}
                      disabled={later}
                      tabIndex={day === stop ? 0 : -1}
                      onPress={() => choose(day)}
                      accessibilityRole="button"
                      accessibilityLabel={`${WEEK[weekday(day)]} ${dayWords(day)}${day === a ? ', first day' : ''}${day === b ? ', last day' : ''}`}
                      accessibilityState={{ selected: !!(end || inside), disabled: later }}
                      style={({ hovered }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: day === today && !end ? 1 : 0, borderColor: t.c.primary, backgroundColor: end ? t.c.primary : hovered && !later ? t.c.fill : 'transparent' })}
                    >
                      <Txt size={14} weight={end || day === today ? 600 : 500} color={end ? 'onPrimary' : later ? 'off' : 'text'} tabular allowFontScaling={false}>{Number(day.slice(8))}</Txt>
                    </Press>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
      <Txt size={13} weight={long > LONGEST ? 600 : 500} color={long > LONGEST ? 'error' : 'textSecondary'} center accessibilityLiveRegion="polite">{words}</Txt>
    </BottomSheet>
  );
}
