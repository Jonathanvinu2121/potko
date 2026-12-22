import { useContext, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useIsFocused, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { useHeader } from '../store/header';
import { useConnection } from '../lib/ws';
import { toast } from '../store/toast';
import { crumbsFor } from '../lib/crumbs';
import { areaAllowed } from '../lib/access';
import { clock, initials, staffId } from '../lib/format';
import { BesideRail } from '../lib/tabBar';
import { OFFICE_ROLES, ROLE_LABEL, homeFor } from '../lib/roles';
import { Txt, Big, Title, Small } from './Txt';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Glyph } from './Glyph';
import { Turn } from '../theme/motion';
import { BottomSheet } from './BottomSheet';
import { Avatar, pictureSource } from './Picture';
import { ListRow, Dot } from './Rows';

const syncTime = (ms) => clock(ms, { seconds: true });

// A small button beside a page's title (My Dishes on the kitchen board): white, a fine edge, an
// orange mark. 44px to the finger. On a narrow phone (under 360 dp) the mark is left out, so the
// title keeps its room; the words stay.
//   glyph  a drawing from the design; icon: one from the icon set
export function HeaderButton({ title, icon, glyph, onPress }) {
  const t = useTheme();
  const narrow = useWindowDimensions().width < 360;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: narrow ? 12 : 14, borderRadius: 14, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: pressed ? t.c.fill : t.c.card },
        t.outline,
      ]}
    >
      {narrow ? null : glyph ? <Glyph name={glyph} size={18} color="primary" /> : icon ? <Icon name={icon} size={18} color="primary" /> : null}
      <Txt size={14} weight={600} numberOfLines={1} allowFontScaling={false}>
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

