import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../store/auth';
import { useDraft } from '../store/draft';
import { useLive } from '../store/live';
import { toast } from '../store/toast';
import { tableName } from './format';

// Dine-in: if the table stops being mine while I choose (the lock ran out after 5 idle minutes), say so
// and go back to the floor plan. The dishes chosen so far are kept for when it is tapped again.
// For every page of a new order: the menu and the review. Whoever is on another tab is told when they
// come back to it.
export function useHeldTable() {
  const router = useRouter();
  const draft = useDraft();
  const userId = useAuth((s) => s.user?.id);
  const table = useLive((s) => s.tables.find((x) => x.id === draft.table?.id));
  const lost = !!table && !draft.addTo && table.locked_by !== userId;
  useEffect(() => {
    if (!lost) return;
    toast(`${tableName(table.label)} was released. Tap it again to continue.`, { icon: 'lock-open-outline', tone: 'error', duration: 4000 });
    router.dismissTo('/new-order/tables');
  }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  return table;
}
