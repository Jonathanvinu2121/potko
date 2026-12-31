// Hands a few words to another app (WhatsApp, SMS, mail). A computer copies them instead: there they are
// pasted where they are wanted.
import { Platform, Share } from 'react-native';

const web = Platform.OS === 'web';
// A phone's browser has the phone's own share sheet; a desktop's is of little use.
export const SHARES = !web || (typeof navigator !== 'undefined' && !!navigator.share && navigator.maxTouchPoints > 0);

function copy(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  // An address without https (a server on the restaurant's own Wi-Fi) has no clipboard of its own.
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  const done = document.execCommand('copy');
  box.remove();
  if (!done) throw new Error('This browser does not let the app copy. Select the words and copy them yourself.');
  return undefined;
}

// Resolves 'shared', 'copied', or null when the person backed out.
export async function shareText(text) {
  if (!SHARES) {
    await copy(text);
    return 'copied';
  }
  try {
    if (web) await navigator.share({ text });
    else if ((await Share.share({ message: text })).action === Share.dismissedAction) return null;
    return 'shared';
  } catch (err) {
    if (err?.name === 'AbortError') return null;
    throw err;
  }
}
