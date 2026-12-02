import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { api } from '../lib/api';
import { Title, Small } from './Txt';
import { Icon } from './Icon';
import { Group } from './Card';
import { ListRow } from './Rows';
import { Track } from './Bits';
import { Button } from './Button';

// The four things a new restaurant sets up, each ticked as soon as it is done (read from the
// server each time the Overview opens):
//   key        what the server counts (GET /me/getting-started)
//   needs      the permission that may do it
const STEPS = [
  { key: 'tables', title: 'Add your tables', text: 'More › Tables: dining areas and their tables', href: '/more/tables', needs: 'tables.manage' },
  { key: 'dishes', title: 'Add your menu', text: 'More › Menu: categories and dishes, by hand or from a file', href: '/more/menu', needs: 'menu.manage' },
  { key: 'waiters', title: 'Add your waiters', text: 'More › Staff: each waiter with their areas and tables', href: '/more/staff', needs: 'staff.manage' },
  { key: 'chefs', title: 'Give the kitchens their chefs', text: 'More › Kitchens: name each kitchen, its dishes and chefs', href: '/more/kitchens', needs: 'staff.manage' },
];
const hiddenKey = (restaurantId) => `potko.gettingStarted.hidden.${restaurantId}`;

// The Getting started card on the admin's and manager's Overview. It disappears once every step
// is done, or when it is hidden.
export function GettingStarted() {
  const t = useTheme();
  const router = useRouter();
  const restaurantId = useAuth((s) => s.restaurant?.id);
  const can = {
    'tables.manage': useCan('tables.manage'),
    'menu.manage': useCan('menu.manage'),
    'staff.manage': useCan('staff.manage'),
  };
  const [counts, setCounts] = useState(null);
  const [hidden, setHidden] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      AsyncStorage.getItem(hiddenKey(restaurantId))
        .then((v) => current && setHidden(v === '1'))
        .catch(() => current && setHidden(false));
      api('/me/getting-started')
        .then((c) => current && setCounts(c))
        .catch(() => {});
      return () => {
        current = false;
      };
    }, [restaurantId])
  );

  const steps = STEPS.filter((s) => can[s.needs]);
  if (!counts || hidden || steps.length === 0) return null;
  const done = steps.filter((s) => counts[s.key] > 0).length;
  if (done === steps.length) return null;

  const hide = () => {
    setHidden(true);
    AsyncStorage.setItem(hiddenKey(restaurantId), '1').catch(() => {});
  };

  return (
    <Group style={{ paddingBottom: 4 }}>
      <View style={{ gap: 12, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Title accessibilityRole="header" style={{ flex: 1 }}>
            Getting started
          </Title>
          <Small tabular>
            {done} of {steps.length} done
          </Small>
        </View>
        <Track pct={(done / steps.length) * 100} color={t.c.success} />
      </View>
      {steps.map((s) => {
        const ok = counts[s.key] > 0;
        return (
          <ListRow
            key={s.key}
            left={
              <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', borderColor: ok ? t.c.success : t.c.off, backgroundColor: ok ? t.c.success : 'transparent' }}>
                {ok ? <Icon name="check-bold" size={18} color="onSolid" /> : null}
              </View>
            }
            title={s.title}
            sub={s.text}
            chevron
            onPress={() => router.push(s.href)}
            label={`${s.title}${ok ? ', done' : ''}. Open`}
          />
        );
      })}
      <Button title="Hide this" variant="link" quiet onPress={hide} style={{ alignSelf: 'center', paddingHorizontal: 20 }} />
    </Group>
  );
}
