import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useDraft } from '../store/draft';
import { api } from './api';

// Who an order without a table is for: the form's rules, the same on a phone and on a tablet.

// The ways to order without a table. To the server the first two are both a takeaway; a phone has one
// card for them and asks for the car.
export const AWAY = [
  { key: 'counter', type: 'takeaway', glyph: 'bag-heart', title: 'Takeaway', text: 'Counter · name & phone' },
  { key: 'car', type: 'takeaway', glyph: 'car', title: 'In-car', text: 'Curbside · car number' },
  { key: 'delivery', type: 'delivery', glyph: 'scooter', title: 'Delivery', text: 'Our riders · address' },
];

// What each of them asks for, in this order. The first is required; for a car the name will do too.
const ASKED = { counter: ['name', 'phone'], car: ['car', 'name'], delivery: ['name', 'phone', 'address'] };
const FIELDS = {
  name: { label: 'Customer name', placeholder: 'e.g. Rahul Mehta', autoCapitalize: 'words', maxLength: 80 },
  phone: { label: 'Phone', optional: true, placeholder: '98765 43210', keyboardType: 'phone-pad', maxLength: 20 },
  address: { label: 'Delivery address', optional: true, placeholder: 'House, street, landmark', autoCapitalize: 'sentences', multiline: true, maxLength: 200 },
  car: { label: 'Car number', placeholder: 'PB10AB1234', autoCapitalize: 'characters', maxLength: 20 },
};
const COLUMN = { name: 'customer_name', phone: 'customer_phone', address: 'delivery_address', car: 'car_number' };

// Gives:
//   kind    'counter', 'car' or 'delivery'
//   title, hint   what the page asks
//   asked   the names of its fields; field(name) is everything a <TextField> needs for one
//   recent  people (or cars) who ordered lately: null until they are known, then a list that may be
//           empty. fill(one) puts one in the form, isIn(one) says whether it is there now.
//   valid   enough is known; next() keeps it and goes on to the menu
export function useDetails() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const draft = useDraft();
  // Back here from the menu by the trail, the address says nothing: the order that was begun does.
  const type = (params.type ?? draft.type) === 'takeaway' ? 'takeaway' : 'delivery';
  const kind = type === 'delivery' ? 'delivery' : (params.kind ?? draft.kind) === 'counter' ? 'counter' : 'car';
  const asked = ASKED[kind];

  // Coming back from the menu shows what was typed before.
  const same = draft.type === type && !draft.addTo;
  const [values, setValues] = useState(() =>
    same ? { name: draft.customerName, phone: draft.customerPhone, address: draft.deliveryAddress, car: draft.carNumber } : { name: '', phone: '', address: '', car: '' }
  );
  const [lately, setLately] = useState(null);
  const boxes = useRef({});

  useEffect(() => {
    let here = true;
    api(`/orders/recent-customers?type=${type}`)
      .then((data) => here && setLately(data.customers))
      .catch(() => here && setLately([])); // the form works without suggestions
    return () => {
      here = false;
    };
  }, [type]);

  const said = (key) => values[key].trim();
  const valid = kind === 'car' ? !!(said('car') || said('name')) : !!said('name');

  // At the counter only the name and the phone count: a car with no name is no help there, and
  // somebody who came with two cars is one person.
  const known = (c) => asked.map((key) => c[COLUMN[key]] || '');
  const recent = lately?.filter((c, i, all) => (kind === 'car' ? c.car_number || c.customer_name : c.customer_name) && all.findIndex((x) => known(x).join('|') === known(c).join('|')) === i) ?? null;

  const next = () => {
    if (!valid) return;
    const details = {
      kind,
      customerName: said('name'),
      customerPhone: said('phone'),
      deliveryAddress: kind === 'delivery' ? said('address') : '',
      carNumber: kind === 'car' ? said('car').toUpperCase() : '',
    };
    if (same) draft.setDetails(details);
    else draft.start(type, details);
    router.push('/new-order/menu');
  };

  const field = (key) => {
    const after = asked[asked.indexOf(key) + 1];
    return {
      ...FIELDS[key],
      ...(kind === 'car' && key === 'name' ? { optional: 'one of these is required', placeholder: 'Name' } : null),
      ref: (box) => {
        boxes.current[key] = box;
      },
      value: values[key],
      onChangeText: (text) => setValues((v) => ({ ...v, [key]: text })),
      // The key at the end of the keyboard goes to the next field, and from the last one to the menu.
      ...(FIELDS[key].multiline
        ? null
        : { returnKeyType: after ? 'next' : 'go', submitBehavior: after ? 'submit' : 'blurAndSubmit', onSubmitEditing: () => (after ? boxes.current[after]?.focus() : next()) }),
    };
  };

  return {
    kind,
    title: kind === 'car' ? 'Which car should we find?' : 'Who is this for?',
    hint: kind === 'car' ? 'Enter car number or name.' : 'Only the customer name is required.',
    asked,
    field,
    values,
    recent,
    fill: (c) => setValues({ name: c.customer_name || '', phone: c.customer_phone || '', address: c.delivery_address || '', car: c.car_number || '' }),
    isIn: (c) => known(c).every((text, i) => text === said(asked[i])),
    valid,
    next,
  };
}
