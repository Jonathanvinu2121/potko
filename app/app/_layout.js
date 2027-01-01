import { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from '@expo-google-fonts/plus-jakarta-sans/useFonts';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_400Regular_Italic } from '@expo-google-fonts/plus-jakarta-sans/400Regular_Italic';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '../src/theme';
import { palettes } from '../src/theme/tokens';
import { useAuth } from '../src/store/auth';
import { ToastHost, stepAside } from '../src/components/Toast';
import { FullScreen } from '../src/components/FullScreen';
import { WebPolish } from '../src/theme/motion';
import { useWebKeyboardFit } from '../src/lib/keyboard';

// Shown by Expo Router if a screen throws while drawing. It uses the plain light palette and no
// app components, so it still works when the thing that broke is one of those.
export function ErrorBoundary({ error, retry }) {
  const c = palettes.light;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 40, backgroundColor: c.background }}>
      <View style={{ width: 92, height: 92, borderRadius: 46, marginBottom: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}>
        <View style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: c.fill2, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 36, height: 7, borderRadius: 4, backgroundColor: c.primary, transform: [{ rotate: '-18deg' }] }} />
        </View>
      </View>
      <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: c.text, textAlign: 'center' }}>Something went wrong on this screen</Text>
      <Text style={{ fontSize: 15, lineHeight: 22, color: c.textSecondary, textAlign: 'center', maxWidth: 420 }}>
        Nothing was lost: orders are saved on the server. Try again, and tell your manager if it keeps happening.
      </Text>
      <Text style={{ fontSize: 13, lineHeight: 18, color: c.hint, textAlign: 'center', maxWidth: 420 }}>{String(error?.message || '')}</Text>
      <Pressable
        onPress={retry}
        accessibilityRole="button"
        style={{ minHeight: 56, minWidth: 220, marginTop: 14, paddingHorizontal: 24, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary }}
      >
        <Text style={{ fontSize: 17, fontWeight: '600', color: c.onPrimary }}>Try again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const t = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_400Regular_Italic,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
  });
  // The icons too, though nothing waits for them. A font that is added later makes a browser load all
  // the others again: at the first message with an icon every word would jump.
  useFonts(MaterialCommunityIcons.font);
  const ready = useAuth((s) => s.ready);
  // In a phone browser: the page gets shorter when the keyboard opens, so buttons stay above it.
  useWebKeyboardFit();

  useEffect(() => {
    useAuth.getState().restore();
  }, []);

  // Wait for the font and for the saved login to be checked, so no screen flashes in the wrong state.
  if ((!fontsLoaded && !fontError) || !ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.background }}>
        <ActivityIndicator size="large" color={t.c.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* The first touch anywhere moves a plain message out of the way (it does not take the touch). */}
      <View style={{ flex: 1 }} onTouchStart={stepAside} onPointerDown={stepAside}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.background } }} />
      </View>
      <FullScreen />
      <ToastHost />
      <WebPolish primary={t.c.primary} over={t.c.background} edge={t.outline ? t.c.cardLine : t.c.chair} />
    </SafeAreaProvider>
  );
}
