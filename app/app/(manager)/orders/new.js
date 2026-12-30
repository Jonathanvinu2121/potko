import { Redirect, useLocalSearchParams } from 'expo-router';
import { useDesk } from '../../../src/lib/desk';
import { useCan } from '../../../src/store/auth';
import { Compose } from '../../../src/screens/desk/Compose';

// Dashboard or Orders > New order: a manager takes an order at the counter (desktop only; on a phone
// orders are taken in the waiter's app). ?table=7 starts it at that table.
export default function NewOrder() {
  const { table } = useLocalSearchParams();
  const manages = useCan('orders.manage');
  return useDesk() && manages ? <Compose tableId={table ? Number(table) : null} /> : <Redirect href="/orders" />;
}
