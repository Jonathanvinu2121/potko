// "Seat guests at Table 1" on a tablet (board TabHomeSeat): which table, how many sit down, and on to
// the menu. floor is the page's useWaiterFloor().
import { View } from 'react-native';
import { usePlaceNames } from '../../lib/places';
import { useTheme } from '../../theme';
import { plural, tableName } from '../../lib/format';
import { groupLabel } from '../../lib/units';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Stepper } from '../../components/Stepper';
import { Txt } from '../../components/Txt';

export function SeatDialog({ floor }) {
  const placeOf = usePlaceNames();
  const t = useTheme();
  const { seating } = floor;
  if (!seating) return <BottomSheet visible={false} onClose={floor.closeSeating} />;
  const { table, guests } = seating;
  const label = groupLabel(table);
  const title = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={[{ minWidth: 56, height: 56, paddingHorizontal: 8, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.fill }, t.outline]}>
        <Txt size={17} weight={600} numberOfLines={1}>
          {label}
        </Txt>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={22} weight={600} accessibilityRole="header" numberOfLines={2} style={{ lineHeight: Math.round(t.text(22).fontSize * 1.25) }}>
          Seat guests at {tableName(label)}
        </Txt>
        <Txt size={13} weight={500} color="textSecondary">
          {[placeOf(table.area_id), plural(table.seats, 'seat')].filter(Boolean).join(' · ')}
        </Txt>
      </View>
    </View>
  );
  return (
    <BottomSheet
      visible
      width={440}
      onClose={floor.closeSeating}
      title={title}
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
