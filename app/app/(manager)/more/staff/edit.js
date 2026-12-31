import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../../src/theme';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useStaff } from '../../../../src/store/staff';
import { floorsOf, includedTables, LIMITS, limitWrong, neverSeesPrices, PAYMENT, roleLocked, rolesFor, staffBody, staffProblem, startStaff } from '../../../../src/lib/staffForm';
import { useDesk } from '../../../../src/lib/desk';
import { DeskStaffForm } from '../../../../src/screens/desk/StaffForm';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { plural } from '../../../../src/lib/format';
import { ROLE_LABEL } from '../../../../src/lib/roles';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt } from '../../../../src/components/Txt';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { RadioRow, TickRow } from '../../../../src/components/Lists';
import { ListState, Notice } from '../../../../src/components/Feedback';
import { Avatar } from '../../../../src/components/Picture';
import { PictureField } from '../../../../src/components/PictureField';
import { SwitchRow } from '../../../../src/components/Forms';
import { Glyph } from '../../../../src/components/Glyph';
import { ArrowDot, ListCard, Pick, Segments, TileHead } from '../../../../src/components/Kit';
import { ResetPasswordSheet } from '../../../../src/components/StaffSheets';
import { SignInSheet } from '../../../../src/components/SignIn';

// The parts each role has. The role itself is chosen in Details, with the name and Staff ID.
const ROLE_STEPS = {
  waiter: ['areas', 'tables', 'payment', 'prices'],
  chef: ['terminals'],
  cashier: ['prices'],
  manager: ['business'],
  admin: [],
};
const STEP_NAMES = { basic: 'Details', areas: 'Dining areas', tables: 'Tables', payment: 'Payment', prices: 'Prices', terminals: 'Kitchens', business: 'Access', summary: 'Review' };
// A small grey heading over a group of the form: ROLE, PASSWORD, DISCOUNT WITHOUT APPROVAL.
function Label({ children }) {
  return (
    <Txt size={12} weight={600} color="textSecondary" accessibilityRole="header" style={{ paddingLeft: 4, textTransform: 'uppercase' }}>
      {children}
    </Txt>
  );
}

// One line of the review: a drawing, what it is, and how it is set.
function Sum({ glyph, label, value }) {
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

// The tables of an area, to be ticked.
function TableChips({ tables, picked, onPress }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tables.map((table) => (
        <Pick key={table.id} hug multi label={table.label} selected={picked.includes(table.id)} onPress={() => onPress(table)} style={{ minWidth: 52 }} />
      ))}
    </View>
  );
}

// More > Staff > Add or Edit, as boards M12 to M12d.
//   Add or Edit: the parts of the role as tabs in a grey groove (Details, Dining areas, Tables,
//     Payment, Prices, Review), with Back and Next at the bottom. Adding goes in order; editing can
//     open any part. The role is chosen in Details.
//   ?step=areas (from a row of the profile): that one part on its own, with Cancel and Save.
//   ?step=role (Change role on the profile): the tabs, from Details where the role is.
export default function StaffFormPage() {
  const { id } = useLocalSearchParams();
  // Another person (or a new one after an edited one) starts a form of its own.
  return useDesk() ? <DeskStaffForm key={id ?? 'new'} /> : <StaffForm key={id ?? 'new'} />;
}

