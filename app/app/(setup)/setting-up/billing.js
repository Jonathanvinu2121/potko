import { View } from 'react-native';
import { useTheme } from '../../../src/theme';
import { api } from '../../../src/lib/api';
import { GST, SERVICE, UPI, sampleBill } from '../../../src/lib/setup';
import { METHODS } from '../../../src/lib/orders';
import { money } from '../../../src/lib/format';
import { useSetup } from '../../../src/store/setup';
import { useMenuAdmin } from '../../../src/store/menu';
import { Block, StepPage, useStepDraft, useWide } from '../../../src/components/SetupPage';
import { Chips, Labelled, PickCard, SwitchCard } from '../../../src/components/DeskForm';
import { TextField } from '../../../src/components/TextField';
import { BillSummary } from '../../../src/components/BillSummary';
import { Icon } from '../../../src/components/Icon';
import { Small, Txt } from '../../../src/components/Txt';

const PAY = ['cash', 'upi', 'card', 'paytm', 'phonepe', 'other'];
const from = ({ restaurant: { settings } }) => ({
  rate: settings.tax.rate,
  mode: settings.tax.mode,
  service: settings.service_charge_pct,
  round: settings.round_off,
  methods: PAY.filter((m) => settings.payment_methods.includes(m)),
  upi: settings.devices.upi_id,
});

// Step 6: the tax on a bill, and how guests may pay. The bill beside it is worked out as a real one is.
export default function BillingStep() {
  const { data, form, set, changed, begin } = useStepDraft(from);
  const save = useSetup((s) => s.save);
  const wide = useWide();
  const half = wide ? { flex: 1, minWidth: 0 } : null;
  const { tax, devices } = data.restaurant.settings;
  const upi = form.methods.includes('upi');
  const upiBad = upi && !!form.upi.trim() && !UPI.test(form.upi.trim());
  // A rate set elsewhere that is none of the three stays a choice.
  const rates = GST.some((g) => g.value === tax.rate) ? GST : [...GST, { value: tax.rate, title: `GST ${tax.rate}%`, text: 'As set now' }];
  const charges = [...new Set([...SERVICE, form.service])].sort((a, b) => a - b);

  const onSave = async () => {
    await api('/restaurant', {
      method: 'PATCH',
      body: {
        tax: { rate: form.rate, mode: form.mode, split: tax.split },
        service_charge_pct: form.service,
        round_off: form.round,
        payment_methods: form.methods,
        devices: { ...devices, upi_id: upi ? form.upi.trim() : devices.upi_id },
      },
    });
    const now = await save('PATCH', '', { step: 'billing', state: 'done' });
    begin(from(now));
    return now;
  };

  return (
    <StepPage
      step="billing"
      sub="What is added to a bill, and how your guests pay it."
      changed={changed.length > 0}
      problem={!form.methods.length ? 'Choose at least one way to pay' : upiBad ? 'Check the UPI ID, for example restaurant@upi' : null}
      onSave={onSave}
    >
      <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: 28 } : { gap: 14 }}>
        <View style={wide ? { flex: 1, minWidth: 0, gap: 24 } : { gap: 14 }}>
          <Block bare={wide} title="Tax">
            <View accessibilityRole="radiogroup" accessibilityLabel="GST rate" style={{ gap: 10 }}>
              {rates.map((g) => (
                <PickCard key={g.value} glyph={g.value ? 'percent' : 'close'} title={g.title} text={g.text} on={form.rate === g.value} onPress={() => set({ rate: g.value })} />
              ))}
            </View>
            {form.rate > 0 ? (
              <Labelled label="The prices on your menu">
                <View accessibilityRole="radiogroup" accessibilityLabel="The prices on your menu" style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
                  <PickCard glyph="plus" title="Tax is added on top" text={`₹100 on the menu is ${money(Math.round(100 + form.rate))} on the bill`} on={form.mode === 'exclusive'} onPress={() => set({ mode: 'exclusive' })} style={half} />
                  <PickCard glyph="tag" title="Tax is already in the prices" text="₹100 on the menu is ₹100 on the bill" on={form.mode === 'inclusive'} onPress={() => set({ mode: 'inclusive' })} style={half} />
                </View>
              </Labelled>
            ) : null}
            <Labelled label="Service charge">
              <Chips label="Service charge" options={charges.map((n) => ({ value: n, label: n ? `${n}%` : 'None', said: n ? `${n} percent` : 'No service charge' }))} value={form.service} onChange={(service) => set({ service })} />
            </Labelled>
            <SwitchCard title="Round the bill to the nearest rupee" text="The difference is shown on the bill as Round off" value={form.round} onChange={(round) => set({ round })} />
          </Block>
          <Block bare={wide} title="How guests pay">
            <Chips multi label="Ways to pay" options={PAY.map((m) => ({ value: m, label: METHODS[m].label, left: <Icon name={METHODS[m].icon} size={18} color={form.methods.includes(m) ? 'orangeInk' : 'textSecondary'} /> }))} value={form.methods} onChange={(methods) => set({ methods: PAY.filter((m) => methods.includes(m)) })} />
            {upi ? (
              <TextField label="UPI ID" optional="shown as a QR code when collecting by UPI" icon="qrcode" value={form.upi} onChangeText={(text) => set({ upi: text.replace(/\s/g, '') })} placeholder="e.g. restaurant@upi" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={80} error={upiBad && /@./.test(form.upi) ? 'A UPI ID looks like restaurant@upi' : false} />
            ) : null}
          </Block>
        </View>
        <View style={wide ? { width: 320 } : null}>
          <Sample form={form} split={tax.split} />
        </View>
      </View>
      <Small>Check your tax rate, GSTIN and what is printed on bills with your accountant before real use.</Small>
    </StepPage>
  );
}

// A small bill with the restaurant's own dishes, once it has some.
function Sample({ form, split }) {
  const t = useTheme();
  const items = useMenuAdmin((s) => s.items);
  const own = items.filter((i) => i.price > 0).slice(0, 2);
  const lines = (own.length === 2 ? own : [{ name: 'Paneer Tikka', price: 280 }, { name: 'Butter Naan', price: 60 }]).map((d, i) => ({ name: d.name, price: d.price, qty: i + 1 }));
  return (
    <Block title="A bill with these settings" gap={12}>
      <View style={{ gap: 8 }}>
        {lines.map((l) => (
          <View key={l.name} style={{ flexDirection: 'row', gap: 12 }}>
            <Txt size={14} style={{ flex: 1, minWidth: 0 }}>{l.qty} × {l.name}</Txt>
            <Txt size={14} weight={600} tabular>{money(l.qty * l.price)}</Txt>
          </View>
        ))}
      </View>
      <View style={{ height: 1, backgroundColor: t.c.line }} />
      <BillSummary bill={sampleBill({ rate: form.rate, mode: form.mode, split, service: form.service, round: form.round }, lines)} totalLabel="Guest pays" />
    </Block>
  );
}