// The round saffron badge at the right of the header: who is signed in. It opens the account: the
// restaurant, the connection, Settings, Sign Out.
//   ring  a dark ring that parts it from the trail beside it (the compact header)
export function AccountButton({ ring }) {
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
  const round = { width: 44, height: 44, borderRadius: 22, borderWidth: ring ? 2 : 0, borderColor: t.c.headPill };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${user?.name ?? 'Account'}, ${online ? 'connected' : 'not connected'}. Account`}
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, opacity: pressed ? 0.75 : 1 })}
      >
        {user?.image_id ? (
          <Image source={pictureSource(user.image_id)} accessibilityIgnoresInvertColors style={[round, { backgroundColor: t.c.headPill }]} />
        ) : (
          <View style={[round, { alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }]}>
            <Txt size={13} weight={600} color="onAvatar" allowFontScaling={false}>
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
          {user?.role === 'chef' ? (
            <ListRow
              left={<Icon name="television" />}
              title="Kitchen TV display"
              sub="For the screen on the kitchen wall"
              chevron
              onPress={go(() => router.push('/display'))}
              style={{ paddingHorizontal: 20 }}
            />
          ) : null}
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

// Under the trail while the connection is being made again: the page can still be read, but what is
// on it may be old.
function Reconnecting() {
  const status = useConnection((s) => s.status);
  const signedIn = useAuth((s) => !!s.user); // before sign-in there is no live connection to lose
  if (!signedIn || status === 'online') return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 24 }}>
      <Icon name="wifi-off" size={16} color="headOffline" />
      <Txt size={13} weight={600} color="headOffline">
        Reconnecting…
      </Txt>
    </View>
  );
}

// The trail in its dark box: every step before the last a link back, small arrows between them. A
// trail too long for the box gives up its middle steps (one "…" that still goes back a step), and only
// then scrolls. Whether it fits is measured: the whole trail is drawn first, and its width kept.
//   trail   [{ label, href?, onPress? }]
//   still   nothing can be tapped now (an order is being sent)
//   fill    the box takes the whole row and centres the trail (the compact header)
//   onBack  a step of a form goes back to the one before: an arrow at the start of the box
export function Crumbs({ trail: full, still, goTo, fill, onBack }) {
  const t = useTheme();
  const row = useRef(null);
  const [room, setRoom] = useState(0);
  const [content, setContent] = useState(0);
  const px = t.text(14).fontSize;
  const [measured, setMeasured] = useState({ sig: '', width: 0 }); // the whole trail's width, once drawn
  const sig = `${full.map((c) => c.label).join('›')}|${Math.round(room)}`; // measured again when the box changes
  const whole = measured.sig === sig ? measured.width : 0;
  // Before it is measured, a trail that cannot fit even in narrow letters is shortened at once.
  const least = full.reduce((w, c, i) => w + String(c.label).length * px * 0.5 + (i ? 24 : 0), 24 + (onBack ? 40 : 0));
  const above = full[full.length - 2];
  const short = full.length > 2 ? [{ ...above, label: '…', spoken: above.label }, full[full.length - 1]] : full;
  const trail = !room ? full : whole ? (whole <= room + 1 ? full : short) : least > room ? short : full;
  const width = fill ? room : content ? Math.min(room, content) : room;
  return (
    <View style={{ flex: 1, minWidth: 0, height: 44 }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={{ width: width || '100%', height: 44, borderRadius: 12, backgroundColor: t.c.headPill, overflow: 'hidden' }}>
        <ScrollView
          ref={row}
          horizontal
          scrollEnabled={content > room + 1}
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="You are here"
          onContentSizeChange={(w) => {
            setContent(w);
            if (trail === full && measured.sig !== sig) setMeasured({ sig, width: w });
            row.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: fill ? 'center' : 'flex-start', gap: 6, paddingLeft: onBack ? 0 : 12, paddingRight: 12, height: 44 }}
        >
          {onBack ? (
            <Pressable
              onPress={onBack}
              disabled={still}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => ({ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Glyph name="chevron-right" size={18} color="headText" stroke={2.4} style={{ transform: [{ rotate: '180deg' }] }} />
            </Pressable>
          ) : null}
          {trail.map((crumb, index) => {
            const last = index === trail.length - 1;
            const link = !last && !still && (crumb.href || crumb.onPress);
            const ink = last ? 'headText' : link ? 'headAccent' : 'headSoft';
            const label = (
              <Txt size={14} weight={600} color={ink} numberOfLines={1} allowFontScaling={false}>
                {crumb.label}
              </Txt>
            );
            // A tab's drawing before its name (the manager's tab pages, see crumbsFor).
            const words = crumb.glyph ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Glyph name={crumb.glyph} size={16} color={crumb.glyphColor ?? ink} />
                {label}
              </View>
            ) : (
              label
            );
            return (
              <View key={`${crumb.label}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {link ? (
                  <Pressable
                    onPress={crumb.onPress ?? (() => goTo(crumb.href))}
                    accessibilityRole="link"
                    accessibilityLabel={`Back to ${crumb.spoken ?? crumb.label}`}
                    hitSlop={{ top: 0, bottom: 0, left: 6, right: 6 }}
                    style={({ pressed }) => ({ minHeight: 44, minWidth: crumb.spoken ? 32 : undefined, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
                  >
                    {words}
                  </Pressable>
                ) : (
                  <View accessible accessibilityLabel={last ? `${crumb.label}, this page` : crumb.label} style={{ minHeight: 44, justifyContent: 'center' }}>
                    {words}
                  </View>
                )}
                {last ? null : <Glyph name="chevron-right" size={12} color="headMuted" />}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

// The dark bar at the top of every page. Compact, it is one row: the logo (back to the start), the
// trail, and who is signed in. Open, a row above names the restaurant, where this person works and
// the connection, and the trail moves under it. The small tab that turns it hangs under the bar and is
// drawn by the page (see HeaderTab), where Android lets it be touched.
//   name, place, dot, label   the restaurant (or POTKO before anybody signs in)
//   home     where the logo goes; none: the logo is only a picture
//   right    the round badge of who is signed in
//   trail    the breadcrumbs; open: the header is open
function Bar({ name, place, dot, label, home, right, trail, open }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const beside = useContext(BesideRail);
  const logo = (small) =>
    beside ? null : home ? (
      <Pressable onPress={home} accessibilityRole="link" accessibilityLabel={`${name ?? 'POTKO'} home`} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <Logo size={44} glyph={small ? 20 : 24} label="" />
      </Pressable>
    ) : (
      <Logo size={44} glyph={small ? 20 : 24} />
    );
  return (
    <View
      style={[
        { zIndex: 2, backgroundColor: t.c.head, paddingTop: insets.top + 10, paddingBottom: 12, paddingHorizontal: 12, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
        t.name === 'contrast' ? null : { boxShadow: `0px 8px 20px ${t.c.shadow}` },
      ]}
    >
      <View style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', gap: 12 }}>
        {open ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingHorizontal: 4 }}>
            {logo(false)}
            {beside ? null : <View style={{ width: 1, height: 32, backgroundColor: t.c.headLine }} />}
            <View accessible accessibilityLabel={label} style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={15} weight={600} color="headText" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {name}
              </Txt>
              {place ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c[dot] }} /> : null}
                  <Txt size={12} weight={500} color="headSoft" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1 }}>
                    {place}
                  </Txt>
                </View>
              ) : null}
            </View>
            {right}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {open ? null : logo(true)}
          {trail}
          {open ? null : right ? <View>{right}</View> : null}
        </View>
        <Reconnecting />
      </View>
    </View>
  );
}