function StaffForm() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const id = params.id ? Number(params.id) : null;
  const me = useAuth((s) => s.user);
  const isAdmin = useCan('staff.admin');
  const { areas, tables, terminals, status, error, load } = useStaff();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [made, setMade] = useState(null); // the new person's sign-in, to hand over
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  useEffect(() => {
    load();
  }, [load]);

  // Fill the form once the areas and kitchens are known (and the person, when editing).
  useEffect(() => {
    if (status !== 'ready' || form) return;
    if (!id) {
      setForm(startStaff(null, areas));
      return;
    }
    api(`/users/${id}`)
      .then(({ user }) => setForm(startStaff(user, areas)))
      .catch((err) => setFailed(err.message));
  }, [status, form, id, areas]);

  const title = id ? 'Edit staff' : 'Add staff';
  if (!form) {
    return (
      <Screen narrow header={<AppHeader title={title} crumb={id ? 'Edit' : title} back />}>
        <ListState loading={status !== 'error' && !failed} error={failed ?? (status === 'error' ? error : null)} onRetry={load} rows={5} />
      </Screen>
    );
  }

  const steps = ['basic', ...(ROLE_STEPS[form.role] ?? []), 'summary'];
  // Opened from one row of the profile: only that part, with Cancel and Save.
  const single = id && params.step && params.step !== 'role' && steps.includes(String(params.step)) && params.step !== 'summary' ? String(params.step) : null;
  const current = single ?? steps[Math.min(step, steps.length - 1)];
  const last = current === 'summary';
  const myself = id && id === me?.id;
  const onAreas = areas.filter((a) => form.rules[a.id]?.on);
  const tablesOf = (area) => tables.filter((x) => x.area_id === area.id);
  const setRule = (areaId, changes) => set({ rules: { ...form.rules, [areaId]: { ...form.rules[areaId], ...changes } } });
  const included = (area) => includedTables(area, tables, form.rules);
  const allTables = onAreas.every((a) => form.rules[a.id].mode === 'all');
  const hidden = neverSeesPrices(form);
  const wrongLimit = limitWrong(form);
  const problemOf = (key) => staffProblem(key, form, { id, areas, tables });
  // On Review, anything left undone anywhere stops the save.
  const problem = last ? steps.map(problemOf).find(Boolean) ?? null : problemOf(current);

  // Adding goes in order: a later tab opens once the parts before it are done.
  const openTab = (key) => {
    const n = steps.indexOf(key);
    const stop = id ? null : steps.slice(0, n).map(problemOf).find(Boolean);
    if (stop) toast(stop, { icon: 'alert-circle-outline', tone: 'error' });
    else setStep(n);
  };

  const save = async () => {
    setBusy(true);
    try {
      const body = staffBody(form, { id, myself, isAdmin, areas, tables });
      const { user } = id ? await api(`/users/${id}`, { method: 'PATCH', body }) : await api('/users', { method: 'POST', body });
      await load();
      if (!id) return setMade({ person: user, password: form.password });
      toast(`${user.name} saved`, { tone: 'success' });
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
    } finally {
      setBusy(false);
    }
  };

  const areasText = onAreas.length === areas.length && allTables ? 'All dining areas' : onAreas.map((a) => a.name).join(', ');
  const tablesText = allTables ? 'All tables' : onAreas.flatMap(included).map((x) => x.label).join(', ');
  const limitText = form.limit ? `Up to ${form.limit}%` : 'None';
  const roles = rolesFor(form, isAdmin);

  // The discount they may give on their own: the usual steps, or a figure of the manager's own.
  const discount = (
    <View style={{ gap: 8, paddingTop: 4 }}>
      <Label>Discount without approval</Label>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LIMITS.map((n) => (
          <Pick key={n} hug label={n ? `Up to ${n}%` : 'None'} selected={!form.custom && form.limit === n} onPress={() => set({ limit: n, custom: false })} />
        ))}
        <Pick hug lead="pencil" label={form.custom && !wrongLimit ? `Custom · ${form.limit}%` : 'Custom'} selected={form.custom} onPress={() => set({ custom: true, customText: form.customText || String(form.limit) })} />
      </View>
      {form.custom ? (
        <TextField
          plain
          label="Their limit, in %"
          value={form.customText}
          onChangeText={(text) => {
            const clean = text.replace(/[^\d.]/g, '');
            set({ customText: clean, ...(clean && Number(clean) <= 100 ? { limit: Number(clean) } : null) });
          }}
          placeholder="e.g. 12"
          keyboardType="decimal-pad"
          maxLength={6}
          error={wrongLimit && form.customText ? 'A limit is between 0 and 100' : undefined}
        />
      ) : null}
    </View>
  );

  return (
    <Screen
      narrow
      header={<AppHeader title={single ? STEP_NAMES[single] : title} crumb={single ? STEP_NAMES[single] : id ? 'Edit' : title} back />}
      footer={
        <View>
          {problem ? (
            <Txt size={13} weight={600} color="textSecondary" center accessibilityLiveRegion="polite" style={{ paddingBottom: 10 }}>
              {problem}
            </Txt>
          ) : null}
          {single ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancel" variant="secondary" disabled={busy} onPress={() => router.back()} style={{ flex: 1 }} />
              <Button title="Save" disabled={!!problem} loading={busy} onPress={save} style={{ flex: 2 }} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Back" variant="secondary" disabled={busy} onPress={() => (step === 0 ? router.back() : setStep(step - 1))} style={{ flex: 1 }} />
              <Button title={last ? (id ? 'Save changes' : 'Add staff') : 'Next'} disabled={!!problem} loading={busy} onPress={last ? save : () => setStep(step + 1)} style={{ flex: 2 }} />
            </View>
          )}
        </View>
      }
    >
      {single ? null : <Segments scroll options={steps.map((key) => ({ value: key, label: STEP_NAMES[key] }))} value={current} onChange={openTab} />}

      <View style={{ gap: 12, paddingTop: single ? 0 : 14 }}>
        {current === 'basic' ? (
          <>
            <TextField plain label="Name" value={form.name} onChangeText={(name) => set({ name })} placeholder="e.g. Karan Patel" autoCapitalize="words" maxLength={60} />
            <TextField plain label="Phone" value={form.phone} onChangeText={(phone) => set({ phone })} placeholder="98765 43210" keyboardType="phone-pad" maxLength={20} />
            <TextField
              plain
              label="Staff ID"
              value={form.login_id}
              onChangeText={(login_id) => set({ login_id: login_id.replace(/\s/g, '') })}
              placeholder="e.g. W-108"
              autoCapitalize="characters"
              maxLength={60}
              hint={id ? undefined : 'They sign in with this Staff ID and their password. An email address works too.'}
            />
            <View style={{ gap: 8, paddingTop: 2 }}>
              <Label>Role</Label>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {roles.map((role) => (
                  <Pick key={role} hug label={ROLE_LABEL[role]} selected={form.role === role} disabled={roleLocked(role, form, { myself, isAdmin })} onPress={() => set({ role })} />
                ))}
              </View>
              {myself ? (
                <Txt size={12} weight={500} color="textSecondary" style={{ paddingLeft: 4 }}>
                  You cannot change your own role.
                </Txt>
              ) : !isAdmin ? (
                <Txt size={12} weight={500} color="textSecondary" style={{ paddingLeft: 4 }}>
                  Only an admin can make someone a manager.
                </Txt>
              ) : null}
            </View>
            <View style={{ gap: 8, paddingTop: 2 }}>
              <Label>Password</Label>
              {id ? (
                <ListCard>
                  <Pressable
                    onPress={() => setResetting(true)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? t.c.pressed : 'transparent' })}
                  >
                    <Txt size={15} weight={600} style={{ flex: 1 }}>
                      Reset password
                    </Txt>
                    <ArrowDot size={32} />
                  </Pressable>
                </ListCard>
              ) : (
                <TextField plain secure value={form.password} onChangeText={(password) => set({ password })} placeholder="At least 6 characters" maxLength={60} />
              )}
            </View>
            <View style={{ gap: 8, paddingTop: 2 }}>
              <Label>Photo</Label>
              <PictureField round name={form.name} role={form.role} imageId={form.image_id} onChange={(image_id) => set({ image_id })} label="Add Photo (optional)" hint="JPG or PNG. Shown on the staff list." />
            </View>
          </>
        ) : null}

        {current === 'areas' ? (
          <View style={{ gap: 18 }}>
            {areas.length === 0 ? <Notice text="No dining areas are set up yet. Add them under More, Tables." /> : null}
            {floorsOf(areas).map((floor) => (
              <View key={floor.id ?? 'all'} style={{ gap: 10 }}>
                {floor.name ? <TileHead glyph="layers" title={floor.name} /> : null}
                <ListCard>
                  {floor.areas.map((area) => (
                    <TickRow key={area.id} title={area.name} sub={plural(area.tables, 'table')} checked={!!form.rules[area.id]?.on} onChange={(on) => setRule(area.id, { on })} />
                  ))}
                </ListCard>
              </View>
            ))}
          </View>
        ) : null}

        {current === 'tables' ? (
          <View style={{ gap: 18 }}>
            {onAreas.map((area) => {
              const rule = form.rules[area.id];
              const mine = tablesOf(area);
              const picked = included(area);
              const example = `For example ${mine[0]?.label ?? 'T1'}${mine.length > 1 ? ` – ${mine[Math.min(4, mine.length - 1)].label}` : ''}`;
              return (
                <View key={area.id} style={{ gap: 10 }}>
                  <TileHead glyph="table" title={area.name} right={rule.mode === 'all' ? plural(mine.length, 'table') : `${picked.length} of ${plural(mine.length, 'table')}`} />
                  <View accessibilityRole="radiogroup">
                    <ListCard>
                      <RadioRow glyph="infinity" title="All tables" sub="Every table in this area" selected={rule.mode === 'all'} onPress={() => setRule(area.id, { mode: 'all' })} />
                      <RadioRow glyph="grid" title="Specific tables" sub="Pick tables one by one" selected={rule.mode === 'tables'} onPress={() => setRule(area.id, { mode: 'tables' })}>
                        <TableChips tables={mine} picked={rule.tables} onPress={(table) => setRule(area.id, { tables: rule.tables.includes(table.id) ? rule.tables.filter((x) => x !== table.id) : [...rule.tables, table.id] })} />
                      </RadioRow>
                      <RadioRow glyph="range-list" title="Table range" sub={example} selected={rule.mode === 'range'} onPress={() => setRule(area.id, { mode: 'range' })}>
                        <Txt size={12} weight={500} color="textSecondary">
                          {rule.from != null && rule.to == null ? `From ${mine.find((x) => x.id === rule.from)?.label}. Now tap the last table.` : 'Tap the first table of the range, then the last.'}
                        </Txt>
                        <TableChips tables={mine} picked={picked.map((x) => x.id)} onPress={(table) => setRule(area.id, rule.from == null || rule.to != null ? { from: table.id, to: null } : { to: table.id })} />
                      </RadioRow>
                    </ListCard>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {current === 'payment' ? (
          <>
            <View accessibilityRole="radiogroup">
              <ListCard>
                {Object.entries(PAYMENT).map(([key, p]) => (
                  <RadioRow key={key} title={p.title} sub={p.text} selected={form.payment === key} onPress={() => set({ payment: key })} />
                ))}
              </ListCard>
            </View>
            {discount}
          </>
        ) : null}

        {current === 'prices' ? (
          <>
            <View accessibilityRole="radiogroup">
              <ListCard>
                <RadioRow title="Sees prices and bills" sub="Prices show on the menu and the bill" selected={!hidden && form.prices} disabled={hidden} onPress={() => set({ prices: true })} />
                <RadioRow
                  title={hidden ? 'Never sees prices or bills' : 'Hides dish prices'}
                  sub={hidden ? 'Menu and orders show without prices' : 'Menu and orders show without prices; the bill shows when they take payment'}
                  selected={hidden || !form.prices}
                  onPress={hidden ? undefined : () => set({ prices: false })}
                />
              </ListCard>
            </View>
            {hidden ? (
              <Txt size={12} weight={500} color="textSecondary" style={{ paddingHorizontal: 4 }}>
                {PAYMENT[form.payment].title}: this waiter never sees dish prices or the bill. Choose Can take payment under Payment to show them.
              </Txt>
            ) : null}
            {form.role === 'cashier' ? discount : null}
          </>
        ) : null}

        {current === 'terminals' ? (
          terminals.length === 0 ? (
            <Notice text="No kitchen is set up yet. Add one under More, Kitchens." />
          ) : (
            <ListCard>
              {terminals.map((terminal) => (
                <TickRow
                  key={terminal.id}
                  title={terminal.name}
                  sub="Sees only this kitchen’s tickets and dishes"
                  checked={form.terminals.includes(terminal.id)}
                  onChange={(on) => set({ terminals: on ? [...form.terminals, terminal.id] : form.terminals.filter((x) => x !== terminal.id) })}
                />
              ))}
            </ListCard>
          )
        ) : null}

        {current === 'business' ? (
          isAdmin ? (
            <>
              <View style={{ gap: 8 }}>
                <Label>Business numbers</Label>
                <View accessibilityRole="radiogroup">
                  <ListCard>
                    <RadioRow title="Sees business numbers" sub="Overview, sales, revenue and every report" selected={form.reports} onPress={() => set({ reports: true })} />
                    <RadioRow title="No business numbers" sub="Runs the floor, menu and staff without the money figures" selected={!form.reports} onPress={() => set({ reports: false })} />
                  </ListCard>
                </View>
              </View>
              <View style={{ gap: 8, paddingTop: 4 }}>
                <Label>Approvals</Label>
                <View accessibilityRole="radiogroup">
                  <ListCard>
                    <RadioRow title="Approves with PIN" sub="Approves or declines discounts, cancellations, voids and refunds with their own 4-digit PIN" selected={form.approvals} onPress={() => set({ approvals: true })} />
                    <RadioRow title="Cannot approve" sub="Requests go to someone else" selected={!form.approvals} onPress={() => set({ approvals: false })} />
                  </ListCard>
                </View>
              </View>
            </>
          ) : (
            <Notice text="Only an admin can change what a manager may see and approve." />
          )
        ) : null}

        {current === 'summary' ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4, paddingBottom: 2 }}>
              <Avatar name={form.name} imageId={form.image_id} role={form.role} size={56} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Txt size={18} weight={600}>
                  {form.name.trim()}
                </Txt>
                <Txt size={13} weight={500} color="textSecondary">
                  {ROLE_LABEL[form.role]} · {form.login_id.trim()}
                </Txt>
              </View>
            </View>
            <ListCard>
              <Sum glyph="user" label="Role" value={ROLE_LABEL[form.role]} />
              {form.role === 'waiter' ? <Sum glyph="layers" label="Dining areas" value={areasText || 'None'} /> : null}
              {form.role === 'waiter' ? <Sum glyph="table" label="Tables" value={tablesText || 'None'} /> : null}
              {form.role === 'waiter' ? <Sum glyph="money" label="Payment" value={PAYMENT[form.payment].title} /> : null}
              {form.role === 'waiter' || form.role === 'cashier' ? <Sum glyph="tag" label="Prices" value={hidden ? 'Never sees prices or bills' : form.prices ? 'Sees prices and bills' : 'Hides dish prices'} /> : null}
              {form.role === 'waiter' || form.role === 'cashier' ? <Sum glyph="percent" label="Discount without approval" value={limitText} /> : null}
              {form.role === 'chef' ? <Sum glyph="kitchen" label="Kitchens" value={terminals.filter((k) => form.terminals.includes(k.id)).map((k) => k.name).join(', ') || 'None'} /> : null}
              {form.role === 'manager' ? <Sum glyph="bars" label="Business numbers" value={form.reports ? 'Sees them' : 'Hidden'} /> : null}
              {form.role === 'manager' ? <Sum glyph="shield" label="Approvals" value={form.approvals ? 'Approves with PIN' : 'Cannot approve'} /> : null}
            </ListCard>
            {id && !myself ? (
              <ListCard>
                <SwitchRow title={form.active ? 'Access on' : 'Access off'} text="Someone whose access is off cannot sign in. Their history is kept." value={form.active} onChange={(active) => set({ active })} />
              </ListCard>
            ) : null}
            {id ? null : <Notice icon="account-key-outline" text={`${form.name.trim() || 'They'} can sign in as soon as you add them. You then get their Staff ID and password to send to them yourself: nothing goes out by SMS or email.`} />}
          </>
        ) : null}
      </View>

      <ResetPasswordSheet person={resetting ? { id, name: form.name, login_id: form.login_id } : null} onClose={() => setResetting(false)} />
      <SignInSheet made={made} onClose={() => router.back()} />
    </Screen>
  );
}
