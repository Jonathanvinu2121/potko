import { createContext, useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Press } from '../theme/motion';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { useIsFocused } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface } from '../theme';
import { useKeepInputVisible, useKeyboardCover } from '../lib/keyboard';
import { AboveTabBar } from '../lib/tabBar';
import { useDesk, usePane } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { useToastRoom } from '../store/toast';
import { AppHeader, GuestHeader, HeaderTab, PageTitle } from './AppHeader';
import { FieldScroll } from './FieldScroll';

// How much of the bottom of the page the bar with the main buttons covers, for screens with their
// own list.
export const DockSpace = createContext(0);
export const useDockSpace = () => useContext(DockSpace);

const TAB_BAR = 76; // the tab bar of a phone, without the phone's own gesture area

// The frame every screen sits in: the dark header, the page's title, the content with 16px side
// margins, and the white bar with the main buttons.
//   header  fixed at the top (usually <AppHeader />, whose title is drawn at the top of the page)
//   footer  the screen's main buttons, in a white bar with round corners over the end of the page
//   floating  the footer floats over the page with nothing behind it (a card of its own: Ready)
//   scroll  set to false for screens that manage their own list (they leave useDockSpace() free below)
//   narrow  keeps forms at a comfortable width on tablets and desktops
//   flush   no side margins (the screen sets its own)
//   near    on a desktop the footer comes right under a short page, not at the far edge of the window
// When the keyboard opens, the content gets shorter instead of being covered: the main button
// stays reachable above the keyboard and the field being typed in is scrolled into view.
// fixed: the page itself does not scroll: its columns do, each on its own (desktop)
// wide: a desktop page that may use up to 1680 points (the manager dashboard)
export function Screen(props) {
  return usePane() ? <PaneScreen {...props} /> : <PageScreen {...props} />;
}

// The same page inside a panel: a way back when it has one, its title, its content, and its buttons
// under a fine line.
function PaneScreen({ header, footer, children, narrow, gap }) {
  const t = useTheme();
  const page = header?.props ?? {};
  const width = narrow ? { width: '100%', maxWidth: 640, alignSelf: 'center' } : null;
  return (
    <Surface.Provider value="page">
      <FieldScroll style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingVertical: 8, paddingHorizontal: 18 }}>
        <View style={[width, { gap }]}>
          {page.onBack ? (
            <Press onPress={page.onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 }}>
              <Glyph name="chevron-left" size={16} color="link" />
              <Txt size={13} weight={600} color="link">
                Back
              </Txt>
            </Press>
          ) : null}
          {page.title || page.right ? <PageTitle title={page.title} subtitle={page.subtitle} right={page.right} lead={page.lead} tag={page.tag} /> : null}
          {children}
        </View>
      </FieldScroll>
      {footer ? (
        <View style={{ paddingVertical: 10, paddingHorizontal: 22, borderTopWidth: 1, borderTopColor: t.c.line }}>
          <View style={width}>{footer}</View>
        </View>
      ) : null}
    </Surface.Provider>
  );
}