// The small dark tab under the header that opens it and closes it again. The page draws it at its own
// top edge, right under the bar (see Screen).
export function HeaderTab() {
  const t = useTheme();
  const open = useHeader((s) => s.open);
  const toggle = useHeader((s) => s.toggle);
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Collapse header' : 'Expand header'}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      hitSlop={{ top: 4, bottom: 8, left: 10, right: 10 }}
      style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -32, width: 64, height: 30, zIndex: 3, alignItems: 'center' }}
    >
      {({ pressed }) => (
        <View
          style={[
            { width: 44, height: 20, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.head, opacity: pressed ? 0.8 : 1 },
            t.name === 'contrast' ? null : { boxShadow: `0px 4px 8px ${t.c.shadow}` },
          ]}
        >
          <Turn on={open}>
            <Glyph name="chevron-down" size={14} color="headAccent" />
          </Turn>
        </View>
      )}
    </Pressable>
  );
}

// The header on every signed-in screen. The page's own title stands on the page, below it (see
// PageTitle, which Screen draws from these same props).
//   title     the page's title
//   subtitle  a second line under the title
//   back      an inner page (the trail leads back; the title is the same size)
//   onBack    a step of a form: what going back does (the arrow in the trail, and Android's back)
//   quietBack  onBack is for Android's back only: the trail draws no arrow (the bill's steps)
//   right     buttons for this screen, beside the title
//   crumb     the last step of the trail, when it is not the page's own name
//   above     more steps before the last one [{ label, href?, onPress? }]
//   crumbs    the whole trail [{ label, href?, onPress? }], when the screen knows better than its address
//   still     nothing in the trail can be tapped now (an order is being sent)
export function AppHeader({ title, onBack, quietBack, crumb, crumbIcon, above, crumbs, still }) {
  const router = useRouter();
  const pathname = usePathname();
  const role = useAuth((s) => s.user?.role);
  const restaurant = useAuth((s) => s.restaurant);
  const status = useConnection((s) => s.status);
  const open = useHeader((s) => s.open);
  const place = usePlace();
  const focused = useIsFocused();
  const online = status === 'online';
  const home = homeFor(role);
  const auto = crumbs ?? crumbsFor(pathname, crumb ?? title, home);
  const last = auto[auto.length - 1];
  const trail = crumbs ?? [...auto.slice(0, -1), ...(above ?? []), { ...last, label: crumb ?? last.label, icon: crumbIcon ?? last.icon }];
  // Back to a screen already open underneath in this tab, rather than opening it a second time; a page
  // of another tab is opened in that tab.
  const goTo = (href) => {
    const sameTab = String(href).split('/')[1] === String(pathname).split('/')[1];
    if (sameTab && router.dismissTo) router.dismissTo(href);
    else router.navigate(href);
  };
  // Android's back button goes back a step of a form, as the arrow does.
  const backRef = useRef(onBack);
  backRef.current = onBack;
  const stepped = !!onBack;
  useEffect(() => {
    if (!focused || !stepped) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!backRef.current || still) return still;
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, [focused, stepped, still]);
  const where = online ? place : status === 'connecting' ? 'Connecting…' : 'Not connected';
  return (
    <Bar
      name={restaurant?.name}
      place={where}
      dot={online ? 'headOnline' : 'headOffline'}
      label={`${restaurant?.name ?? ''}, ${where}${online ? ', connected' : ''}`}
      home={home && pathname !== home ? () => goTo(home) : home ? () => {} : undefined}
      right={<AccountButton ring={!open} />}
      open={open}
      trail={<Crumbs trail={trail} still={still} goTo={goTo} fill={!open} onBack={quietBack ? undefined : onBack} />}
    />
  );
}

// The same bar on the pages before anybody is signed in: always open, with POTKO for the name.
//   trail  [{ label, href?, onPress? }]; onBack as above
export function GuestHeader({ trail, onBack }) {
  const router = useRouter();
  return (
    <Bar
      name="POTKO"
      place="Restaurant POS"
      label="POTKO, restaurant point of sale"
      open
      trail={<Crumbs trail={trail} goTo={(href) => router.navigate(href)} onBack={onBack} />}
    />
  );
}

// The title at the top of a page, with what it is about under it and a note or a button beside it.
export function PageTitle({ title, subtitle, right }) {
  if (!title && !right) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: subtitle ? 'flex-end' : 'center', gap: 12, minHeight: 30, paddingBottom: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {title ? (
          <Big color="text" numberOfLines={3}>
            {title}
          </Big>
        ) : null}
        {subtitle ? <Txt size={13} weight={500} color="textSecondary">{subtitle}</Txt> : null}
      </View>
      {right}
    </View>
  );
}
