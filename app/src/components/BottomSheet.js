import { useEffect, useRef } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface } from '../theme';
import { useKeyboardTop, useKeepInputVisible } from '../lib/keyboard';
import { Txt, Title } from './Txt';

// The sheet comes up the last few pixels while it fades in.
function Rise({ children, style }) {
  const at = useRef(new Animated.Value(24)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [at]);
  return <Animated.View style={[style, { transform: [{ translateY: at }] }]}>{children}</Animated.View>;
}

// A sheet that rises from the bottom over a dim scrim.
// Tapping the scrim or swiping the handle down closes it without doing anything.
//   title     words, or an element
//   subtitle  a line under the title
//   footer    stays fixed under the scrolling content (the sheet's main button)
//   flush     the content reaches both edges of the sheet (rows)
//   wide      room for two columns on a tablet
// When the keyboard opens the whole sheet moves up to sit on top of it, gets shorter if it has
// to, and scrolls the field being typed in into view.
export function BottomSheet({ visible, onClose, title, subtitle, footer, flush, wide, children }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardTop = useKeyboardTop();
  const keepVisible = useKeepInputVisible();

  // The swipe handler is created once, so it reads the latest onClose through a ref.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const swipe = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8,
      onPanResponderRelease: (_, g) => {
        if (g.dy > 50) onCloseRef.current();
      },
    })
  ).current;

  // Room for the sheet: 90% of the screen, or what is left between the status bar and the keyboard.
  const room = keyboardTop == null ? height * 0.9 : Math.max(240, keyboardTop - insets.top - 8);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.c.scrim }}
        />
        <Rise
          style={{
            width: '100%',
            maxWidth: wide ? 720 : 560,
            maxHeight: room,
            alignSelf: 'center',
            backgroundColor: t.c.card,
            borderTopLeftRadius: t.radius.sheet,
            borderTopRightRadius: t.radius.sheet,
            paddingBottom: keyboardTop == null ? insets.bottom + 24 : 16,
          }}
        >
          <Surface.Provider value="card">
              <View {...swipe.panHandlers} style={{ paddingTop: 10, paddingBottom: title ? 10 : 4, paddingHorizontal: 20, gap: 14 }}>
                <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: t.name === 'contrast' ? t.c.ink : t.c.fill2 }} />
                {title ? (
                  <View style={{ gap: 4 }}>
                    {typeof title === 'string' ? <Title accessibilityRole="header">{title}</Title> : title}
                    {subtitle ? <Txt color="textSecondary">{subtitle}</Txt> : null}
                  </View>
                ) : null}
              </View>
              <ScrollView
                {...keepVisible}
                keyboardShouldPersistTaps="handled"
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ paddingHorizontal: flush ? 0 : 20, paddingBottom: 4, gap: t.d.gap }}
              >
                {children}
              </ScrollView>
              {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>{footer}</View> : null}
          </Surface.Provider>
        </Rise>
      </KeyboardAvoidingView>
    </Modal>
  );
}
