import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth, useCan } from '../../../../src/store/auth';
import { api } from '../../../../src/lib/api';
import { toast } from '../../../../src/store/toast';
import { METHODS } from '../../../../src/lib/orders';
import { Screen } from '../../../../src/components/Screen';
import { AppHeader } from '../../../../src/components/AppHeader';
import { Txt, H } from '../../../../src/components/Txt';
import { Icon } from '../../../../src/components/Icon';
import { Group } from '../../../../src/components/Card';
import { Chip } from '../../../../src/components/Chip';
import { ListRow } from '../../../../src/components/Rows';
import { Button } from '../../../../src/components/Button';
import { TextField } from '../../../../src/components/TextField';
import { Check, RadioCard } from '../../../../src/components/Lists';
import { Notice, Why } from '../../../../src/components/Feedback';
import { IconTile } from '../../../../src/components/Picture';
import { ReadRow } from '../../../../src/components/Bits';
import { SwitchRow, FormSection } from '../../../../src/components/Forms';

const TAX_MODES = [
  { value: 'exclusive', label: 'Added on top of prices' },
  { value: 'inclusive', label: 'Already in the prices' },
];
const ALL_METHODS = ['cash', 'upi', 'card', 'paytm', 'phonepe', 'other'];
const decimal = (text) => text.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
const inRange = (text, max) => text !== '' && Number.isFinite(Number(text)) && Number(text) >= 0 && Number(text) <= max;

