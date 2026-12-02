import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { useSettings } from '../../../../src/store/settings';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, H, Small } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Card, Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { ListRow } from '../../../../src/components/Rows';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { Notice, Why } from '../../../../src/components/Feedback';
import { ReadRow } from '../../../../src/components/Bits';
import { Choices, SwitchRow, FormSection } from '../../../../src/components/Forms';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DELAYS = [10, 15, 20, 30, 45].map((n) => ({ value: n, label: `${n} min` }));
const OTP_ROLES = [
  { key: 'manager', label: 'Managers' },
  { key: 'cashier', label: 'Cashiers' },
  { key: 'chef', label: 'Chefs' },
  { key: 'waiter', label: 'Waiters' },
];
// Typing 1930 gives 19:30.
const asTime = (text) => {
  const d = text.replace(/[^0-9]/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
};

// Settings > System Preferences: sound on this device, and the few basics of how the restaurant
// runs: service hours, when the business day starts, and when a slow kitchen raises an alert.
// Someone who may only look sees the restaurant's part as plain rows.
export default function SystemPreferences() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const settings = useAuth((s) => s.restaurant?.settings) ?? {};
  const editable = useCan('settings.manage');
  const sound = useSettings((s) => s.sound);
  const [form, setForm] = useState({
    services: (settings.services ?? []).map((s) => ({ ...s })),
    day_start: settings.day_start ?? '05:00',
    timezone: settings.timezone ?? 'Asia/Kolkata',
    delay: settings.kitchen_delay_minutes ?? 15,
    otp_roles: settings.otp_roles ?? [],
  });
  const [busy, setBusy] = useState(false);
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const setService = (index, changes) => set({ services: form.services.map((s, i) => (i === index ? { ...s, ...changes } : s)) });

  const setSound = async (value) => {
    useSettings.getState().preview({ sound: value });
    await useSettings.getState().save(user.id).catch(() => {});
    toast(value ? 'Sound and vibration are on' : 'Sound and vibration are off on this device', { icon: value ? 'bell-ring-outline' : 'bell-off-outline' });
  };

  const problem = form.services.some((s) => !s.name.trim() || !TIME.test(s.from) || !TIME.test(s.to))
    ? 'Every service needs a name and its hours, such as 19:00 to 23:30'
    : !TIME.test(form.day_start) ? 'The day starts at a time such as 05:00'
      : !form.timezone.trim() ? 'Enter the time zone'
        : null;

  const save = async () => {
    setBusy(true);
    try {
      await api('/restaurant', {
        method: 'PATCH',
        body: { services: form.services, day_start: form.day_start, timezone: form.timezone.trim(), kitchen_delay_minutes: form.delay, otp_roles: form.otp_roles },
      });
      toast('Preferences saved', { tone: 'success' });
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  const device = (
    <FormSection title="This device" icon="cellphone">
      <Group>
        <SwitchRow icon="bell-ring-outline" title="Sound notifications" text="Play a sound and vibrate when a new request or order needs you. The message on screen always shows." value={sound} onChange={setSound} />
      </Group>
    </FormSection>
  );
  const elsewhere = <Small style={{ paddingHorizontal: 8 }}>Tables, Menu, Staff and Reports have their own sections under More.</Small>;
  const header = <AppHeader title="System Preferences" subtitle="Sound and how the restaurant runs" back />;

  if (!editable) {
    return (
      <Screen narrow header={header}>
        <View style={{ gap: 20 }}>
          {device}
          <Notice icon="lock-outline" text="Only an admin can change the restaurant’s preferences below." />
          <FormSection title="Service hours" icon="clock-outline">
            <Group inset={54}>
              {form.services.length ? form.services.map((s, i) => <ReadRow key={i} icon="clock-outline" label={`${s.from} to ${s.to}`} value={s.name} />) : <ListRow low title="No service hours set" />}
            </Group>
          </FormSection>
          <FormSection title="Business day" icon="calendar-today">
            <Group>
              <ListRow low title="Day starts at" right={<H tabular>{form.day_start}</H>} />
              <ListRow low title="Time zone" right={<Txt color="textSecondary">{form.timezone}</Txt>} />
            </Group>
          </FormSection>
          <FormSection title="Kitchen delay alert" icon="timer-alert-outline">
            <Group>
              <ListRow low title="Shows under Attention after" right={<H tabular>{form.delay} min</H>} />
            </Group>
          </FormSection>
          <FormSection title="One-time login codes" icon="numeric">
            <Group>
              {OTP_ROLES.map((role) => (
                <ListRow key={role.key} low title={role.label} right={<Chip tall label={form.otp_roles.includes(role.key) ? 'On' : 'Off'} tone={form.otp_roles.includes(role.key) ? 'success' : 'neutral'} />} />
              ))}
            </Group>
          </FormSection>
          {elsewhere}
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      narrow
      header={header}
      footer={
        <View>
          <Why>{problem}</Why>
          <Button title="Save Changes" disabled={!!problem} loading={busy} onPress={save} />
        </View>
      }
    >
      <View style={{ gap: 24 }}>
        {device}

        <FormSection title="Service hours" icon="clock-outline" text="Shown on the Overview as the service running now. Write times as 24-hour, such as 19:00.">
          {form.services.map((service, index) => (
            <Card key={index} style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
                <TextField label="Service name" value={service.name} onChangeText={(name) => setService(index, { name })} placeholder="e.g. Dinner Service" autoCapitalize="words" maxLength={30} style={{ flex: 1 }} />
                <Pressable onPress={() => set({ services: form.services.filter((_, i) => i !== index) })} accessibilityRole="button" accessibilityLabel={`Remove ${service.name || 'this service'}`} style={({ pressed }) => ({ width: 44, height: 52, marginRight: -8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <Icon name="trash-can-outline" size={20} color="textSecondary" />
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TextField label="From" icon="clock-outline" value={service.from} onChangeText={(from) => setService(index, { from: asTime(from) })} placeholder="19:00" keyboardType="number-pad" maxLength={5} error={!TIME.test(service.from)} style={{ flex: 1 }} />
                <TextField label="To" icon="clock-outline" value={service.to} onChangeText={(to) => setService(index, { to: asTime(to) })} placeholder="23:30" keyboardType="number-pad" maxLength={5} error={!TIME.test(service.to)} style={{ flex: 1 }} />
              </View>
            </Card>
          ))}
          {form.services.length < 6 ? <Button title="Add a Service" icon="plus" variant="secondary" small onPress={() => set({ services: [...form.services, { name: '', from: '', to: '' }] })} /> : null}
        </FormSection>

        <FormSection title="Business day" icon="calendar-today" text="Sales after midnight count for the evening before, until this time. Reports and the Overview use it.">
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TextField label="Day starts at" icon="clock-outline" value={form.day_start} onChangeText={(v) => set({ day_start: asTime(v) })} placeholder="05:00" keyboardType="number-pad" maxLength={5} error={!TIME.test(form.day_start)} style={{ flex: 1 }} />
            <TextField label="Time zone" value={form.timezone} onChangeText={(timezone) => set({ timezone })} placeholder="Asia/Kolkata" maxLength={40} style={{ flex: 1.2 }} />
          </View>
        </FormSection>

        <FormSection title="Kitchen delay alert" icon="timer-alert-outline" text="An order waiting in the kitchen longer than this shows on the Overview under Attention.">
          <Choices options={DELAYS} value={form.delay} onChange={(delay) => set({ delay })} />
        </FormSection>

        <FormSection title="One-time login codes" icon="numeric" text="When switched on for a role, those people need a fresh code each time they sign in. A manager or admin makes the code on the person’s Staff profile. No SMS is used.">
          <Group>
            {OTP_ROLES.map((role) => (
              <SwitchRow key={role.key} title={role.label} value={form.otp_roles.includes(role.key)} onChange={(on) => set({ otp_roles: on ? [...form.otp_roles, role.key] : form.otp_roles.filter((r) => r !== role.key) })} />
            ))}
          </Group>
        </FormSection>
        {elsewhere}
      </View>
    </Screen>
  );
}
