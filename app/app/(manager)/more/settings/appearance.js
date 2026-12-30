import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../../../src/store/auth';
import { useSettings } from '../../../../src/store/settings';
import { toast } from '../../../../src/store/toast';
import { SettingsScreen, useAfterSave } from '../../../../src/components/SettingsScreen';
import { Small } from '../../../../src/components/Txt';
import { Button } from '../../../../src/components/Button';
import { Segmented } from '../../../../src/components/Segmented';
import { ThemePicker, AppearancePreview, FONT_SIZES, DENSITIES } from '../../../../src/components/ThemePicker';

// Settings > Appearance: theme, font size and layout density. (The app's colours are fixed.)
// Each choice is applied as it is tapped; Save Changes keeps it for this person on this device.
export default function Appearance() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const { fontSize, theme, density, preview } = useSettings();
  const [before, setBefore] = useState({ fontSize, theme, density });
  const afterSave = useAfterSave();
  const [saving, setSaving] = useState(false);
  const changes = [fontSize !== before.fontSize, theme !== before.theme, density !== before.density].filter(Boolean).length;

  const save = async () => {
    setSaving(true);
    try {
      await useSettings.getState().save(user.id);
      toast('Your look is saved', { tone: 'success' });
    } catch {
      toast('Could not save on this device. Your choices apply until you sign out.', { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
    }
    setSaving(false);
    setBefore({ fontSize, theme, density });
    afterSave();
  };
  const leave = () => {
    preview(before); // leaving without saving puts the old look back
    router.back();
  };

  return (
    <SettingsScreen
      title="Appearance"
      subtitle="Theme, text size and layout"
      onBack={leave}
      changes={changes}
      onRevert={() => preview(before)}
      action={{ title: 'Save Changes', disabled: !changes, loading: saving, onPress: save }}
    >
      <View style={{ gap: 20 }}>
        <ThemePicker value={theme} onChange={(v) => preview({ theme: v })} />
        <Segmented label="Text size" options={FONT_SIZES} value={fontSize} onChange={(v) => preview({ fontSize: v })} />
        <Segmented label="Layout density" options={DENSITIES} value={density} onChange={(v) => preview({ density: v })} />
        <View style={{ gap: 12 }}>
          <AppearancePreview detail="No onion · 12 min">
            <Button title="Send to Kitchen" icon="send-outline" small onPress={() => {}} />
          </AppearancePreview>
          <Small style={{ paddingHorizontal: 8 }}>These choices are yours on this device. The restaurant’s logo is set under Restaurant Profile.</Small>
        </View>
      </View>
    </SettingsScreen>
  );
}
