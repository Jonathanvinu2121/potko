import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useDraft } from '../../../src/store/draft';
import { api } from '../../../src/lib/api';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Chip } from '../../../src/components/Chip';
import { ChipRow } from '../../../src/components/Lists';
import { Sec } from '../../../src/components/Rows';
import { Button } from '../../../src/components/Button';
import { TextField } from '../../../src/components/TextField';

// Who the order is for.
//   Delivery: customer name is required; phone and address are optional.
//   Takeaway (in-car): car number OR name, at least one.
export default function Details() {
  const router = useRouter();
  const delivery = useLocalSearchParams().type !== 'takeaway';
  const type = delivery ? 'delivery' : 'takeaway';
  const draft = useDraft();

  // Coming back from the menu shows what was typed before.
  const same = draft.type === type;
  const [name, setName] = useState(same ? draft.customerName : '');
  const [phone, setPhone] = useState(same ? draft.customerPhone : '');
  const [address, setAddress] = useState(same ? draft.deliveryAddress : '');
  const [car, setCar] = useState(same ? draft.carNumber : '');
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    api(`/orders/recent-customers?type=${type}`)
      .then((data) => setRecent(data.customers))
      .catch(() => {}); // the form works without suggestions
  }, [type]);

  const valid = delivery ? name.trim().length > 0 : name.trim().length > 0 || car.trim().length > 0;

  const fill = (c) => {
    setName(c.customer_name || '');
    setPhone(c.customer_phone || '');
    setAddress(c.delivery_address || '');
    setCar(c.car_number || '');
  };

  const next = () => {
    const details = {
      customerName: name.trim(),
      customerPhone: phone.trim(),
      deliveryAddress: delivery ? address.trim() : '',
      carNumber: delivery ? '' : car.trim().toUpperCase(),
    };
    if (same) draft.setDetails(details);
    else draft.start(type, details);
    router.push('/new-order/menu');
  };

  return (
    <Screen narrow header={<AppHeader title={delivery ? 'Who is this for?' : 'Which car should we find?'} subtitle={delivery ? 'Only the customer name is required.' : 'Enter car number or name.'} crumb={delivery ? 'Delivery Details' : 'Car Details'} crumbIcon={delivery ? 'moped-outline' : 'car-outline'} back />} footer={<Button title="Continue to Menu" disabled={!valid} onPress={next} />}>
      <View style={{ gap: 18, paddingTop: 8 }}>
        {delivery ? (
          <>
            <TextField label="Customer name" value={name} onChangeText={setName} placeholder="e.g. Rahul Mehta" autoCapitalize="words" maxLength={80} />
            <TextField label="Phone" optional value={phone} onChangeText={setPhone} placeholder="98765 43210" keyboardType="phone-pad" maxLength={20} />
            <TextField label="Delivery address" optional value={address} onChangeText={setAddress} placeholder="House, street, landmark" autoCapitalize="sentences" multiline maxLength={200} />
          </>
        ) : (
          <>
            <TextField label="Car number" large value={car} onChangeText={setCar} placeholder="PB10AB1234" autoCapitalize="characters" maxLength={20} />
            <TextField label="Customer name" optional="one of these is required" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" maxLength={80} />
          </>
        )}
      </View>

      {recent.length > 0 ? (
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Sec title={delivery ? 'Recent customers' : 'Recent cars'} />
          <ChipRow>
            {recent.map((c, index) => (
              <Chip key={index} label={c.car_number || c.customer_name} onPress={() => fill(c)} />
            ))}
          </ChipRow>
        </View>
      ) : null}
    </Screen>
  );
}
