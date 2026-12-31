// A page of Settings. On a phone it is a page of its own, opened from the list, with its button at the
// bottom. On a desktop the list stays at the left with the open page beside it, and its button stands
// beside the title, where every form of the office has it.
import { Children, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useTheme, Surface } from '../theme';
import { Press } from '../theme/motion';
import { useAuth } from '../store/auth';
import { toast } from '../store/toast';
import { PlainFields, useDesk, useUnsaved } from '../lib/desk';
import { plural } from '../lib/format';
import { useOwnPathname } from '../lib/shown';
import { AppHeader } from './AppHeader';
import { Button } from './Button';
import { ConfirmSheet } from './ConfirmSheet';
import { DeskButton, Pill } from './Desk';
import { Why } from './Feedback';
import { Mark } from './Glyph';
import { Screen } from './Screen';
import { Txt } from './Txt';
import { FieldScroll } from './FieldScroll';

// The groups of Settings. Tables, Menu, Staff, Reports and Approvals have their own places and are not
// repeated here.  needs: any one of these permissions;  under: pages opened from it;  desk: in the list
// of a desktop only (a phone reaches it through Account & Security)
const SETTINGS = [
  { path: 'profile', title: 'Restaurant Profile', text: 'Name, logo, address and contact', icon: 'storefront-outline', glyph: 'store' },
  { path: 'appearance', title: 'Appearance', text: 'Theme, text size and layout', icon: 'palette-outline', glyph: 'sun' },
  { path: 'pin', title: 'Manager PIN', text: 'Set or change your approval PIN', icon: 'lock-outline', glyph: 'lock', needs: ['approvals.decide', 'refunds.issue'] },
  { path: 'security', title: 'Account & Security', text: 'Password, signed-in devices, log out everywhere', icon: 'shield-check-outline', glyph: 'shield', under: ['password'] },
  { path: 'devices', title: 'POS & Devices', text: 'Printers, payment methods, tax and billing', icon: 'printer-pos-outline', glyph: 'printer' },
  { path: 'preferences', title: 'System Preferences', text: 'Sound, service hours and other basics', icon: 'tune-variant', glyph: 'sliders' },
  { path: 'audit', title: 'Audit Log', text: 'Who did what, and when', icon: 'clipboard-text-clock-outline', glyph: 'clipboard', needs: ['audit.view'], desk: true },
];
export const settingsFor = (permissions, desk) => SETTINGS.filter((s) => (desk || !s.desk) && (!s.needs || s.needs.some((p) => permissions?.[p])));

// Leaves this device only.
export function useSignOut() {
  const [leaving, setLeaving] = useState(false);
  const signOut = async () => {
    setLeaving(true);
    await useAuth.getState().logout();
    toast('Signed out', { icon: 'logout' });
  };
  return [leaving, signOut];
}

// After saving: a phone goes back to the list; on a desktop the list is still there.
export function useAfterSave() {
  const desk = useDesk();
  const router = useRouter();
  return () => (desk ? undefined : router.back());
}

// Two fields: beside each other on a desktop, one under the other on a phone.
export function Pair({ children, gap = 18 }) {
  const desk = useDesk();
  return <View style={desk ? { flexDirection: 'row', alignItems: 'flex-start', gap: 16 } : { gap }}>{Children.map(children, (c) => (c && desk ? <View style={{ flex: 1, minWidth: 0 }}>{c}</View> : c))}</View>;
}

//   action    the page's button { title, onPress, disabled, loading };  why  what keeps it from saving
//   changes   how many things changed (forms);  onRevert  puts them back
//   onBack    a phone's way back when it does more than going back
export function SettingsScreen(props) {
  const desk = useDesk();
  if (desk) return <DeskSettings {...props} />;
  const { title, subtitle, crumb, above, onBack, action, why, children } = props;
  return (
    <Screen
      narrow
      header={<AppHeader title={title} subtitle={subtitle} back crumb={crumb} above={above} onBack={onBack} />}
      footer={action ? <View>{why ? <Why>{why}</Why> : null}<Button {...action} /></View> : undefined}
    >
      {children}
    </Screen>
  );
}

