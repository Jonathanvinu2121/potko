// All, Free, Occupied, Ready: the choice over a floor plan, how many tables each has, and which tables
// the chosen one leaves out. Those stay on the plan, faded: the room keeps its shape.
import { useState } from 'react';
import { unitRows, unitTables } from './units';

export const FLOOR_STATES = [
  { key: 'all', label: 'All', line: 'quietLine', has: () => true },
  { key: 'free', label: 'Free', line: 'amber', has: (table) => table.status === 'free' },
  { key: 'occupied', label: 'Occupied', line: 'primary', has: (table) => table.status !== 'free' },
  { key: 'ready', label: 'Ready', line: 'success', has: (table) => table.status === 'ready' },
];

//   units  who sits together on this floor (floorUnits): tables joined for one party count as one, and so
//          does every part of a split table
export function useFloorFilter(units) {
  const [filter, setFilter] = useState('all');
  const list = units.flatMap(unitTables);
  const { has } = FLOOR_STATES.find((f) => f.key === filter);
  // Every row of a unit leads to it: a split table and its parts, a lead and the tables joined to it.
  const unitOf = new Map(units.flatMap((u) => unitRows(u).map((x) => [x.id, u])));
  return {
    filter,
    setFilter,
    counts: Object.fromEntries(FLOOR_STATES.map((f) => [f.key, list.filter(f.has).length])),
    dim: (table) => filter !== 'all' && !(!table.parent_table_id && unitOf.has(table.id) ? unitTables(unitOf.get(table.id)) : [table]).some(has),
  };
}
