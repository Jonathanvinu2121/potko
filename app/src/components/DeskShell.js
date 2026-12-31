// The frame of the office on a desktop (boards A1 to A9): the graphite sidebar, and the white bar over
// every page with the trail, what is waiting, and who is signed in.
import { Fragment } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { useAuth } from '../store/auth';
import { useLive } from '../store/live';
import { useConnection } from '../lib/ws';
import { isOpen } from '../lib/orders';
import { initials } from '../lib/format';
import { ROLE_LABEL } from '../lib/roles';
import { DESK_PLACES, allowed, isUnder, underPlace } from '../lib/desk';
import { useAcross } from '../lib/across';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { pictureSource } from './Picture';

function Red({ value }) {
  const t = useTheme();
  return (
    <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.countRed }}>
      <Txt size={11} weight={600} color="onSolid" tabular allowFontScaling={false}>
        {value > 99 ? '99+' : value}
      </Txt>
    </View>
  );
}

export function DeskSidebar() {
  const t = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const permissions = useAuth((s) => s.user?.permissions) ?? {};
  const restaurant = useAuth((s) => s.restaurant?.name);
  const practice = useAuth((s) => !!s.restaurant?.practice);
  const online = useConnection((s) => s.status === 'online');
  const waiting = useLive((s) => s.approvals.length);
  const go = (path) => () => router.navigate(path);
  const across = useAcross();
  const row = (on, height) => ({ pressed, hovered }) => ({
    height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: t.name === 'contrast' && on ? 2 : 0,
    borderColor: t.c.headOnLine,
    backgroundColor: on ? (pressed ? t.c.primaryPressed : t.c.headOn) : pressed || hovered ? t.c.headPill : 'transparent',
  });

  return (
    <View role="navigation" aria-label="Main" style={{ width: 248 + insets.left, paddingLeft: insets.left, backgroundColor: t.c.head }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 6, paddingTop: 18 + insets.top, paddingBottom: 18, paddingHorizontal: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4, paddingHorizontal: 6, paddingBottom: 14 }}>
          <Logo size={40} glyph={22} radius={12} label="" />
          <Txt size={18} weight={600} color="headText" allowFontScaling={false} style={{ letterSpacing: 0.4 }}>
            POTKO
          </Txt>
        </View>
        {/* The restaurant, and whether this screen is connected to it. Until it is open, orders are for practice. */}
        <View
          accessible
          accessibilityLabel={[restaurant, practice && 'practice, not open yet', online ? 'connected' : 'not connected'].filter(Boolean).join(', ')}
          style={{ height: practice ? 56 : 44, marginBottom: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, backgroundColor: t.c.headPill }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: online ? t.c.headOn : t.c.headOffline }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={14} weight={600} color="headText" numberOfLines={1}>
              {restaurant}
            </Txt>
            {practice ? <Txt size={12} weight={500} color="headMuted" numberOfLines={1}>Practice, not open yet</Txt> : null}
          </View>
        </View>

        {DESK_PLACES.filter((p) => p.heading || allowed(p, permissions)).map((place, i, all) => {
          if (place.heading) {
            // A heading with nothing under it (a cashier's sidebar) is left out.
            if (!all[i + 1]) return null;
            return (
              <Txt key={place.heading} size={11} weight={600} color="headMuted" allowFontScaling={false} style={{ paddingTop: 14, paddingBottom: 6, paddingHorizontal: 12, letterSpacing: 0.8, textTransform: 'uppercase' }}>
                {place.heading}
              </Txt>
            );
          }
          const on = isUnder(pathname, place.path);
          const small = on ? (place.under ?? []).filter((u) => allowed(u, permissions)) : [];
          const count = place.under && !on && permissions['approvals.decide'] ? waiting : 0;
          return (
            <Fragment key={place.path}>
              <Press onPress={go(place.path)} accessibilityRole="link" accessibilityLabel={count ? `${place.label}, ${count} waiting for approval` : place.label} aria-current={on ? 'page' : undefined} style={row(on, on ? 44 : 42)}>
                <Glyph name={place.glyph} size={19} color={on ? 'onPrimary' : 'headSoft'} stroke={1.9} />
                <Txt size={14} weight={on ? 600 : 500} color={on ? 'onPrimary' : 'headSoft'} numberOfLines={1} style={{ flex: 1, marginRight: count ? -10 : 0 }}>
                  {place.label}
                </Txt>
                {count ? <View style={{ marginRight: -8 }}><Red value={count} /></View> : null}
              </Press>
              {small.map((u) => {
                const here = underPlace(pathname) === u.path;
                return (
                  <Press
                    key={u.label}
                    onPress={go(u.path)}
                    accessibilityRole="link"
                    accessibilityLabel={u.counts && waiting ? `${u.label}, ${waiting} waiting` : u.label}
                    aria-current={here ? 'page' : undefined}
                    style={({ pressed, hovered }) => ({ height: 36, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 43, paddingRight: 12, borderRadius: 12, backgroundColor: pressed || hovered ? t.c.headPill : 'transparent' })}
                  >
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: here ? t.c.headOn : t.c.headLine }} />
                    <Txt size={13} weight={here ? 600 : 500} color={here ? 'headText' : 'headSoft'} style={{ flex: 1 }}>
                      {u.label}
                    </Txt>
                    {u.counts && waiting ? <Red value={waiting} /> : null}
                  </Press>
                );
              })}
            </Fragment>
          );
        })}

        <View style={{ flex: 1, minHeight: 12 }} />
        <View style={{ borderTopWidth: 1, borderTopColor: t.c.headLine, paddingTop: 6 }}>
          {permissions['settings.manage'] ? (
            <Press onPress={() => across('/setting-up')} accessibilityRole="link" style={row(false, 40)}>
              <Glyph name="store" size={18} color="headSoft" />
              <Txt size={13} weight={500} color="headSoft">
                Set-up guide
              </Txt>
            </Press>
          ) : null}
          <Press onPress={go('/more/help')} accessibilityRole="link" aria-current={pathname === '/more/help' ? 'page' : undefined} style={row(pathname === '/more/help', 40)}>
            <Glyph name="help" size={18} color={pathname === '/more/help' ? 'onPrimary' : 'headSoft'} />
            <Txt size={13} weight={500} color={pathname === '/more/help' ? 'onPrimary' : 'headSoft'}>
              Help
            </Txt>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

