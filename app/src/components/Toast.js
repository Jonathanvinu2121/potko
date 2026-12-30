import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { useToast, useToastRoom, hideToast } from '../store/toast';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { Enter } from '../theme/motion';

// A plain message steps aside as soon as the person touches the screen anywhere, so it never stands
// over the next thing they want to tap. A mistake and a message with Undo stay for their full time.
export function stepAside() {
  const current = useToast.getState().current;
  if (current && !current.action && current.tone !== 'error') hideToast();
}

// Draws the current toast above the tab bar and the main button (on a desktop, under the top bar). Mounted once in the root layout.
// Every toast is dark; its icon says what kind it is (and is red when something went wrong).
// A plain message lets touches through to what is under it (and steps aside); one with Undo or a
// mistake can be tapped, which closes it.
export function ToastHost() {
  const t = useTheme();
  const { top, bottom, left } = useToastRoom();
  const current = useToast((s) => s.current);
  if (!current) return null;
  const stays = !!current.action || current.tone === 'error';

  return (
    <View
      style={{ pointerEvents: 'box-none', position: 'absolute', left, right: 0, ...(top == null ? { bottom } : { top }), alignItems: 'center', paddingHorizontal: t.space.screen }}
    >
      {/* Each new message moves 8 px into place (the boards’ toast, 0.22 s). */}
      <Enter key={current.key} from={top == null ? 'below' : 'above'} style={{ width: '100%', alignItems: 'center', pointerEvents: 'box-none' }}>
      <Pressable
        onPress={hideToast}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityHint={stays ? 'Closes this message' : undefined}
        style={[
          { pointerEvents: stays ? 'auto' : 'none' },
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            maxWidth: 480,
            minHeight: 56,
            paddingLeft: 18,
            paddingRight: current.action ? 8 : 18,
            paddingVertical: 10,
            borderRadius: t.radius.button,
            backgroundColor: t.c.toast,
          },
          t.float,
        ]}
      >
        <Icon name={current.icon} size={20} color={current.tone === 'error' ? 'toastError' : current.tone === 'success' ? 'toastSuccess' : 'onToast'} />
        <Txt weight={500} color="onToast" style={{ flex: 1 }}>
          {current.text}
        </Txt>
        {current.action ? (
          <Pressable
            onPress={() => {
              current.action.onPress();
              hideToast();
            }}
            accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Txt weight={600} color="toastAction">
              {current.action.label}
            </Txt>
          </Pressable>
        ) : null}
      </Pressable>
      </Enter>
    </View>
  );
}
