import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { useAuth } from '../store/auth';
import { toast } from '../store/toast';
import { SHARES, shareText } from '../lib/share';
import { inviteText } from '../lib/setup';
import { codeWanted, joinLink, knowServer, showCode, useStart } from '../lib/start';
import { QrCode } from './QrCode';
import { Button } from './Button';
import { Small, Title, Txt } from './Txt';

// How the staff reach this restaurant on their own phones: its code, and where the server also serves the
// app, a QR code and a link that open it there. A server of one restaurant without either needs nothing.
export const useInvite = () => {
  const code = useAuth((s) => s.restaurant?.code);
  const server = useStart((s) => s.server);
  const wanted = useStart(codeWanted);
  const link = joinLink(server, code);
  // Whoever opens the app signed in has seen no first page, and nobody has asked the server yet.
  useEffect(() => {
    if (!server) knowServer();
  }, [server]);
  return code && (wanted || link) ? { code: wanted ? code : null, link } : null;
};

export async function hand(text, copied) {
  try {
    if ((await shareText(text)) === 'copied') toast(copied, { icon: 'check', tone: 'success' });
  } catch (err) {
    toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 6000 });
  }
}

export function InviteCard({ style }) {
  const t = useTheme();
  const name = useAuth((s) => s.restaurant?.name);
  const invite = useInvite();
  const [width, setWidth] = useState(0);
  if (!invite) return null;
  const { code, link } = invite;
  const beside = width >= 400;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[{ gap: 18, padding: 20, borderRadius: t.radius.hero, backgroundColor: t.c.card, flexDirection: beside ? 'row' : 'column', alignItems: beside ? 'center' : 'stretch' }, t.lift, t.outline, style]}>
      {link ? (
        <View style={{ alignItems: 'center' }}>
          <QrCode text={link} label={`QR code that opens ${name} on another phone`} size={136} pad={12} logo={32} radius={18} />
        </View>
      ) : null}
      <View style={{ flex: beside ? 1 : undefined, minWidth: 0, gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Title size={18} accessibilityRole="header">Let your staff in</Title>
          <Small>{!link ? 'They open POTKO on their phone, type this code once, and sign in with their Staff ID.' : code ? 'They scan this with their phone’s camera, or open POTKO and type the code. Then they sign in with their Staff ID.' : 'They scan this with their phone’s camera and sign in with their Staff ID.'}</Small>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          {code ? (
            <View accessible accessibilityLabel={`Restaurant code ${code.split('').join(' ')}`} style={{ gap: 0 }}>
              <Small>Restaurant code</Small>
              <Txt size={24} weight={700} tabular>{showCode(code)}</Txt>
            </View>
          ) : null}
          <Button title={SHARES ? 'Share' : link ? 'Copy the link' : 'Copy'} icon={SHARES ? 'share-variant-outline' : 'content-copy'} variant="secondary" small onPress={() => hand(inviteText({ restaurant: name, link, code }), 'Copied. Paste it into a message to your staff.')} style={{ flexGrow: 1, minWidth: 130 }} />
        </View>
      </View>
    </View>
  );
}
