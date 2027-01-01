import { useContext, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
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
import { useOwnPathname } from '../lib/shown';
import { OFFICE_ROLES, ROLE_LABEL, homeFor } from '../lib/roles';
import { Txt, Big, Title, Small } from './Txt';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Glyph } from './Glyph';
import { Turn } from '../theme/motion';
import { BottomSheet } from './BottomSheet';
import { Avatar, pictureSource } from './Picture';
import { ListRow, Dot } from './Rows';
import { DeskBar } from './DeskShell';
import { deskTrail, useDesk } from '../lib/desk';
import { useTablet } from '../lib/tablet';
import { useAcross } from '../lib/across';
import { inviteText } from '../lib/setup';
import { SHARES } from '../lib/share';
import { showCode } from '../lib/start';
import { hand, useInvite } from './InviteCard';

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

// Where this person works: a waiter's dining areas, a chef's kitchens, else who they are. Before the
// restaurant is open it says so first: orders do not count yet.
function usePlace() {
  const practice = useAuth((s) => !!s.restaurant?.practice);
  const place = useWorkplace();
  return practice ? `Practice · ${place}` : place;
}
function useWorkplace() {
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
  const user = useAuth((s) => s.user);
  const status = useConnection((s) => s.status);
  const [open, setOpen] = useState(false);
  const online = status === 'online';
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

      <AccountSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

// The code a colleague types to sign in on another phone, where one server holds several restaurants.
function CodeRow() {
  const restaurant = useAuth((s) => s.restaurant?.name);
  const invite = useInvite();
  if (!invite?.code) return null;
  return (
    <ListRow
      left={<Icon name="storefront-outline" />}
      title={`Restaurant code ${showCode(invite.code)}`}
      sub="Asked for once when somebody signs in on another phone"
      right={<Icon name={SHARES ? 'share-variant-outline' : 'content-copy'} size={20} color="textSecondary" />}
      label={`Restaurant code ${invite.code.split('').join(' ')}. ${SHARES ? 'Share it' : 'Copy it'}`}
      onPress={() => hand(inviteText({ restaurant, ...invite }), 'Copied. Paste it into a message.')}
      style={{ paddingHorizontal: 20 }}
    />
  );
}

// Who is signed in, where, whether this screen is connected, Settings and Sign Out.
export function AccountSheet({ open, onClose }) {
  const router = useRouter();
  const across = useAcross();
  const user = useAuth((s) => s.user);
  const restaurant = useAuth((s) => s.restaurant);
  const status = useConnection((s) => s.status);
  const lastSync = useConnection((s) => s.lastSync);
  const online = status === 'online';
  const go = (fn) => () => {
    onClose();
    fn();
  };
  return (
      <BottomSheet visible={open} onClose={onClose} flush>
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
          <CodeRow />
          <ListRow
            left={<Icon name="cog-outline" />}
            title="Settings"
            chevron
            // The office has its full Settings under More; waiters and chefs get their own short page.
            onPress={go(() => (OFFICE_ROLES.includes(user?.role) ? across('/more/settings') : router.push('/customise')))}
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
// trail too long for the box gives up its middle steps (one "…" that still goes back a step), and then
// the end of its last name. Whether it fits is measured: the whole trail is drawn first, and its width kept.
//   trail   [{ label, href?, onPress? }]
//   still   nothing can be tapped now (an order is being sent)
//   fill    the box takes the whole row and centres the trail (the compact header)
//   onBack  a step of a form goes back to the one before: an arrow at the start of the box
//   high, side  the box's height and its room at both ends (a tablet's strip)
export function Crumbs({ trail: full, still, goTo, fill, hug, onBack, high = 44, side = 12 }) {
  const t = useTheme();
  const row = useRef(null);
  const [room, setRoom] = useState(0);
  const [content, setContent] = useState(0);
  const px = t.text(14).fontSize;
  const [measured, setMeasured] = useState({ sig: '', width: 0 }); // the whole trail's width, once drawn, however wide the box
  const sig = `${full.map((c) => c.label).join('›')}|${px}|${onBack ? 'back' : ''}`;
  const whole = measured.sig === sig ? measured.width : 0;
  // Before it is measured, a trail that cannot fit even in narrow letters is shortened at once.
  const least = full.reduce((w, c, i) => w + String(c.label).length * px * 0.5 + (i ? 24 : 0), side * 2 + (onBack ? 40 : 0));
  const above = full[full.length - 2];
  // Shortened: the page above by its name when there is room for it, else as three dots.
  const pair = full.slice(-2).reduce((w, c) => w + String(c.label).length * px * 0.6, 48 + (onBack ? 40 : 0));
  const short = full.length > 2 ? [pair <= room ? above : { ...above, label: '…', spoken: above.label }, full[full.length - 1]] : full;
  const trail = !room ? full : whole ? (whole <= room + 1 ? full : short) : least > room ? short : full;
  const tight = trail !== full || (whole > 0 && whole > room + 1); // held to the box: the last name shrinks, the way back stays
  const width = fill ? room : content ? Math.min(room, content) : room;
  // A browser fits the box to its words by itself, from the first frame on.
  const natural = hug && Platform.OS === 'web';
  return (
    <View style={{ flex: 1, minWidth: 0, height: high }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={{ ...(natural ? { alignSelf: 'flex-start', maxWidth: '100%' } : { width: width || '100%' }), height: high, borderRadius: 12, backgroundColor: t.c.headPill, overflow: 'hidden' }}>
        <ScrollView keyboardShouldPersistTaps="handled"
          key={trail === full ? 'whole' : 'short'} // a shortened path does not keep the place the long one was scrolled to
          ref={row}
          horizontal
          scrollEnabled={content > room + 1}
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="You are here"
          onContentSizeChange={(w) => {
            setContent(w);
            row.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={{ flexGrow: hug ? 0 : 1, alignItems: 'center', justifyContent: fill ? 'center' : 'flex-start', height: high }}
        >
          <View
            onLayout={(e) => {
              if (trail === full && measured.sig !== sig) setMeasured({ sig, width: e.nativeEvent.layout.width });
            }}
            style={{ maxWidth: tight ? room : undefined, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: onBack ? 0 : side, paddingRight: side }}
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
              const give = last && tight ? { flexShrink: 1, minWidth: 0 } : null;
              const label = (
                <Txt size={14} weight={600} color={ink} numberOfLines={1} allowFontScaling={false} style={give}>
                  {crumb.label}
                </Txt>
              );
              // A tab's drawing before its name (the manager's tab pages, see crumbsFor).
              const words = crumb.glyph ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, ...give }}>
                  <Glyph name={crumb.glyph} size={16} color={crumb.glyphColor ?? ink} />
                  {label}
                </View>
              ) : (
                label
              );
              return (
                <View key={`${crumb.label}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, ...give }}>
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
                    <View accessible accessibilityLabel={last ? `${crumb.label}, this page` : crumb.label} style={{ minHeight: 44, justifyContent: 'center', ...give }}>
                      {words}
                    </View>
                  )}
                  {last ? null : <Glyph name="chevron-right" size={12} color="headMuted" />}
                </View>
              );
            })}
          </View>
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

// The strip over a page of a waiter's tablet: the restaurant with the connection under it, then the
// trail. Standing up it also has the logo and who is signed in, which the rail has when it lies down.
function TabletTop({ held, name, place, dot, label, home, trail, still, goTo, onBack }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const rail = held === 'wide';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        height: (rail ? 64 : 76) + insets.top,
        paddingTop: insets.top,
        paddingLeft: rail ? 8 : 16 + insets.left,
        paddingRight: (rail ? 16 : 20) + insets.right,
        backgroundColor: t.c.head,
      }}
    >
      {rail ? null : (
        <Pressable onPress={home} accessibilityRole="link" accessibilityLabel={`${name ?? 'POTKO'} home`} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
          <Logo size={44} glyph={24} label="" />
        </Pressable>
      )}
      <View accessible accessibilityLabel={label} style={{ maxWidth: 220, gap: 2 }}>
        <Txt size={15} weight={600} color="headText" numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {name}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.c[dot] }} />
          <Txt size={12} weight={500} color="headSoft" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1 }}>
            {place}
          </Txt>
        </View>
      </View>
      <View style={{ width: 1, height: 32, backgroundColor: t.c.headLine }} />
      <Crumbs trail={trail} still={still} goTo={goTo} onBack={onBack} hug high={rail ? 40 : 44} side={16} />
      <Reconnecting />
      {rail ? null : <AccountButton />}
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
  const pathname = useOwnPathname();
  const role = useAuth((s) => s.user?.role);
  const restaurant = useAuth((s) => s.restaurant);
  const status = useConnection((s) => s.status);
  const open = useHeader((s) => s.open);
  const place = usePlace();
  const focused = useIsFocused();
  const online = status === 'online';
  const home = homeFor(role);
  const held = useTablet();
  const auto = crumbs ?? crumbsFor(pathname, crumb ?? title, home, !!held);
  const last = auto[auto.length - 1];
  const trail = crumbs ?? [...auto.slice(0, -1), ...(above ?? []), { ...last, label: crumb ?? last.label, icon: crumbIcon ?? last.icon }];
  // Back to a screen already open underneath in this tab, rather than opening it a second time; a page
  // of another tab is opened in that tab. From the set-up it goes across to the office.
  const across = useAcross();
  const goTo = (href) => {
    const tab = (address) => String(address).split('/')[1];
    if (tab(href) === tab(pathname) && router.dismissTo) router.dismissTo(href);
    else if (tab(pathname) === 'setting-up') across(href);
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
  const desk = useDesk();
  const [account, setAccount] = useState(false);
  if (desk) {
    return (
      <>
        <DeskBar trail={crumbs ? trail : deskTrail(trail, pathname)} goTo={goTo} still={still} onBack={quietBack ? undefined : onBack} onAccount={() => setAccount(true)} />
        <AccountSheet open={account} onClose={() => setAccount(false)} />
      </>
    );
  }
  const where = online ? place : status === 'connecting' ? 'Connecting…' : 'Not connected';
  if (held) {
    return (
      <TabletTop
        held={held}
        name={restaurant?.name}
        place={where}
        dot={online ? 'headOnline' : 'headOffline'}
        label={`${restaurant?.name ?? ''}, ${where}${online ? ', connected' : ''}`}
        home={() => goTo(home)}
        trail={trail}
        still={still}
        goTo={goTo}
        onBack={quietBack ? undefined : onBack}
      />
    );
  }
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
//   lead   before the title on a desktop: a drawing in a square; tag: a small state after it
export function PageTitle({ title, subtitle, right, lead, tag, tight }) {
  const desk = useDesk();
  if (!title && !right) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: subtitle ? 'flex-end' : 'center', gap: 12, minHeight: 30, paddingBottom: desk ? (tight ? 8 : 16) : 12 }}>
      {desk ? lead : null}
      <View style={{ flex: 1, minWidth: 0, gap: desk ? 4 : 2, ...(desk && tag ? { flexDirection: 'row', alignItems: 'center', gap: 10 } : null) }}>
        {title ? (
          <Big color="text" numberOfLines={3} size={desk ? (tight ? 22 : 26) : 24}>
            {title}
          </Big>
        ) : null}
        {subtitle ? <Txt size={13} weight={500} color="textSecondary">{subtitle}</Txt> : null}
        {desk ? tag : null}
      </View>
      {right}
    </View>
  );
}
