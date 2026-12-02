import { View } from 'react-native';
import { Label } from './Txt';
import { Tabs } from './Lists';

// A row of equal-width choices where exactly one is selected, e.g. Font size S / M / L.
// options: [{ value, label }]
export function Segmented({ label, options, value, onChange }) {
  return (
    <View style={{ gap: 8 }}>
      {label ? <Label style={{ paddingHorizontal: 4 }}>{label}</Label> : null}
      <Tabs options={options} value={value} onChange={onChange} choice />
    </View>
  );
}
