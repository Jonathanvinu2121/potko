import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { useAuth } from '../store/auth';
import { homeFor } from '../lib/roles';
import { useTablet } from '../lib/tablet';
import { Txt } from './Txt';
import { AccountButton } from './AppHeader';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Glyph, glyphNames } from './Glyph';
import { useKeyboardTop } from '../lib/keyboard';
import { useDesk } from '../lib/desk';
import { DeskSidebar } from './DeskShell';

// A small number on a tab: red needs you, green is ready, blue is new, orange is under way. A ring the
// colour of the tab behind it parts it from the icon.
function Badge({ value, tone, ring }) {
  const t = useTheme();
  return (
    <View
      style={{
        position: 'absolute',
        left: 20,
        top: -6,
        minWidth: 20,
        height: 20,
        paddingHorizontal: 5,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: { success: t.c.tabGreen, info: t.c.tabBlue, primary: t.c.headOn }[tone] ?? t.c.tabRed,
        borderWidth: 2,
        borderColor: ring,
      }}
    >
      <Txt size={11} weight={600} color={tone === 'primary' ? 'onPrimary' : 'onSolid'} tabular allowFontScaling={false} style={{ lineHeight: 13 }}>
        {value}
      </Txt>
    </View>
  );
}

// The tabs of a workspace (see TabStrip), from a tab navigator. Each tab's icon comes from its
// options.tabBarIcon (a name), its number from tabBarBadge and the number's colour from badgeTone.
//   wide  the rail
export function NavBar({ state, descriptors, navigation, insets, wide }) {
  const desk = useDesk(); // a desktop: the sidebar with every place, instead of the four tabs
  const held = useTablet();
  const shown = state.routes.filter((route) => {
    const style = descriptors[route.key].options.tabBarItemStyle;
    return !(style && style.display === 'none');
  });
  const go = (route, focused) => {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigation.dispatch({ ...CommonActions.navigate(route.name, route.params), target: state.key });
  };
  const tabs = shown.map((route) => {
    const { options } = descriptors[route.key];
    const focused = state.routes[state.index].key === route.key;
    return {
      key: route.key,
      label: options.title ?? route.name,
      icon: options.tabBarIcon,
      badge: options.tabBarBadge,
      badgeTone: options.badgeTone,
      said: options.tabBarAccessibilityLabel,
      focused,
      onPress: () => go(route, focused),
      onLongPress: () => navigation.emit({ type: 'tabLongPress', target: route.key }),
    };
  });
  if (desk) return <DeskSidebar />;
  if (held) return <TabletTabs tabs={tabs} insets={insets} held={held} />;
  return <TabStrip tabs={tabs} insets={insets} wide={wide} />;
}

// A waiter's tabs on a tablet. Lying down: a rail with the logo above them and who is signed in at its
// foot. Standing: a bar at the bottom, each name beside its drawing (the logo and the person are in
// the bar at the top then).
function TabletTabs({ tabs, insets, held }) {
  const t = useTheme();
  const router = useRouter();
  const role = useAuth((s) => s.user?.role);
  const restaurant = useAuth((s) => s.restaurant?.name);
  const typing = useKeyboardTop() != null;
  const rail = held === 'wide';
  if (typing && !rail) return null; // the bar steps aside for the keyboard, as on a phone
  const tone = (name) => ({ success: t.c.tabGreen, info: t.c.tabBlue })[name] ?? t.c.tabRed;
  const row = tabs.map(({ key, label, icon, badge, badgeTone, said, focused, onPress, onLongPress }) => {
    const ink = focused ? 'onPrimary' : 'headSoft';
    return (
      <Press
        key={key}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="tab"
        accessibilityLabel={`${said ?? label}${badge !== undefined ? `, ${badge}` : ''}`}
        accessibilityState={{ selected: focused }}
        aria-selected={focused}
        style={({ pressed }) => ({
          ...(rail ? { width: 76, height: 70, gap: 6, borderRadius: 18 } : { flex: 1, height: 60, flexDirection: 'row', gap: 10, borderRadius: 16 }),
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: t.name === 'contrast' && focused ? 2 : 0,
          borderColor: t.c.headOnLine,
          backgroundColor: focused ? (pressed ? t.c.primaryPressed : t.c.headOn) : pressed ? t.c.headPill : 'transparent',
        })}
      >
        <Glyph name={icon} size={22} color={ink} />
        <Txt size={rail ? 12 : 14} weight={focused ? 600 : 500} color={ink} numberOfLines={1} allowFontScaling={false}>
          {label}
        </Txt>
        {badge === undefined ? null : (
          <View
            style={{
              ...(rail ? { position: 'absolute', left: 43, top: 5, borderWidth: 2, borderColor: focused ? t.c.headOn : t.c.head } : null),
              minWidth: 22,
              height: 22,
              paddingHorizontal: rail ? 4 : 6,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tone(badgeTone),
            }}
          >
            <Txt size={rail ? 10 : 11} weight={600} color="onSolid" tabular allowFontScaling={false} style={{ lineHeight: 14 }}>
              {badge}
            </Txt>
          </View>
        )}
      </Press>
    );
  });
  if (!rail) {
    return (
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 10, paddingTop: 10, paddingBottom: Math.max(18, insets.bottom + 6), paddingLeft: Math.max(20, insets.left), paddingRight: Math.max(20, insets.right), backgroundColor: t.c.head }}>
        {row}
      </View>
    );
  }
  return (
    <View style={{ width: 96 + insets.left, paddingLeft: insets.left, paddingTop: insets.top + 8, paddingBottom: Math.max(14, insets.bottom + 6), alignItems: 'center', backgroundColor: t.c.head }}>
      <Press onPress={() => router.navigate(homeFor(role))} accessibilityRole="link" accessibilityLabel={`${restaurant ?? 'POTKO'} home`}>
        <Logo size={48} glyph={24} radius={14} label="" />
      </Press>
      <View style={{ width: 40, height: 1, marginTop: 16, marginBottom: 14, backgroundColor: t.c.headLine }} />
      <View accessibilityRole="tablist" style={{ gap: 8 }}>
        {row}
      </View>
      <View style={{ flex: 1 }} />
      <AccountButton />
    </View>
  );
}

