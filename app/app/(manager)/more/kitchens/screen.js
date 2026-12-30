import { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useLeave } from '../../../../src/lib/desk';
import { useLive } from '../../../../src/store/live';
import { KitchenDisplay } from '../../../../src/components/KitchenDisplay';

// Kitchens > Open kitchen screen: what the TV in that kitchen shows; opened without naming one, what a TV
// for every kitchen shows. It only shows; nothing can be accepted or marked ready from here.
export default function KitchenScreen() {
  const id = Number(useLocalSearchParams().id);
  const terminals = useLive((s) => s.terminals);
  const at = useMemo(() => (id ? [id] : terminals.filter((k) => k.active !== false).map((k) => k.id)), [id, terminals]);
  return <KitchenDisplay at={at} onLeave={useLeave('/more/kitchens')} />;
}
