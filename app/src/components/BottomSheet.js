import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface, tint } from '../theme';
import { useKeyboardTop, useKeyboardCover, useKeepInputVisible, hideKeyboard } from '../lib/keyboard';
import { Txt, Title } from './Txt';
import { Glyph } from './Glyph';

// True inside a sheet while the keyboard is open: the sheet is in its typing layout (boards 2b2 and
// 7b2), and its content can fold what was already chosen into one summary row.
const SheetTyping = createContext(false);
export const useSheetTyping = () => useContext(SheetTyping);

// The sheet comes up the last few pixels while it fades in.
function Rise({ children, style }) {
  const at = useRef(new Animated.Value(24)).current;
  useEffect(() => {
    Animated.timing(at, {
      toValue: 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [at]);
  return <Animated.View style={[style, { transform: [{ translateY: at }] }]}>{children}</Animated.View>;
}

// The sheet's scrolling part. When the content is taller than the room, a thin bar on the right shows
// how much there is and where you are, and the bottom edge fades out, so a long dish sheet says
// "there is more below" (board 2c). Content that fits shows neither.
function SheetScroll({ keepVisible, fill, contentContainerStyle, children }) {
  const t = useTheme();
  const [box, setBox] = useState({ ch: 0, sh: 0, top: 0 });
  const more = box.ch > 0 && box.sh > box.ch + 1;
  const track = Math.max(0, box.ch - 20);
  const thumb = more ? Math.max(36, (track * box.ch) / box.sh) : 0;
  const at = more ? ((track - thumb) * Math.min(Math.max(box.top, 0), box.sh - box.ch)) / (box.sh - box.ch) : 0;
  const atEnd = !more || box.top >= box.sh - box.ch - 2;
  const fade = `linear-gradient(to bottom, ${tint(t.c.card, 0)}, ${t.c.card})`;
  return (
    // fill: the sheet has a set height (typing), and the scrolling part takes all of it but the
    // title and the footer, so the footer sits right on the keyboard.
    <View style={{ flexShrink: 1, flexGrow: fill ? 1 : 0 }}>
      <ScrollView
        {...keepVisible}
        onScroll={(e) => {
          keepVisible.onScroll(e);
          const top = e.nativeEvent.contentOffset.y;
          setBox((b) => (Math.abs(b.top - top) < 1 ? b : { ...b, top }));
        }}
        onLayout={(e) => {
          keepVisible.onLayout(e);
          const ch = e.nativeEvent.layout.height;
          setBox((b) => (b.ch === ch ? b : { ...b, ch }));
        }}
        onContentSizeChange={(w, sh) => setBox((b) => (b.sh === sh ? b : { ...b, sh }))}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </ScrollView>
      {more ? (
        <>
          {atEnd ? null : (
            <View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 28,
                },
                Platform.OS === 'web' ? { backgroundImage: fade } : { experimental_backgroundImage: fade },
              ]}
            />
          )}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 6,
              top: 10,
              bottom: 10,
              width: 4,
              borderRadius: t.radius.pill,
              backgroundColor: t.c.line,
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: at,
                height: thumb,
                borderRadius: t.radius.pill,
                backgroundColor: t.c.hint,
              }}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

// A sheet that rises from the bottom over a dim scrim.
// Tapping the scrim or swiping the handle down closes it without doing anything.
//   title     words, or an element
//   subtitle  a line under the title
//   footer    stays fixed under the scrolling content (the sheet's main button)
//   flush     the content reaches both edges of the sheet (rows)
//   wide      room for two columns on a tablet
//   divided   a line under the title (a sheet whose content scrolls under it)
//   docked    the footer sits on a white bar with a line above it
//   summary   shown under the title only while the keyboard is open: one row standing for the
//             choices made before the field being typed in (see SheetSummary)
// While the keyboard is open (boards 2b2 and 7b2) the sheet runs from 40 px below the top of the
// screen down to the keyboard: the title shrinks to one row with a button that puts the keyboard
// away, the footer sits right on the keyboard, and only the middle scrolls, keeping the field being
// typed in on screen. Its content can read useSheetTyping() to fold earlier choices away.
export function BottomSheet({ visible, onClose, title, subtitle, summary, footer, flush, wide, divided, docked, children }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardTop = useKeyboardTop();
  const cover = useKeyboardCover();
  const typing = keyboardTop != null;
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
    }),
  ).current;

  // Room for the sheet: 90% of the screen, or what is left between the status bar and the keyboard.
  const room = typing ? Math.max(240, keyboardTop - Math.max(40, insets.top + 8)) : height * 0.9;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: cover }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: t.c.scrim,
          }}
        />
        <Rise
          style={{
            width: '100%',
            maxWidth: wide ? 720 : 560,
            maxHeight: room,
            height: typing ? room : undefined,
            alignSelf: 'center',
            backgroundColor: t.c.card,
            borderTopLeftRadius: t.radius.sheet,
            borderTopRightRadius: t.radius.sheet,
            paddingBottom: typing ? (docked ? 12 : 16) : insets.bottom + (docked ? 18 : 24),
            boxShadow: t.name === 'light' ? '0px -12px 40px rgba(24, 24, 27, 0.18)' : undefined,
          }}
        >
          <Surface.Provider value="card">
            <SheetTyping.Provider value={typing}>
              <View
                {...swipe.panHandlers}
                style={{
                  paddingTop: typing ? 10 : 12,
                  paddingBottom: title ? (divided || typing ? 12 : 22) : 8,
                  paddingHorizontal: 20,
                  gap: divided || typing ? 8 : 22,
                }}
              >
                <View
                  style={{
                    alignSelf: 'center',
                    width: 40,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: t.name === 'contrast' ? t.c.ink : t.c.chair,
                  }}
                />
                {title ? (
                  <View
                    style={{
                      gap: 4,
                      flexDirection: typing ? 'row' : 'column',
                      alignItems: typing ? 'center' : 'stretch',
                    }}
                  >
                    <View style={{ flex: typing ? 1 : undefined, minWidth: 0 }}>{typeof title === 'string' ? <Title accessibilityRole="header">{title}</Title> : title}</View>
                    {typing ? (
                      <Pressable
                        onPress={hideKeyboard}
                        accessibilityRole="button"
                        accessibilityLabel="Hide keyboard"
                        hitSlop={6}
                        style={({ pressed }) => ({
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: pressed ? t.c.line : t.c.fill,
                        })}
                      >
                        <Glyph name="chevron-down" size={18} color="textSecondary" />
                      </Pressable>
                    ) : null}
                    {subtitle && !typing ? (
                      <Txt size={13} weight={500} color="textSecondary">
                        {subtitle}
                      </Txt>
                    ) : null}
                  </View>
                ) : null}
                {typing && summary ? summary : null}
              </View>
              {divided && title ? <View style={{ height: 1, backgroundColor: t.c.line }} /> : null}
              <SheetScroll
                keepVisible={keepVisible}
                fill={typing}
                contentContainerStyle={{
                  paddingHorizontal: flush ? 0 : 20,
                  paddingTop: divided ? 14 : 0,
                  paddingBottom: docked ? 16 : 4,
                  gap: t.d.gap,
                }}
              >
                {children}
              </SheetScroll>
              {footer ? (
                <View
                  style={[
                    { paddingHorizontal: 20, paddingTop: docked || typing ? 12 : 16 },
                    docked || typing
                      ? [
                          { borderTopWidth: 1, borderTopColor: t.c.line },
                          t.name === 'light'
                            ? {
                                boxShadow: '0px -6px 16px rgba(24, 24, 27, 0.05)',
                              }
                            : null,
                        ]
                      : null,
                  ]}
                >
                  {footer}
                </View>
              ) : null}
            </SheetTyping.Provider>
          </Surface.Provider>
        </Rise>
      </KeyboardAvoidingView>
    </Modal>
  );
}
