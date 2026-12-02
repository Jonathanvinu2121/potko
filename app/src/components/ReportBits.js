// Pieces of the report screens: the date choices, a headline number, a titled card.
import { Children, useState } from 'react';
import { View } from 'react-native';
import { RANGES, dayString, isDay } from '../lib/reports';
import { Kpi as Number } from './Bits';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Card } from './Card';
import { Chip } from './Chip';
import { ChipRow } from './Lists';
import { TextField } from './TextField';
import { Icon } from './Icon';
import { Txt, Small } from './Txt';

const QUICK = [
  { label: 'Yesterday', from: () => dayString(-1), to: () => dayString(-1) },
  { label: 'This month', from: () => `${dayString().slice(0, 8)}01`, to: () => dayString() },
  {
    label: 'Last month',
    from: () => { const d = new Date(); d.setDate(0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; },
    to: () => { const d = new Date(); d.setDate(0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  },
];

// Today | 7 Days | 30 Days | 3 Months | 1 Year | Custom. Custom asks for the first and last day.
export function RangeBar({ period, onChange }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(period.from ?? dayString(-6));
  const [to, setTo] = useState(period.to ?? dayString());
  const valid = isDay(from) && isDay(to) && from <= to;
  const wrong = !!from && !!to && !valid;

  return (
    <>
      <ChipRow>
        {RANGES.map((range) => (
          <Chip
            key={range.key}
            label={range.key === 'custom' && period.range === 'custom' ? `${period.from} to ${period.to}` : range.label}
            icon={range.key === 'custom' ? 'calendar-range' : undefined}
            selected={period.range === range.key}
            onPress={() => (range.key === 'custom' ? setOpen(true) : onChange({ range: range.key }))}
          />
        ))}
      </ChipRow>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Custom dates"
        footer={<Button title="Show Report" disabled={!valid} onPress={() => { setOpen(false); onChange({ range: 'custom', from, to }); }} />}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {QUICK.map((q) => (
            <Chip key={q.label} label={q.label} selected={from === q.from() && to === q.to()} onPress={() => { setFrom(q.from()); setTo(q.to()); }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TextField label="First day" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} error={!!from && !isDay(from)} style={{ flex: 1 }} />
          <TextField label="Last day" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} error={!!to && !isDay(to)} style={{ flex: 1 }} />
        </View>
        <Txt size={13} weight={wrong ? 600 : 500} color={wrong ? 'error' : 'textSecondary'} style={{ paddingHorizontal: 4 }}>
          {!wrong ? 'Write each day as year-month-day, for example 2026-10-09. Up to 13 months.' : isDay(from) && isDay(to) ? 'The last day is before the first day.' : 'Write each day as year-month-day, for example 2026-10-09.'}
        </Txt>
      </BottomSheet>
    </>
  );
}

// The numbers of a page stand two beside each other, four on a tablet.
export function Kpis({ children }) {
  const all = Children.toArray(children);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {all}
      {all.length % 2 ? <View style={{ flexGrow: 1, flexBasis: 150 }} /> : null}
    </View>
  );
}

// A headline number. `move` is the change against the period before (from lib/reports change()),
// or null when there was nothing to compare with.
//   less  a fall is good news (discounts given)
export function Kpi({ label, value, move, compared, hint, less }) {
  const good = move && !move.flat ? (less ? !move.up : move.up) : null;
  const under = compared ? (move ? (move.flat ? 'Same as before' : `${move.up ? '↑' : '↓'} ${move.pct}% vs before`) : 'Not enough data') : hint;
  return (
    <Number
      label={label}
      value={value}
      under={under}
      spoken={under?.replace('↑', 'up').replace('↓', 'down')}
      tone={compared && good !== null ? (good ? 'successText' : 'errorText') : undefined}
      style={{ flexBasis: 150 }}
    />
  );
}

// A titled card. `note` explains what the numbers mean, in small print under the content.
export function Panel({ title, icon, right, note, children }) {
  return (
    <Card style={{ paddingVertical: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
          {icon ? <Icon name={icon} size={22} color="accent" /> : null}
          <Txt size={17} weight={700} accessibilityRole="header" style={{ flexShrink: 1 }}>
            {title}
          </Txt>
        </View>
        {right}
      </View>
      {children}
      {note ? <Small>{note}</Small> : null}
    </Card>
  );
}

export function Empty({ text = 'Nothing in this period yet.' }) {
  return (
    <Txt color="textSecondary" center style={{ paddingVertical: 24 }}>
      {text}
    </Txt>
  );
}
