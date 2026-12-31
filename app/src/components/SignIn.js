// The sign-in of a new person, to hand over now: the password is told once. In the set-up it is a card on
// the page, on the staff pages a sheet over the form.
import { useRef } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Enter } from '../theme/motion';
import { useAuth } from '../store/auth';
import { signInText } from '../lib/setup';
import { ROLE_LABEL } from '../lib/roles';
import { SHARES } from '../lib/share';
import { showCode } from '../lib/start';
import { hand, useInvite } from './InviteCard';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Glyph } from './Glyph';
import { Small, Title, Txt } from './Txt';

const ONCE = 'Give them these now. The password is not shown again.';

//   person { name, role, login_id };  ink  the colour of the small words
function Facts({ person, password, ink }) {
  const invite = useInvite();
  const facts = [
    invite?.code && ['Restaurant code', showCode(invite.code)], // also beside a link: whoever opens the app by hand is asked for it
    ['Role', ROLE_LABEL[person.role]],
    ['Staff ID', person.login_id],
    ['Password', password],
  ].filter(Boolean);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 32, rowGap: 12 }}>
      {facts.map(([label, value]) => (
        <View key={label} style={{ gap: 1 }}>
          <Txt size={12} weight={500} color={ink}>{label}</Txt>
          <Txt size={18} weight={700} selectable tabular>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

function Hand({ person, password, small, onClose }) {
  const restaurant = useAuth((s) => s.restaurant?.name);
  const invite = useInvite();
  const first = person.name.split(' ')[0];
  const send = () => hand(signInText({ restaurant, person, password, link: invite?.link, code: invite?.code }), `Copied. Paste it into a message to ${first}.`);
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button title="Done" label="Hide this sign-in" variant="secondary" small={small} onPress={onClose} style={{ paddingHorizontal: 22 }} />
      <Button title={SHARES ? `Send to ${first}` : 'Copy as a message'} icon={SHARES ? 'share-variant-outline' : 'content-copy'} small={small} onPress={send} style={{ flex: 1 }} />
    </View>
  );
}

export function SignInCard({ person, password, onClose }) {
  const t = useTheme();
  return (
    <Enter from="below" duration={260}>
      <View accessibilityLiveRegion="polite" style={[{ gap: 16, padding: 18, borderRadius: t.radius.big, backgroundColor: t.c.successTint }, t.outline]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
            <Glyph name="check" size={20} color="onSolid" stroke={2.6} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Title size={17} accessibilityRole="header">{person.name} can sign in</Title>
            <Small color="successText">{ONCE}</Small>
          </View>
        </View>
        <Facts person={person} password={password} ink="successText" />
        <Hand person={person} password={password} small onClose={onClose} />
      </View>
    </Enter>
  );
}

function Sheet({ person, password }) {
  const t = useTheme();
  return (
    <View style={[{ padding: 18, borderRadius: t.radius.card, backgroundColor: t.c.fill }, t.outline]}>
      <Facts person={person} password={password} ink="textSecondary" />
    </View>
  );
}
// What a sheet says of it, for one that is open already (a password made anew).
export const signInSheet = ({ person, password, onClose }) => ({
  title: `${person.name} can sign in`,
  subtitle: ONCE,
  footer: <Hand person={person} password={password} onClose={onClose} />,
  children: <Sheet person={person} password={password} />,
});

//   made  { person, password }, or null: closed
export function SignInSheet({ made, onClose }) {
  const last = useRef(made); // still said while the sheet goes away
  if (made) last.current = made;
  return last.current ? <BottomSheet visible={!!made} onClose={onClose} {...signInSheet({ ...last.current, onClose })} /> : null;
}
