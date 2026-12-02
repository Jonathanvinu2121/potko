import { useContext, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { useConnection } from '../lib/ws';
import { toast } from '../store/toast';
import { crumbsFor } from '../lib/crumbs';
import { areaAllowed } from '../lib/access';
import { clock, initials, staffId } from '../lib/format';
import { BesideRail } from '../lib/tabBar';
import { OFFICE_ROLES, ROLE_LABEL, homeFor } from '../lib/roles';
import { Txt, Big, Title, Small } from './Txt';
import { Icon } from './Icon';
import { BottomSheet } from './BottomSheet';
import { Avatar, pictureSource } from './Picture';
import { ListRow, Dot } from './Rows';

const LOGO = require('../../assets/logo.png');
const syncTime = (ms) => clock(ms, { seconds: true });

// A small button beside a page's title. 44px to the finger. On a narrow phone (under 360 dp) the icon
// is left out, so the title keeps its room; the words stay.
export function HeaderButton({ title, icon, onPress }) {
  const t = useTheme();
  const narrow = useWindowDimensions().width < 360;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: narrow ? 12 : 16, borderRadius: 22, backgroundColor: pressed ? t.c.fill2 : t.c.card },
        t.lift,
        t.outline,
      ]}
    >
      {icon && !narrow ? <Icon name={icon} size={18} /> : null}
      <Txt size={15} weight={600} numberOfLines={1} allowFontScaling={false}>
        {title}
      </Txt>
    </Pressable>
  );
}

// Where this person works: a waiter's dining areas, a chef's kitchens, else who they are.
function usePlace() {
  const user = useAuth((s) => s.user);
  const areas = useLive((s) => s.areas);
  const terminals = useLive((s) => s.terminals);
  const short = (names) => (names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' · '));
  if (user?.role === 'waiter') {
    const all = areas.filter((a) => a.active !== false);
    const mine = all.filter((a) => areaAllowed(user.access, a.id));
    if (mine.length) return mine.length === all.length && mine.length > 1 ? 'All dining areas' : short(mine.map((a) => a.name));
  }
  if (user?.role === 'chef') {
    const mine = terminals.filter((k) => (user.terminals ?? []).includes(k.id));
    if (mine.length) return short(mine.map((k) => k.name));
  }
  return [ROLE_LABEL[user?.role], user?.name].filter(Boolean).join(' · ');
}

