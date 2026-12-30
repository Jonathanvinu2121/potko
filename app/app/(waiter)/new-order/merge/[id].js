import { useLocalSearchParams } from 'expo-router';
import { MergeTable } from '../../../../src/screens/MergeTable';

export default function Merge() {
  return <MergeTable tableId={Number(useLocalSearchParams().id)} above="/new-order/tables" />;
}
