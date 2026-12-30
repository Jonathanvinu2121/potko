import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// The buttons that would do something else on Enter: not the pad's own keys (they carry data-key), and
// not a choice that is made already (who approves).
const OTHER = 'button:not([data-key]), a, [role="button"]:not([data-key]), [role="tab"]:not([aria-selected="true"]), [role="radio"]:not([aria-checked="true"])';

// In a browser a number pad on the page can be typed on the keyboard too, unless a field is typed into.
//   on       it listens
//   onKey    gets '0' to '9' or 'back'
//   onEnter  what Enter does, unless another button has the focus
export function useNumberKeys({ on, onKey, onEnter }) {
  const now = useRef({});
  now.current = { onKey, onEnter };
  useEffect(() => {
    if (!on || Platform.OS !== 'web') return undefined;
    const type = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
      if (/^[0-9]$/.test(e.key)) now.current.onKey(e.key);
      else if (e.key === 'Backspace') now.current.onKey('back');
      else if (e.key === 'Enter' && now.current.onEnter && !e.target.closest?.(OTHER)) {
        // The number pressed last still has the focus: Enter is the pad's, not that button's.
        e.preventDefault();
        e.stopPropagation();
        now.current.onEnter();
      }
    };
    // Heard on the way down: a focused button keeps Enter to itself and never passes it on.
    window.addEventListener('keydown', type, true);
    return () => window.removeEventListener('keydown', type, true);
  }, [on]);
}
