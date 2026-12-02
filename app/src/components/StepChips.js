import { WordTabs } from './Lists';

// The steps of a form across the top, the current one underlined. Every step form (dish, staff) uses
// this row, so they look and behave the same. On a narrow screen the row scrolls and keeps the
// current step in view.
//   steps     [{ value, label }], in order
//   value     the current step
//   onChange  (value) => void
//   canOpen   (value, index) => whether a tap opens that step (editing: any; adding: the ones done)
export function StepChips({ steps, value, onChange, canOpen = () => true }) {
  return (
    <WordTabs
      options={steps.map((s, n) => ({ value: s.value, label: s.label, disabled: s.value !== value && !canOpen(s.value, n) }))}
      value={value}
      onChange={(next) => (next === value ? null : onChange(next))}
    />
  );
}
