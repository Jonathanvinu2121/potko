// The two ways to add to the menu on a desktop: by hand, or from a file.
import { Groove } from './Desk';

export function AddWays({ value, onChange }) {
  return <Groove choice label="How to add" height={36} value={value} onChange={(v) => v !== value && onChange(v)} options={[{ value: 'type', label: 'Type it in' }, { value: 'excel', label: 'From Excel' }]} />;
}
