import { useLocalSearchParams, useRouter } from 'expo-router';
import { useDesk } from '../../../../src/lib/desk';
import { DeskImport } from '../../../../src/screens/desk/Import';
import { PhoneImport } from '../../../../src/screens/MenuImport';

// Import the menu (categories and dishes) from a CSV or Excel file.
export default function MenuImport() {
  const router = useRouter();
  const kind = useLocalSearchParams().kind === 'categories' ? 'categories' : 'items';
  return useDesk() ? <DeskImport kind={kind} /> : <PhoneImport kind={kind} onLeave={() => router.back()} />;
}