// The round button at the top right of every screen: who is signed in. It opens the account: the
// restaurant, the connection, Settings, Sign Out.
export function AccountButton() {
  const t = useTheme();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const restaurant = useAuth((s) => s.restaurant);
  const status = useConnection((s) => s.status);
  const lastSync = useConnection((s) => s.lastSync);
  const [open, setOpen] = useState(false);
  const online = status === 'online';
  const go = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${user?.name ?? 'Account'}, ${online ? 'connected' : 'not connected'}. Account`}
        style={({ pressed }) => ({ width: 44, height: 44, marginRight: -3, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
      >
        {user?.image_id ? (
          <Image source={pictureSource(user.image_id)} accessibilityIgnoresInvertColors style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: t.c.primary, backgroundColor: t.c.headPill }} />
        ) : (
          <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }}>
            <Txt size={15} weight={700} color="onPrimary" allowFontScaling={false}>
              {initials(user?.name ?? '')}
            </Txt>
          </View>
        )}
      </Pressable>

      <BottomSheet visible={open} onClose={() => setOpen(false)} flush>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingBottom: 6 }}>
          <Avatar name={user?.name} imageId={user?.image_id} role={user?.role} size={56} />
          <View style={{ flex: 1 }}>
            <Title>{user?.name}</Title>
            <Small>{[ROLE_LABEL[user?.role], user?.login_id ? staffId(user.login_id) : null, restaurant?.name].filter(Boolean).join(' · ')}</Small>
          </View>
        </View>
        <View>
          <ListRow
            left={<View style={{ width: 24, alignItems: 'center' }}><Dot tone={online ? 'online' : 'error'} size={10} /></View>}
            title={online ? 'Connected' : status === 'connecting' ? 'Connecting…' : 'Not connected'}
            tone={online ? undefined : 'error'}
            right={lastSync ? <Small>Last sync {syncTime(lastSync)}</Small> : null}
            style={{ paddingHorizontal: 20 }}
          />
          <ListRow
            left={<Icon name="cog-outline" />}
            title="Settings"
            chevron
            // The office has its full Settings under More; waiters and chefs get their own short page.
            onPress={go(() => router.push(OFFICE_ROLES.includes(user?.role) ? '/more/settings' : '/customise'))}
            style={{ paddingHorizontal: 20 }}
          />
          <ListRow
            left={<Icon name="logout" />}
            title="Sign Out"
            onPress={go(async () => {
              await useAuth.getState().logout();
              toast('Signed out', { icon: 'logout' });
            })}
            style={{ paddingHorizontal: 20 }}
          />
        </View>
      </BottomSheet>
    </>
  );
}

// A line across the page while the connection is being made again.
export function Reconnecting() {
  const t = useTheme();
  const status = useConnection((s) => s.status);
  if (status === 'online') return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 40, paddingVertical: 8, backgroundColor: t.c.error }}>
      <Icon name="wifi-off" size={18} color="onError" />
      <Txt size={15} weight={600} color="onError">
        Reconnecting…
      </Txt>
    </View>
  );
}

// The trail in its pill, each step before the last a link back, with a round back button before it.
// A long trail gives up the icon of its last step, then the word of its first one (the house stays),
// then the steps in the middle (one "…"), and only then scrolls.
//   trail  [{ label, icon?, href?, onPress? }]
//   still  nothing can be tapped now
export function Crumbs({ trail: full, onBack, still, goTo }) {
  const t = useTheme();
  const row = useRef(null);
  const [edges, setEdges] = useState({ box: 0, content: 0 });
  const px = t.text(13).fontSize;
  const widthOf = (steps) =>
    steps.reduce((w, c, i) => {
      const last = i === steps.length - 1;
      const words = 6 + String(c.label).length * px * 0.58 + (c.icon && (i === 0 || last) ? 24 : 0);
      return w + (c.bare ? 26 : last ? words : Math.max(44, words)) + (i ? 22 : 0);
    }, 24);
  const fits = (steps) => !edges.box || widthOf(steps) <= edges.box;
  const plain = full.map((c, i) => (i && i === full.length - 1 ? { ...c, icon: null } : c));
  const bare = plain.map((c, i) => (i === 0 && full.length > 1 && c.icon ? { ...c, bare: true } : c));
  const above = full[full.length - 2];
  const short = full.length > 2 ? [bare[0], { ...above, label: '…', spoken: above.label }, bare[bare.length - 1]] : bare;
  const trail = [full, plain, bare].find(fits) ?? short;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => ({ width: 44, height: 44, marginLeft: -5, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.headPill }}>
            <Icon name="chevron-left" size={24} color="headText" />
          </View>
        </Pressable>
      ) : null}
      <View style={{ flex: 1, height: 44, justifyContent: 'center' }} onLayout={(e) => setEdges((x) => ({ ...x, box: e.nativeEvent.layout.width }))}>
        {/* The pill is 34 high; the steps in it are 44 to the finger. A long trail scrolls inside it. */}
        <View style={{ position: 'absolute', left: 0, top: 5, height: 34, width: edges.content ? Math.min(edges.box, edges.content) : 0, borderRadius: 17, backgroundColor: t.c.headPill }} />
        <View style={{ width: edges.content ? Math.min(edges.box, edges.content) : '100%', borderRadius: 17, overflow: 'hidden' }}>
          <ScrollView
            ref={row}
            horizontal
            scrollEnabled={edges.content > edges.box}
            showsHorizontalScrollIndicator={false}
            accessibilityLabel="You are here"
            onContentSizeChange={(w) => {
              setEdges((x) => ({ ...x, content: w }));
              row.current?.scrollToEnd({ animated: false });
            }}
            contentContainerStyle={{ alignItems: 'center', gap: 2, paddingHorizontal: 12, height: 44 }}
          >
            {trail.map((crumb, index) => {
              const last = index === trail.length - 1;
              const link = !last && !still && (crumb.href || crumb.onPress);
              const icon = crumb.icon && (index === 0 || last) ? <Icon name={crumb.icon} size={17} color={last ? 'headText' : 'headPeach'} /> : null;
              const words = crumb.bare ? null : (
                <Txt size={13} weight={600} color={last ? 'headText' : link ? 'headAccent' : 'headSoft'} numberOfLines={1} allowFontScaling={false}>
                  {crumb.label}
                </Txt>
              );
              return (
                <View key={`${crumb.label}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  {link ? (
                    <Pressable
                      onPress={crumb.onPress ?? (() => goTo(crumb.href))}
                      accessibilityRole="link"
                      accessibilityLabel={`Back to ${crumb.spoken ?? crumb.label}`}
                      // The house alone, and the "…", take less room than the 44 px they give the finger.
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 44, minWidth: 44, paddingHorizontal: 3, marginLeft: crumb.bare ? -12 : crumb.spoken ? -9 : 0, marginRight: crumb.bare ? -6 : crumb.spoken ? -9 : 0, opacity: pressed ? 0.6 : 1 })}
                    >
                      {icon}
                      {words}
                    </Pressable>
                  ) : (
                    <View accessible accessibilityLabel={last ? `${crumb.label}, this page` : crumb.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 3 }}>
                      {icon}
                      {words}
                    </View>
                  )}
                  {last ? null : <Icon name="chevron-right" size={18} color="headSoft" />}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