// The white bar: where this page is, what waits, and who is signed in.
//   trail  [{ label, href?, onPress? }]; goTo(href); still: nothing can be tapped now
//   onAccount  opens the account
export function DeskBar({ trail, goTo, still, onBack, onAccount }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuth((s) => s.user);
  const restaurant = useAuth((s) => s.restaurant?.name);
  const status = useConnection((s) => s.status);
  const decides = !!user?.permissions?.['approvals.decide'];
  const collects = !!user?.permissions?.['payments.collect'];
  const asked = useLive((s) => s.approvals.length);
  const bills = useLive((s) => s.orders.filter((o) => isOpen(o) && o.bill_requested_at).length);
  const news = (decides ? asked : 0) + (collects ? bills : 0);
  const said = [decides && asked ? `${asked} to approve` : null, collects && bills ? `${bills} bills waiting` : null].filter(Boolean).join(', ');
  return (
    // On a tablet the clock and the battery are white: they stand on the sidebar’s graphite, not on the white bar.
    <View style={{ paddingTop: insets.top, backgroundColor: t.c.head }}>
      <View style={{ height: 64, paddingHorizontal: 28, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.c.card, borderBottomWidth: t.hair, borderBottomColor: t.c.cardLine, zIndex: 2 }}>
        {onBack ? (
          <Press onPress={onBack} disabled={still} accessibilityRole="button" accessibilityLabel="Back" style={({ hovered }) => [{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card }, t.edge]}>
            <Glyph name="chevron-right" size={16} stroke={2.4} style={{ transform: [{ rotate: '180deg' }] }} />
          </Press>
        ) : null}
        <View role="navigation" aria-label="You are here" style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt size={13} weight={500} color="textSecondary" numberOfLines={1} style={{ flexShrink: 1000 }}>
            {restaurant}
          </Txt>
          {trail.map((crumb, i) => {
            const last = i === trail.length - 1;
            const link = !last && !still && (crumb.href || crumb.onPress);
            return (
              <Fragment key={`${crumb.label}-${i}`}>
                <Txt size={13} color="off" aria-hidden>
                  /
                </Txt>
                {link ? (
                  <Press onPress={crumb.onPress ?? (() => goTo(crumb.href))} accessibilityRole="link" accessibilityLabel={`Back to ${crumb.label}`} hitSlop={{ top: 12, bottom: 12, left: 2, right: 2 }}>
                    {({ hovered }) => (
                      <Txt size={13} weight={600} color="link" numberOfLines={1} style={{ textDecorationLine: hovered ? 'underline' : 'none' }}>
                        {crumb.label}
                      </Txt>
                    )}
                  </Press>
                ) : (
                  <Txt size={13} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {crumb.label}
                  </Txt>
                )}
              </Fragment>
            );
          })}
        </View>
        {status !== 'online' ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, paddingHorizontal: 12, borderRadius: 999, backgroundColor: t.c.warningTint }}>
            <Icon name="wifi-off" size={16} color="warningText" />
            <Txt size={13} weight={600} color="warningText">
              Reconnecting…
            </Txt>
          </View>
        ) : null}
        {decides || collects ? (
          <Press
            onPress={() => router.navigate(decides && (asked || !collects) ? '/payments/approvals' : '/payments')}
            accessibilityRole="button"
            accessibilityLabel={said ? `Waiting for you: ${said}` : 'Nothing is waiting for you'}
            hitSlop={2}
            style={({ hovered }) => [{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? t.c.fill : t.c.card }, t.edge]}
          >
            <Glyph name="attention" size={19} stroke={1.9} />
            {news ? (
              <View style={{ position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 2, borderColor: t.c.card, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.countRed }}>
                <Txt size={10} weight={600} color="onSolid" tabular allowFontScaling={false} style={{ lineHeight: 13 }}>
                  {news > 9 ? '9+' : news}
                </Txt>
              </View>
            ) : null}
          </Press>
        ) : null}
        <View style={{ width: 1, height: 28, backgroundColor: t.c.cardLine }} />
        <Press onPress={onAccount} accessibilityRole="button" accessibilityLabel={`${user?.name ?? 'Account'}, ${ROLE_LABEL[user?.role] ?? ''}. Account`} style={({ hovered }) => ({ height: 48, paddingHorizontal: 8, marginRight: -8, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, backgroundColor: hovered ? t.c.fill : 'transparent' })}>
          {user?.image_id ? (
            <Image source={pictureSource(user.image_id)} accessibilityIgnoresInvertColors style={{ width: 36, height: 36, borderRadius: 18 }} />
          ) : (
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }}>
              <Txt size={13} weight={600} color="onAvatar" allowFontScaling={false}>
                {initials(user?.name ?? '')}
              </Txt>
            </View>
          )}
          <View style={{ maxWidth: 160 }}>
            <Txt size={14} weight={600} numberOfLines={1}>
              {user?.name}
            </Txt>
            <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
              {ROLE_LABEL[user?.role]}
            </Txt>
          </View>
          <Glyph name="chevron-down" size={16} color="textSecondary" stroke={2} />
        </Press>
      </View>
    </View>
  );
}

