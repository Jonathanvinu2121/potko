// The sign-in of a new person, to hand over now. The password is told once, so it is always a sheet: it stands
// in front wherever the page behind it is scrolled to.
import { useRef } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { useAuth } from '../store/auth';
import { signInText } from '../lib/setup';
import { ROLE_LABEL } from '../lib/roles';
import { SHARES } from '../lib/share';
import { showCode } from '../lib/start';
import { hand, useInvite } from './InviteCard';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Txt } from './Txt';

const ONCE = 'Give them these now. The password is not shown again.';

//   person { name, role, login_id }
function Facts({ person, password }) {
  const t = useTheme();
  const invite = useInvite();
  const facts = [
    invite?.code && ['Restaurant code', showCode(invite.code)], // also beside a link: whoever opens the app by hand is asked for it
    ['Role', ROLE_LABEL[person.role]],
    ['Staff ID', person.login_id],
    ['Password', password],
  ].filter(Boolean);
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 32, rowGap: 12, padding: 18, borderRadius: t.radius.card, backgroundColor: t.c.fill }, t.outline]}>
      {facts.map(([label, value]) => (
        <View key={label} style={{ gap: 1 }}>
          <Txt size={12} weight={500} color="textSecondary">{label}</Txt>
          <Txt size={18} weight={700} selectable tabular>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

function Hand({ person, password, onClose }) {
  const restaurant = useAuth((s) => s.restaurant?.name);
  const invite = useInvite();
  const first = person.name.split(' ')[0];
  const send = () => hand(signInText({ restaurant, person, password, link: invite?.link, code: invite?.code }), `Copied. Paste it into a message to ${first}.`);
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button title="Done" label="Hide this sign-in" variant="secondary" onPress={onClose} style={{ paddingHorizontal: 22 }} />
      <Button title={SHARES ? `Send to ${first}` : 'Copy as a message'} icon={SHARES ? 'share-variant-outline' : 'content-copy'} onPress={send} style={{ flex: 1 }} />
    </View>
  );
}

// What a sheet says of it, for one that is open already (a password made anew).
export const signInSheet = ({ person, password, onClose }) => ({
  title: `${person.name} can sign in`,
  subtitle: ONCE,
  footer: <Hand person={person} password={password} onClose={onClose} />,
  children: <Facts person={person} password={password} />,
});

//   made  { person, password }, or null: closed
export function SignInSheet({ made, onClose }) {
  const last = useRef(made); // still said while the sheet goes away
  if (made) last.current = made;
  return last.current ? <BottomSheet visible={!!made} onClose={onClose} {...signInSheet({ ...last.current, onClose })} /> : null;
}
