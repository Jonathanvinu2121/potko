import { Redirect } from 'expo-router';
import { useTablet } from '../../../src/lib/tablet';
import { useSeesBills } from '../../../src/lib/prices';
import { TabBills } from '../../../src/screens/tab/Bills';

// Every bill of this waiter, on a tablet. A phone has no such tab: there a bill opens from its order.
export default function Bills() {
  const tablet = useTablet();
  const seesBills = useSeesBills();
  return tablet && seesBills ? <TabBills /> : <Redirect href="/given-orders" />;
}