// The dark bar at the top: the logo, a name with a line under it, something at the right, and the
// breadcrumbs. The same bar on every page of the app, signed in or not.
export function BrandBar({ name, place, dot, right, crumbs, label }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const beside = useContext(BesideRail);
  return (
    <View style={{ backgroundColor: t.c.head, paddingTop: insets.top }}>
      <View style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', paddingTop: 8, paddingBottom: 6, paddingHorizontal: t.space.screen }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 14 }}>
          {beside ? null : (
            <>
              <Image source={LOGO} accessibilityRole="image" accessibilityLabel="POTKO" style={{ width: 40, height: 40, borderRadius: 12 }} />
              <View style={{ width: 1, height: 34, backgroundColor: t.c.headLine }} />
            </>
          )}
          <View accessible accessibilityLabel={label} style={{ flex: 1, minWidth: 0 }}>
            <Txt size={String(name ?? '').length > 22 ? 15 : 17} weight={700} color="headText" numberOfLines={2} maxFontSizeMultiplier={1.3}>
              {name}
            </Txt>
            {place ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                {dot ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.c[dot] }} /> : null}
                <Txt size={13} weight={500} color="headSoft" numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1 }}>
                  {place}
                </Txt>
              </View>
            ) : null}
          </View>
          {right}
        </View>
        {crumbs}
      </View>
    </View>
  );
}

// The header on every signed-in screen. The page's own title stands on the page, below it (see
// PageTitle, which Screen draws from these same props).
//   title     the page's title
//   subtitle  a second line under the title
//   back      an inner page: a round back button before the breadcrumbs
//   onBack    what Back does, when it is not simply going back (a step of a form)
//   right     buttons for this screen, beside the title
//   crumb     the last step of the trail, when it is not the page's own name; crumbIcon its icon
//   above     more steps before the last one [{ label, icon?, href?, onPress? }]
//   crumbs    the whole trail [{ label, icon?, href?, onPress? }], when the screen knows better than its address
//   still     nothing in the trail can be tapped now (an order is being sent)
export function AppHeader({ title, back, onBack, crumb, crumbIcon, above, crumbs, still }) {
  const router = useRouter();
  const pathname = usePathname();
  const role = useAuth((s) => s.user?.role);
  const restaurant = useAuth((s) => s.restaurant);
  const status = useConnection((s) => s.status);
  const place = usePlace();
  const online = status === 'online';
  const auto = crumbs ?? crumbsFor(pathname, crumb ?? title, homeFor(role));
  const last = auto[auto.length - 1];
  const trail = crumbs ?? [...auto.slice(0, -1), ...(above ?? []), { ...last, label: crumb ?? last.label, icon: crumbIcon ?? last.icon }];
  // Back to a screen that is already open underneath, rather than opening it a second time.
  const goTo = (href) => (router.dismissTo ? router.dismissTo(href) : router.navigate(href));
  const where = online ? place : status === 'connecting' ? 'Connecting…' : 'Not connected';
  return (
    <View>
      <BrandBar
        name={restaurant?.name}
        place={where}
        dot={online ? 'headOnline' : 'headOffline'}
        label={`${restaurant?.name ?? ''}, ${where}${online ? ', connected' : ''}`}
        right={<AccountButton />}
        crumbs={<Crumbs trail={trail} still={still} goTo={goTo} onBack={back ? onBack ?? (() => router.back()) : undefined} />}
      />
      <Reconnecting />
    </View>
  );
}

// The same bar on the pages before anybody is signed in.
//   trail  [{ label, icon?, href?, onPress? }]; back, onBack, title, subtitle, right as above
export function GuestHeader({ trail, back, onBack }) {
  const router = useRouter();
  return <BrandBar name="POTKO" place="Restaurant workspace" label="POTKO, restaurant workspace" crumbs={<Crumbs trail={trail} goTo={(href) => router.navigate(href)} onBack={back ? onBack ?? (() => router.back()) : undefined} />} />;
}

// The title at the top of a page, with a line under it and buttons beside it.
//   back  an inner page: the title is one size smaller than that of a section's first page
export function PageTitle({ title, subtitle, right, back }) {
  if (!title && !right) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 4, paddingTop: 14, paddingBottom: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {title ? (
          back ? (
            <Title color="ink" numberOfLines={3} accessibilityRole="header">
              {title}
            </Title>
          ) : (
            <Big color="ink" numberOfLines={3}>
              {title}
            </Big>
          )
        ) : null}
        {subtitle ? <Small>{subtitle}</Small> : null}
      </View>
      {right}
    </View>
  );
}
