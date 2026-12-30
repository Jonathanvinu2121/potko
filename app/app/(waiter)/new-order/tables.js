import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useNow } from '../../../src/lib/useNow';
import { useTablet } from '../../../src/lib/tablet';
import { plural, tableName } from '../../../src/lib/format';
import { FLOOR_STATES, useWaiterFloor } from '../../../src/lib/useWaiterFloor';
import { TABLES_PATHS } from '../../../src/lib/paths';
import { usePlaceNames } from '../../../src/lib/places';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt, Small } from '../../../src/components/Txt';
import { Button } from '../../../src/components/Button';
import { EmptyState } from '../../../src/components/EmptyState';
import { Skeleton } from '../../../src/components/Skeleton';
import { Segments } from '../../../src/components/Kit';
import { FloorPlan } from '../../../src/components/FloorPlan';
import { TableSheet } from '../../../src/components/TableSheet';
import { SplitParts } from '../../../src/components/SplitParts';
import { AreaPicker } from '../../../src/components/AreaPicker';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { Stepper } from '../../../src/components/Stepper';
import { TabTables } from '../../../src/screens/tab/Tables';

export default function Tables() {
  return useTablet() ? <TabTables /> : <PhoneTables />;
}

// The floor plan: the tables this waiter serves, live, where they stand in each dining area.
//   Tap a table    a free table asks how many guests, becomes yours and its order starts; one of
//                  your tables with an order opens that order; a split table shows its parts.
//   Hold a table   Transfer, Merge, Split.
// The filters fade the tables they leave out, so every table stays where it is in the room.
function PhoneTables() {
  const router = useRouter();
  const now = useNow();
  const floor = useWaiterFloor({ onBusy: (table) => router.push(TABLES_PATHS.order(table.order_id)) });
  const { seating } = floor;
  const placeOf = usePlaceNames();

  return (
    <Screen header={<AppHeader />} gap={0}>
      <Txt size={24} weight={600} accessibilityRole="header" style={{ marginBottom: 8 }}>
        Floor Plan
      </Txt>
      <AreaPicker {...floor.picker} free={floor.freeIn} />
      <View style={{ height: 12 }} />
      <Segments
        options={FLOOR_STATES.map((f) => ({ value: f.key, label: `${f.label} ${floor.counts[f.key]}`, said: `${f.label}, ${floor.counts[f.key]}`, line: f.line }))}
        value={floor.filter}
        onChange={floor.setFilter}
      />
      <View style={{ height: 12 }} />

      {!floor.synced ? (
        <Skeleton height={456} radius={24} />
      ) : floor.here.length === 0 ? (
        <EmptyState art="table" title={floor.areas.length === 0 ? 'No tables assigned to you' : 'No tables in this area'} text="Ask your manager to assign you tables." />
      ) : (
        <>
          <FloorPlan tables={floor.onPlan} now={now} onPress={floor.tap} onLongPress={floor.hold} isTaken={floor.isTaken} busyId={floor.busyId} dim={floor.dim} showAmount={false} notes />
          <Small center style={{ paddingTop: 12 }}>
            {floor.filter !== 'all' && floor.shown === 0
              ? `No ${FLOOR_STATES.find((f) => f.key === floor.filter).label.toLowerCase()} tables here right now.`
              : 'Hold a table to split, merge or transfer it'}
          </Small>
        </>
      )}

      <TableSheet table={floor.sheetTable} onClose={floor.closeSheet} paths={TABLES_PATHS} />
      <SplitParts floor={floor} now={now} paths={TABLES_PATHS} />
      <BottomSheet
        visible={!!seating}
        onClose={floor.closeSeating}
        title={seating ? `Seat guests at ${tableName(seating.table.label)}` : ''}
        subtitle={seating ? [placeOf(seating.table.area_id), plural(seating.table.seats, 'seat')].filter(Boolean).join(' · ') : undefined}
        footer={<Button icon="users" iconSize={22} title={seating ? `Seat ${plural(seating.guests, 'guest')}` : 'Seat'} onPress={floor.seat} />}
      >
        {seating ? <Stepper large name={seating.guests === 1 ? 'guest' : 'guests'} value={seating.guests} min={1} max={99} onChange={floor.setGuests} /> : null}
      </BottomSheet>
    </Screen>
  );
}
