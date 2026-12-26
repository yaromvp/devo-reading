import { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import {
  Rubik_600SemiBold,
  Rubik_700Bold,
} from '@expo-google-fonts/rubik';
import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FosiMascot } from '@/components/mascot/FosiMascot';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { MascotProvider } from '@/context/MascotContext';
import { OfflineProvider } from '@/context/OfflineContext';
import { ThemeProvider, useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  configureNotificationRuntime,
  reconcileReminderWithProfile,
} from '@/services/notificationService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export const unstable_settings = {
  anchor: 'index',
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
      router.replace('/');
    }
  }, [inAuthGroup, loading, router, session]);

  // Inicializar runtime de notificaciones locales una sola vez al montar
  useEffect(() => {
    void configureNotificationRuntime();
  }, []);

  // Modo inmersivo en Android: ocultar barra de navegación inferior del sistema
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const applyImmersiveNavBar = () => {
      try {
        NavigationBar.setHidden(true);
      } catch {
        // Ignorar en entornos sin soporte nativo de NavigationBar
      }
    };

    applyImmersiveNavBar();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        applyImmersiveNavBar();
      }
    });

    return () => {
      sub.remove();
    };
  }, []);

  // Abrir "Hoy" al tocar un recordatorio (tanto en segundo plano como en arranque frío)
  const sessionUserId = session?.user?.id ?? null;
  const lastHandledNotificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web' || !sessionUserId) return;

    let cancelled = false;
    Notifications.getLastNotificationResponseAsync()
      .then((lastResponse) => {
        if (cancelled || !lastResponse) return;
        const notifId = lastResponse.notification.request.identifier;
        if (lastHandledNotificationIdRef.current === notifId) return;
        const target = lastResponse.notification.request.content.data?.targetRoute;
        if (target === '/today' || target === '/(tabs)') {
          lastHandledNotificationIdRef.current = notifId;
          router.push('/today');
        }
      })
      .catch(() => undefined);

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const notifId = response.notification.request.identifier;
      const target = response.notification.request.content.data?.targetRoute;
      if (target === '/today' || target === '/(tabs)') {
        lastHandledNotificationIdRef.current = notifId;
        router.push('/today');
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [router, sessionUserId]);

  // Reconciliar recordatorio programado con `profiles.daily_reminder_time` cuando carga el perfil
  const dailyReminderTime = profile?.daily_reminder_time;
  const hasProfile = Boolean(profile);
  useEffect(() => {
    if (!sessionUserId || !hasProfile) return;
    void reconcileReminderWithProfile(dailyReminderTime);
  }, [dailyReminderTime, hasProfile, sessionUserId]);

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {Platform.OS === 'android' ? (
        <NavigationBar hidden style={isDark ? 'light' : 'dark'} />
      ) : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="today" />
        <Stack.Screen name="calendar" />
        <Stack.Screen name="plans" />
        <Stack.Screen name="yearly" />
        <Stack.Screen name="prayers" />
        <Stack.Screen name="community" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen
          name="profile"
          options={{
            headerShown: true,
            title: 'Perfil',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.primaryText,
            headerTitleStyle: {
              color: colors.textPrimary,
              fontFamily: Fonts.headingBold,
              fontWeight: '700',
            },
            headerShadowVisible: false,
            headerBackTitle: 'Inicio',
            headerRight: () => <ThemeToggleButton />,
          }}
        />
        <Stack.Screen
          name="plan/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen name="reader" options={{ headerShown: false }} />
      </Stack>

      {(loading || isRedirecting || !hydrated) && (
        <View style={[StyleSheet.absoluteFill, styles.loadingOverlay]}>
          <FosiMascot mood="morning" size={88} framed animated />
          <Text style={styles.brand}>Lumbrera</Text>
          <ActivityIndicator size="large" color={colors.primaryText} />
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Rubik_600SemiBold,
    Rubik_700Bold,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <OfflineProvider>
          <MascotProvider>
            <RootNavigator />
          </MascotProvider>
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
      fontFamily: Fonts.headingBold,
      fontSize: 28,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
