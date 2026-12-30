import { useLocalSearchParams } from 'expo-router';
import { useDesk } from '../../../../src/lib/desk';
import { DeskPayments } from '../../../../src/screens/desk/Payments';
import { BillScreen } from '../../../../src/screens/BillScreen';
import { MANAGER_PATHS } from '../../../../src/lib/paths';

// One bill: beside the payment queue on a desktop, a page of its own on a phone or tablet.
export default function Bill() {
  const id = Number(useLocalSearchParams().id);
  return useDesk() ? <DeskPayments first={id} /> : <BillScreen orderId={id} paths={MANAGER_PATHS} />;
}
