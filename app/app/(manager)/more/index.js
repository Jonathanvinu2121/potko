import { Pressable, View } from 'react-native';
import { useTheme } from '../../../src/theme';
import { useAuth } from '../../../src/store/auth';
import { useAcross } from '../../../src/lib/across';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Txt } from '../../../src/components/Txt';
import { IconTile, ArrowDot } from '../../../src/components/Kit';
import { EmptyState } from '../../../src/components/EmptyState';

// The places under More, one card of rows (board M8). Each is shown to the people who may use it.
const ENTRIES = [
  { path: '/more/tables', title: 'Tables', text: 'Dining areas and their tables', glyph: 'tables', needs: ['tables.manage'] },
  { path: '/more/kitchens', title: 'Kitchens', text: 'Each kitchen, its dishes and chefs', glyph: 'kitchen', needs: ['tables.manage', 'menu.manage', 'staff.manage'] },
  { path: '/more/menu', title: 'Menu', text: 'Items, categories and add-ons', glyph: 'menu-card', needs: ['menu.manage'] },
  { path: '/more/staff', title: 'Staff', text: 'Users, roles and permissions', glyph: 'users', needs: ['staff.view', 'staff.manage'] },
  { path: '/more/reports', title: 'Reports', text: 'Sales, menu, orders and staff', glyph: 'bars', needs: ['reports.view'] },
  { path: '/more/settings', title: 'Settings', text: 'Store, billing and printers', glyph: 'sliders', needs: [] },
  { path: '/setting-up', title: 'Set-up guide', text: 'The six steps, and the restaurant code', glyph: 'store', needs: ['settings.manage'] },
  { path: '/more/help', title: 'Help', text: 'How the everyday jobs are done', glyph: 'help', needs: [] },
];

export default function More() {
  const t = useTheme();
  const across = useAcross();
  const permissions = useAuth((s) => s.user?.permissions) ?? {};
  const shown = ENTRIES.filter((e) => e.needs.length === 0 || e.needs.some((p) => permissions[p]));

  return (
    <Screen header={<AppHeader />}>
      {shown.length === 0 ? (
        <EmptyState art="plate" title="Nothing here for you" text="Ask an admin if you need access to more." />
      ) : (
        <View style={[{ borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          {shown.map((entry, i) => (
            <Pressable
              key={entry.path}
              onPress={() => across(entry.path)}
              accessibilityRole="button"
              accessibilityLabel={`${entry.title}. ${entry.text}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                paddingVertical: 19,
                paddingHorizontal: 16,
                borderTopWidth: i ? t.hair : 0,
                borderTopColor: t.c.line,
                backgroundColor: pressed ? t.c.fill : 'transparent',
              })}
            >
              <IconTile glyph={entry.glyph} glyphSize={22} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Txt size={16} weight={600}>
                  {entry.title}
                </Txt>
                <Txt size={13} weight={500} color="textSecondary">
                  {entry.text}
                </Txt>
              </View>
              <ArrowDot size={32} />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
