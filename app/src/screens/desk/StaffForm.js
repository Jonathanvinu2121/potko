// Add or edit somebody on a desktop (board Edit staff): who they are, their role, where they work, and
// what they may do with money. The rules are the phone's (lib/staffForm).
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../theme';
import { useAuth, useCan } from '../../store/auth';
import { useStaff } from '../../store/staff';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useLeave } from '../../lib/desk';
import { plural } from '../../lib/format';
import { ROLE_LABEL } from '../../lib/roles';
import { includedTables, LIMITS, limitWrong, neverSeesPrices, PAYMENT, roleLocked, rolesFor, staffBody, staffProblem, startStaff } from '../../lib/staffForm';
import { kitchenGlyph } from '../../lib/kitchen';
import { Screen } from '../../components/Screen';
import { AppHeader } from '../../components/AppHeader';
import { Txt } from '../../components/Txt';
import { Glyph } from '../../components/Glyph';
import { Avatar } from '../../components/Picture';
import { PhotoBox } from '../../components/PhotoBox';
import { TextField } from '../../components/TextField';
import { ListState, Notice } from '../../components/Feedback';
import { ResetPasswordSheet } from '../../components/StaffSheets';
import { SignInSheet } from '../../components/SignIn';
import { DeskButton, Pill } from '../../components/Desk';
import { Chips, DeskForm, Labelled, PickCard, Side, SwitchCard, useDraft } from '../../components/DeskForm';

const ROLE = {
  waiter: ['cloche-base', 'Orders and tables'],
  chef: ['chef-hat', 'Kitchen tickets'],
  cashier: ['payments', 'Bills and payments'],
  manager: ['shield', 'Runs the office'],
  admin: ['crown', 'Everything'],
};
const PAY_GLYPH = { take: 'cash', close: 'receipt', none: 'lock' };

