import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { pickAndUploadPicture } from '../lib/files';
import { toast } from '../store/toast';
import { Txt, H, Small } from './Txt';
import { Icon } from './Icon';
import { Picture, Avatar } from './Picture';

// A picture that can be chosen from the phone: a dish, a category, an area, a person, the logo.
// The picture is optional everywhere. onChange receives the saved picture's id, or null to remove it.
//   round  shows it as a person's photo
export function PictureField({ imageId, onChange, icon = 'image-outline', label = 'Add Image (optional)', hint = 'Tap to choose a picture', round, name, role, size = 76 }) {
  const t = useTheme();
  const surface = useSurface();
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    setBusy(true);
    try {
      const id = await pickAndUploadPicture({ size: round ? 320 : 512 });
      if (id) onChange(id);
    } catch (err) {
      toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 4 }}>
      <Pressable onPress={choose} disabled={busy} accessibilityRole="button" accessibilityLabel={imageId ? 'Change picture' : label} style={({ pressed }) => ({ opacity: busy ? 0.5 : pressed ? 0.7 : 1 })}>
        {round ? <Avatar name={name} imageId={imageId} role={role} size={size} /> : <Picture imageId={imageId} icon={icon} size={size} tone="plain" />}
        <View style={{ position: 'absolute', right: -5, bottom: -5, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.ink, borderWidth: 3, borderColor: surface === 'card' ? t.c.card : t.c.background }}>
          <Icon name="camera-outline" size={14} color="onInk" />
        </View>
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* The words open the picker too: they read like a button. */}
        <Pressable onPress={choose} disabled={busy} accessible={false} tabIndex={-1} focusable={false}>
          <H>{busy ? 'Saving picture…' : imageId ? 'Change picture' : label}</H>
          <Small>{hint}</Small>
        </Pressable>
        {imageId && !busy ? (
          <Pressable onPress={() => onChange(null)} accessibilityRole="button" accessibilityLabel="Remove picture" style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 16, opacity: pressed ? 0.6 : 1 })}>
            <Txt weight={600} color="error">
              Remove
            </Txt>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
