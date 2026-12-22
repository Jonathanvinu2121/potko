// Form pieces: a menu of actions for one row, a labelled group of choices, an on/off row with its
// explanation, a labelled number, and the switch itself.
import { useEffect, useRef } from 'react';
import { Animated, Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { BottomSheet } from './BottomSheet';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { Glyph } from './Glyph';
import { Stepper } from './Stepper';
import { Chip } from './Chip';
import { ActionRow } from './Lists';
import { Head } from './Rows';

// The menu behind a row's three dots.
//   actions: [{ icon, title, subtitle?, destructive?, disabled?, onPress }]  (falsy entries are skipped)
export function ActionSheet({ visible, title, subtitle, onClose, actions = [] }) {
  const t = useTheme();
  const shown = actions.filter(Boolean);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle} flush>
      <View>
        {shown.map((action, index) => (
          <View key={action.title}>
            {index > 0 ? <View style={{ height: t.hair, marginLeft: 58, marginRight: 20, backgroundColor: t.c.line }} /> : null}
            <View style={{ paddingHorizontal: 4 }}>
              <ActionRow
                icon={action.icon}
                title={action.title}
                subtitle={action.subtitle}
                destructive={action.destructive}
                disabled={action.disabled}
                chevron={false}
                tile={false}
                onPress={() => {
                  onClose();
                  action.onPress();
                }}
              />
            </View>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

// The three dots that open a row's menu.
export function MoreButton({ onPress, label = 'More actions' }) {
  const t = useTheme();
  return (
    <Press scale={0.98}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ left: 2, right: 2 }}
      style={({ pressed }) => ({ width: 40, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.fill : 'transparent' })}
    >
      <Glyph name="kebab" size={18} color="textSecondary" />
    </Press>
  );
}

// A labelled set of choices where one is picked: Indoor / Outdoor / Private.
// options: [{ value, label, icon?, left? }]
export function Choices({ label, required, options, value, onChange }) {
  return (
    <View style={{ gap: 8 }}>
      {label ? (
        <Txt size={13} weight={600} style={{ paddingHorizontal: 4 }}>
          {label}
          {required ? ' *' : ''}
        </Txt>
      ) : null}
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((option) => (
          <Chip key={String(option.value)} label={option.label} icon={option.icon} left={option.left} selected={option.value === value} onPress={() => onChange(option.value)} />
        ))}
      </View>
    </View>
  );
}

// The switch: green when on. It only shows the state; the row around it takes the touch.
//   accent  the setup lists' switch (board M9): smaller, orange while on
export function SwitchMark({ value, disabled, accent }) {
  const t = useTheme();
  const w = accent ? 48 : 52;
  const h = accent ? 28 : 32;
  const knob = h - 6;
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [value, at]);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[{ pointerEvents: 'none', width: w, height: h, borderRadius: h / 2, justifyContent: 'center', backgroundColor: value ? (accent ? t.c.primary : t.c.made) : t.c.switchOff, opacity: disabled ? 0.5 : 1 }, t.outline]}
    >
      <Animated.View
        style={{ position: 'absolute', left: t.outline ? 1.5 : 3, width: knob, height: knob, borderRadius: knob / 2, backgroundColor: t.c.knob, boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.2)', transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, w - h] }) }] }}
      />
    </View>
  );
}

// An on/off setting with a title and a line that says what it does.
// The whole row is the switch: a tap on its words flips it too, and a screen reader hears the
// title with On or Off.
//   plain  no side margins of its own (inside a padded block)
export function SwitchRow({ title, text, value, onChange, disabled, icon, plain }) {
  const t = useTheme();
  return (
    <Press scale={0.98}
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={text}
      accessibilityState={{ checked: !!value, disabled: !!disabled }}
      aria-checked={!!value}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: plain ? 48 : t.d.row, paddingVertical: plain ? 6 : 12, paddingHorizontal: plain ? 0 : 16, backgroundColor: pressed && !plain ? t.c.fill : 'transparent' })}
    >
      {icon ? <Icon name={icon} color="textSecondary" /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <H>{title}</H>
        {text ? <Small>{text}</Small> : null}
      </View>
      <SwitchMark value={value} disabled={disabled} />
    </Press>
  );
}

// "Capacity / seats   [-] 4 [+]"
//   plain  no side margins of its own (inside a padded block)
export function NumberRow({ label, required, value, onChange, min = 1, max = 99, unit, plain }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: t.d.row, paddingVertical: 10, paddingHorizontal: plain ? 0 : 16 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <H>
          {label}
          {required ? ' *' : ''}
        </H>
        {unit ? <Small>{unit}</Small> : null}
      </View>
      <Stepper value={value} min={min} max={max} onChange={onChange} name={label} />
    </View>
  );
}

// A title above a part of a long form, with a line about it.
export function FormSection({ title, icon, text, children }) {
  return (
    <View style={{ gap: 10 }}>
      <Head title={title} icon={icon} text={text} />
      {children}
    </View>
  );
}
