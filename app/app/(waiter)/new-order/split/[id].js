import { useLocalSearchParams } from 'expo-router';
import { SplitTable } from '../../../../src/screens/SplitTable';

export default function Split() {
  return <SplitTable tableId={Number(useLocalSearchParams().id)} above="/new-order/tables" />;
}
