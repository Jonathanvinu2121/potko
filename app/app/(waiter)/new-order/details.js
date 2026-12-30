import { View } from 'react-native';
import { useDetails } from '../../../src/lib/useDetails';
import { useTablet } from '../../../src/lib/tablet';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Chip } from '../../../src/components/Chip';
import { ChipRow } from '../../../src/components/Lists';
import { Sec } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { TextField } from '../../../src/components/TextField';
import { TabDetails } from '../../../src/screens/tab/Details';

export default function Details() {
  return useTablet() ? <TabDetails /> : <PhoneDetails />;
}

const CRUMB = { counter: ['Takeaway Details', 'shopping-outline'], car: ['Car Details', 'car-outline'], delivery: ['Delivery Details', 'moped-outline'] };

// Who the order is for (see useDetails for what is asked).
function PhoneDetails() {
  const form = useDetails();
  const car = form.kind === 'car';
  const [crumb, icon] = CRUMB[form.kind];
  return (
    <Screen narrow header={<AppHeader title={form.title} subtitle={form.hint} crumb={crumb} crumbIcon={icon} back />} footer={<Button title="Continue to Menu" disabled={!form.valid} onPress={form.next} />}>
      <View style={{ gap: 18, paddingTop: 8 }}>
        {form.asked.map((key) => (
          <TextField key={key} {...form.field(key)} large={key === 'car'} />
        ))}
      </View>
      {form.recent?.length ? (
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Sec title={car ? 'Recent cars' : 'Recent customers'} />
          <ChipRow>
            {form.recent.map((c, index) => (
              <Chip key={index} label={(car && c.car_number) || c.customer_name} onPress={() => form.fill(c)} />
            ))}
          </ChipRow>
        </View>
      ) : null}
    </Screen>
  );
}
