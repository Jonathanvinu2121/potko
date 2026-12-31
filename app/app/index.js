import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTheme } from '../src/theme';
import { useAuth } from '../src/store/auth';
import { homeFor } from '../src/lib/roles';
import { whereToStart } from '../src/lib/start';

// The app's front door: signed-in people go to their role's home. Everyone else picks a role, or first
// their restaurant, where one server holds several (lib/start.js).
export default function Index() {
  const t = useTheme();
  const user = useAuth((s) => s.user);
  const [first, setFirst] = useState(null);
  useEffect(() => {
    let current = true;
    if (!user) whereToStart().then((page) => current && setFirst(page));
    return () => {
      current = false;
    };
  }, [user]);

  if (user) return <Redirect href={homeFor(user.role)} />;
  if (first) return <Redirect href={first} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.background }}>
      <ActivityIndicator size="large" color={t.c.primary} />
    </View>
  );
}
