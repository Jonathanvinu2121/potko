import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme';
import { useAuth } from '../../../src/store/auth';
import { Screen } from '../../../src/components/Screen';
import { AppHeader } from '../../../src/components/AppHeader';
import { Title, Small } from '../../../src/components/Txt';
import { HubArt } from '../../../src/components/OrderArt';
import { EmptyState } from '../../../src/components/EmptyState';

// The places under More. Each is shown to the people who may use it.
const ENTRIES = [
  { path: '/more/tables', title: 'Tables', text: 'Dining areas and their tables', art: 'tables', needs: ['tables.manage'] },
  { path: '/more/kitchens', title: 'Kitchens', text: 'Each kitchen, its dishes and chefs', art: 'kitchens', needs: ['tables.manage', 'menu.manage', 'staff.manage'] },
  { path: '/more/menu', title: 'Menu', text: 'Items, categories and add-ons', art: 'menu', needs: ['menu.manage'] },
  { path: '/more/staff', title: 'Staff', text: 'Users, roles and permissions', art: 'staff', needs: ['staff.view', 'staff.manage'] },
  { path: '/more/reports', title: 'Reports', text: 'Sales, menu, orders and staff', art: 'reports', needs: ['reports.view'] },
  { path: '/more/settings', title: 'Settings', text: 'Store, billing and printers', art: 'settings', needs: [] },
];

export default function More() {
  const t = useTheme();
  const router = useRouter();
  const permissions = useAuth((s) => s.user?.permissions) ?? {};
  const shown = ENTRIES.filter((e) => e.needs.length === 0 || e.needs.some((p) => permissions[p]));
  const [width, setWidth] = useState(0);

  // Two across on a phone, three on a tablet; a single place takes the whole row.
  const gap = 12;
  const columns = Math.min(shown.length || 1, width >= 620 ? 3 : 2);
  const cell = width ? Math.floor((width - gap * (columns - 1)) / columns) : 0;

  return (
    <Screen header={<AppHeader title="More" />}>
      {shown.length === 0 ? <EmptyState art="plate" title="Nothing here for you" text="Ask an admin if you need access to more." /> : null}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {cell
          ? shown.map((entry) => (
              <Pressable
                key={entry.path}
                onPress={() => router.push(entry.path)}
                accessibilityRole="button"
                accessibilityLabel={`${entry.title}. ${entry.text}`}
                style={({ pressed }) => [
                  { width: cell, minHeight: columns === 1 ? 132 : 176, justifyContent: 'space-between', gap: 16, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, borderRadius: t.radius.hero, backgroundColor: pressed ? t.c.fill : t.c.card, transform: [{ scale: pressed ? 0.98 : 1 }] },
                  t.lift,
                  t.outline,
                ]}
              >
                <HubArt name={entry.art} />
                <View>
                  <Title>{entry.title}</Title>
                  <Small>{entry.text}</Small>
                </View>
              </Pressable>
            ))
          : null}
      </View>
    </Screen>
  );
}
