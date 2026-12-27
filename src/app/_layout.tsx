import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '@/lib/theme';

export default function Layout() {
  const c = useTheme();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.ink,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'e-tymo' }} />
        <Stack.Screen name="word" options={{ title: '' }} />
        <Stack.Screen name="languages" options={{ title: 'Elegir idioma' }} />
        <Stack.Screen name="origins" options={{ title: 'Orígenes' }} />
        <Stack.Screen name="origin" options={{ title: '' }} />
      </Stack>
    </>
  );
}
