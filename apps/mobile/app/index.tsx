import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  calculateActiveStreakStatus,
  calculateCanonOverview,
  calculatePrayerStats,
  formatCompactDateLabel,
  getLocalDateString,
  type ActivePlanDailyState,
} from '@reading-devo/shared';
import { HomeSectionCard } from '@/components/home/HomeSectionCard';
import { FosiFloatingSpeechBubble } from '@/components/mascot/FosiFloatingSpeechBubble';
import { FosiMascot } from '@/components/mascot/FosiMascot';
import { HomeSpotlightTour } from '@/components/onboarding/HomeSpotlightTour';
import type {
  OnboardingTourTargetKey,
  SpotlightRect,
} from '@/components/onboarding/tourSteps';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { ProfileHeaderButton } from '@/components/profile/ProfileHeaderButton';
import { StreakPill } from '@/components/ui/StreakPill';
import { useAuth } from '@/context/AuthContext';
import { useMascot } from '@/context/MascotContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { fetchUserReadingDatesForStreak } from '@/services/calendarService';
import { fetchAllUserCanonLogs } from '@/services/canonService';
import { fetchMyUnreadEncouragements } from '@/services/groupService';
import {
  consumeOnboardingTourReplay,
  hasCompletedOnboardingTour,
  markOnboardingTourCompleted,
} from '@/services/onboardingTourService';
import { fetchActivePlansWithCurrentDay } from '@/services/planService';
import { fetchPrayerRequests } from '@/services/prayerService';
import { fetchDailyLogsByDate } from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface HubSummary {
  todayChaptersCount: number;
  streakDays: number;
  activePlansCount: number;
  primaryPlanDay: number | null;
  biblePercent: number | null;
  completedBooksCount: number | null;
  activePrayersCount: number | null;
  unreadEncouragementsCount: number;
}

const INITIAL_SUMMARY: HubSummary = {
  todayChaptersCount: 0,
  streakDays: 0,
  activePlansCount: 0,
  primaryPlanDay: null,
  biblePercent: null,
  completedBooksCount: null,
  activePrayersCount: null,
  unreadEncouragementsCount: 0,
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function getFirstName(fullName?: string | null): string | null {
  const trimmed = fullName?.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0] ?? null;
}

const FOSI_BUBBLE_AUTO_HIDE_MS = 5500;
let hasAutoShownFosiBubble = false;

/**
 * Vista Inicial (Hub 2×3) post-login de Lumbrera.
 * Reemplaza la barra de navegación inferior con un tablero cálido, limpio y con micro-indicadores en vivo.
 */
