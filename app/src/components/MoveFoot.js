import { useWindowDimensions, View } from 'react-native';
import { useTheme } from '../theme';
import { useDesk } from '../lib/desk';
import { useNow } from '../lib/useNow';
import { useTablet } from '../lib/tablet';
import { useFloorFilter } from '../lib/floorFilter';
import { floorUnits } from '../lib/units';
import { Txt } from './Txt';
import { AppHeader } from './AppHeader';
import { Button } from './Button';
import { DeskButton } from './Desk';
import { FloorFilter } from './FloorFilter';
import { Screen } from './Screen';
import { FillPlan, FloorPlan } from './FloorPlan';
import { FootBar, TabHead } from './Tab';

// The foot of the pages that change tables (boards TableTransfer, TableMerge and TableSplit, Mark 2)
// and of a tablet's details form: what will happen on the left, what it adds up to on the right, and
// the one button under them. On a desktop and on a tablet they stand in one row.
//   warn      the words on the right say something to look at
//   onCancel  on a tablet: a way back beside the button (boards TabTableTransfer, TabTableMerge)
// How much of a tablet's page this foot takes, with the space over it. The floor page keeps as much free
// under its tables, so they stand in the same places on all of them.
export const FOOT_ROOM = 88;

export function MoveFoot({ what, sum, warn, title, disabled, busy, onPress, onCancel }) {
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
        <View style={{ flex: 1, minWidth: 0, gap: 2, paddingLeft: 10 }}>{words}</View>
        {onCancel ? <Button title="Cancel" variant="secondary" disabled={busy} onPress={onCancel} style={{ height: 56, borderRadius: 18, paddingHorizontal: 22 }} /> : null}
        <Button title={title} after={onCancel && !disabled ? 'check' : undefined} disabled={disabled} loading={busy} onPress={onPress} style={{ height: 56, borderRadius: 18, ...(onCancel ? { paddingHorizontal: 26 } : { width: held === 'wide' ? 340 : 300 }) }} />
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

// In place of the dining areas' tabs, on a page that stays in one of them: which one, and why.
function PlaceStrip({ name, text }) {
  const t = useTheme();
  return (
    <View style={{ height: 44, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: t.hair, borderBottomColor: t.c.rule }}>
      <View style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: t.c.primary }} />
      <Txt size={15} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
        {name}
      </Txt>
      <Txt size={13} weight={500} color="textSecondary" numberOfLines={1}>
        · {text}
      </Txt>
    </View>
  );
}

// The page around it. On a phone and a desktop the foot stands at the edge and the page scrolls behind
// it. On a waiter's tablet it is the floor as they know it (boards TabTableTransfer, TabTableMerge):
// the areas, the filter and every table's own card, with the foot under the plan.
//   crumb     this step's name in the trail; title, sub  the page's title and the line under it
//   hint      that line on a tablet, where there is room to say more
//   leave     back to where it was opened
//   picker    which dining area is on the plan (left out when there is no choice)
//   strip     { name, text } in its place, on a tablet
//   plan      the plan's own properties: tables, pick; or children, for what stands in its place
//   children  also what opens over the page
export function MovePage({ crumb, title, sub, hint, leave, picker, strip, plan, foot, children }) {
  const desk = useDesk();
  const held = useTablet();
  const now = useNow();
  const { height } = useWindowDimensions();
  const filter = useFloorFilter(plan ? floorUnits(plan.tables) : []);
  if (held) {
    return (
      <Screen fixed header={<AppHeader crumbs={[{ label: 'Tables', onPress: leave }, { label: crumb }]} />}>
        <TabHead title={title} sub={hint ?? sub} />
        {strip ? <PlaceStrip {...strip} /> : picker}
        {plan ? (
          <>
            <View style={{ height: 12 }} />
            <FloorFilter floor={filter} />
            <FillPlan {...plan} now={now} dim={filter.dim} filtered={filter.filter !== 'all'} style={{ marginTop: 12 }} />
          </>
        ) : (
          <View style={{ height: 12 }} />
        )}
        {children}
        {foot ? <View style={{ marginTop: 12 }}>{foot}</View> : null}
      </Screen>
    );
  }
  return (
    <Screen header={<AppHeader crumb={crumb} title={title} subtitle={sub} back onBack={leave} />} footer={foot} near={!plan} narrow={desk && !plan}>
      {picker}
      {plan ? (
        <View style={{ paddingTop: picker ? 10 : 4 }}>
          <FloorPlan {...plan} now={now} roomy={desk ? Math.max(480, height - 330) : undefined} />
        </View>
      ) : null}
      {children}
    </Screen>
  );
}
