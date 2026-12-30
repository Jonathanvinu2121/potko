import { useLocalSearchParams } from 'expo-router';
import { useTablet } from '../../../../src/lib/tablet';
import { TabPayment } from '../../../../src/screens/tab/Payment';
import { BillScreen } from '../../../../src/screens/BillScreen';
import { WAITER_PATHS } from '../../../../src/lib/paths';

// W8 Bill and payment: the same bill screen the counter uses. A waiter who may not take payments
// sends the bill to the manager from here instead. On a tablet: the payment page of its Bills tab.
export default function Bill() {
  const id = Number(useLocalSearchParams().id);
  return useTablet() ? <TabPayment key={id} orderId={id} /> : <BillScreen key={id} orderId={id} paths={WAITER_PATHS} />;
}
