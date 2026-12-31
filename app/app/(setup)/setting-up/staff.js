import { useRef, useState } from 'react';
import { View } from 'react-native';
import { api } from '../../../src/lib/api';
import { HIRE, suggestId } from '../../../src/lib/setup';
import { ROLE_LABEL } from '../../../src/lib/roles';
import { LOGIN } from '../../../src/lib/staffForm';
import { hideKeyboard } from '../../../src/lib/keyboard';
import { useAskServer } from '../../../src/lib/useAskServer';
import { useAuth } from '../../../src/store/auth';
import { useSetup } from '../../../src/store/setup';
import { toast } from '../../../src/store/toast';
import { Block, SetupDialog, StepPage, useSetupData, useWide } from '../../../src/components/SetupPage';
import { Chips, Labelled, PickCard, Side } from '../../../src/components/DeskForm';
import { signInSheet } from '../../../src/components/SignIn';
import { TextField } from '../../../src/components/TextField';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { SheetButtons } from '../../../src/components/ConfirmSheet';
import { Avatar } from '../../../src/components/Picture';
import { Button } from '../../../src/components/Button';
import { ListRow } from '../../../src/components/Rows';
import { Pill } from '../../../src/components/Desk';
import { Small } from '../../../src/components/Txt';

const GLYPH = { waiter: 'cloche-base', chef: 'chef-hat', cashier: 'payments', manager: 'shield' };
const PLACE = { waiter: 'e.g. Maya', chef: 'e.g. Sanjay', cashier: 'e.g. Neha', manager: 'e.g. Rohan' };

// Step 5: the people. Each gets a Staff ID and a first password, which the server makes up and tells once.
export default function StaffStep() {
  const wide = useWide();
  const data = useSetupData();
  const { save, load } = useSetup();
  useAskServer(); // for the link and the QR code of the sign-in
  const me = useAuth((s) => s.user?.id);
  const [role, setRole] = useState('waiter');
  const [name, setName] = useState('');
  const [typedId, setTypedId] = useState(null); // null: the suggested one
  const [kitchens, setKitchens] = useState([]);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null); // { ask: person } | { made: { person, password } }

  const { people } = data;
  const id = typedId ?? suggestId(role, people);
  const choose = role === 'chef' && data.kitchens.length > 1;
  const cooksIn = kitchens.filter((k) => data.kitchens.some((x) => x.id === k));
  const problem = !name.trim() ? null : !LOGIN.test(id) ? 'A Staff ID has 3 or more letters or digits' : people.some((p) => p.login_id?.toLowerCase() === id.toLowerCase()) ? `${id} is taken. Choose another Staff ID.` : choose && !cooksIn.length ? 'Choose where this chef cooks' : null;

  const run = async (act) => {
    if (busy) return;
    setBusy(true);
    try {
      await act();
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
    } finally {
      setBusy(false);
    }
  };
  const add = () => run(async () => {
    hideKeyboard(); // the sheet that follows needs the room
    const terminals = role === 'chef' ? (choose ? cooksIn : data.kitchens.map((k) => k.id)) : undefined;
    const { user, password } = await api('/users', { method: 'POST', body: { name: name.trim(), role, login_id: id, terminals, make_password: true } });
    setSheet({ made: { person: user, password } });
    setName('');
    setTypedId(null);
    load();
  });
  const renew = () => run(async () => {
    const { user, password } = await api(`/users/${sheet.ask.id}`, { method: 'PATCH', body: { make_password: true } });
    setSheet({ made: { person: user, password } });
    load();
  });

  return (
    <StepPage
      step="staff"
      sub="Add the people who will use POTKO. Each signs in on their own phone with a Staff ID and a password."
      changed={!!name.trim()}
      problem={problem}
      first={name.trim() ? { title: `Add ${name.trim().split(' ')[0]}`, busy: busy && !sheet, onPress: add } : null}
      onSave={() => save('PATCH', '', { step: 'staff', state: 'done' })}
    >
      <Block title="Add a person">
        <View accessibilityRole="radiogroup" accessibilityLabel="Role">
          <Side cols={wide ? 4 : 2} gap={10}>
            {HIRE.map((h) => (
              <PickCard key={h.role} tall glyph={GLYPH[h.role]} title={ROLE_LABEL[h.role]} text={h.text} on={role === h.role} onPress={() => setRole(h.role)} style={{ flex: 1 }} />
            ))}
          </Side>
        </View>
        <View style={wide ? { flexDirection: 'row', gap: 16 } : { gap: 16 }}>
          <TextField label="Name" icon="account-outline" value={name} onChangeText={setName} placeholder={PLACE[role]} autoCapitalize="words" maxLength={60} editable={!busy} style={wide ? { flex: 1.4 } : null} />
          <TextField label="Staff ID" icon="badge-account-horizontal-outline" value={id} onChangeText={(text) => setTypedId(text.replace(/\s/g, ''))} onBlur={() => { if (!id) setTypedId(null); }} autoCapitalize="characters" maxLength={60} editable={!busy} style={wide ? { flex: 1 } : null} />
        </View>
        {choose ? (
          <Labelled label="Cooks in">
            <Chips multi label="Kitchens of this chef" options={data.kitchens.map((k) => ({ value: k.id, label: k.name }))} value={cooksIn} onChange={setKitchens} />
          </Labelled>
        ) : null}
        <Small style={{ paddingHorizontal: 4 }}>The first password is made for them. What a role may do can be changed under More, Staff.</Small>
      </Block>

      <Block title={people.length > 1 ? 'Who is here' : 'Only you so far'} gap={4}>
        <View>
          {people.map((p) => (
            <ListRow
              key={p.id}
              left={<Avatar name={p.name} role={p.role} size={40} />}
              title={p.id === me ? `${p.name} (you)` : p.name}
              sub={`${ROLE_LABEL[p.role]}, ${p.login_id}`}
              right={<Pill dot label={p.signed_in ? 'Signed in' : 'Not yet'} tone={p.signed_in ? 'success' : 'neutral'} />}
              label={p.id === me ? undefined : `${p.name}, ${ROLE_LABEL[p.role]}, ${p.login_id}, ${p.signed_in ? 'has signed in' : 'has not signed in yet'}. Make a new password`}
              onPress={p.id === me ? undefined : () => setSheet({ ask: p })}
              style={{ paddingHorizontal: 0 }}
            />
          ))}
        </View>
        {people.length > 1 ? <Small>Password lost? Tap the person to make a new one.</Small> : null}
      </Block>

      <PeopleSheet now={sheet} busy={busy} onRenew={renew} onClose={() => setSheet(null)} />
    </StepPage>
  );
}

// Asks before a password is made anew, and hands over a new sign-in. One sheet for both: a password is told
// once, so it stands in front wherever the page is scrolled to.
function PeopleSheet({ now, busy, onRenew, onClose }) {
  const last = useRef(now); // still said while the sheet goes away
  if (now) last.current = now;
  if (!last.current) return null;
  const { ask, made } = last.current;
  const words = made
    ? signInSheet({ ...made, onClose })
    : {
        title: `New password for ${ask.name}?`,
        subtitle: 'The old one stops working at once, and they are signed out everywhere.',
        footer: (
          <SheetButtons onCancel={onClose} disabled={busy}>
            <Button title="Make a new password" loading={busy} onPress={onRenew} />
          </SheetButtons>
        ),
      };
  return <SetupDialog><BottomSheet visible={!!now} onClose={busy ? () => {} : onClose} {...words} /></SetupDialog>;
}
