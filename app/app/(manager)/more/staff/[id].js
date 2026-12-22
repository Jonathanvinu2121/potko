import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useAuth } from '../../../../src/store/auth';
import { useLive } from '../../../../src/store/live';
import { mayChange } from '../../../../src/store/staff';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { clock, dayTime, money, plural, staffId, tableName } from '../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { accountEvent } from '../../../../src/lib/audit';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt } from '../../../../src/components/Txt';
import { Glyph } from '../../../../src/components/Glyph';
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet';
import { ArrowDot, IconTile, ListCard, Segments } from '../../../../src/components/Kit';
import { ListState } from '../../../../src/components/Feedback';
import { Person } from '../../../../src/components/Picture';
import { ResetPasswordSheet, LoginCodeSheet } from '../../../../src/components/StaffSheets';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });

// The last 30 days, in the phone's own time.
function lastMonth() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 29);
  return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(new Date().toISOString())}`;
}

const PAYMENT = { take: 'Can take payment', close: 'Close table only', none: 'No access' };

// What a request they made says in their activity (board M11d): Asked 10% discount · Table 10.
function requestTitle(r) {
  const p = r.payload || {};
  const qty = p.qty ?? r.item_qty ?? 1;
  const place = r.table_label ? tableName(r.table_label) : `Order #${r.order_number}`;
  const what =
    r.type === 'discount'
      ? p.value == null && p.pct == null
        ? 'Asked a discount'
        : `Asked ${p.type === 'amount' ? money(p.value) : `${p.value ?? p.pct}%`} discount`
      : r.type === 'refund'
        ? `Asked a refund${p.amount != null ? ` of ${money(p.amount)}` : ''}`
        : `Asked to ${r.type === 'void' ? 'void' : 'cancel'} ${plural(qty, 'item')}`;
  return `${what} · ${place}`;
}
const REQUEST_LOOK = {
  discount: { glyph: 'tag', tone: 'primaryTint', color: 'primary' },
  cancel: { glyph: 'close', tone: 'errorTint', color: 'errorText' },
  void: { glyph: 'receipt-x', tone: 'voidTint', color: 'voidInk' },
  refund: { glyph: 'cash', tone: 'errorTint', color: 'errorText' },
};
// The square beside an account event: a sign-in plain, a change grey, a lock-out red.
function accountLook(entry) {
  const n = entry.new || {};
  if (entry.action === 'session.login') return { glyph: 'sign-in', tone: 'fill', color: 'text' };
  if (/logout|revoke/.test(entry.action)) return { glyph: 'sign-out', tone: 'track', color: 'textSecondary' };
  if (/failed|delete/.test(entry.action) || n.active === false) return { glyph: 'user-off', tone: 'errorTint', color: 'errorText' };
  if (n.active === true) return { glyph: 'user', tone: 'successTint', color: 'successText' };
  if (n.password) return { glyph: 'lock', tone: 'track', color: 'textSecondary' };
  if (n.payment_access || n.can_collect_payment !== undefined) return { glyph: 'money', tone: 'track', color: 'textSecondary' };
  if (n.access) return { glyph: 'layers', tone: 'track', color: 'textSecondary' };
  if (n.terminals) return { glyph: 'kitchen', tone: 'track', color: 'textSecondary' };
  if (n.permissions) return { glyph: 'shield', tone: 'track', color: 'textSecondary' };
  return { glyph: 'user', tone: 'track', color: 'textSecondary' };
}
// Today, Yesterday, 2 Dec
function dayOf(iso) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

// One fact about the person (Overview): a drawing, what it is, and its value on the right.
function Fact({ glyph, label, value }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 10, paddingHorizontal: 14 }}>
      <Glyph name={glyph} size={20} color="textSecondary" />
      <Txt size={14} weight={500} color="textSecondary" style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt size={14} weight={600} style={{ flex: 1, textAlign: 'right' }}>
        {value}
      </Txt>
    </View>
  );
}

// One thing that can be done with the account, with the arrow when it can be done now.
function Act({ glyph, title, color = 'text', disabled, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? t.c.pressed : 'transparent' })}
    >
      <Glyph name={glyph} size={20} color={disabled ? 'textSecondary' : color} />
      <Txt size={15} weight={600} color={disabled ? 'textSecondary' : color} style={{ flex: 1 }}>
        {title}
      </Txt>
      {disabled ? null : <ArrowDot size={32} />}
    </Pressable>
  );
}

