import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { areaAllowed } from './access';

// The dining areas this person serves, and whether every floor has just one of them.
function useMyPlaces() {
  const access = useAuth((s) => s.user?.access);
  const all = useLive((s) => s.areas);
  const mine = all.filter((a) => a.active && areaAllowed(access, a.id));
  return { all, mine, oneEach: mine.length > 1 && new Set(mine.map((a) => a.floor_id)).size === mine.length };
}

// What such a place is called when it is not named: "merge works within one floor".
export const usePlaceWord = () => (useMyPlaces().oneEach ? 'floor' : 'dining area');

// What a waiter's pages call a dining area, the same on its tab, on a card and in a dialog. Of the
// areas they serve: its own name; the floor's, where every floor has just one of them; and both when
// two floors have an area of the same name.
// Gives a function: an area's id -> its name (null when there is none).
export function usePlaceNames() {
  const floors = useLive((s) => s.floors);
  const { all, mine, oneEach } = useMyPlaces();
  return (id) => {
    const area = all.find((a) => a.id === id);
    if (!area) return null;
    const floor = floors.find((f) => f.id === area.floor_id)?.name;
    if (oneEach && floor && mine.includes(area)) return floor;
    return floor && mine.some((b) => b.id !== id && b.name === area.name) ? `${floor} · ${area.name}` : area.name;
  };
}
