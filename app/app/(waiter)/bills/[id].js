import { useLocalSearchParams } from 'expo-router';
import { useTablet } from '../../../src/lib/tablet';
import { WAITER_PATHS } from '../../../src/lib/paths';
import { TabPayment } from '../../../src/screens/tab/Payment';
import { BillScreen } from '../../../src/screens/BillScreen';

// One bill and its payment, in the tablet's Bills tab. On a phone (a tablet folded in the middle of it)
// it is the phone's bill page.
export default function Bill() {
  const id = Number(useLocalSearchParams().id);
  const tablet = useTablet();
  return tablet ? <TabPayment key={id} orderId={id} /> : <BillScreen key={id} orderId={id} paths={WAITER_PATHS} />;
}
