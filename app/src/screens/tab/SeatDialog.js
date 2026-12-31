// "Seat guests at Table 1" on a tablet (board TabHomeSeat): which table, how many sit down, and on to
// the menu. floor is the page's useWaiterFloor().
import { View } from 'react-native';
import { usePlaceNames } from '../../lib/places';
import { plural, tableName } from '../../lib/format';
import { groupLabel } from '../../lib/units';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Stepper } from '../../components/Stepper';
import { DialogHead } from '../../components/Tab';

export function SeatDialog({ floor }) {
  const placeOf = usePlaceNames();
  const { seating } = floor;
  if (!seating) return <BottomSheet visible={false} onClose={floor.closeSeating} />;
  const { table, guests } = seating;
  const label = groupLabel(table);
  return (
    <BottomSheet
      visible
      width={440}
      onClose={floor.closeSeating}
      title={<DialogHead mark={label} title={`Seat guests at ${tableName(label)}`} sub={[placeOf(table.area_id), plural(table.seats, 'seat')].filter(Boolean).join(' · ')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Cancel" variant="secondary" onPress={floor.closeSeating} style={{ borderRadius: 18, paddingHorizontal: 22 }} />
          <Button title={`Seat ${guests} & start order`} after="arrow-right" onPress={floor.seat} style={{ flex: 1, borderRadius: 18 }} />
        </View>
      }
    >
      <Stepper large name="guests" under={guests > table.seats ? `${plural(guests - table.seats, 'chair')} more than its ${table.seats}` : `of ${plural(table.seats, 'seat')}`} value={guests} min={1} max={99} onChange={floor.setGuests} />
    </BottomSheet>
  );
}
