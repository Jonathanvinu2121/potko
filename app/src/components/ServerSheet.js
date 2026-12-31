import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { BUILT_IN, useServer, shortAddress, tidyAddress, checkServer, saveServer } from '../lib/server';
import { loadKnown } from '../lib/start';
import { toast } from '../store/toast';
import { BottomSheet } from './BottomSheet';
import { TextField } from './TextField';
import { Button } from './Button';
import { Icon } from './Icon';
import { Txt, Small } from './Txt';

// Lets the installed app be pointed at the POTKO server (the restaurant's laptop on Wi-Fi, or the
// online address). The address is only saved once a POTKO server has answered there.
export function ServerSheet({ visible, onClose, onSaved }) {
  const current = useServer((s) => s.url);
  const [text, setText] = useState(current);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (visible) {
      setText(current);
      setError(null);
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (value) => {
    const url = tidyAddress(value);
    if (!url) return setError('That does not look like an address. Example: 192.168.1.20:4000');
    setError(null);
    setChecking(true);
    const found = await checkServer(url);
    setChecking(false);
    if (!found) {
      return setError('No POTKO server answered there. Check the address, and that this device is on the same Wi-Fi as the server.');
    }
    await saveServer(url);
    await loadKnown(); // another server has other restaurants
    toast('Server address saved', { tone: 'success' });
    onSaved?.();
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Server address"
      subtitle="Where this app finds the POTKO server. Change it only when your manager or installer gives you a new address."
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Check and Save" loading={checking} disabled={!text.trim()} onPress={() => save(text)} />
          {current !== BUILT_IN ? <Button title="Use the address this app came with" variant="link" disabled={checking} onPress={() => save(BUILT_IN)} /> : null}
        </View>
      }
    >
      <TextField
        label="Server address"
        icon="server-network"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        placeholder="192.168.1.20:4000"
        keyboardType="url"
        error={error}
        hint={`Using now: ${current}`}
        onSubmitEditing={() => save(text)}
        returnKeyType="done"
      />
    </BottomSheet>
  );
}

// Which server this device talks to, and the way to change it. Small on purpose: it is set once,
// when the app is installed, and needed again only when the server has moved.
export function ServerLine({ onSaved, style }) {
  const t = useTheme();
  const url = useServer((s) => s.url);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Server address, ${shortAddress(url)}. Change`}
        style={({ pressed }) => [
          { alignSelf: 'center', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: t.radius.control, opacity: pressed ? 0.6 : 1 },
          style,
        ]}
      >
        <Icon name="server-network" size={16} color="textSecondary" />
        <Small numberOfLines={1} style={{ flexShrink: 1 }}>
          Server: {shortAddress(url)}
        </Small>
        <Txt size={13} weight={700}>
          Change
        </Txt>
      </Pressable>
      <ServerSheet visible={open} onClose={() => setOpen(false)} onSaved={onSaved} />
    </>
  );
}
