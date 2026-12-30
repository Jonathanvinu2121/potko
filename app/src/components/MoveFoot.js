import { useWindowDimensions, View } from 'react-native';
import { useDesk } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { Txt } from './Txt';
import { Button } from './Button';
import { DeskButton } from './Desk';
import { Screen } from './Screen';
import { FillPlan, FloorPlan } from './FloorPlan';
import { FootBar } from './Tab';

// The foot of the pages that change tables (boards TableTransfer, TableMerge and TableSplit, Mark 2)
// and of a tablet's details form: what will happen on the left, what it adds up to on the right, and
// the one button under them. On a desktop and on a tablet they stand in one row.
//   warn  the words on the right say something to look at
export function MoveFoot({ what, sum, warn, title, disabled, busy, onPress }) {
  const desk = useDesk();
  const held = useTablet();
  const words = (
    <>
      <Txt size={held ? 16 : 14} weight={600} numberOfLines={2} style={{ flexShrink: 1 }}>
        {what}
      </Txt>
      {sum ? (
        <Txt size={held ? 13 : 14} weight={warn ? 600 : 500} color={warn ? 'errorText' : 'textSecondary'} tabular numberOfLines={2} accessibilityLiveRegion="polite" style={{ flexShrink: 1, textAlign: desk || held ? 'left' : 'right' }}>
          {sum}
        </Txt>
      ) : null}
    </>
  );
  if (held) {
    return (
      <FootBar>
        <View style={{ flex: 1, minWidth: 0, gap: 1, paddingLeft: 10 }}>{words}</View>
        <Button title={title} disabled={disabled} loading={busy} onPress={onPress} style={{ height: 56, borderRadius: 18, width: held === 'wide' ? 340 : 300 }} />
      </FootBar>
    );
  }
  if (desk) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 14 }}>{words}</View>
        <DeskButton tall variant="primary" title={title} disabled={disabled} busy={busy} onPress={onPress} style={{ minWidth: 220 }} />
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 14, paddingHorizontal: 4 }}>{words}</View>
      <Button title={title} disabled={disabled} loading={busy} onPress={onPress} />
    </View>
  );
}

// The page around it. On a phone and a desktop the foot stands at the edge and the page scrolls behind
// it; on a tablet the floor takes what the title, the areas and the foot leave of the page.
//   picker    which dining area is on the plan (left out when there is no choice)
//   plan      the plan's own properties: tables, pick; or children, for what stands in its place
//   children  also what opens over the page
export function MovePage({ header, picker, plan, foot, children }) {
  const desk = useDesk();
  const held = useTablet();
  const { height } = useWindowDimensions();
  if (held) {
    return (
      <Screen fixed header={header}>
        {picker}
        {plan ? <FillPlan {...plan} style={picker ? { marginTop: 12 } : null} /> : null}
        {children}
        {foot ? <View style={{ marginTop: 12 }}>{foot}</View> : null}
      </Screen>
    );
  }
  return (
    <Screen header={header} footer={foot} near={!plan} narrow={desk && !plan}>
      {picker}
      {plan ? (
        <View style={{ paddingTop: picker ? 10 : 4 }}>
          <FloorPlan {...plan} roomy={desk ? Math.max(480, height - 330) : undefined} />
        </View>
      ) : null}
      {children}
    </Screen>
  );
}
