import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface, tint } from '../theme';
import { useKeyboardTop, useKeyboardCover, useKeepInputVisible, hideKeyboard } from '../lib/keyboard';
import { useDesk } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { Txt, Title } from './Txt';
import { Glyph } from './Glyph';
import { glide, isStill } from '../theme/motion';

// True inside a sheet while the keyboard is open: the sheet is in its typing layout (boards 2b2 and
// 7b2), and its content can fold what was already chosen into one summary row.
const SheetTyping = createContext(false);
export const useSheetTyping = () => useContext(SheetTyping);

const web = Platform.OS === 'web';

// The dim page behind: a press on it closes the sheet. In a browser it cannot take the focus: a sheet
// just opened would give it to this, the first button found, and Enter would close the sheet instead
// of doing what it asks. There Escape closes it.
function Scrim({ onClose }) {
  const t = useTheme();
  const style = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.c.scrim };
  return web ? <View onClick={onClose} aria-hidden style={style} /> : <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={style} />;
}

// The sheet comes up the last few pixels while it fades in. In a browser it has the focus first, so
// Tab goes on to what is in it.
function Rise({ children, style }) {
  const at = useRef(new Animated.Value(isStill() ? 0 : 24)).current;
  useEffect(() => {
    glide(at, 0, { easing: Easing.out(Easing.cubic) }).start();
  }, [at]);
  return (
    <Animated.View {...(web ? { tabIndex: -1 } : null)} style={[style, web ? { outlineStyle: 'none' } : null, { transform: [{ translateY: at }] }]}>
      {children}
    </Animated.View>
  );
}

// A dialog of the desktop with a layout of its own (the PIN): the dim scrim and a white card in the
// middle of the page. Everything else on a desktop is a BottomSheet, which draws itself as a dialog.
export function Dialog({ visible, onClose, width = 440, label, style, children }) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent aria-label={label}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <Scrim onClose={onClose} />
        <Rise style={{ width, maxWidth: '100%', maxHeight: '100%', borderRadius: t.radius.sheet, overflow: 'hidden', backgroundColor: t.c.card, boxShadow: `0px 24px 60px ${t.c.shadow}` }}>
          <Surface.Provider value="card">
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={style}>
              {children}
            </ScrollView>
          </Surface.Provider>
        </Rise>
      </View>
    </Modal>
  );
}