function PageScreen({ header, footer, children, scroll = true, narrow, wide, edges, flush, gap, floating, fixed, near, tight }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const aboveTabBar = useContext(AboveTabBar); // the tab bar keeps clear of the gesture area itself
  const desk = useDesk() && header?.type === AppHeader; // the office on a desktop: a white bar, the title on the page, wider margins
  const held = useTablet(); // a waiter's tablet: the page is a light panel in a graphite frame
  const page = header?.type === AppHeader || header?.type === GuestHeader ? header.props : null; // the header clears the status bar itself
  const safe = edges ?? (page ? ['left', 'right'] : ['top', 'left', 'right']);
  const below = aboveTabBar || held ? 0 : insets.bottom;
  // In a browser on iPhone the keyboard covers the bottom of the page: leave that much room.
  const cover = useKeyboardCover();
  const [dock, setDock] = useState(0);
  const follows = !!(near && desk && footer);
  const space = follows ? 0 : footer ? Math.max(dock, t.d.button + 28) : below;
  const keepVisible = useKeepInputVisible({ foot: footer ? space : 0 });
  // A toast stands above this screen's tab bar and main button while the screen is in front.
  const focused = useIsFocused();
  const toastBottom = (aboveTabBar ? TAB_BAR + insets.bottom : 0) + (footer ? space + 10 : Math.max(16, below + 8));
  useEffect(() => {
    // A tablet's panels keep their buttons at their foot too, so there it hangs under the strip.
    const top = desk ? insets.top + 76 : held ? insets.top + (held === 'wide' ? 76 : 88) : null;
    if (focused) useToastRoom.setState({ bottom: toastBottom, top, left: desk ? 248 : held === 'wide' ? 96 : 0 });
  }, [focused, toastBottom, desk, held, insets.top]);
  const side = desk ? 28 : held ? 20 : t.space.screen;
  const content = desk
    ? { width: '100%', maxWidth: narrow ? 760 : 1680, paddingHorizontal: flush ? 0 : side }
    : { width: '100%', maxWidth: narrow ? (held ? 640 : 560) : wide || held ? 1680 : 1200, alignSelf: 'center', paddingHorizontal: flush ? 0 : side };
  const title = page && (page.title || page.right) ? <PageTitle title={page.title} subtitle={page.subtitle} right={page.right} lead={page.lead} tag={page.tag} tight={tight} /> : null;
  // Under the dark header the page begins 26 px down: room for the tab that hangs from it.
  const top = desk ? (tight ? 10 : 22) : held ? 20 : page ? 26 : 16;
  const frame = held
    ? {
        borderRadius: 26,
        overflow: 'hidden',
        backgroundColor: t.c.panel,
        marginLeft: held === 'wide' ? 0 : 8,
        marginRight: held === 'wide' ? 10 : 8,
        marginBottom: held === 'wide' ? Math.max(10, insets.bottom) : 0,
      }
    : null;
  return (
    <SafeAreaView edges={safe.filter((e) => e !== 'bottom' && !(page && e === 'top') && !(held === 'wide' && e === 'left'))} style={{ flex: 1, backgroundColor: held ? t.c.head : t.c.background }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingBottom: cover }}>
        {header}
        <View style={[{ flex: 1 }, frame]}>
          <DockSpace.Provider value={space}>
            {scroll && !fixed ? (
              <ScrollView
                {...keepVisible}
                keyboardShouldPersistTaps="handled"
                // In a browser the Tab key scrolls to a button: never to a place behind the foot.
                style={[Platform.OS === 'web' ? { scrollPaddingTop: 12, scrollPaddingBottom: space + 12 } : null, follows ? { flexGrow: 0 } : null]}
                contentContainerStyle={[content, { flexGrow: 1, paddingTop: top, paddingBottom: space + (footer ? 16 : 28), gap }]}
              >
                {title}
                {children}
              </ScrollView>
            ) : (
              <View style={[content, { flex: 1, paddingTop: top, paddingBottom: fixed ? (held ? 16 : (tight && desk ? 10 : 20) + (footer ? 0 : below)) : 0 }]}>
                {title}
                {children}
              </View>
            )}
          </DockSpace.Provider>
          {header?.type === AppHeader && !desk && !held ? <HeaderTab /> : null}
          {footer ? (
            <View
              onLayout={(e) => setDock(e.nativeEvent.layout.height)}
              pointerEvents={floating ? 'box-none' : 'auto'}
              // On the page itself, under the end of the list: what it adds up to and the main button.
              style={[
                follows ? null : { position: 'absolute', left: 0, right: 0, bottom: 0 },
                { backgroundColor: floating ? 'transparent' : held ? t.c.panel : t.c.background, paddingTop: 12, paddingBottom: (held ? 16 : 14) + below },
                t.name === 'contrast' && !floating ? { borderTopWidth: 1.5, borderColor: t.c.ink } : null,
              ]}
            >
              <Surface.Provider value="page">
                <View style={[content, { paddingHorizontal: side }]}>{footer}</View>
              </Surface.Provider>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