function DeskSettings({ title, subtitle, crumb, above, action, why, changes, onRevert, children }) {
  const t = useTheme();
  const router = useRouter();
  const at = useOwnPathname().split('/').pop();
  const permissions = useAuth((s) => s.user?.permissions);
  const [asking, setAsking] = useState(null); // the page to open once the changes are given up
  const [leaving, signOut] = useSignOut();
  useUnsaved(changes > 0);
  const go = (path) => (changes > 0 ? setAsking(path) : router.replace(`/more/settings/${path}`));
  const Row = ({ glyph, name, on, onPress, role = 'link', disabled }) => (
    <Press scale={0.99} disabled={disabled} onPress={onPress} accessibilityRole={role} accessibilityLabel={name} aria-current={on ? 'page' : undefined} style={({ hovered }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10, borderRadius: 11, backgroundColor: on ? t.c.primaryWash : hovered ? t.c.fill : 'transparent' })}>
      <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.primary : t.c.fill }}>
        <Mark name={glyph} size={16} color={on ? 'onPrimary' : 'textMid'} />
      </View>
      <Txt size={14} weight={600} color={on ? 'orangeInk' : 'text'} numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
    </Press>
  );
  return (
    <Screen
      fixed
      header={
        <AppHeader
          title="Settings"
          crumb={crumb ?? title}
          above={above}
          tag={changes == null ? null : (
            <View accessibilityLiveRegion="polite" style={{ paddingTop: 4 }}>
              <Pill dot label={changes ? plural(changes, 'unsaved change') : 'No changes yet'} tone={changes ? 'warning' : 'neutral'} />
            </View>
          )}
          right={action ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {why && changes !== 0 ? <Txt size={13} weight={600} color="errorText" accessibilityRole="alert">{why}</Txt> : null}
              {changes > 0 && onRevert ? <DeskButton glyph="restore" title="Revert" onPress={onRevert} /> : null}
              <DeskButton variant="primary" glyph="check" title={action.title} disabled={action.disabled || changes === 0} busy={action.loading} onPress={action.onPress} />
            </View>
          ) : <View style={{ height: 42 }} />}
        />
      }
    >
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 }}>
        <View style={{ width: 250, gap: 12 }}>
          <View role="navigation" aria-label="Settings" style={[{ gap: 2, padding: 8, borderRadius: 16, backgroundColor: t.c.card, borderWidth: 1, borderColor: t.c.cardLine }, t.outline]}>
            {settingsFor(permissions, true).map((s) => <Row key={s.path} glyph={s.glyph} name={s.title} on={s.path === at || s.under?.includes(at)} onPress={() => go(s.path)} />)}
            <View style={{ height: 1, marginVertical: 6, marginHorizontal: 10, backgroundColor: t.c.line }} />
            <Row glyph="sign-out" name={leaving ? 'Signing out…' : 'Sign out'} role="button" disabled={leaving} onPress={signOut} />
          </View>
          <Txt size={12} weight={500} color="textSecondary" style={{ paddingHorizontal: 10 }}>Sign out leaves this device only.{'\n'}POTKO {Constants.expoConfig?.version ?? ''}</Txt>
        </View>
        <View style={[{ flex: 1, minWidth: 0, borderRadius: t.radius.card, backgroundColor: t.c.card, overflow: 'hidden' }, t.lift, t.outline]}>
          <FieldScroll contentContainerStyle={{ padding: 24, gap: 20 }}>
            <View style={{ gap: 2 }}>
              <Txt size={18} weight={600} accessibilityRole="header">{title}</Txt>
              {subtitle ? <Txt size={13} weight={500} color="textSecondary">{subtitle}</Txt> : null}
            </View>
            <Surface.Provider value="page">
              <PlainFields.Provider value>
                <View style={{ width: '100%', maxWidth: 780 }}>{children}</View>
              </PlainFields.Provider>
            </Surface.Provider>
          </FieldScroll>
        </View>
      </View>
      <ConfirmSheet
        visible={!!asking}
        title="Leave without saving?"
        text={`${plural(changes || 0, 'change')} on this page will be lost.`}
        confirmLabel="Leave"
        destructive
        onConfirm={() => { const path = asking; setAsking(null); onRevert?.(); router.replace(`/more/settings/${path}`); }}
        onClose={() => setAsking(null)}
      />
    </Screen>
  );
}