// What they may reach (Role & Access): a coloured square, the part, and what it is set to.
function Access({ glyph, title, sub, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}: ${sub}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? t.c.pressed : 'transparent' })}
    >
      <IconTile glyph={glyph} glyphSize={19} size={40} radius={11} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={15} weight={600}>
          {title}
        </Txt>
        <Txt size={12} weight={500} color="textSecondary">
          {sub}
        </Txt>
      </View>
      {onPress ? <ArrowDot size={32} /> : null}
    </Pressable>
  );
}

// More > Staff > one person (boards M11b, M11c, M11d): who they are, what they may use, and what
// they and others have done with the account.
export default function StaffProfile() {
  const t = useTheme();
  const router = useRouter();
  const id = Number(useLocalSearchParams().id);
  const me = useAuth((s) => s.user);
  const seesReports = !!me?.permissions?.['reports.view'];
  const otpRoles = useAuth((s) => s.restaurant?.settings?.otp_roles);
  const liveOnline = useLive((s) => s.online[id]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const [resetting, setResetting] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'logout' | 'revoke' | 'delete'
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(null);

  // Reads again whenever the screen comes back into view.
  const load = useCallback(
    () =>
      api(`/users/${id}?${lastMonth()}`)
        .then((result) => { setData(result); setError(null); })
        .catch((err) => setError(err.message)),
    [id]
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!data) {
    return (
      <Screen narrow header={<AppHeader title="Staff profile" back />}>
        <ListState loading={!error} error={error} onRetry={() => load()} rows={4} rowHeight={84} />
      </Screen>
    );
  }

  const person = data.user;
  const online = liveOnline ?? person.online;
  const editable = mayChange(person);
  const openSessions = data.sessions.filter((s) => !s.ended_at);
  const access = data.assigned;
  const payment = PAYMENT[person.payment_access ?? (person.can_collect_payment ? 'take' : 'close')];
  const edit = (step) => () => router.push(`/more/staff/edit?id=${id}${step ? `&step=${step}` : ''}`);
  const priceSub = person.role === 'waiter' && person.permissions['bills.view'] === false ? 'Never sees prices or bills' : person.permissions['prices.view'] === false ? 'Cannot see prices' : 'Can see prices';

  const act = async () => {
    setBusy(true);
    try {
      if (confirm === 'delete') {
        await api(`/users/${id}`, { method: 'DELETE' });
        toast(`${person.name} deleted`, { tone: 'success' });
        setConfirm(null);
        router.back();
        return;
      }
      if (confirm === 'revoke') {
        await api(`/users/${id}`, { method: 'PATCH', body: { active: false } });
        toast(`${person.name} can no longer sign in`, { tone: 'success' });
        await load();
        return;
      }
      const { ended } = await api(`/users/${id}/logout`, { method: 'POST', body: {} });
      toast(ended ? `${person.name} is signed out everywhere` : 'Nothing was signed in', { tone: 'success' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const makeCode = () => api(`/users/${id}/otp`, { method: 'POST' }).then(setCode).catch(fail);
  const restore = () =>
    api(`/users/${id}`, { method: 'PATCH', body: { active: true } })
      .then(() => {
        toast(`${person.name} can sign in again`, { tone: 'success' });
        return load();
      })
      .catch(fail);

  // Activity: what happened to the account and what they asked for, newest first, a day at a time.
  const byOther = (entry) => (entry.user_id && entry.user_id !== person.id ? (entry.by_name === ROLE_LABEL[entry.by_role] ? entry.by_name : entry.by_name || ROLE_LABEL[entry.by_role] || 'staff') : null);
  const events = [
    ...data.activity.map((entry) => {
      const n = entry.new || {};
      const device = entry.action === 'session.login' && n.device && !/unknown/i.test(n.device) ? n.device : null;
      const base = entry.action === 'user.edit' && n.payment_access ? `Payment set to ${PAYMENT[n.payment_access] ?? n.payment_access}` : accountEvent(entry).title;
      const by = byOther(entry);
      return { key: `a${entry.id}`, at: entry.at, title: `${base}${device ? ` on ${device}` : ''}${by ? ` · by ${by}` : ''}`, look: accountLook(entry) };
    }),
    ...(data.requests ?? []).map((r) => ({ key: `r${r.id}`, at: r.created_at, title: requestTitle(r), look: REQUEST_LOOK[r.type] ?? REQUEST_LOOK.discount })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const days = [];
  for (const e of events) {
    const day = dayOf(e.at);
    if (days.length && days[days.length - 1].day === day) days[days.length - 1].list.push(e);
    else days.push({ day, list: [e] });
  }

  return (
    <Screen narrow header={<AppHeader title="Staff profile" crumb={person.name} back />}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingBottom: 14 }}>
        <Person name={person.name} imageId={person.image_id} role={person.active ? person.role : null} size={64} online={person.active && online} on="background" />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8, flexWrap: 'wrap' }}>
            <Txt size={20} weight={600} accessibilityRole="header" accessibilityLabel={`${person.name}, ${person.active ? (online ? 'online' : 'offline') : 'access off'}`}>
              {person.name}
            </Txt>
            {person.active ? null : (
              <View style={{ height: 22, paddingHorizontal: 8, borderRadius: t.radius.pill, justifyContent: 'center', backgroundColor: t.c.errorTint }}>
                <Txt size={11} weight={600} color="errorText">
                  Access off
                </Txt>
              </View>
            )}
          </View>
          <Txt size={13} weight={500} color="textSecondary">
            {ROLE_LABEL[person.role]} · {staffId(person.login_id)}
          </Txt>
          <Txt size={12} weight={500} color="textSecondary">
            Joined {new Date(person.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}
          </Txt>
        </View>
        {editable ? (
          <Pressable
            onPress={edit()}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${person.name}`}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? t.c.pressed : t.c.card }, t.edge]}
          >
            <Glyph name="pencil" size={16} color="text" />
            <Txt size={14} weight={600}>
              Edit
            </Txt>
          </Pressable>
        ) : null}
      </View>

      <Segments
        fit
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'access', label: 'Role & Access' },
          { value: 'activity', label: 'Activity' },
        ]}
        value={tab}
        onChange={setTab}
      />

      <View style={{ gap: 14, paddingTop: 14 }}>
        {/* Role & Access: what this person may reach, one row per step of Edit. The role itself is
            set once; changing it is a small option at the end, not the first thing offered. */}
        {tab === 'access' ? (
          <>
            <ListCard>
              {person.role === 'waiter' ? <Access glyph="layers" title="Dining area access" sub={access.everywhere ? 'All dining areas' : access.areas.map((a) => a.name).join(', ')} onPress={editable ? edit('areas') : undefined} /> : null}
              {person.role === 'waiter' ? <Access glyph="table" title="Table access" sub={access.areas.some((a) => a.mode === 'tables') ? 'Chosen tables' : 'All tables'} onPress={editable ? edit('tables') : undefined} /> : null}
              {person.role === 'waiter' ? <Access glyph="money" title="Payment permission" sub={payment} onPress={editable ? edit('payment') : undefined} /> : null}
              {person.role === 'waiter' || person.role === 'cashier' ? <Access glyph="tag" title="Price visibility" sub={priceSub} onPress={editable ? edit('prices') : undefined} /> : null}
              {person.role === 'chef' ? <Access glyph="kitchen" title="Kitchen access" sub={access.terminals.map((k) => k.name).join(', ') || 'None yet'} onPress={editable ? edit('terminals') : undefined} /> : null}
              {person.role === 'manager' ? (
                <Access
                  glyph="bars"
                  title="Business numbers & approvals"
                  sub={[person.permissions['reports.view'] === false ? 'No business numbers' : 'Sees business numbers', person.permissions['approvals.decide'] === false ? 'cannot approve' : 'approves with PIN'].join(' · ')}
                  onPress={editable ? edit('business') : undefined}
                />
              ) : null}
              {person.role === 'admin' ? <Access glyph="shield" title="Full access" sub="An admin can do everything" /> : null}
            </ListCard>
            {editable && person.id !== me?.id ? (
              <Pressable onPress={edit('role')} accessibilityRole="button" hitSlop={6} style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}>
                <Txt size={14} weight={600}>
                  Change role
                </Txt>
              </Pressable>
            ) : null}
          </>
        ) : null}

        {tab === 'overview' ? (
          <>
            <ListCard>
              <Fact glyph="user" label="Role" value={ROLE_LABEL[person.role]} />
              {person.role === 'waiter' ? <Fact glyph="layers" label="Floors" value={access.everywhere ? 'All floors' : access.areas.map((a) => a.name).join(', ')} /> : null}
              {person.role === 'waiter' ? <Fact glyph="table" label="Tables" value={access.areas.some((a) => a.mode === 'tables') ? access.areas.map((a) => (a.mode === 'tables' ? `${a.tables.join(', ')} (${a.name})` : `All of ${a.name}`)).join('; ') : 'All tables'} /> : null}
              {person.role === 'waiter' ? <Fact glyph="money" label="Payment" value={payment} /> : null}
              {person.role === 'chef' ? <Fact glyph="kitchen" label="Kitchens" value={access.terminals.map((k) => k.name).join(', ') || 'None yet'} /> : null}
              {person.role === 'waiter' || person.role === 'cashier' ? <Fact glyph="percent" label="Discount limit" value={`Up to ${person.discount_limit ?? person.discount_limit_pct ?? 0}% without approval`} /> : null}
              {person.permissions['approvals.decide'] ? <Fact glyph="shield" label="Approval PIN" value={person.has_pin ? 'Set' : 'Not set yet'} /> : null}
              {person.phone ? <Fact glyph="phone" label="Phone" value={person.phone} /> : null}
              {person.email ? <Fact glyph="send" label="Email" value={person.email} /> : null}
              <Fact glyph="sign-in" label="Last login" value={person.last_login_at ? dayTime(person.last_login_at) : 'Never'} />
            </ListCard>

            {seesReports && ['waiter', 'chef', 'cashier'].includes(person.role) ? (
              <ListCard>
                <Act glyph="bars" title="See their numbers in Reports" onPress={() => router.push(`/more/reports/staff/${id}`)} />
              </ListCard>
            ) : null}

            {editable ? (
              <ListCard>
                {person.id === me?.id ? null : person.active ? (
                  <Act glyph="user-off" title="Switch off access" onPress={() => setConfirm('revoke')} />
                ) : (
                  <Act glyph="user" color="successText" title="Restore access" onPress={restore} />
                )}
                <Act glyph="sign-out" title="Log out from all devices" disabled={openSessions.length === 0} onPress={() => setConfirm('logout')} />
                <Act glyph="lock" title="Reset password" onPress={() => setResetting(true)} />
                {otpRoles?.includes(person.role) ? <Act glyph="sign-in" title="One-time login code" onPress={makeCode} /> : null}
                {person.id !== me?.id ? <Act glyph="trash" color="errorText" title="Delete staff" onPress={() => setConfirm('delete')} /> : null}
              </ListCard>
            ) : null}
          </>
        ) : null}

        {tab === 'activity' ? (
          days.length === 0 ? (
            <ListState empty art="slip" title="Nothing recorded yet" text="Sign-ins, requests and changes to this account will appear here." />
          ) : (
            <>
              {days.map((d) => (
                <View key={d.day} style={{ gap: 8 }}>
                  <Txt size={12} weight={600} color="textSecondary" accessibilityRole="header" style={{ paddingLeft: 4, textTransform: 'uppercase' }}>
                    {d.day}
                  </Txt>
                  <ListCard>
                    {d.list.map((e) => (
                      <View key={e.key} accessible accessibilityLabel={`${e.title}, ${clock(e.at)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10, paddingHorizontal: 14 }}>
                        <IconTile glyph={e.look.glyph} glyphSize={17} size={34} radius={10} tone={e.look.tone} color={e.look.color} />
                        <Txt size={14} weight={600} style={{ flex: 1 }}>
                          {e.title}
                        </Txt>
                        <Txt size={12} weight={500} color="textSecondary" tabular>
                          {clock(e.at)}
                        </Txt>
                      </View>
                    ))}
                  </ListCard>
                </View>
              ))}
              <Txt size={12} weight={500} color="textSecondary" style={{ paddingHorizontal: 4 }}>
                The last 30 days. The full record is in Settings, Audit log.
              </Txt>
            </>
          )
        ) : null}
      </View>

      <ResetPasswordSheet person={resetting ? person : null} onClose={() => setResetting(false)} onDone={() => load()} />
      <LoginCodeSheet code={code} onClose={() => setCode(null)} />
      <ConfirmSheet
        visible={!!confirm}
        title={confirm === 'delete' ? `Delete ${person.name}?` : confirm === 'revoke' ? `Switch off ${person.name}’s access?` : `Log ${person.name} out of every device?`}
        text={
          confirm === 'delete'
            ? 'They can no longer sign in and leave the staff list. Their name stays on the orders, payments and reports they were part of.'
            : confirm === 'revoke'
              ? 'They are signed out now and cannot sign in until you restore their access. Nothing is deleted.'
              : 'The screen goes back to sign-in now. They can sign in again with their password.'
        }
        confirmLabel={confirm === 'delete' ? 'Delete Staff' : confirm === 'revoke' ? 'Switch Off Access' : 'Log Out'}
        destructive
        busy={busy}
        onConfirm={act}
        onClose={() => setConfirm(null)}
      />
    </Screen>
  );
}
