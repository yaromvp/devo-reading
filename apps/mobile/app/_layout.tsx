import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { OfflineProvider } from '@/context/OfflineContext';
import { ThemeProvider, useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  configureNotificationRuntime,
  reconcileReminderWithProfile,
} from '@/services/notificationService';
import type { ThemeColors } from '@/theme/colors';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { session, profile, loading } = useAuth();
  const { colors, isDark, hydrated } = useTheme();
  const styles = useThemedStyles(createStyles);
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

  // Inicializar runtime de notificaciones locales una sola vez al montar
  useEffect(() => {
    void configureNotificationRuntime();
  }, []);

  // Abrir "Hoy" al tocar un recordatorio (tanto en segundo plano como en arranque frío)
  useEffect(() => {
    if (Platform.OS === 'web' || !session) return;

    let handled = false;
    Notifications.getLastNotificationResponseAsync()
      .then((lastResponse) => {
        if (handled || !lastResponse) return;
        const target = lastResponse.notification.request.content.data?.targetRoute;
        if (target === '/(tabs)') {
          handled = true;
          router.push('/(tabs)');
        }
      })
      .catch(() => undefined);

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = response.notification.request.content.data?.targetRoute;
      if (target === '/(tabs)') {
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
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen
          name="profile"
          options={{
            headerShown: true,
            title: 'Mi Perfil',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.primaryText,
            headerTitleStyle: { color: colors.textPrimary, fontWeight: '700' },
            headerBackTitle: 'Volver',
          }}
        />
        <Stack.Screen
          name="plan/[id]"
          options={{
            headerShown: true,
            title: 'Detalle del Plan',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.primaryText,
            headerTitleStyle: { color: colors.textPrimary, fontWeight: '700' },
            headerBackTitle: 'Planes',
          }}
        />
        <Stack.Screen name="reader" options={{ headerShown: false }} />
      </Stack>

      {(loading || isRedirecting || !hydrated) && (
        <View style={[StyleSheet.absoluteFill, styles.loadingOverlay]}>
          <Text style={styles.brand}>Reading Devo</Text>
          <ActivityIndicator size="large" color={colors.primaryText} />
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <OfflineProvider>
          <RootNavigator />
        </OfflineProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    loadingOverlay: {
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      zIndex: 100,
    },
    brand: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
