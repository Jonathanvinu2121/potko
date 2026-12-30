import { useLocalSearchParams } from 'expo-router';
import { TransferTable } from '../../../../src/screens/TransferTable';

export default function Transfer() {
  const id = Number(useLocalSearchParams().id);
  return <TransferTable orderId={id} above={`/given-orders/${id}`} />;
}
