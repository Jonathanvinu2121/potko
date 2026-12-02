import { createContext, useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Surface } from '../theme';
import { useKeepInputVisible } from '../lib/keyboard';
import { AboveTabBar } from '../lib/tabBar';
import { useToastRoom } from '../store/toast';
import { AppHeader, GuestHeader, PageTitle } from './AppHeader';

// How much of the bottom of the page the bar with the main buttons covers, for screens with their
// own list.
export const DockSpace = createContext(0);
export const useDockSpace = () => useContext(DockSpace);

const TAB_BAR = 68; // the tab bar of a phone, without the phone's own gesture area

// The frame every screen sits in: the dark header, the page's title, the content with 16px side
// margins, and the white bar with the main buttons.
//   header  fixed at the top (usually <AppHeader />, whose title is drawn at the top of the page)
//   footer  the screen's main buttons, in a white bar with round corners over the end of the page
//   scroll  set to false for screens that manage their own list (they leave useDockSpace() free below)
//   narrow  keeps forms at a comfortable width on tablets and desktops
//   flush   no side margins (the screen sets its own)
// When the keyboard opens, the content gets shorter instead of being covered: the main button
// stays reachable above the keyboard and the field being typed in is scrolled into view.
export function Screen({ header, footer, children, scroll = true, narrow, edges, flush, gap }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const aboveTabBar = useContext(AboveTabBar); // the tab bar keeps clear of the gesture area itself
  const page = header?.type === AppHeader || header?.type === GuestHeader ? header.props : null; // the header clears the status bar itself
  const safe = edges ?? (page ? ['left', 'right'] : ['top', 'left', 'right']);
  const below = aboveTabBar ? 0 : insets.bottom;
  const keepVisible = useKeepInputVisible();
  const [dock, setDock] = useState(0);
  const space = footer ? Math.max(dock, t.d.button + 28) : below;
  // A toast stands above this screen's tab bar and main button while the screen is in front.
  const focused = useIsFocused();
  const toastBottom = (aboveTabBar ? TAB_BAR + insets.bottom : 0) + (footer ? space + 10 : Math.max(16, below + 8));
  useEffect(() => {
    if (focused) useToastRoom.setState({ bottom: toastBottom });
  }, [focused, toastBottom]);
  const content = { width: '100%', maxWidth: narrow ? 560 : 1200, alignSelf: 'center', paddingHorizontal: flush ? 0 : t.space.screen };
  const title = page && (page.title || page.right) ? <PageTitle title={page.title} subtitle={page.subtitle} right={page.right} back={page.back || page.still} /> : null;
  return (
    <SafeAreaView edges={safe.filter((e) => e !== 'bottom' && !(page && e === 'top'))} style={{ flex: 1, backgroundColor: t.c.background }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {header}
        <View style={{ flex: 1 }}>
          <DockSpace.Provider value={space}>
            {scroll ? (
              <ScrollView
                {...keepVisible}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[content, { flexGrow: 1, paddingTop: title ? 0 : 16, paddingBottom: space + (footer ? 16 : 28), gap }]}
              >
                {title}
                {children}
              </ScrollView>
            ) : (
              <View style={[content, { flex: 1 }]}>
                {title}
                {children}
              </View>
            )}
          </DockSpace.Provider>
          {footer ? (
            <View
              onLayout={(e) => setDock(e.nativeEvent.layout.height)}
              style={[
                { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.c.card, borderTopLeftRadius: t.radius.big, borderTopRightRadius: t.radius.big, paddingTop: 12, paddingBottom: 12 + below },
                t.name === 'contrast' ? { borderTopWidth: 2, borderColor: t.c.ink } : { boxShadow: `0px -6px 24px ${t.c.dockShadow}` },
              ]}
            >
              <Surface.Provider value="card">
                <View style={[content, { paddingHorizontal: t.space.screen }]}>{footer}</View>
              </Surface.Provider>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
