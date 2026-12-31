// Helpers for the on-screen keyboard, on the phone app and in a phone's browser.
//
// Phone app: the space the keyboard takes is given back by a KeyboardAvoidingView (see Screen and
// BottomSheet); these hooks keep the rest in step with it.
// Browser: React Native's keyboard events never fire there. Chrome on Android is asked to shrink
// the page when the keyboard opens (useWebKeyboardFit, `interactive-widget=resizes-content`), so
// the page already ends at the keyboard; Safari on iPhone keeps the page tall and only shrinks the
// visible part (visualViewport), so the page has to leave that much room at the bottom itself.
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';

const SHOW = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
const web = Platform.OS === 'web' && typeof window !== 'undefined';

// Browser: the keyboard is taken to be open when a text field has focus and the page, or the part
// of it that can be seen, has got at least this much shorter than it was without the keyboard.
const KEYBOARD_MIN = 120;
const typingIn = () => {
  const el = document.activeElement;
  return !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit)$/.test(el.type)) || el.isContentEditable);
};
// The tallest the page has been at this width: the height without a keyboard.
let tallest = { width: 0, height: 0 };
function webKeyboard() {
  const vv = window.visualViewport;
  const width = window.innerWidth;
  const inner = window.innerHeight;
  if (width !== tallest.width) tallest = { width, height: inner };
  if (!typingIn()) {
    tallest.height = Math.max(tallest.height, inner);
    return null;
  }
  // Safari: the page keeps its height and the keyboard covers its lower part.
  const seen = vv ? vv.height + vv.offsetTop : inner;
  if (inner - seen >= KEYBOARD_MIN) return { top: seen, cover: inner - seen };
  // Chrome on Android: the page itself got shorter, so nothing is covered.
  if (tallest.height - inner >= KEYBOARD_MIN) return { top: inner, cover: 0 };
  return null;
}
function useWebKeyboard() {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!web) return undefined;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = webKeyboard();
        setState((now) => (now?.top === next?.top && now?.cover === next?.cover ? now : next));
      });
    };
    // The keyboard rises over a few frames after a field is focused, so look again a little later.
    const later = () => {
      check();
      setTimeout(check, 250);
      setTimeout(check, 600);
    };
    const vv = window.visualViewport;
    vv?.addEventListener('resize', check);
    vv?.addEventListener('scroll', check);
    window.addEventListener('resize', check);
    document.addEventListener('focusin', later);
    document.addEventListener('focusout', later);
    return () => {
      cancelAnimationFrame(frame);
      vv?.removeEventListener('resize', check);
      vv?.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      document.removeEventListener('focusin', later);
      document.removeEventListener('focusout', later);
    };
  }, []);
  return state;
}

// Where the top edge of the keyboard is on screen, or null while it is hidden.
export function useKeyboardTop() {
  const [top, setTop] = useState(null);
  const browser = useWebKeyboard();
  useEffect(() => {
    if (web) return undefined;
    const show = Keyboard.addListener(SHOW, (e) => setTop(e.endCoordinates?.screenY ?? null));
    const hide = Keyboard.addListener(HIDE, () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return web ? (browser?.top ?? null) : top;
}

// Browser only: how much of the page the keyboard covers (Safari on iPhone), to be left empty at
// the bottom so the fields and buttons sit above it. 0 in the phone app and while it is hidden.
export function useKeyboardCover() {
  const browser = useWebKeyboard();
  return web ? (browser?.cover ?? 0) : 0;
}

// Puts the keyboard away: the field being typed in lets go of it.
export function hideKeyboard() {
  if (web) document.activeElement?.blur?.();
  else Keyboard.dismiss();
}

// Browser only, once for the whole app: asks Chrome on Android to make the page shorter while the
// keyboard is open (its default is to lay the keyboard over the page), so that what sits at the
// bottom of the screen, a sheet's buttons or a page's main button, stays above the keyboard.
export function useWebKeyboardFit() {
  useEffect(() => {
    if (!web) return;
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1';
      document.head.appendChild(meta);
    }
    if (!/interactive-widget/.test(meta.content)) meta.content = `${meta.content}, interactive-widget=resizes-content`;
  }, []);
}

// Keeps the field being typed in on screen. Spread the result on the ScrollView that holds the
// fields: when the keyboard comes up and the list gets shorter, it scrolls the focused field
// back into view, and so does going on to the next field while the keyboard stays open. A field in
// some other scroll view (a sheet above this page) is left alone.
//   foot   how much of the list's end lies behind something (a page's main buttons)
//   into   a ref of the owner's, when it scrolls the list too
export function useKeepInputVisible({ margin = 16, foot = 0, into } = {}) {
  const own = useRef(null);
  const ref = into ?? own;
  const offset = useRef(0);
  const height = useRef(0);
  const covered = useRef(foot);
  covered.current = foot;
  const keyboardUp = useRef(false);

  const reveal = () => {
    if (web) {
      // The browser has no measureLayout across scroll views: ask the field itself to come into
      // view, only if it is inside this scroll view.
      const el = document.activeElement;
      const box = ref.current?.getScrollableNode?.() ?? null;
      if (el && box && box.contains(el) && typingIn()) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    const input = TextInput.State.currentlyFocusedInput?.();
    const inner = ref.current?.getInnerViewRef?.();
    if (!input?.measureLayout || !inner) return;
    input.measureLayout(
      inner,
      (x, y, w, h) => {
        const top = offset.current;
        const seen = height.current - covered.current;
        if (y + h + margin > top + seen) ref.current?.scrollTo({ y: y + h + margin - seen, animated: true });
        else if (y - margin < top) ref.current?.scrollTo({ y: Math.max(0, y - margin), animated: true });
      },
      () => {}, // not inside this scroll view
    );
  };

  useEffect(() => {
    if (web) {
      // The page or its visible part changes size as the keyboard comes and goes.
      const later = () => setTimeout(reveal, 80);
      const vv = window.visualViewport;
      vv?.addEventListener('resize', later);
      window.addEventListener('resize', later);
      return () => {
        vv?.removeEventListener('resize', later);
        window.removeEventListener('resize', later);
      };
    }
    const show = Keyboard.addListener('keyboardDidShow', () => {
      keyboardUp.current = true;
      setTimeout(reveal, 150); // after the layout has moved up
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardUp.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The page's main buttons lie over the list, so the list keeps its size when their bar grows by a line
  // (what is still missing, how many are to be added): look again.
  useEffect(() => {
    if (!(web ? typingIn() : keyboardUp.current)) return undefined;
    const timer = setTimeout(reveal, 80);
    return () => clearTimeout(timer);
  }, [foot]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ref,
    scrollEventThrottle: 32,
    onScroll: (e) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
    onLayout: (e) => {
      height.current = e.nativeEvent.layout.height;
      if (keyboardUp.current) setTimeout(reveal, 50);
    },
    // A field's focus reaches the list that holds it. (A browser scrolls to the next field by itself.)
    onFocus: web ? undefined : () => { if (keyboardUp.current) setTimeout(reveal, 80); },
  };
}
