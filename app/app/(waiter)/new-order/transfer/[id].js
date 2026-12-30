import { useLocalSearchParams } from 'expo-router';
import { TransferTable } from '../../../../src/screens/TransferTable';

export default function Transfer() {
  return <TransferTable orderId={Number(useLocalSearchParams().id)} above="/new-order/tables" />;
}
