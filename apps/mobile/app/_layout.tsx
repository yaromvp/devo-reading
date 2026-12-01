import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { OfflineProvider } from '@/context/OfflineContext';
import {
  configureNotificationRuntime,
  reconcileReminderWithProfile,
} from '@/services/notificationService';
import { Colors } from '@/theme/colors';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const inAuthGroup = segments[0] === '(auth)';
  const isRedirecting = !loading && ((!session && !inAuthGroup) || (Boolean(session) && inAuthGroup));

  useEffect(() => {
    if (loading) return;

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [inAuthGroup, loading, router, session]);

  // Inicializar notificaciones locales y abrir "Hoy" al tocar un recordatorio
  useEffect(() => {
    void configureNotificationRuntime();

    if (Platform.OS === 'web') return;

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = response.notification.request.content.data?.targetRoute;
      if (target === '/(tabs)' && session) {
        router.push('/(tabs)');
      }
    });

    return () => {
      sub.remove();
    };
  }, [router, session]);

  // Reconciliar recordatorio programado con `profiles.daily_reminder_time` cuando carga el perfil
  useEffect(() => {
    if (!session || !profile) return;
    void reconcileReminderWithProfile(profile.daily_reminder_time);
  }, [profile?.daily_reminder_time, session]);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen
          name="profile"
          options={{
            headerShown: true,
            title: 'Mi Perfil',
            headerStyle: { backgroundColor: Colors.background },
            headerTintColor: Colors.primary,
            headerTitleStyle: { color: Colors.textPrimary, fontWeight: '700' },
            headerBackTitle: 'Volver',
          }}
        />
        <Stack.Screen
          name="plan/[id]"
          options={{
            headerShown: true,
            title: 'Detalle del Plan',
            headerStyle: { backgroundColor: Colors.background },
            headerTintColor: Colors.primary,
            headerTitleStyle: { color: Colors.textPrimary, fontWeight: '700' },
            headerBackTitle: 'Planes',
          }}
        />
        <Stack.Screen name="reader" options={{ headerShown: false }} />
      </Stack>

      {(loading || isRedirecting) && (
        <View style={[StyleSheet.absoluteFill, styles.loadingOverlay]}>
          <Text style={styles.brand}>Reading Devo</Text>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <OfflineProvider>
        <RootNavigator />
      </OfflineProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingOverlay: {
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    zIndex: 100,
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.primary,
  },
});
