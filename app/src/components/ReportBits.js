// Pieces of the report screens: the date choices, a headline number, a titled card.
import { Children, useState } from 'react';
import { View } from 'react-native';
import { RANGES, arrow, inWords, spanWords } from '../lib/reports';
import { Kpi as Number } from './Bits';
import { Card } from './Card';
import { Chip } from './Chip';
import { ChipRow } from './Lists';
import { CustomDates } from './DateRange';
import { Icon } from './Icon';
import { Txt, Small } from './Txt';

// Today | 7 Days | 30 Days | 3 Months | 1 Year | Custom. Custom asks for the first and last day.
export function RangeBar({ period, onChange }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <ChipRow>
        {RANGES.map((range) => (
          <Chip
            key={range.key}
            label={range.key === 'custom' && period.range === 'custom' ? spanWords(period.from, period.to) : range.label}
            icon={range.key === 'custom' ? 'calendar-range' : undefined}
            selected={period.range === range.key}
            onPress={() => (range.key === 'custom' ? setOpen(true) : onChange({ range: range.key }))}
          />
        ))}
      </ChipRow>
      <CustomDates visible={open} onClose={() => setOpen(false)} from={period.from} to={period.to} onPick={(days) => onChange({ range: 'custom', ...days })} />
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
  const under = compared ? (move ? (move.flat ? 'Same as before' : `${arrow(move)} vs before`) : 'Not enough data') : hint;
  return (
    <Number
      label={label}
      value={value}
      under={under}
      spoken={inWords(under)}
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