// The tabs of a workspace: a graphite bar at the bottom of a phone, a graphite rail at the left of a
// tablet, the open tab a saffron block.
//   tabs  [{ key, label, icon, badge?, badgeTone?, said?, focused, onPress, onLongPress? }]
//   wide  the rail
// The bar at the bottom of a phone steps aside while the keyboard is open, so the page keeps the
// room for its fields and its main button; it is back as soon as the keyboard goes.
export function TabStrip({ tabs, insets, wide }) {
  const t = useTheme();
  const typing = useKeyboardTop() != null;
  if (typing && !wide) return null;

  return (
    <View
      accessibilityRole="tablist"
      style={
        wide
          ? { width: 112 + insets.left, paddingLeft: insets.left, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, gap: 8, alignItems: 'center', backgroundColor: t.c.head }
          : {
              flexDirection: 'row',
              gap: 8,
              paddingTop: 10,
              paddingBottom: Math.max(18, insets.bottom + 6),
              paddingLeft: Math.max(16, insets.left),
              paddingRight: Math.max(16, insets.right),
              backgroundColor: t.c.head,
            }
      }
    >
      {wide ? (
        <View style={{ marginBottom: 20 }}>
          <Logo size={48} glyph={26} radius={14} />
        </View>
      ) : null}
      {tabs.map(({ key, label, icon, badge, badgeTone, said, focused, onPress, onLongPress }) => {
        return (
          <Pressable
            key={key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityLabel={`${said ?? label}${badge !== undefined ? `, ${badge}` : ''}`}
            accessibilityState={{ selected: focused }}
            aria-selected={focused}
            style={({ pressed }) => ({
              ...(wide ? { width: 96, minHeight: 64 } : { flex: 1, minHeight: 60 }),
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              borderRadius: 16,
              borderWidth: t.name === 'contrast' && focused ? 2 : 0,
              borderColor: t.c.headOnLine,
              backgroundColor: focused ? (pressed ? t.c.primaryPressed : t.c.headOn) : pressed ? t.c.headPill : 'transparent',
            })}
          >
            <View>
              {glyphNames.includes(icon) ? <Glyph name={icon} size={22} color={focused ? 'onPrimary' : 'headSoft'} /> : <Icon name={icon} size={22} color={focused ? 'onPrimary' : 'headSoft'} />}
              {badge !== undefined ? <Badge value={badge} tone={badgeTone} ring={focused ? t.c.headOn : t.c.head} /> : null}
            </View>
            {/* Follows the app's own text size but not the phone's font setting: a long name is never cut. */}
            <Txt size={12} weight={focused ? 600 : 500} color={focused ? 'onPrimary' : 'headSoft'} center numberOfLines={1} allowFontScaling={false} style={{ lineHeight: t.size(15) }}>
              {label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
