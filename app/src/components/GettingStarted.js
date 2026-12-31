import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme';
import { useAuth, useCan } from '../store/auth';
import { useSetup } from '../store/setup';
import { api } from '../lib/api';
import { useAcross } from '../lib/across';
import { STEPS, doneCount, missing, nextStep } from '../lib/setup';
import { Title, Small } from './Txt';
import { Icon } from './Icon';
import { Group } from './Card';
import { ListRow } from './Rows';
import { Track } from './Bits';
import { Button } from './Button';
import { IconTile } from './Kit';
import { Notice } from './Feedback';

// The four things a new restaurant sets up, each ticked as soon as it is done (read from the
// server each time the Overview opens):
//   key        what the server counts (GET /me/getting-started)
//   needs      the permission that may do it
const FIRST = [
  { key: 'tables', title: 'Add your tables', text: 'More › Tables: dining areas and their tables', href: '/more/tables', needs: 'tables.manage' },
  { key: 'dishes', title: 'Add your menu', text: 'More › Menu: categories and dishes, by hand or from a file', href: '/more/menu', needs: 'menu.manage' },
  { key: 'waiters', title: 'Add your waiters', text: 'More › Staff: each waiter with their areas and tables', href: '/more/staff', needs: 'staff.manage' },
  { key: 'chefs', title: 'Give the kitchens their chefs', text: 'More › Kitchens: name each kitchen, its dishes and chefs', href: '/more/kitchens', needs: 'staff.manage' },
];
const hiddenKey = (restaurantId) => `potko.gettingStarted.hidden.${restaurantId}`;

// At the top of the admin's and manager's Overview: before the restaurant is open, how far its set-up is;
// after that the first things that are still missing.
export function GettingStarted() {
  const practice = useAuth((s) => !!s.restaurant?.practice);
  const admin = useCan('settings.manage');
  if (practice && admin) return <OpeningSoon />;
  return (
    <>
      {practice ? <Notice tone="primary" icon="storefront-outline" title="Opening soon" text="Orders are for practice now. They count in the reports from the moment an admin opens the restaurant for business." /> : null}
      <FirstSteps />
    </>
  );
}

function OpeningSoon() {
  const t = useTheme();
  const across = useAcross();
  const { data, load } = useSetup();
  const [width, setWidth] = useState(0);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  const beside = width >= 620;
  const done = data ? doneCount(data) : 0;
  const ready = data && !nextStep(data, null) && !missing(data);
  const button = <Button title={ready ? 'Open for business' : 'Continue setting up'} after="arrow-right" onPress={() => across('/setting-up')} style={beside ? { paddingHorizontal: 26 } : null} />;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[{ gap: 16, padding: 18, borderRadius: t.radius.big, backgroundColor: t.c.card }, t.lift, t.outline]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconTile glyph="store" size={52} radius={16} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Title size={18} accessibilityRole="header">Opening soon</Title>
          <Small tabular>{data ? `${done} of ${STEPS.length} steps done. ` : ''}Orders are for practice until you open for business.</Small>
        </View>
        {beside ? button : null}
      </View>
      <Track pct={(done / STEPS.length) * 100} color={t.c.success} />
      {beside ? null : button}
    </View>
  );
}

// Four things every restaurant needs, each ticked as soon as it is there. The card goes away once all are
// done, or when it is hidden.
function FirstSteps() {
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

  const steps = FIRST.filter((s) => can[s.needs]);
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
