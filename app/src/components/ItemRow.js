import { View } from 'react-native';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { VegMark } from './VegMark';

// A red line that must not be missed: an allergy.
export function Alert({ children, icon = 'alert-outline', style }) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: t.c.errorTint }, t.outline, style]}>
      <Icon name={icon} size={18} color="error" />
      <Txt weight={600} color="error" style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

// One ordered dish on a kitchen ticket: how many, veg or not, the dish, its portion and changes,
// the waiter's note, and a red line when there is an allergy.
//   right  something at the far right (the round tick)
//   badge  something after the name ("New")
//   done   set back: the chef has finished this dish
//   big    larger, for the ticket on its own screen
//   dead   struck through: it is not being made
export function ItemRow({ qty, name, veg, size, customisations = [], note, allergyNote, right, badge, done, big, dead, children }) {
  const t = useTheme();
  const details = [size, ...customisations].filter(Boolean).join(' · ');
  const line = t.text(big ? 22 : 17).lineHeight;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 12, opacity: dead ? 0.75 : 1 }}>
        <Txt size={22} weight={700} tabular style={{ minWidth: 34, lineHeight: Math.max(line, t.text(22).fontSize + 4) }} color={dead ? 'textSecondary' : 'text'}>
          {qty}×
        </Txt>
        <View style={{ minHeight: line, justifyContent: 'center' }}>
          <VegMark veg={veg} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
            <Txt size={big ? 22 : 17} weight={big ? 700 : 600} color={done || dead ? 'textSecondary' : 'text'} style={[{ flexShrink: 1 }, dead && { textDecorationLine: 'line-through' }]}>
              {name}
            </Txt>
            {badge}
          </View>
          {details ? (
            <Txt weight={500} color="textSecondary">
              {details}
            </Txt>
          ) : null}
          {note ? <Txt style={{ paddingTop: 2 }}>{note}</Txt> : null}
          {allergyNote ? <Alert style={{ marginTop: 6 }}>Allergy: {allergyNote}</Alert> : null}
          {children}
        </View>
      </View>
      {right}
    </View>
  );
}
