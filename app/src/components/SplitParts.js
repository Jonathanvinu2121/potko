import { useRouter } from 'expo-router';
import { tableName } from '../lib/format';
import { BottomSheet } from './BottomSheet';
import { TableGroupCard } from './TableCard';

// The parts of a split table that had no room of its own on the plan: tap one to open it, hold it for
// what can be done with it. floor is the page's useWaiterFloor(); paths where splitting again leads, or
// onSplit(tableId), where it is a dialog over the page.
export function SplitParts({ floor, now, paths, onSplit }) {
  const router = useRouter();
  const unit = floor.splitUnit;
  return (
    <BottomSheet visible={!!unit} onClose={floor.closeSplit} title={unit ? tableName(unit.table.label) : ''} subtitle="Split into parts. Tap a part to open it, hold it for more.">
      {unit ? (
        <TableGroupCard
          unit={unit}
          now={now}
          isMine={(x) => !floor.isTaken(x)}
          isTaken={floor.isTaken}
          busyId={floor.busyId}
          shakes={{}}
          onPressTable={floor.tap}
          onLongPressTable={floor.hold}
          onChange={() => {
            floor.closeSplit();
            if (onSplit) onSplit(unit.table.id);
            else router.push(paths.split(unit.table.id));
          }}
        />
      ) : null}
    </BottomSheet>
  );
}