// Settings > POS & Devices: the printers, how payments are taken, and how a bill is worked out.
// Nothing secret is kept here: no payment-provider keys ever belong in the app.
// Someone who may only look sees the same settings as plain rows, so nobody types into them in vain.
export default function PosDevices() {
  const router = useRouter();
  const editable = useCan('settings.manage');
  const settings = useAuth((s) => s.restaurant?.settings) ?? {};
  const [form, setForm] = useState({
    kot_printer: settings.devices?.kot_printer ?? '',
    bill_printer: settings.devices?.bill_printer ?? '',
    upi_id: settings.devices?.upi_id ?? '',
    methods: settings.payment_methods ?? ALL_METHODS,
    rate: String(settings.tax?.rate ?? 5),
    mode: settings.tax?.mode ?? 'exclusive',
    split: settings.tax?.split !== false,
    service: String(settings.service_charge_pct ?? 0),
    round_off: settings.round_off !== false,
  });
  const [busy, setBusy] = useState(false);
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const problem = form.methods.length === 0 ? 'Keep at least one payment method' : !inRange(form.rate, 100) ? 'The tax rate is between 0 and 100' : !inRange(form.service, 30) ? 'The service charge is between 0 and 30 percent' : null;

  const save = async () => {
    setBusy(true);
    try {
      await api('/restaurant', {
        method: 'PATCH',
        body: {
          devices: { kot_printer: form.kot_printer, bill_printer: form.bill_printer, upi_id: form.upi_id },
          payment_methods: form.methods,
          tax: { rate: Number(form.rate), mode: form.mode, split: form.split },
          service_charge_pct: Number(form.service),
          round_off: form.round_off,
        },
      });
      toast('POS and device settings saved', { tone: 'success' });
      router.back();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  const half = Number(form.rate) / 2;
  const splitText = inRange(form.rate, 100) ? `The bill shows CGST ${half}% and SGST ${half}% instead of one tax line` : 'The bill shows two equal halves instead of one tax line';
  const accountant = <Notice icon="scale-balance" text="Check your tax rate, GSTIN and what is printed on bills with your accountant before real use." />;
  const devices = (
    <FormSection title="Connected devices" icon="cellphone-link">
      <Group>
        <ListRow left={<IconTile icon="cellphone-link" tone="success" />} title="Signed-in devices" sub="Who is signed in, and on which device, is under Staff" chevron onPress={() => router.push('/more/staff')} />
      </Group>
    </FormSection>
  );
  const value = (text) => <H tabular>{text}</H>;
  const onOff = (on) => <Chip tall label={on ? 'On' : 'Off'} tone={on ? 'success' : 'neutral'} />;

  if (!editable) {
    return (
      <Screen narrow header={<AppHeader title="POS & Devices" subtitle="Printers, payments, tax and billing" back />}>
        <View style={{ gap: 20 }}>
          <Notice icon="lock-outline" text="Only an admin can change these. You can see how the restaurant is set up." />
          <FormSection title="Printers" icon="printer-outline">
            <Group inset={54}>
              <ReadRow icon="printer-outline" label="Kitchen (KOT) printer" value={form.kot_printer} />
              <ReadRow icon="printer-outline" label="Bill / receipt printer" value={form.bill_printer} />
            </Group>
          </FormSection>
          <FormSection title="Payment methods" icon="cash-multiple">
            <Group inset={54}>
              {ALL_METHODS.filter((m) => form.methods.includes(m)).map((m) => (
                <ListRow key={m} low left={<Icon name={METHODS[m].icon} color="textSecondary" />} title={METHODS[m].label} right={<Icon name="check" size={20} color="success" />} />
              ))}
              <ReadRow icon="qrcode-scan" label="UPI ID shown when collecting by UPI" value={form.upi_id} />
            </Group>
          </FormSection>
          <FormSection title="Tax and billing" icon="percent-outline">
            <Group>
              <ListRow low title="GST rate" right={value(`${form.rate}%`)} />
              <ListRow low title="Menu prices" right={<Txt color="textSecondary">{TAX_MODES.find((m) => m.value === form.mode)?.label}</Txt>} />
              <ListRow low title="Show as CGST + SGST" sub={splitText} right={onOff(form.split)} />
              <ListRow low title="Service charge on dine-in bills" right={value(`${form.service}%`)} />
              <ListRow low title="Round the bill to the nearest rupee" sub="The difference is shown on the bill as Round off" right={onOff(form.round_off)} />
            </Group>
            {accountant}
          </FormSection>
          {devices}
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      narrow
      header={<AppHeader title="POS & Devices" subtitle="Printers, payments, tax and billing" back />}
      footer={
        <View>
          <Why>{problem}</Why>
          <Button title="Save Changes" disabled={!!problem} loading={busy} onPress={save} />
        </View>
      }
    >
      <View style={{ gap: 24 }}>
        <FormSection title="Printers" icon="printer-outline" text="Printing goes through this device’s own print dialog, so any printer set up on the phone or tablet works. The names here tell staff which one to pick.">
          <TextField label="Kitchen (KOT) printer" icon="printer-outline" value={form.kot_printer} onChangeText={(kot_printer) => set({ kot_printer })} placeholder="e.g. Kitchen thermal printer" autoCapitalize="sentences" maxLength={80} />
          <TextField label="Bill / receipt printer" icon="printer-outline" value={form.bill_printer} onChangeText={(bill_printer) => set({ bill_printer })} placeholder="e.g. Counter receipt printer" autoCapitalize="sentences" maxLength={80} />
        </FormSection>

        <FormSection title="Payment methods" icon="cash-multiple" text="The ways a bill can be paid. Staff confirm each payment themselves; a reference number can be noted.">
          <Group inset={56}>
            {ALL_METHODS.map((key) => (
              <Check key={key} left={<Icon name={METHODS[key].icon} color="textSecondary" />} label={METHODS[key].label} checked={form.methods.includes(key)} onChange={(on) => set({ methods: on ? [...form.methods, key] : form.methods.filter((m) => m !== key) })} />
            ))}
          </Group>
          <TextField label="UPI ID shown when collecting by UPI" optional icon="qrcode-scan" value={form.upi_id} onChangeText={(upi_id) => set({ upi_id })} placeholder="e.g. restaurant@upi" maxLength={80} />
        </FormSection>

        <FormSection title="Tax and billing" icon="percent-outline" text="Used for new orders from now on. Bills already made keep the tax they were made with. A dish can have its own rate under Menu.">
          <TextField label="GST rate (%)" icon="percent-outline" value={form.rate} onChangeText={(rate) => set({ rate: decimal(rate) })} keyboardType="decimal-pad" maxLength={5} error={inRange(form.rate, 100) ? undefined : 'The tax rate is between 0 and 100'} />
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            <Txt size={13} weight={600} style={{ paddingHorizontal: 4 }}>
              Menu prices
            </Txt>
            {TAX_MODES.map((m) => (
              <RadioCard key={m.value} title={m.label} selected={form.mode === m.value} onPress={() => set({ mode: m.value })} />
            ))}
          </View>
          <Group>
            <SwitchRow title="Show as CGST + SGST" text={splitText} value={form.split} onChange={(split) => set({ split })} />
            <SwitchRow title="Round the bill to the nearest rupee" text="The difference is shown on the bill as Round off" value={form.round_off} onChange={(round_off) => set({ round_off })} />
          </Group>
          <TextField label="Service charge on dine-in bills (%)" icon="percent-outline" value={form.service} onChangeText={(service) => set({ service: decimal(service) })} keyboardType="decimal-pad" maxLength={5} error={inRange(form.service, 30) ? undefined : 'The service charge is between 0 and 30 percent'} />
          {accountant}
        </FormSection>

        {devices}
      </View>
    </Screen>
  );
}
