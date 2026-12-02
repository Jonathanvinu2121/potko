import { Image, Pressable, View } from 'react-native';
import { CommonActions } from 'expo-router/react-navigation';
import { useTheme } from '../theme';
import { Txt } from './Txt';
import { Icon } from './Icon';

// A small number on a tab: red needs you, green is ready.
function Badge({ value, tone }) {
  const t = useTheme();
  return (
    <View style={{ position: 'absolute', left: 16, top: -7, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tone === 'success' ? t.c.tabGreen : t.c.tabRed, borderWidth: 1.5, borderColor: t.c.head }}>
      <Txt size={13} weight={700} color="onSolid" tabular allowFontScaling={false} style={{ lineHeight: 16 }}>
        {value}
      </Txt>
    </View>
  );
}

// The tabs of a workspace: a dark bar at the bottom of a phone, a dark rail at the left of a tablet,
// the open tab in a filled block. Each tab's icon comes from its options.tabBarIcon (a name), its
// number from tabBarBadge.
//   wide  the rail
export function NavBar({ state, descriptors, navigation, insets, wide }) {
  const t = useTheme();
  const shown = state.routes.filter((route) => {
    const style = descriptors[route.key].options.tabBarItemStyle;
    return !(style && style.display === 'none');
  });
  const go = (route, focused) => {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigation.dispatch({ ...CommonActions.navigate(route.name, route.params), target: state.key });
  };

  return (
    <View
      accessibilityRole="tablist"
      style={
        wide
          ? { width: 112 + insets.left, paddingLeft: insets.left, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, gap: 8, alignItems: 'center', backgroundColor: t.c.head }
          : { flexDirection: 'row', gap: 4, paddingTop: 6, paddingBottom: Math.max(6, insets.bottom), paddingLeft: Math.max(6, insets.left), paddingRight: Math.max(6, insets.right), backgroundColor: t.c.head }
      }
    >
      {wide ? <Image source={require('../../assets/logo.png')} accessibilityRole="image" accessibilityLabel="POTKO" style={{ width: 48, height: 48, borderRadius: 14, marginBottom: 20 }} /> : null}
      {shown.map((route) => {
        const { options } = descriptors[route.key];
        const focused = state.routes[state.index].key === route.key;
        const label = options.title ?? route.name;
        const badge = options.tabBarBadge;
        return (
          <Pressable
            key={route.key}
            onPress={() => go(route, focused)}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            accessibilityRole="tab"
            accessibilityLabel={`${options.tabBarAccessibilityLabel ?? label}${badge !== undefined ? `, ${badge}` : ''}`}
            accessibilityState={{ selected: focused }}
            aria-selected={focused}
            style={({ pressed }) => ({
              ...(wide ? { width: 96, minHeight: 64 } : { flex: 1, minHeight: 56 }),
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              borderRadius: t.radius.tile,
              borderWidth: 1,
              borderColor: focused ? t.c.headOnLine : 'transparent',
              backgroundColor: focused ? t.c.headOn : pressed ? t.c.headPill : 'transparent',
            })}
          >
            <View>
              <Icon name={options.tabBarIcon} size={24} color={focused ? 'headText' : 'headSoft'} />
              {badge !== undefined ? <Badge value={badge} tone={options.badgeTone} /> : null}
            </View>
            {/* Follows the app's own text size but not the phone's font setting: a long name is never cut. */}
            <Txt size={13} weight={600} color={focused ? 'headText' : 'headSoft'} center numberOfLines={1} allowFontScaling={false} style={{ lineHeight: t.size(16) }}>
              {label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
