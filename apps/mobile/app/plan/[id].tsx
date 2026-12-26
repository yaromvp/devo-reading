import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  calculatePlanProgress,
  formatPlanPortionLabel,
  getPlanCategoryLabel,
  type PlanDayWithPortions,
  type ReadingPlanDetail,
  type UserReadingPlan,
} from '@reading-devo/shared';
import { PlanCoverIllustration } from '@/components/ui/PlanCoverIllustration';
import { useAuth } from '@/context/AuthContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  enrollInPlan,
  fetchCompletedPlanDayNumbers,
  fetchPlanDetail,
  fetchUserEnrollmentForPlan,
  leaveUserPlan,
  restartUserPlan,
  setPlanActiveState,
} from '@/services/planService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { confirmAction } from '@/utils/confirmDialog';

interface DetailFeedback {
  type: 'success' | 'error';
  text: string;
}

export default function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(createStyles);

  const planId = typeof id === 'string' ? id : Array.isArray(id) ? id[0] : '';
  const userId = user?.id ?? null;

  const [plan, setPlan] = useState<ReadingPlanDetail | null>(null);
  const [enrollment, setEnrollment] = useState<UserReadingPlan | null>(null);
  const [completedDayNumbers, setCompletedDayNumbers] = useState<number[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<DetailFeedback | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const loadedPlanIdRef = useRef<string>('');
  const requestSeqRef = useRef(0);

  const handleGoBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/plans');
    }
  }, [router]);

  const loadDetail = useCallback(async () => {
    if (!planId) {
      setLoading(false);
      return;
    }

    if (loadedPlanIdRef.current !== planId) {
      hasLoadedOnceRef.current = false;
      loadedPlanIdRef.current = planId;
    }

    const seq = ++requestSeqRef.current;
    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    }
    try {
      const [detailRes, enrollmentRes] = await Promise.all([
        fetchPlanDetail(planId),
        userId
          ? fetchUserEnrollmentForPlan(userId, planId)
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (seq !== requestSeqRef.current) return;

      if (detailRes.error || !detailRes.data) {
        setFeedback({
          type: 'error',
          text: detailRes.error ?? 'No se pudo cargar el detalle del plan.',
        });
        setPlan(null);
        setCompletedDayNumbers(null);
      } else {
        setPlan(detailRes.data);
      }

      if (!enrollmentRes.error) {
        setEnrollment(enrollmentRes.data);
        if (userId && detailRes.data && enrollmentRes.data) {
          const completedRes = await fetchCompletedPlanDayNumbers(
            userId,
            detailRes.data,
            enrollmentRes.data
          );
          if (seq !== requestSeqRef.current) return;
          if (!completedRes.error) {
            setCompletedDayNumbers(completedRes.data);
          } else {
            setCompletedDayNumbers(null);
          }
        } else {
          setCompletedDayNumbers(null);
        }
      }
    } finally {
      if (seq === requestSeqRef.current) {
        hasLoadedOnceRef.current = true;
        setLoading(false);
      }
    }
  }, [planId, userId]);

  useFocusEffect(
    useCallback(() => {
      void loadDetail();
    }, [loadDetail])
  );

  const completedDaySet = useMemo(
    () => (completedDayNumbers ? new Set<number>(completedDayNumbers) : null),
    [completedDayNumbers]
  );

  async function handleEnroll() {
    if (!userId || !plan) return;
    setBusyAction(true);
    setFeedback(null);

    try {
      const { data, error } = await enrollInPlan(userId, plan.id);

      if (error || !data) {
        setFeedback({
          type: 'error',
          text: `No se pudo completar la inscripción: ${error ?? 'Error desconocido'}`,
        });
        return;
      }

      const { reading_plans: _ignored, ...enrolledRow } = data;
      setEnrollment(enrolledRow);

      const completedRes = await fetchCompletedPlanDayNumbers(userId, plan, enrolledRow);
      setCompletedDayNumbers(completedRes.error ? [] : completedRes.data);

      setFeedback({
        type: 'success',
        text:
          enrolledRow.current_day > 1
            ? `¡Listo! Ya estás inscrito en "${plan.title}". Retomando desde el Día ${enrolledRow.current_day} según tus capítulos ya leídos.`
            : `¡Listo! Ya estás inscrito en "${plan.title}". Puedes empezar el Día 1 en Hoy.`,
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleTogglePause() {
    if (!userId || !enrollment || !plan) return;
    const nextActive = !enrollment.is_active;
    setBusyAction(true);
    setFeedback(null);

    try {
      const { data, error } = await setPlanActiveState(userId, enrollment.id, nextActive);

      if (error || !data) {
        setFeedback({
          type: 'error',
          text: `No se pudo actualizar el estado del plan: ${error ?? 'Error desconocido'}`,
        });
        return;
      }

      setEnrollment(data);
      setFeedback({
        type: 'success',
        text: nextActive
          ? 'Plan reanudado. Ya aparece nuevamente en tu pestaña Hoy.'
          : 'Plan pausado. Tu progreso se mantiene guardado para cuando quieras retomarlo.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRestart() {
    if (!userId || !enrollment) return;
    setBusyAction(true);
    setFeedback(null);

    try {
      const { data, error } = await restartUserPlan(userId, enrollment.id);

      if (error || !data) {
        setFeedback({
          type: 'error',
          text: `No se pudo reiniciar el plan: ${error ?? 'Error desconocido'}`,
        });
        return;
      }

      setEnrollment(data);
      setCompletedDayNumbers([]);
      setFeedback({
        type: 'success',
        text: 'Plan reiniciado desde el Día 1.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  function handleConfirmLeave() {
    if (!userId || !enrollment || !plan) return;

    confirmAction({
      title: 'Abandonar plan',
      message: `¿Seguro que deseas salir de "${plan.title}"? Tus capítulos ya leídos se conservarán en tu historial y en Biblia.`,
      confirmLabel: 'Abandonar',
      cancelLabel: 'Cancelar',
      destructive: true,
      onConfirm: async () => {
        setBusyAction(true);
        setFeedback(null);
        try {
          const { error } = await leaveUserPlan(userId, enrollment.id);
          if (error) {
            setFeedback({
              type: 'error',
              text: `No se pudo abandonar el plan: ${error}`,
            });
            return;
          }

          setEnrollment(null);
          setCompletedDayNumbers(null);
          setFeedback({
            type: 'success',
            text: 'Saliste del plan. Puedes volver a inscribirte cuando gustes.',
          });
        } finally {
          setBusyAction(false);
        }
      },
    });
  }

  function handleGoToToday() {
    if (!plan) return;
    router.navigate({ pathname: '/today', params: { mode: 'plan', planId: plan.id } });
  }

  const isCompleted = Boolean(enrollment?.completed_at);
  const isActive = Boolean(enrollment && enrollment.is_active && !isCompleted);
  const isPaused = Boolean(enrollment && !enrollment.is_active && !isCompleted);
  const fallbackProgress =
    enrollment && plan
      ? calculatePlanProgress(enrollment.current_day, plan.total_days, enrollment.completed_at)
      : null;
  const progress =
    enrollment && fallbackProgress
      ? completedDaySet && !isCompleted
        ? {
            completedDays: completedDaySet.size,
            totalDays: fallbackProgress.totalDays,
            percentage: Math.round((completedDaySet.size / fallbackProgress.totalDays) * 100),
            isCompleted: false,
          }
        : fallbackProgress
      : null;

  const halfwayDay = plan && plan.total_days >= 6 ? Math.ceil(plan.total_days / 2) : -1;

  const renderDayItem = useCallback(
    ({ item, index }: { item: PlanDayWithPortions; index: number }) => {
      const portionsSummary =
        item.plan_portions.length > 0
          ? item.plan_portions.map((p) => formatPlanPortionLabel(p)).join(' • ')
          : 'Sin porciones configuradas';

      const isDayDone = Boolean(
        enrollment &&
          (isCompleted ||
            (completedDaySet
              ? completedDaySet.has(item.day_number)
              : item.day_number < enrollment.current_day))
      );
      const isCurrentDay = Boolean(
        enrollment && !isCompleted && item.day_number === enrollment.current_day
      );
      const isMilestone = !isDayDone && !isCurrentDay && item.day_number === halfwayDay;
      const isLast = Boolean(plan && index === plan.plan_days.length - 1);
      const firstPortion = item.plan_portions[0] ?? null;

      return (
        <View style={styles.timelineItem}>
          {/* Columna izquierda: nodo + línea conectora */}
          <View style={styles.timelineRail}>
            <View
              style={[
                styles.nodeCircle,
                isDayDone && styles.nodeDone,
                isCurrentDay && styles.nodeCurrent,
                isMilestone && styles.nodeMilestone,
              ]}
            >
              {isDayDone ? (
                <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
              ) : isMilestone ? (
                <Ionicons name="star" size={14} color={colors.accentText} />
              ) : (
                <Text
                  style={[
                    styles.nodeNumber,
                    isCurrentDay && styles.nodeNumberCurrent,
                  ]}
                >
                  {item.day_number}
                </Text>
              )}
            </View>
            {!isLast ? <View style={styles.railLine} /> : null}
          </View>

          {/* Columna derecha: tarjeta del día */}
          {isCurrentDay ? (
            <View style={styles.currentDayCard}>
              <View style={styles.currentDayTop}>
                <View style={styles.todayDayPill}>
                  <Text style={styles.todayDayPillText}>Día {item.day_number} · Hoy</Text>
                </View>
                <View style={styles.portionPill}>
                  <Text style={styles.portionPillText} numberOfLines={1}>
                    {portionsSummary}
                  </Text>
                </View>
              </View>

              {item.devotional_title ? (
                <Text style={styles.currentDevotionalTitle}>{item.devotional_title}</Text>
              ) : null}

              {item.memory_verse ? (
                <Text style={styles.currentMemoryVerse}>“{item.memory_verse}”</Text>
              ) : null}

              <Pressable
                style={styles.readNowBtn}
                onPress={() => {
                  if (firstPortion && plan) {
                    router.push({
                      pathname: '/reader',
                      params: {
                        bookCode: firstPortion.book_code,
                        chapter: String(firstPortion.start_chapter),
                        source: 'plan',
                        planId: plan.id,
                        planPortionId: firstPortion.id,
                      },
                    });
                  } else {
                    handleGoToToday();
                  }
                }}
              >
                <Text style={styles.readNowBtnText}>Leer ahora</Text>
              </Pressable>
            </View>
          ) : (
            <View
              style={[
                styles.compactDayCard,
                isDayDone && styles.compactDayCardDone,
                isMilestone && styles.compactDayCardMilestone,
              ]}
            >
              <Text
                style={[
                  styles.compactDayTitle,
                  isMilestone && styles.compactDayTitleMilestone,
                ]}
                numberOfLines={2}
              >
                {isMilestone
                  ? `Día ${item.day_number} · Mitad del plan (${portionsSummary})`
                  : `Día ${item.day_number} · ${portionsSummary}`}
              </Text>
              {isDayDone ? (
                <View style={styles.donePill}>
                  <Text style={styles.donePillText}>Completado</Text>
                </View>
              ) : null}
            </View>
          )}
        </View>
      );
    },
    [
      colors.accentText,
      colors.onPrimary,
      completedDaySet,
      enrollment,
      halfwayDay,
      isCompleted,
      plan,
      router,
      styles,
    ]
  );

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>Cargando plan...</Text>
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={styles.centerBox}>
        <Ionicons name="alert-circle-outline" size={32} color={colors.danger} />
        <Text style={styles.errorTitle}>Plan no disponible</Text>
        <Text style={styles.loadingText}>
          {feedback?.text ?? 'No se encontró la información de este plan.'}
        </Text>
        <Pressable style={styles.primaryBtn} onPress={handleGoBack}>
          <Text style={styles.primaryBtnText}>Volver al catálogo</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <FlatList
        style={styles.container}
      contentContainerStyle={styles.content}
      data={plan.plan_days}
      keyExtractor={(item) => item.id}
      renderItem={renderDayItem}
      ListHeaderComponent={
        <View style={styles.headerWrapper}>
          {/* Hero ilustrado a sangre */}
          <View style={[styles.heroBannerWrap, { height: 228 + insets.top }]}>
            <PlanCoverIllustration
              category={plan.category}
              coverImageUrl={plan.cover_image_url}
              variant="banner"
              height={228 + insets.top}
            />
            <View style={styles.heroScrim} />

            {/* Barra flotante superior */}
            <View style={[styles.heroTopBar, { top: insets.top + 10 }]}>
              <Pressable
                style={styles.floatingCircleBtn}
                onPress={handleGoBack}
                accessibilityRole="button"
                accessibilityLabel="Volver"
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            {/* Título y metadatos sobre el Hero */}
            <View style={styles.heroOverlayCopy}>
              <View style={styles.heroCategoryPill}>
                <Text style={styles.heroCategoryPillText}>
                  {getPlanCategoryLabel(plan.category)} · {plan.total_days}{' '}
                  {plan.total_days === 1 ? 'día' : 'días'}
                </Text>
              </View>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {plan.title}
              </Text>
              {plan.description ? (
                <Text style={styles.heroDesc} numberOfLines={2}>
                  {plan.description}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Tarjeta flotante de progreso y acciones */}
          <View style={styles.progressFloatingCard}>
            {feedback ? (
              <View
                style={[
                  styles.feedbackBanner,
                  feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                ]}
              >
                <Ionicons
                  name={
                    feedback.type === 'error'
                      ? 'alert-circle-outline'
                      : 'checkmark-circle-outline'
                  }
                  size={18}
                  color={feedback.type === 'error' ? colors.danger : colors.success}
                />
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.type === 'error'
                      ? styles.feedbackErrorText
                      : styles.feedbackSuccessText,
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {enrollment && progress ? (
              <View style={styles.progressBox}>
                <Text style={styles.progressSummaryText}>
                  {isCompleted
                    ? `¡Plan completado! (${plan.total_days} de ${plan.total_days} días · 100%)`
                    : `${progress.completedDays} de ${progress.totalDays} días completados (${progress.percentage}%)`}
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.max(progress.percentage > 0 ? 5 : 0, progress.percentage)}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.actionsColumn}>
              {!enrollment ? (
                <Pressable
                  style={styles.primaryBtnFull}
                  onPress={() => void handleEnroll()}
                  disabled={busyAction}
                >
                  {busyAction ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <>
                      <Text style={styles.primaryBtnText}>Iniciar este plan</Text>
                      <Ionicons name="arrow-forward" size={17} color={colors.onPrimary} />
                    </>
                  )}
                </Pressable>
              ) : (
                <>
                  {isActive ? (
                    <Pressable
                      style={styles.primaryBtnFull}
                      onPress={handleGoToToday}
                      disabled={busyAction}
                    >
                      <Text style={styles.primaryBtnText}>
                        Continuar Día {enrollment.current_day}
                      </Text>
                      <Ionicons name="arrow-forward" size={17} color={colors.onPrimary} />
                    </Pressable>
                  ) : isPaused ? (
                    <Pressable
                      style={styles.primaryBtnFull}
                      onPress={() => void handleTogglePause()}
                      disabled={busyAction}
                    >
                      {busyAction ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <>
                          <Ionicons name="play" size={17} color={colors.onPrimary} />
                          <Text style={styles.primaryBtnText}>Reanudar plan</Text>
                        </>
                      )}
                    </Pressable>
                  ) : (
                    <Pressable
                      style={styles.primaryBtnFull}
                      onPress={() => void handleRestart()}
                      disabled={busyAction}
                    >
                      {busyAction ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <>
                          <Ionicons name="refresh" size={17} color={colors.onPrimary} />
                          <Text style={styles.primaryBtnText}>Reiniciar plan</Text>
                        </>
                      )}
                    </Pressable>
                  )}

                  <View style={styles.secondaryLinksRow}>
                    {isActive ? (
                      <Pressable
                        style={styles.inlineLinkBtn}
                        onPress={() => void handleTogglePause()}
                        disabled={busyAction}
                      >
                        <Ionicons name="pause-circle-outline" size={16} color={colors.textSecondary} />
                        <Text style={styles.inlineLinkText}>Pausar</Text>
                      </Pressable>
                    ) : null}

                    {!isCompleted ? (
                      <Pressable
                        style={styles.inlineLinkBtn}
                        onPress={() => void handleRestart()}
                        disabled={busyAction}
                      >
                        <Ionicons name="refresh-outline" size={16} color={colors.textSecondary} />
                        <Text style={styles.inlineLinkText}>Reiniciar</Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      style={styles.inlineLinkBtn}
                      onPress={handleConfirmLeave}
                      disabled={busyAction}
                    >
                      <Ionicons name="exit-outline" size={16} color={colors.danger} />
                      <Text style={[styles.inlineLinkText, { color: colors.danger }]}>
                        Abandonar
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>

          <View style={[styles.scheduleHeader, { paddingHorizontal: 16 }]}>
            <Text style={styles.scheduleTitle}>Recorrido del plan</Text>
            <Text style={styles.scheduleMeta}>
              {plan.plan_days.length} {plan.plan_days.length === 1 ? 'día' : 'días'}
            </Text>
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.emptySchedule}>
          <Text style={styles.loadingText}>
            Este plan aún no tiene días configurados.
          </Text>
        </View>
      }
    />
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingBottom: 36,
    },
    centerBox: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 10,
    },
    loadingText: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    errorTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    headerWrapper: {
      gap: 14,
      marginBottom: 10,
    },
    heroBannerWrap: {
      width: '100%',
      position: 'relative',
      overflow: 'hidden',
    },
    heroScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 25, 21, 0.56)',
    },
    heroTopBar: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    floatingCircleBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: 'rgba(17, 25, 22, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroOverlayCopy: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 38,
      gap: 6,
    },
    heroCategoryPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.accentSoft,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 4,
    },
    heroCategoryPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.accentText,
    },
    heroTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: '#FFFFFF',
      lineHeight: 29,
    },
    heroDesc: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: 'rgba(255, 255, 255, 0.88)',
      lineHeight: 18,
    },
    progressFloatingCard: {
      marginHorizontal: 16,
      marginTop: -26,
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
    },
    progressSummaryText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    secondaryLinksRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 18,
      paddingTop: 4,
    },
    inlineLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 4,
    },
    inlineLinkText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    timelineItem: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 12,
    },
    timelineRail: {
      width: 34,
      alignItems: 'center',
    },
    nodeCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nodeDone: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    nodeCurrent: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    nodeMilestone: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    nodeNumber: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    nodeNumberCurrent: {
      color: '#2A1700',
    },
    railLine: {
      width: 2,
      flex: 1,
      minHeight: 16,
      backgroundColor: colors.border,
      marginVertical: 4,
    },
    compactDayCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 10,
    },
    compactDayCardDone: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    compactDayCardMilestone: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    compactDayTitle: {
      flex: 1,
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    compactDayTitleMilestone: {
      color: colors.accentText,
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
    },
    donePill: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    donePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    currentDayCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1.5,
      borderColor: colors.primary,
      padding: 15,
      gap: 9,
      marginBottom: 12,
    },
    currentDayTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    todayDayPill: {
      backgroundColor: colors.accentSoft,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    todayDayPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.accentText,
    },
    portionPill: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      maxWidth: '58%',
    },
    portionPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.primaryText,
    },
    currentDevotionalTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    currentMemoryVerse: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.textSecondary,
      lineHeight: 19,
    },
    readNowBtn: {
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 12,
      paddingVertical: 11,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    readNowBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
    },
    feedbackSuccessText: {
      color: colors.success,
    },
    feedbackErrorText: {
      color: colors.danger,
    },
    heroCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      gap: 12,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
    },
    categoryPill: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    categoryPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accent,
      textTransform: 'uppercase',
    },
    daysMeta: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    officialBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    officialText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.accent,
    },
    title: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 28,
    },
    description: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 21,
    },
    progressBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    progressHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    progressLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    progressPct: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    progressTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    progressFillCompleted: {
      backgroundColor: colors.success,
    },
    actionsColumn: {
      gap: 10,
      marginTop: 4,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 12,
    },
    primaryBtnFull: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 13,
      borderRadius: 12,
    },
    primaryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    secondaryActionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    flexBtn: {
      flex: 1,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      paddingVertical: 11,
      borderRadius: 12,
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    dangerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.dangerSoft,
      paddingVertical: 11,
      borderRadius: 12,
    },
    dangerBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    scheduleHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    scheduleTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    scheduleMeta: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dayRowCurrent: {
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primaryLight,
    },
    dayRowDone: {
      opacity: 0.85,
    },
    dayNumberBadge: {
      width: 34,
      height: 34,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayNumberBadgeCurrent: {
      backgroundColor: colors.primary,
    },
    dayNumberBadgeDone: {
      backgroundColor: colors.success,
    },
    dayNumberText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    dayNumberTextCurrent: {
      color: colors.onPrimary,
    },
    dayBody: {
      flex: 1,
      gap: 3,
    },
    dayTopLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    dayPortions: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    currentDayPill: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    currentDayPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    daySubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    emptySchedule: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      alignItems: 'center',
    },
  });
}
