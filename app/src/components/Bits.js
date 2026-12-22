// Small building blocks shared by the manager and admin screens.
import { Fragment } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { MoreButton, SwitchMark } from './Forms';
import { Head } from './Rows';

// A titled block of content.
export function Section({ title, icon, text, right, link, children, style }) {
  return (
    <View style={[{ gap: 10 }, style]}>
      <Head title={title} icon={icon} text={text} right={right} link={link} />
      {children}
    </View>
  );
}

// One line in a list: title, optional second line, something at the right. Tappable when onPress is given.
export function Row({ title, subtitle, icon, right, onPress, dim }) {
  const t = useTheme();
  return (
    <Press scale={0.98}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? title : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: t.d.row,
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: pressed ? t.c.fill : 'transparent',
        opacity: dim ? 0.6 : 1,
      })}
    >
      {icon ? <Icon name={icon} color="textSecondary" /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <H>{title}</H>
        {subtitle ? <Small>{subtitle}</Small> : null}
      </View>
      {right}
      {onPress && !right ? <Icon name="chevron-right" size={20} color="textSecondary" /> : null}
    </Press>
  );
}

// An on/off switch with its label. The words say the state, so it never relies on colour.
// quiet: the label is only read out (rows in a list, where the row itself says what it is).
export function Toggle({ label, value, onChange, disabled, quiet, accent }) {
  return (
    // The whole 44 px box is the switch; the mark inside only shows the state (see SwitchRow).
    <Press scale={0.98}
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!value, disabled: !!disabled }}
      aria-checked={!!value}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, minWidth: 52 }}
    >
      {quiet ? null : (
        <Txt size={13} weight={600} color={value ? 'successText' : 'textSecondary'}>
          {label}
        </Txt>
      )}
      <SwitchMark value={value} disabled={disabled} accent={accent} />
    </Press>
  );
}

// A setting someone may only look at: what it is, and what it is set to.
export function ReadRow({ icon, label, value }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value || 'Not set'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: t.d.row, paddingVertical: 10, paddingHorizontal: 16 }}>
      <Icon name={icon} color="textSecondary" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Small>{label}</Small>
        <H color={value ? 'text' : 'textSecondary'}>{value || 'Not set'}</H>
      </View>
    </View>
  );
}

// A row of a list that is set up (dining areas, tables, categories, dishes): the handle it is dragged
// by, a picture, the name with what explains it, its switch and its three dots.
//   on, switchLabel, onSwitch, busy   the switch; left out when onSwitch is not given
//   more, moreLabel                   what the three dots open
//   badge, lines                      a label beside the name; words (or elements) under it
export function SetupRow({ handle, left, title, badge, lines = [], on = true, switchLabel, onSwitch, busy, more, moreLabel, onPress, label }) {
  const t = useTheme();
  const narrow = useWindowDimensions().width < 350; // the words get the room of the picture
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 64, paddingLeft: handle ? 4 : 14, paddingRight: 4 }}>
      {handle}
      <Press scale={0.98}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
      >
        {handle && narrow ? null : left}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
            <Txt size={15} weight={600} color={on ? 'text' : 'textSecondary'} style={{ flexShrink: 1 }}>
              {title}
            </Txt>
            {badge}
          </View>
          {lines.filter(Boolean).map((line, i) =>
            typeof line === 'string' ? (
              <Txt key={i} size={12} weight={500} color="textSecondary" tabular>
                {line}
              </Txt>
            ) : (
              <Fragment key={i}>{line}</Fragment>
            )
          )}
        </View>
      </Press>
      {onSwitch ? <Toggle quiet accent label={switchLabel} value={on} disabled={busy} onChange={onSwitch} /> : null}
      {more ? <MoreButton label={moreLabel} onPress={more} /> : null}
    </View>
  );
}

// One number of a page: what it is, the number, and a line under it (what it is compared with).
//   tone    the colour of that line; spoken: how it is read out
export function Kpi({ label, value, under, spoken, tone, style }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, spoken ?? under].filter(Boolean).join(', ')}
      style={[{ flexGrow: 1, flexBasis: 140, minWidth: 0, paddingVertical: 14, paddingHorizontal: 16, gap: 2, borderRadius: t.radius.card, backgroundColor: t.c.card }, t.lift, t.outline, style]}
    >
      <Small numberOfLines={2}>{label}</Small>
      <Txt size={30} weight={700} tabular numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {value}
      </Txt>
      {under ? (
        <Txt size={13} weight={tone ? 600 : 500} color={tone ?? 'textSecondary'} tabular>
          {under}
        </Txt>
      ) : null}
    </View>
  );
}

// A bar that fills up: 0..100.
export function Track({ pct, color, height = 8, style }) {
  const t = useTheme();
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: t.c.fill, overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height, borderRadius: height / 2, backgroundColor: color ?? t.c.bar }} />
    </View>
  );
}

// What happened, latest first: a dot for each entry with a line between them.
// entries: [{ key, title, sub, sub2, tone }]
export function Timeline({ entries }) {
  const t = useTheme();
  return (
    <View>
      {entries.map((entry, i) => {
        const last = i === entries.length - 1;
        return (
          <View key={entry.key ?? i} style={{ flexDirection: 'row', gap: 14, paddingBottom: last ? 0 : 18 }}>
            <View style={{ width: 12, alignItems: 'center' }}>
              {last ? null : <View style={{ position: 'absolute', top: 16, bottom: -22, width: 2, backgroundColor: t.c.fill2 }} />}
              <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 5, backgroundColor: t.c[entry.tone ?? 'textSecondary'] }} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight={600}>{entry.title}</Txt>
              {entry.sub ? <Small tabular>{entry.sub}</Small> : null}
              {entry.sub2 ? <Small>{entry.sub2}</Small> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Facts beside each other in one block: Dine-in / 2 guests | Maya / Waiter | 12 min / since 2:18 PM
// facts: [[title, words]]
export function Facts({ facts }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, paddingVertical: 14, paddingHorizontal: 4 }}>
      {facts.map(([title, words]) => (
        <View key={words} accessible style={{ flexGrow: 1, flexBasis: '30%', alignItems: 'center', paddingHorizontal: 4 }}>
          <H center tabular numberOfLines={2}>
            {title}
          </H>
          <Small center tabular>
            {words}
          </Small>
        </View>
      ))}
    </View>
  );
}
