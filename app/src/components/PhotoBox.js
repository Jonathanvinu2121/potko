import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { pickAndUploadPicture } from '../lib/files';
import { toast } from '../store/toast';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { Avatar, Picture } from './Picture';
import { DeskLink } from './Desk';

// A picture in one of the office's forms: a dashed square until there is one, then the picture itself.
//   round  a person's photo, with their letters until then
export function PhotoBox({ imageId, onChange, title, text, round, name, role, size = round ? 64 : 104 }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const what = round ? ['photo', name?.trim()].filter(Boolean).join(' of ') : title.toLowerCase(); // as it is said aloud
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <Press onPress={choose} disabled={busy} accessibilityRole="button" accessibilityLabel={imageId ? `Change the ${what}` : `Add a ${what}`} style={{ opacity: busy ? 0.5 : 1 }}>
        {({ hovered }) =>
          round ? (
            <>
              <Avatar name={name} imageId={imageId} role={role} size={size} />
              <View style={{ position: 'absolute', right: -3, bottom: -1, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.c.card, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.ink }}>
                <Glyph name="camera" size={13} color="onInk" />
              </View>
            </>
          ) : imageId ? (
            <Picture imageId={imageId} size={size} radius={20} />
          ) : (
            <View style={{ width: size, height: size, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: hovered ? t.c.textSecondary : t.c.chair, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: t.c.background }}>
              <Glyph name="image" size={20} color="textSecondary" />
              <Txt size={12} weight={600} color="textMid">Add photo</Txt>
            </View>
          )
        }
      </Press>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt size={14} weight={600}>{busy ? 'Saving picture…' : title}</Txt>
        <Txt size={13} weight={500} color="textSecondary">{text}</Txt>
        {imageId && !busy ? <View style={{ alignSelf: 'flex-start', paddingTop: 4 }}><DeskLink title="Remove" label={`Remove the ${what}`} tone="errorText" onPress={() => onChange(null)} /></View> : null}
      </View>
    </View>
  );
}
