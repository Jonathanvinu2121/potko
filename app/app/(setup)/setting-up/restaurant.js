import { Image, View } from 'react-native';
import { useTheme } from '../../../src/theme';
import { api } from '../../../src/lib/api';
import { validGstin } from '../../../src/lib/gstin';
import { useAuth } from '../../../src/store/auth';
import { useSetup } from '../../../src/store/setup';
import { Block, StepPage, useStepDraft, useWide } from '../../../src/components/SetupPage';
import { TextField } from '../../../src/components/TextField';
import { PictureField } from '../../../src/components/PictureField';
import { pictureSource } from '../../../src/components/Picture';
import { Txt } from '../../../src/components/Txt';
import { Dash } from '../../../src/components/Card';

const from = ({ restaurant: { name, profile } }) => ({
  name,
  logo_image_id: profile.logo_image_id ?? null,
  phone: profile.phone ?? '',
  address: profile.address ?? '',
  gstin: profile.gstin ?? '',
});

// Step 1: what stands at the top of every bill.
export default function RestaurantStep() {
  const { form, set, changed, begin } = useStepDraft(from);
  const save = useSetup((s) => s.save);
  const wide = useWide();
  const gstinBad = !!form.gstin && !validGstin(form.gstin);

  const onSave = async () => {
    const { name, ...profile } = form;
    await api('/restaurant', { method: 'PATCH', body: { name: name.trim(), profile } });
    const now = await save('PATCH', '', { step: 'restaurant', state: 'done' });
    begin(from(now));
    return now;
  };

  return (
    <StepPage
      step="restaurant"
      sub="Guests read this at the top of their bill. Only the name is needed now."
      changed={changed.length > 0}
      problem={!form.name.trim() ? 'Enter the restaurant name' : gstinBad ? 'Check the GSTIN, or leave it empty for now' : null}
      onSave={onSave}
    >
      <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: 28 } : { gap: 14 }}>
        <View style={wide ? { flex: 1, minWidth: 0 } : null}>
          <Block bare>
            <TextField label="Restaurant name" icon="storefront-outline" value={form.name} onChangeText={(name) => set({ name })} autoCapitalize="words" maxLength={60} />
            <TextField label="Address" optional value={form.address} onChangeText={(address) => set({ address })} placeholder="Street, area, city, PIN" autoCapitalize="sentences" multiline maxLength={200} />
            <TextField label="Phone" optional icon="phone-outline" value={form.phone} onChangeText={(phone) => set({ phone })} placeholder="+91 98765 43210" keyboardType="phone-pad" maxLength={20} />
            <TextField
              label="GSTIN"
              optional="if you are registered"
              icon="file-document-outline"
              value={form.gstin}
              onChangeText={(gstin) => set({ gstin: gstin.replace(/\s+/g, '').toUpperCase() })}
              placeholder="e.g. 27AAPFU0939F1ZV"
              autoCapitalize="characters"
              maxLength={15}
              error={gstinBad && form.gstin.length === 15 ? 'This GSTIN does not check out. Copy it again from the GST certificate, one character at a time.' : false}
            />
            <PictureField imageId={form.logo_image_id} onChange={(logo_image_id) => set({ logo_image_id })} icon="storefront-outline" label="Logo (optional)" hint="Square PNG or JPG. Printed at the top of the bill." size={72} />
          </Block>
        </View>
        <View style={wide ? { width: 300 } : null}>
          <BillHead form={form} />
        </View>
      </View>
    </StepPage>
  );
}

// The head of a bill with these details, on paper: white in every theme.
function BillHead({ form }) {
  const t = useTheme();
  const me = useAuth((s) => s.user?.name) ?? '';
  const line = (text) => (text ? <Txt size={12} color="paperInk" center>{text}</Txt> : null);
  const row = (label, value) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={12} color="paperInk">{label}</Txt>
      <Txt size={12} color="paperInk" tabular>{value}</Txt>
    </View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="How the top of your bill will look" style={[{ gap: 8, paddingVertical: 22, paddingHorizontal: 20, borderRadius: t.radius.small, backgroundColor: t.c.paper }, t.edge]}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        {form.logo_image_id ? <Image source={pictureSource(form.logo_image_id)} accessibilityIgnoresInvertColors style={{ width: 56, height: 56, borderRadius: 10, marginBottom: 6 }} /> : null}
        <Txt size={17} weight={700} color="paperInk" center>{form.name.trim() || 'Your restaurant'}</Txt>
        {line(form.address.trim())}
        {line(form.phone.trim() && `Phone: ${form.phone.trim()}`)}
        {line(form.gstin && `GSTIN: ${form.gstin}`)}
      </View>
      <Dash />
      <View style={{ gap: 3 }}>
        {row('Bill no.', '#1')}
        {row('Table', 'T4')}
        {row('Served by', me.split(' ')[0])}
      </View>
      <Dash />
      <Txt size={12} color="paperInk" center>Your bill starts like this</Txt>
    </View>
  );
}
