import { createContext, useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface } from '../theme';
import { useKeepInputVisible, useKeyboardCover } from '../lib/keyboard';
import { AboveTabBar } from '../lib/tabBar';
import { useToastRoom } from '../store/toast';
import { AppHeader, GuestHeader, HeaderTab, PageTitle } from './AppHeader';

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
// When the keyboard opens, the content gets shorter instead of being covered: the main button
// stays reachable above the keyboard and the field being typed in is scrolled into view.
// wide: a desktop page that may use up to 1680 points (the manager dashboard)
export function Screen({ header, footer, children, scroll = true, narrow, wide, edges, flush, gap, floating }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const aboveTabBar = useContext(AboveTabBar); // the tab bar keeps clear of the gesture area itself
  const page = header?.type === AppHeader || header?.type === GuestHeader ? header.props : null; // the header clears the status bar itself
  const safe = edges ?? (page ? ['left', 'right'] : ['top', 'left', 'right']);
  const below = aboveTabBar ? 0 : insets.bottom;
  const keepVisible = useKeepInputVisible();
  // In a browser on iPhone the keyboard covers the bottom of the page: leave that much room.
  const cover = useKeyboardCover();
  const [dock, setDock] = useState(0);
  const space = footer ? Math.max(dock, t.d.button + 28) : below;
  // A toast stands above this screen's tab bar and main button while the screen is in front.
  const focused = useIsFocused();
  const toastBottom = (aboveTabBar ? TAB_BAR + insets.bottom : 0) + (footer ? space + 10 : Math.max(16, below + 8));
  useEffect(() => {
    if (focused) useToastRoom.setState({ bottom: toastBottom });
  }, [focused, toastBottom]);
  const content = { width: '100%', maxWidth: narrow ? 560 : wide ? 1680 : 1200, alignSelf: 'center', paddingHorizontal: flush ? 0 : t.space.screen };
  const title = page && (page.title || page.right) ? <PageTitle title={page.title} subtitle={page.subtitle} right={page.right} /> : null;
  // Under the dark header the page begins 26 px down: room for the tab that hangs from it.
  const top = page ? 26 : 16;
  return (
    <SafeAreaView edges={safe.filter((e) => e !== 'bottom' && !(page && e === 'top'))} style={{ flex: 1, backgroundColor: t.c.background }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingBottom: cover }}>
        {header}
        <View style={{ flex: 1 }}>
          <DockSpace.Provider value={space}>
            {scroll ? (
              <ScrollView
                {...keepVisible}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[content, { flexGrow: 1, paddingTop: top, paddingBottom: space + (footer ? 16 : 28), gap }]}
              >
                {title}
                {children}
              </ScrollView>
            ) : (
              <View style={[content, { flex: 1, paddingTop: top }]}>
                {title}
                {children}
              </View>
            )}
          </DockSpace.Provider>
          {header?.type === AppHeader ? <HeaderTab /> : null}
          {footer ? (
            <View
              onLayout={(e) => setDock(e.nativeEvent.layout.height)}
              pointerEvents={floating ? 'box-none' : 'auto'}
              // On the page itself, under the end of the list: what it adds up to and the main button.
              style={[
                { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: floating ? 'transparent' : t.c.background, paddingTop: 12, paddingBottom: 14 + below },
                t.name === 'contrast' && !floating ? { borderTopWidth: 1.5, borderColor: t.c.ink } : null,
              ]}
            >
              <Surface.Provider value="page">
                <View style={[content, { paddingHorizontal: t.space.screen }]}>{footer}</View>
              </Surface.Provider>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