// The sheet's scrolling part. When the content is taller than the room, a thin bar on the right shows
// how much there is and where you are, and the bottom edge fades out, so a long dish sheet says
// "there is more below" (board 2c). Content that fits shows neither.
// The dishes of a bill on a tablet scroll in one too (there is no field in them: no keepVisible).
//   ground  the colour it lies on (a token), for the fade at its lower edge
export function SheetScroll({ keepVisible, fill, ground = 'card', contentContainerStyle, children }) {
  const t = useTheme();
  const [box, setBox] = useState({ ch: 0, sh: 0, top: 0 });
  const more = box.ch > 0 && box.sh > box.ch + 1;
  const track = Math.max(0, box.ch - 20);
  const thumb = more ? Math.max(36, (track * box.ch) / box.sh) : 0;
  const at = more ? ((track - thumb) * Math.min(Math.max(box.top, 0), box.sh - box.ch)) / (box.sh - box.ch) : 0;
  const atEnd = !more || box.top >= box.sh - box.ch - 2;
  const fade = `linear-gradient(to bottom, ${tint(t.c[ground], 0)}, ${t.c[ground]})`;
  return (
    // fill: the sheet has a set height (typing), and the scrolling part takes all of it but the
    // title and the footer, so the footer sits right on the keyboard.
    <View style={{ flexShrink: 1, flexGrow: fill ? 1 : 0, backgroundColor: ground === 'card' ? undefined : t.c[ground] }}>
      <ScrollView
        {...keepVisible}
        onScroll={(e) => {
          keepVisible?.onScroll(e);
          const top = e.nativeEvent.contentOffset.y;
          setBox((b) => (Math.abs(b.top - top) < 1 ? b : { ...b, top }));
        }}
        onLayout={(e) => {
          keepVisible?.onLayout(e);
          const ch = e.nativeEvent.layout.height;
          setBox((b) => (b.ch === ch ? b : { ...b, ch }));
        }}
        onContentSizeChange={(w, sh) => setBox((b) => (b.sh === sh ? b : { ...b, sh }))}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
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
                web ? { backgroundImage: fade } : { experimental_backgroundImage: fade },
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
//   sunk      white cards on the page's grey between a white title and a white footer (the filters)
//   summary   shown under the title only while the keyboard is open: one row standing for the
//             choices made before the field being typed in (see SheetSummary)
// While the keyboard is open (boards 2b2 and 7b2) the sheet runs from 40 px below the top of the
// screen down to the keyboard: the title shrinks to one row with a button that puts the keyboard
// away, the footer sits right on the keyboard, and only the middle scrolls, keeping the field being
// typed in on screen. Its content can read useSheetTyping() to fold earlier choices away.
// On a desktop (see lib/desk) and on a waiter's tablet (see lib/tablet) the same sheet is a dialog in
// the middle of the page, with a cross; on the tablet it moves up while the keyboard is open.
//   width     how wide the dialog is on a tablet (the boards: 440 to 560)
//   crossed   false: no cross on a tablet, where the title has something else in that corner
export function BottomSheet({ visible, onClose, title, subtitle, summary, footer, flush, wide, sunk, divided = sunk, docked = sunk, width = 480, crossed = true, children }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardTop = useKeyboardTop();
  const cover = useKeyboardCover();
  const desk = useDesk();
  const tablet = !!useTablet();
  const middle = desk || tablet; // a dialog, not a sheet that rises from the bottom
  const pad = tablet ? 24 : 20;
  const typing = keyboardTop != null && !desk;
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
  // (The wide layout keeps its dialogs as they are, only lower: the office on a large tablet types on the screen too.)
  const room = typing
    ? Math.max(240, keyboardTop - (tablet ? insets.top + 24 : Math.max(40, insets.top + 8)))
    : keyboardTop != null ? Math.max(240, keyboardTop - insets.top - 40)
    : tablet ? height - insets.top - insets.bottom - 48 : height * 0.9;
  const cross = crossed && middle && (tablet || !title || typeof title === 'string');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent aria-label={typeof title === 'string' ? title : undefined}>
      <KeyboardAvoidingView behavior="padding" style={middle ? { flex: 1, justifyContent: 'center', padding: tablet ? 12 : 24, paddingBottom: (tablet ? 12 : 24) + cover } : { flex: 1, justifyContent: 'flex-end', paddingBottom: cover }}>
        <Scrim onClose={onClose} />
        <Rise
          style={{
            width: '100%',
            maxWidth: tablet ? (wide ? Math.max(720, width) : width) : desk ? (wide ? 760 : 520) : wide ? 720 : 560,
            maxHeight: room,
            height: typing && !tablet ? room : undefined,
            alignSelf: 'center',
            backgroundColor: t.c.card,
            borderTopLeftRadius: t.radius.sheet,
            borderTopRightRadius: t.radius.sheet,
            borderBottomLeftRadius: middle ? t.radius.sheet : 0,
            borderBottomRightRadius: middle ? t.radius.sheet : 0,
            paddingBottom: typing ? (docked ? 12 : 16) : (middle ? 0 : insets.bottom) + (docked ? 18 : 24),
            boxShadow: middle ? `0px 24px 64px ${t.c.shadow}` : t.name === 'light' ? '0px -12px 40px rgba(24, 24, 27, 0.18)' : undefined,
          }}
        >
          <Surface.Provider value="card">
            <SheetTyping.Provider value={typing}>
              <View
                {...(middle ? null : swipe.panHandlers)}
                style={{
                  paddingTop: tablet ? (typing ? 14 : 24) : desk ? 20 : typing ? 10 : 12,
                  paddingBottom: title ? (typing ? 12 : tablet ? (divided ? 16 : 18) : divided ? 12 : 22) : 8,
                  paddingHorizontal: pad,
                  gap: divided || typing ? 8 : 22,
                }}
              >
                {middle ? null : <View
                  style={{
                    alignSelf: 'center',
                    width: 40,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: t.name === 'contrast' ? t.c.ink : t.c.chair,
                  }}
                />}
                {title ? (
                  <View
                    style={{
                      gap: 4,
                      paddingRight: cross ? 52 : 0,
                      minHeight: tablet ? 40 : undefined,
                      justifyContent: tablet && !typing ? 'center' : undefined,
                      flexDirection: typing ? 'row' : 'column',
                      alignItems: typing ? 'center' : 'stretch',
                    }}
                  >
                    <View style={{ flex: typing ? 1 : undefined, minWidth: 0 }}>{typeof title === 'string' ? <Title accessibilityRole="header">{title}</Title> : title}</View>
                    {typing && !tablet ? (
                      <Pressable
                        onPress={hideKeyboard}
                        accessibilityRole="button"
                        accessibilityLabel="Hide keyboard"
                        hitSlop={6}
                        style={({ pressed }) => ({
                          width: 36,
                          height: 36,
                          borderRadius: t.radius.small,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: pressed ? t.c.line : t.c.fill,
                        })}
                      >
                        <Glyph name="chevron-down" size={18} color="text" />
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
                fill={typing && !tablet}
                ground={sunk ? 'background' : 'card'}
                contentContainerStyle={{
                  paddingHorizontal: flush ? 0 : sunk && !middle ? 16 : pad,
                  paddingTop: sunk ? 18 : divided ? 14 : 0,
                  paddingBottom: sunk ? 20 : docked ? 16 : 4,
                  gap: t.d.gap,
                }}
              >
                {sunk ? <Surface.Provider value="page">{children}</Surface.Provider> : children}
              </SheetScroll>
              {/* On a desktop a title that is an element has a cross of its own; on a tablet every dialog
                  gets this one, red as on the boards. */}
              {cross ? (
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={4}
                  style={({ pressed, hovered }) => ({
                    position: 'absolute',
                    top: tablet ? (typing ? 14 : 24) : 14,
                    right: tablet ? 24 : 16,
                    zIndex: 2,
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: tablet ? (pressed ? t.c.errorLine : t.c.errorTint) : pressed || hovered ? t.c.fill2 : t.c.fill,
                  })}
                >
                  <Glyph name="close" size={tablet ? 14 : 17} color={tablet ? 'errorText' : 'text'} stroke={tablet ? 2.2 : undefined} />
                </Pressable>
              ) : null}
              {footer ? (
                <View
                  style={[
                    { paddingHorizontal: pad, paddingTop: docked || typing ? 12 : 16 },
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
