import { FLOOR_STATES } from '../lib/floorFilter';
import { useTablet } from '../lib/tablet';
import { Segments } from './Kit';

// All 12 | Free 5 | Occupied 7 | Ready 3, over a floor plan. floor: what useFloorFilter gives.
export function FloorFilter({ floor }) {
  return (
    <Segments
      ink={useTablet() ? 'text' : undefined}
      options={FLOOR_STATES.map((f) => ({ value: f.key, label: `${f.label} ${floor.counts[f.key]}`, said: `${f.label}, ${floor.counts[f.key]}`, line: f.line }))}
      value={floor.filter}
      onChange={floor.setFilter}
    />
  );
}
