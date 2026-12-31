import { useRouter } from 'expo-router';
import { PhoneImport } from '../../../../src/screens/MenuImport';

// The menu of a new restaurant from a file: the same import as under More, Menu.
export default function SetupImport() {
  const router = useRouter();
  return <PhoneImport kind="items" onLeave={() => router.dismissTo('/setting-up/menu')} />;
}
