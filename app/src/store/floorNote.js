// What was just done to tables (moved, merged, split), told on the floor plan itself: the tables get a
// green ring and a line at the foot of the plan offers Undo (boards TableTransferDone, TableMergeDone
// and TableSplitDone, Mark 2). When no plan shows them (the table was changed from its order's page, or
// the foot of the plan is below the fold) a message at the edge of the screen says the same.
import { useEffect } from 'react';
import { create } from 'zustand';
import { toast } from './toast';
import { useLive } from './live';

const LAST = 9000; // how long the ring and Undo stay
let timer = null;

// note   { at, text, tableIds, areaId, undo }
// shown  true once a plan carries the line itself
export const useFloorNote = create(() => ({ note: null, shown: false }));

export function clearFloorNote() {
  clearTimeout(timer);
  useFloorNote.setState({ note: null, shown: false });
}

//   text      "Table 4 moved to Table 1"
//   tableIds  the tables to ring; the first says which dining area to show
//   undo      an async function that puts things back and returns what to say then; left out when
//             there is no way back
export function tellFloor({ text, tableIds, undo }) {
  const at = Date.now();
  const areaId = useLive.getState().tables.find((x) => x.id === tableIds[0])?.area_id ?? null;
  clearTimeout(timer);
  useFloorNote.setState({ note: { at, text, tableIds, areaId, undo }, shown: false });
  timer = setTimeout(clearFloorNote, LAST);
  setTimeout(() => {
    const { note, shown } = useFloorNote.getState();
    if (note?.at !== at || shown) return;
    toast(text, { tone: 'success', duration: undo ? 7000 : 3500, action: undo ? { label: 'Undo', onPress: takeBack } : undefined });
  }, 450);
}

// The Undo of the note. What it did is told the same way, without another Undo.
export async function takeBack() {
  const { note } = useFloorNote.getState();
  if (!note?.undo) return;
  clearFloorNote();
  try {
    tellFloor(await note.undo());
  } catch (err) {
    toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 4500 });
  }
}

// A floor page shows one dining area at a time: it turns to the one where something was just done.
export function useNoteArea(show) {
  const at = useFloorNote((s) => s.note?.at);
  useEffect(() => {
    const areaId = useFloorNote.getState().note?.areaId;
    if (at && areaId) show(areaId);
    // Only a new note turns the page; the person may turn it back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
}
