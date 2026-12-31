import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTheme } from '../theme';
import { useLeave } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { useSplit } from '../lib/useSplit';
import { named } from '../lib/tableMoves';
import { plural, tableName } from '../lib/format';
import { Screen } from '../components/Screen';
import { AppHeader } from '../components/AppHeader';
import { Txt, H } from '../components/Txt';
import { Glyph } from '../components/Glyph';
import { Group } from '../components/Card';
import { Segments } from '../components/Kit';
import { Stepper } from '../components/Stepper';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Feedback';
import { MoveFoot } from '../components/MoveFoot';
import { Press } from '../theme/motion';

// Split a table by seats (board TableSplit, Mark 2): how many tables, and the seats of each (see
// useSplit). The floor then shows the new tables, with Undo. On a waiter's tablet it is a dialog over the
// floor (screens/tab/SplitDialog), so there this address opens the floor with it.
//   above  the page to go back to when this one was opened from a link
export function SplitTable({ tableId, above }) {
  return useTablet() ? <Redirect href={{ pathname: '/new-order/tables', params: { split: tableId } }} /> : <SplitPage tableId={tableId} above={above} />;
}

function SplitPage({ tableId, above }) {
  const t = useTheme();
  const leave = useLeave(above);
  const it = useSplit(tableId, leave);
  const { parent } = it;
  if (it.cannot) {
    return (
      <Screen header={<AppHeader crumb="Split" title="Split Table" back onBack={leave} />}>
        {it.synced ? <EmptyState art="table" title={parent ? 'This table has one seat' : 'This table is no longer there'} text="Go back to the tables." /> : null}
      </Screen>
    );
  }
  return (
    <Screen
      narrow
      near
      header={<AppHeader crumb="Split" title={`Split ${named(parent.label)}`} subtitle={it.facts.join(' · ')} back onBack={leave} />}
      footer={it.full ? null : <MoveFoot what={it.together} sum={`${it.used} of ${plural(parent.seats, 'seat')}`} title={it.title} disabled={!it.changed} busy={it.busy} onPress={it.split} />}
    >
      {it.asks ? (
        <Group style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingLeft: 20, paddingRight: 16 }}>
            <H style={{ flex: 1 }}>How many guests are seated?</H>
            <Stepper apart name="guests" value={it.asks.guests} min={1} max={it.asks.most} onChange={it.asks.tell} />
          </View>
        </Group>
      ) : null}
      {it.full ? (
        <Notice
          tone="warning"
          icon="account-group-outline"
          title="No free seats to split off"
          text={`The ${plural(it.party, 'guest')} at ${tableName(parent.label)} fill all ${plural(parent.seats, 'seat')}. Move them to a bigger table, or free a seat first.`}
        />
      ) : (
        <>
          {it.choices.length > 1 ? <Segments tall options={it.choices.map((n) => ({ value: n, label: `${n} tables` }))} value={it.count} onChange={it.choose} /> : null}
          <View style={[{ marginTop: it.choices.length > 1 ? 16 : 4, borderRadius: 24, borderWidth: 1, borderColor: t.c.track, backgroundColor: t.c.card }, t.outline]}>
            {it.rows.map((row, i) => (
              <View key={row.name} style={{ minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 20, marginRight: 16, borderTopWidth: i ? 1 : 0, borderTopColor: t.c.line }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4, paddingVertical: 12 }}>
                  <Txt size={17} weight={600} numberOfLines={1}>
                    {row.name}
                  </Txt>
                  <Txt size={13} weight={500} color="hint" numberOfLines={2}>
                    {row.what}
                  </Txt>
                </View>
                <Stepper apart name={`seats at ${row.name}`} value={row.seats} min={row.min} max={row.max} onChange={row.change} />
              </View>
            ))}
            {it.more ? (
              <Press onPress={it.more} accessibilityRole="button" style={({ pressed }) => ({ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderTopWidth: 1, borderTopColor: t.c.line, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: pressed ? t.c.fill : 'transparent' })}>
                <Glyph name="plus" size={15} color="orangeInk" />
                <Txt size={14} weight={600} color="orangeInk">
                  Add a table
                </Txt>
              </Press>
            ) : null}
          </View>
        </>
      )}
    </Screen>
  );
}