export default function HomeHubScreen() {
  const { user, profile } = useAuth();
  const { mood, moodMeta, initialized: mascotInitialized } = useMascot();
  const { syncVersion } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { height: viewportHeight } = useWindowDimensions();
  const userId = user?.id ?? null;

  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const [summary, setSummary] = useState<HubSummary>(INITIAL_SUMMARY);
  const [refreshing, setRefreshing] = useState(false);
  const [fosiBubbleVisible, setFosiBubbleVisible] = useState(false);
  const [tourVisible, setTourVisible] = useState(false);
  const [tourResolved, setTourResolved] = useState(false);
  const requestSeqRef = useRef(0);
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const targetRefs = useRef<
    Partial<Record<OnboardingTourTargetKey, ComponentRef<typeof View> | null>>
  >({});

  const registerTargetRef = useCallback(
    (key: OnboardingTourTargetKey) => (node: ComponentRef<typeof View> | null) => {
      targetRefs.current[key] = node;
    },
    []
  );

  const measureTourTarget = useCallback(
    (key: OnboardingTourTargetKey): Promise<SpotlightRect | null> => {
      return new Promise((resolve) => {
        const node = targetRefs.current[key];
        if (!node || typeof node.measureInWindow !== 'function') {
          resolve(null);
          return;
        }
        node.measureInWindow((x: number, y: number, width: number, height: number) => {
          if (width > 0 && height > 0) {
            resolve({ x, y, width, height });
          } else {
            resolve(null);
          }
        });
      });
    },
    []
  );

  const ensureTourTargetVisible = useCallback(
    async (key: OnboardingTourTargetKey): Promise<void> => {
      if (key === 'fosi' || key === 'profile') {
        if (scrollYRef.current > 4) {
          scrollViewRef.current?.scrollTo({ y: 0, animated: true });
          await new Promise((r) => setTimeout(r, 220));
        }
        return;
      }

      const rect = await measureTourTarget(key);
      if (!rect) return;
      const topSafe = 72;
      const bottomSafe = viewportHeight - 108;
      if (rect.y < topSafe || rect.y + rect.height > bottomSafe) {
        const nextY = Math.max(0, scrollYRef.current + rect.y - 110);
        scrollViewRef.current?.scrollTo({ y: nextY, animated: true });
        await new Promise((r) => setTimeout(r, 240));
      }
    },
    [measureTourTarget, viewportHeight]
  );

  const clearBubbleTimer = useCallback(() => {
    if (bubbleTimerRef.current) {
      clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
  }, []);

  const hideFosiBubble = useCallback(() => {
    clearBubbleTimer();
    setFosiBubbleVisible(false);
  }, [clearBubbleTimer]);

  const showFosiBubble = useCallback(() => {
    clearBubbleTimer();
    setFosiBubbleVisible(true);
    bubbleTimerRef.current = setTimeout(() => {
      setFosiBubbleVisible(false);
      bubbleTimerRef.current = null;
    }, FOSI_BUBBLE_AUTO_HIDE_MS);
  }, [clearBubbleTimer]);

  useEffect(() => {
    return () => {
      clearBubbleTimer();
    };
  }, [clearBubbleTimer]);

  // Evaluar si corresponde mostrar el recorrido Spotlight en el primer inicio de sesión
  useEffect(() => {
    if (!userId) {
      setTourVisible(false);
      setTourResolved(false);
      return;
    }

    let active = true;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    setTourResolved(false);

    void hasCompletedOnboardingTour(userId).then((completed) => {
      if (!active) return;
      if (!completed) {
        hideFosiBubble();
        openTimer = setTimeout(() => {
          if (!active) return;
          setTourVisible(true);
          setTourResolved(true);
        }, 280);
      } else {
        setTourResolved(true);
      }
    });

    return () => {
      active = false;
      if (openTimer) clearTimeout(openTimer);
    };
  }, [hideFosiBubble, userId]);

  const handleCloseTour = useCallback(
    (action: 'skip' | 'stay' | 'go_today') => {
      setTourVisible(false);
      if (userId) {
        void markOnboardingTourCompleted(userId);
      }
      if (action === 'go_today') {
        router.push('/today');
      }
    },
    [router, userId]
  );

  // Mostrar el globo flotante de Fósi una sola vez por sesión (sin chocar con el recorrido inicial)
  useEffect(() => {
    if (!userId) {
      hasAutoShownFosiBubble = false;
      hideFosiBubble();
      return;
    }
    if (!mascotInitialized || !tourResolved || tourVisible || hasAutoShownFosiBubble) return;
    hasAutoShownFosiBubble = true;
    showFosiBubble();
  }, [hideFosiBubble, mascotInitialized, showFosiBubble, tourResolved, tourVisible, userId]);

  const loadHubSummary = useCallback(
    async (isRefresh = false) => {
      const freshToday = getLocalDateString();
      setTodayIso(freshToday);

      if (!userId) {
        setSummary(INITIAL_SUMMARY);
        setRefreshing(false);
        return;
      }

      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      }

      try {
        const [
          todayLogsResult,
          streakResult,
          plansResult,
          canonResult,
          prayersResult,
          encouragementsResult,
        ] = await Promise.allSettled([
          fetchDailyLogsByDate(userId, freshToday),
          fetchUserReadingDatesForStreak(userId),
          fetchActivePlansWithCurrentDay(userId),
          fetchAllUserCanonLogs(userId),
          fetchPrayerRequests(userId),
          fetchMyUnreadEncouragements(10),
        ]);

        if (seq !== requestSeqRef.current) return;

        setSummary((prev) => {
          const next: HubSummary = { ...prev };

          if (todayLogsResult.status === 'fulfilled' && !todayLogsResult.value.error) {
            next.todayChaptersCount = todayLogsResult.value.data?.length ?? 0;
          }

          if (streakResult.status === 'fulfilled' && !streakResult.value.error) {
            const streakStatus = calculateActiveStreakStatus(
              streakResult.value.dates,
              freshToday
            );
            next.streakDays = streakStatus.currentStreak;
          }

          if (plansResult.status === 'fulfilled' && !plansResult.value.error) {
            const activePlans: ActivePlanDailyState[] = plansResult.value.data ?? [];
            next.activePlansCount = activePlans.length;
            next.primaryPlanDay = activePlans[0]?.enrollment.current_day ?? null;
          }

          if (canonResult.status === 'fulfilled' && !canonResult.value.error) {
            const overview = calculateCanonOverview(canonResult.value.logs, freshToday);
            next.biblePercent = Math.round(overview.overallPercentage);
            next.completedBooksCount = overview.books.filter(
              (b) => b.totalChapters > 0 && b.completedChapters >= b.totalChapters
            ).length;
          }

          if (prayersResult.status === 'fulfilled' && !prayersResult.value.error) {
            const stats = calculatePrayerStats(prayersResult.value.data);
            next.activePrayersCount = stats.active;
          }

          if (
            encouragementsResult.status === 'fulfilled' &&
            !encouragementsResult.value.error
          ) {
            next.unreadEncouragementsCount = encouragementsResult.value.data.length;
          }

          return next;
        });
      } finally {
        if (seq === requestSeqRef.current) {
          setRefreshing(false);
        }
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadHubSummary(false);

      if (userId && consumeOnboardingTourReplay()) {
        hideFosiBubble();
        scrollViewRef.current?.scrollTo({ y: 0, animated: false });
        const timer = setTimeout(() => {
          setTourResolved(true);
          setTourVisible(true);
        }, 180);
        return () => clearTimeout(timer);
      }
      return undefined;
    }, [hideFosiBubble, loadHubSummary, userId])
  );

  useEffect(() => {
    if (syncVersion > 0) {
      void loadHubSummary(false);
    }
  }, [loadHubSummary, syncVersion]);

  const greetingText = useMemo(() => {
    const base = getTimeGreeting();
    const firstName = getFirstName(profile?.full_name);
    return firstName ? `${base}, ${firstName}` : base;
  }, [profile?.full_name]);

  const todaySubtitle = useMemo(() => {
    if (summary.todayChaptersCount > 0) {
      return summary.todayChaptersCount === 1
        ? '1 lectura hoy'
        : `${summary.todayChaptersCount} lecturas hoy`;
    }
    if (summary.primaryPlanDay) {
      return `Día ${summary.primaryPlanDay} de tu plan`;
    }
    return 'Tu devocional diario';
  }, [summary.primaryPlanDay, summary.todayChaptersCount]);

  const calendarSubtitle = useMemo(() => {
    if (summary.streakDays > 0) {
      return summary.streakDays === 1
        ? 'Racha de 1 día'
        : `Racha de ${summary.streakDays} días`;
    }
    return 'Tu ritmo mensual';
  }, [summary.streakDays]);

  const plansSubtitle = useMemo(() => {
    if (summary.activePlansCount > 0) {
      return summary.activePlansCount === 1
        ? '1 plan activo'
        : `${summary.activePlansCount} planes activos`;
    }
    return 'Explorar catálogo';
  }, [summary.activePlansCount]);

  const bibleSubtitle = useMemo(() => {
    if (summary.biblePercent === null) return 'Los 66 libros';
    if (summary.completedBooksCount && summary.completedBooksCount > 0) {
      return `${summary.biblePercent}% · ${summary.completedBooksCount}/66 libros`;
    }
    return `${summary.biblePercent}% completado`;
  }, [summary.biblePercent, summary.completedBooksCount]);

  const prayersSubtitle = useMemo(() => {
    if (summary.activePrayersCount === null || summary.activePrayersCount === 0) {
      return 'Cuaderno privado';
    }
    return summary.activePrayersCount === 1
      ? '1 petición activa'
      : `${summary.activePrayersCount} peticiones activas`;
  }, [summary.activePrayersCount]);

  const communitySubtitle = useMemo(() => {
    if (summary.unreadEncouragementsCount > 0) {
      return summary.unreadEncouragementsCount === 1
        ? '1 ánimo nuevo'
        : `${summary.unreadEncouragementsCount} ánimos nuevos`;
    }
    return 'Tus grupos';
  }, [summary.unreadEncouragementsCount]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.screenWrap}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          onScrollBeginDrag={hideFosiBubble}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadHubSummary(true)}
              tintColor={colors.primaryText}
              colors={[colors.primaryText]}
            />
          }
        >
          {/* Barra superior de marca y controles rápidos */}
          <View style={styles.topBar}>
            <View style={styles.brandGroup}>
              <View ref={registerTargetRef('fosi')} collapsable={false}>
                <Pressable
                  onPress={() => {
                    if (fosiBubbleVisible) {
                      hideFosiBubble();
                    } else {
                      showFosiBubble();
                    }
                  }}
                  style={({ pressed }) => [pressed && styles.fosiTapPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Fósi: ${moodMeta.label}. Toca para ver su mensaje`}
                >
                  <FosiMascot mood={mood} size={40} framed animated />
                </Pressable>
              </View>
              <View>
                <Text style={styles.brandName}>Lumbrera</Text>
                <Text style={styles.dateCaption}>{formatCompactDateLabel(todayIso)}</Text>
              </View>
            </View>

            <View style={styles.topActions}>
              <StreakPill
                days={summary.streakDays}
                onPress={() => router.push('/calendar')}
              />
              <View ref={registerTargetRef('profile')} collapsable={false}>
                <ProfileHeaderButton compact />
              </View>
            </View>
          </View>

          <OfflineStatusBanner />

          {/* Saludo cálido */}
          <View style={styles.greetingBlock}>
            <Text style={styles.greetingTitle} numberOfLines={2}>
              {greetingText}
            </Text>
            <Text style={styles.greetingHint}>
              {summary.todayChaptersCount > 0
                ? '¡Buen ritmo hoy! Elige a dónde quieres ir.'
                : '¿Por dónde comenzamos tu tiempo con la Palabra?'}
            </Text>
          </View>

          {/* Grilla simétrica 2×3 */}
          <View style={styles.grid}>
            <View style={styles.gridRow}>
              <View ref={registerTargetRef('today')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="today"
                  title="Hoy"
                  subtitle={todaySubtitle}
                  badgeText={summary.todayChaptersCount > 0 ? 'Al día ✓' : null}
                  badgeTone="primary"
                  onPress={() => router.push('/today')}
                />
              </View>
              <View ref={registerTargetRef('calendar')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="calendar"
                  title="Calendario"
                  subtitle={calendarSubtitle}
                  onPress={() => router.push('/calendar')}
                />
              </View>
            </View>

            <View style={styles.gridRow}>
              <View ref={registerTargetRef('plans')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="plans"
                  title="Planes"
                  subtitle={plansSubtitle}
                  onPress={() => router.push('/plans')}
                />
              </View>
              <View ref={registerTargetRef('bible')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="bible"
                  title="Biblia"
                  subtitle={bibleSubtitle}
                  onPress={() => router.push('/yearly')}
                />
              </View>
            </View>

            <View style={styles.gridRow}>
              <View ref={registerTargetRef('prayers')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="prayers"
                  title="Oración"
                  subtitle={prayersSubtitle}
                  onPress={() => router.push('/prayers')}
                />
              </View>
              <View ref={registerTargetRef('community')} collapsable={false} style={styles.cardSlot}>
                <HomeSectionCard
                  section="community"
                  title="Comunidad"
                  subtitle={communitySubtitle}
                  badgeText={
                    summary.unreadEncouragementsCount > 0
                      ? `${summary.unreadEncouragementsCount} nuevo${summary.unreadEncouragementsCount === 1 ? '' : 's'}`
                      : null
                  }
                  badgeTone="accent"
                  onPress={() => router.push('/community')}
                />
              </View>
            </View>
          </View>

          {/* Cierre inspiracional de marca */}
          <View style={styles.footerVerse}>
            <Text style={styles.verseText}>
              {'«Lámpara es a mis pies tu palabra,\ny lumbrera a mi camino.»'}
            </Text>
            <Text style={styles.verseRef}>Salmos 119:105</Text>
          </View>
        </ScrollView>

        {fosiBubbleVisible ? (
          <Pressable
            style={[StyleSheet.absoluteFill, styles.bubbleDismissBackdrop]}
            onPress={hideFosiBubble}
            accessibilityLabel="Cerrar mensaje de Fósi"
          />
        ) : null}

        <FosiFloatingSpeechBubble
          visible={fosiBubbleVisible && !tourVisible}
          onDismiss={hideFosiBubble}
          onPressAction={() => {
            hideFosiBubble();
            router.push('/today');
          }}
        />

        <HomeSpotlightTour
          visible={tourVisible}
          measureTarget={measureTourTarget}
          ensureTargetVisible={ensureTourTargetVisible}
          onSkip={() => handleCloseTour('skip')}
          onFinish={(action) => handleCloseTour(action)}
        />
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    screenWrap: {
      flex: 1,
      position: 'relative',
    },
    bubbleDismissBackdrop: {
      zIndex: 30,
    },
    fosiTapPressed: {
      opacity: 0.82,
      transform: [{ scale: 0.96 }],
    },
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 28,
      gap: 20,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    brandGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexShrink: 1,
    },
    brandName: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      fontWeight: '700',
      color: colors.primaryText,
      lineHeight: 21,
    },
    dateCaption: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
      textTransform: 'capitalize',
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    greetingBlock: {
      gap: 4,
      paddingTop: 2,
    },
    greetingTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 26,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    greetingHint: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    grid: {
      gap: 14,
    },
    gridRow: {
      flexDirection: 'row',
      gap: 14,
    },
    cardSlot: {
      flex: 1,
    },
    footerVerse: {
      marginTop: 6,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      gap: 4,
    },
    verseText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.textSecondary,
      textAlign: 'center',
      fontStyle: 'italic',
    },
    verseRef: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.primaryText,
    },
  });
}