export function DeskStaffForm() {
  const t = useTheme();
  const params = useLocalSearchParams();
  const id = params.id ? Number(params.id) : null;
  const me = useAuth((s) => s.user);
  const isAdmin = useCan('staff.admin');
  const { areas, tables, terminals, status, error, load } = useStaff();
  const draft = useDraft(null);
  const [failed, setFailed] = useState(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [made, setMade] = useState(null); // the new person's sign-in, to hand over
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (status !== 'ready' || draft.form) return;
    if (!id) draft.begin(startStaff(null, areas));
    else api(`/users/${id}`).then(({ user }) => draft.begin(startStaff(user, areas))).catch((err) => setFailed(err.message));
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = useLeave(id ? `/more/staff/${id}` : '/more/staff');
  if (!draft.form) {
    return (
      <Screen header={<AppHeader title={id ? 'Edit staff' : 'Add staff'} crumbs={[{ label: 'Staff', href: '/more/staff' }, { label: id ? 'Edit' : 'Add staff' }]} />}>
        <ListState loading={status !== 'error' && !failed} error={failed ?? (status === 'error' ? error : null)} onRetry={load} rows={5} />
      </Screen>
    );
  }
  const { form, set, changed } = draft;
  const myself = !!id && id === me?.id;
  const world = { id, areas, tables };
  const wrong = (...keys) => keys.map((k) => staffProblem(k, form, world)).find(Boolean) ?? null;
  const on = areas.filter((a) => form.rules[a.id]?.on);
  const setRule = (areaId, changes) => set({ rules: { ...form.rules, [areaId]: { ...form.rules[areaId], ...changes } } });
  const mine = on.flatMap((a) => includedTables(a, tables, form.rules));
  // Every table of an area is "all of it", the ones added later too; a choice is only the chosen ones.
  const choose = (area, ids) => {
    const all = tables.filter((x) => x.area_id === area.id);
    setRule(area.id, { mode: ids.length === all.length ? 'all' : 'tables', tables: ids, from: null, to: null });
  };
  const hidden = neverSeesPrices(form);
  const badLimit = limitWrong(form);

  const save = async () => {
    setSaving(true);
    try {
      const body = staffBody(form, { id, myself, isAdmin, areas, tables });
      const { user } = id ? await api(`/users/${id}`, { method: 'PATCH', body }) : await api('/users', { method: 'POST', body });
      await load();
      if (!id) return setMade({ person: user, password: form.password });
      toast(`${user.name} saved`, { tone: 'success' });
      leave();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
      setSaving(false);
    }
  };

  const profile = (
    <>
      <PhotoBox round title={form.name.trim() || 'Photo'} text="JPG or PNG, square works best" name={form.name} role={form.role} imageId={form.image_id} onChange={(image_id) => set({ image_id })} />
      <Side>
        <TextField plain label="Full name" value={form.name} onChangeText={(name) => set({ name })} placeholder="e.g. Karan Patel" autoCapitalize="words" maxLength={60} />
        <TextField plain label="Staff ID" value={form.login_id} onChangeText={(v) => set({ login_id: v.replace(/\s/g, '') })} placeholder="e.g. W-108" autoCapitalize="characters" maxLength={60} hint="They sign in with it. An email address works too." />
        <TextField plain label="Phone" optional value={form.phone} onChangeText={(phone) => set({ phone })} placeholder="98765 43210" keyboardType="phone-pad" maxLength={20} />
        <TextField plain label="Email" optional value={form.email} onChangeText={(email) => set({ email })} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" maxLength={120} />
        {id ? (
          <Labelled label="Password">
            <View style={[{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 6, borderRadius: 12, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.background }, t.outline]}>
              <Glyph name="lock" size={16} color="textSecondary" />
              <Txt size={14} weight={500} color="textSecondary" style={{ flex: 1 }}>Hidden</Txt>
              <DeskButton small title="Reset" label="Reset password" onPress={() => setResetting(true)} />
            </View>
          </Labelled>
        ) : (
          <TextField plain secure label="Password" value={form.password} onChangeText={(password) => set({ password })} placeholder="At least 6 characters" maxLength={60} />
        )}
      </Side>
      {id && !myself ? <SwitchCard title="App access" text="Someone whose access is off cannot sign in. Their history is kept." value={form.active} onChange={(active) => set({ active })} /> : null}
    </>
  );
  const role = (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Role">
        <Side cols={4} gap={10}>
          {rolesFor(form, isAdmin).map((r) => <PickCard key={r} tall glyph={ROLE[r][0]} title={ROLE_LABEL[r]} text={ROLE[r][1]} on={form.role === r} disabled={roleLocked(r, form, { myself, isAdmin })} onPress={() => set({ role: r })} />)}
        </Side>
      </View>
      {myself ? <Txt size={12} weight={500} color="textSecondary">You cannot change your own role.</Txt> : !isAdmin ? <Txt size={12} weight={500} color="textSecondary">Only an admin can make someone a manager.</Txt> : null}
    </>
  );
  const work = areas.length === 0 ? (
    <Notice text="No dining areas are set up yet. Add them under Tables & floors." />
  ) : (
    <>
      <Side cols={3} gap={10}>
        {areas.map((a) => <PickCard key={a.id} tall multi glyph={/roof|garden|out|terrace|patio/i.test(a.name) ? 'tree' : 'home'} title={a.name} text={plural(tables.filter((x) => x.area_id === a.id).length, 'table')} on={!!form.rules[a.id]?.on} onPress={() => setRule(a.id, { on: !form.rules[a.id]?.on })} />)}
      </Side>
      {on.map((a) => {
        const all = tables.filter((x) => x.area_id === a.id);
        const picked = includedTables(a, tables, form.rules).map((x) => x.id);
        return (
          <View key={a.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt size={13} weight={600}>{on.length > 1 ? `Tables in ${a.name}` : 'Tables'}</Txt>
              <Pill label={form.rules[a.id].mode === 'all' ? 'All, also new ones' : `${picked.length} of ${all.length}`} tone="primary" style={{ alignSelf: 'center' }} />
              <View style={{ flex: 1 }} />
              <DeskButton small title="All" label={`All tables of ${a.name}`} disabled={form.rules[a.id].mode === 'all'} onPress={() => choose(a, all.map((x) => x.id))} />
              <DeskButton small title="None" label={`No tables of ${a.name}`} disabled={!picked.length} onPress={() => choose(a, [])} />
            </View>
            <Chips multi label={`Tables of ${a.name}`} value={picked} onChange={(ids) => choose(a, all.filter((x) => ids.includes(x.id)).map((x) => x.id))} options={all.map((x) => ({ value: x.id, label: x.label }))} />
          </View>
        );
      })}
    </>
  );
  const kitchens = terminals.length === 0 ? (
    <Notice text="No kitchen is set up yet. Add one under Kitchens." />
  ) : (
    <Side gap={10}>
      {terminals.map((k) => {
        const has = form.terminals.includes(k.id);
        return <PickCard key={k.id} multi glyph={kitchenGlyph(k)} title={k.name} text="Sees only this kitchen’s tickets" on={has} onPress={() => set({ terminals: has ? form.terminals.filter((x) => x !== k.id) : [...form.terminals, k.id] })} />;
      })}
    </Side>
  );
  const pay = (
    <View accessibilityRole="radiogroup" accessibilityLabel="Payments">
      <Side cols={3} gap={10}>
        {Object.entries(PAYMENT).map(([key, p]) => <PickCard key={key} tall glyph={PAY_GLYPH[key]} title={p.title} text={p.text} on={form.payment === key} onPress={() => set({ payment: key })} />)}
      </Side>
    </View>
  );
  const money = (
    <>
      <Labelled label="Discount without approval" hint={form.limit ? `Up to ${form.limit}% on their own. More than that asks a manager.` : 'Every discount asks a manager.'}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 }}>
          <Chips label="Discount without approval" value={form.custom ? 'custom' : form.limit} onChange={(n) => set(n === 'custom' ? { custom: true, customText: form.customText || String(form.limit) } : { limit: n, custom: false })} options={[...LIMITS.map((n) => ({ value: n, label: n ? `${n}%` : 'None' })), { value: 'custom', label: 'Custom' }]} />
          {form.custom ? (
            <View style={{ width: 130 }}>
              <TextField plain accessibilityLabel="Their limit, in percent" value={form.customText} onChangeText={(text) => { const clean = text.replace(/[^\d.]/g, ''); set({ customText: clean, ...(clean && Number(clean) <= 100 ? { limit: Number(clean) } : null) }); }} keyboardType="decimal-pad" maxLength={6} error={badLimit && form.customText ? '0 to 100' : undefined} right={<Txt size={14} weight={600} color="textSecondary">%</Txt>} />
            </View>
          ) : null}
        </View>
      </Labelled>
      <Labelled label="Prices and bills" hint={hidden ? `${PAYMENT[form.payment].title}: this waiter never sees dish prices or the bill. Choose Can take payment to show them.` : undefined}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Prices and bills">
          <Side gap={10}>
            <PickCard glyph="eye" title="Sees prices and bills" text="Prices show on the menu and the bill" on={!hidden && form.prices} disabled={hidden} onPress={() => set({ prices: true })} />
            <PickCard glyph="lock" title={hidden ? 'Never sees prices or bills' : 'Hides dish prices'} text={hidden ? 'Menu and orders show without prices' : 'The bill shows when they take payment'} on={hidden || !form.prices} onPress={() => (hidden ? null : set({ prices: false }))} />
          </Side>
        </View>
      </Labelled>
    </>
  );
  const office = isAdmin ? (
    <>
      <SwitchCard title="Sees business numbers" text="Dashboard, sales, revenue and every report" value={form.reports} onChange={(reports) => set({ reports })} />
      <SwitchCard title="Approves with PIN" text="Decides discounts, cancellations, voids and refunds with their own 4-digit PIN" value={form.approvals} onChange={(approvals) => set({ approvals })} />
    </>
  ) : (
    <Notice text="Only an admin can change what a manager may see and approve." />
  );

  const workText = on.length === areas.length && on.every((a) => form.rules[a.id].mode === 'all') ? 'All dining areas' : on.map((a) => a.name).join(', ') || 'None';
  const sections = [
    { key: 'basic', glyph: 'user', title: 'Profile', note: form.name.trim() || 'Name, Staff ID', problem: wrong('basic'), body: profile },
    { key: 'role', glyph: 'shield', title: 'Role', note: ROLE_LABEL[form.role], body: role },
    form.role === 'waiter' && { key: 'areas', glyph: 'layers', title: 'Work area', note: workText, sub: 'The dining areas and tables they take orders for', problem: wrong('areas', 'tables'), body: work },
    form.role === 'chef' && { key: 'terminals', glyph: 'kitchen', title: 'Kitchens', note: form.terminals.length ? plural(form.terminals.length, 'kitchen') : 'None yet', sub: 'Whose tickets they see and cook', problem: wrong('terminals'), body: kitchens },
    form.role === 'waiter' && { key: 'payment', glyph: 'card', title: 'Payments', note: PAYMENT[form.payment].title, body: pay },
    (form.role === 'waiter' || form.role === 'cashier') && { key: 'prices', glyph: 'percent', title: 'Discounts', heading: 'Discounts & prices', note: form.limit ? `Up to ${form.limit}%` : 'None', problem: badLimit ? 'Enter a discount limit from 0 to 100%.' : null, body: money },
    form.role === 'manager' && { key: 'business', glyph: 'bars', title: 'Office', note: form.reports ? 'Sees numbers' : 'No numbers', sub: 'What this manager may see and approve', body: office },
  ].filter(Boolean);
  const common = { sections, changes: made ? 0 : changed.length, saving, onSave: save, onLeave: leave, crumbs: [{ label: 'Staff', href: '/more/staff' }, ...(id ? [{ label: draft.base.name, href: `/more/staff/${id}` }] : []), { label: id ? 'Edit' : 'Add staff' }] };
  if (!id) {
    const go = (key, label, value) => ({ go: key, label, value });
    return (
      <DeskForm
        steps
        title="Add staff"
        glyph="user"
        saveTitle="Add staff"
        review={[
          go('basic', 'Name', form.name),
          go('basic', 'Signs in with', form.login_id),
          go('basic', 'Contact', [form.phone, form.email].filter(Boolean).join(' · ') || 'None'),
          go('role', 'Role', ROLE_LABEL[form.role]),
          ...(form.role === 'waiter' ? [go('areas', 'Dining areas', workText), go('areas', 'Tables', on.every((a) => form.rules[a.id].mode === 'all') ? 'All tables' : mine.map((x) => x.label).join(', ')), go('payment', 'Payments', PAYMENT[form.payment].title)] : []),
          ...(form.role === 'chef' ? [go('terminals', 'Kitchens', terminals.filter((k) => form.terminals.includes(k.id)).map((k) => k.name).join(', '))] : []),
          ...(form.role === 'waiter' || form.role === 'cashier' ? [go('prices', 'Discount on their own', form.limit ? `Up to ${form.limit}%` : 'None'), go('prices', 'Prices', hidden ? 'Never sees prices or bills' : form.prices ? 'Sees prices and bills' : 'Hides dish prices')] : []),
          ...(form.role === 'manager' ? [go('business', 'Business numbers', form.reports ? 'Sees them' : 'Hidden'), go('business', 'Approvals', form.approvals ? 'Approves with PIN' : 'Cannot approve')] : []),
        ]}
        {...common}
      >
        <SignInSheet made={made} onClose={leave} />
      </DeskForm>
    );
  }
  const first = { tables: 'areas' }[params.step] ?? params.step;
  return (
    <DeskForm title={`Edit ${draft.base.name}`} picture={<Avatar name={form.name} imageId={form.image_id} role={form.role} size={44} />} first={first} onRevert={draft.revert} {...common}>
      <ResetPasswordSheet person={resetting ? { id, name: form.name, login_id: form.login_id } : null} onClose={() => setResetting(false)} />
    </DeskForm>
  );
}
