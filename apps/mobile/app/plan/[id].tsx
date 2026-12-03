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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  calculatePlanProgress,
  formatPlanPortionLabel,
  getPlanCategoryLabel,
  type PlanDayWithPortions,
  type ReadingPlanDetail,
  type UserReadingPlan,
} from '@reading-devo/shared';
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
import { confirmAction } from '@/utils/confirmDialog';

interface DetailFeedback {
  type: 'success' | 'error';
  text: string;
}

export default function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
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

  const loadDetail = useCallback(async () => {
    if (!planId) {
      setLoading(false);
      return;
    }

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
      hasLoadedOnceRef.current = true;
      setLoading(false);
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
    router.replace({ pathname: '/(tabs)', params: { mode: 'plan', planId: plan.id } });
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

  const renderDayItem = useCallback(
    ({ item }: { item: PlanDayWithPortions }) => {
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

      return (
        <View
          style={[
            styles.dayRow,
            isCurrentDay && styles.dayRowCurrent,
            isDayDone && styles.dayRowDone,
          ]}
        >
          <View
            style={[
              styles.dayNumberBadge,
              isCurrentDay && styles.dayNumberBadgeCurrent,
              isDayDone && styles.dayNumberBadgeDone,
            ]}
          >
            {isDayDone ? (
              <Ionicons
                name="checkmark"
                size={16}
                color={isDark ? colors.background : colors.onPrimary}
              />
            ) : (
              <Text
                style={[
                  styles.dayNumberText,
                  isCurrentDay && styles.dayNumberTextCurrent,
                ]}
              >
                {item.day_number}
              </Text>
            )}
          </View>

          <View style={styles.dayBody}>
            <View style={styles.dayTopLine}>
              <Text style={styles.dayPortions}>{portionsSummary}</Text>
              {isCurrentDay ? (
                <View style={styles.currentDayPill}>
                  <Text style={styles.currentDayPillText}>Día actual</Text>
                </View>
              ) : null}
            </View>
            {item.devotional_title ? (
              <Text style={styles.daySubtitle}>{item.devotional_title}</Text>
            ) : null}
          </View>
        </View>
      );
    },
    [colors.background, colors.onPrimary, completedDaySet, enrollment, isCompleted, isDark, styles]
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
        <Pressable style={styles.primaryBtn} onPress={() => router.back()}>
          <Text style={styles.primaryBtnText}>Volver al catálogo</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={plan.plan_days}
      keyExtractor={(item) => item.id}
      renderItem={renderDayItem}
      ListHeaderComponent={
        <View style={styles.headerWrapper}>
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

          <View style={styles.heroCard}>
            <View style={styles.metaRow}>
              <View style={styles.categoryPill}>
                <Text style={styles.categoryPillText}>
                  {getPlanCategoryLabel(plan.category)}
                </Text>
              </View>
              <Text style={styles.daysMeta}>
                {plan.total_days} {plan.total_days === 1 ? 'día' : 'días'}
              </Text>
              {plan.is_official ? (
                <View style={styles.officialBadge}>
                  <Ionicons name="ribbon-outline" size={13} color={colors.accent} />
                  <Text style={styles.officialText}>Plan oficial</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.title}>{plan.title}</Text>
            {plan.description ? (
              <Text style={styles.description}>{plan.description}</Text>
            ) : null}

            {/* Estado de inscripción y barra de progreso */}
            {enrollment && progress ? (
              <View style={styles.progressBox}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressLabel}>
                    {isCompleted
                      ? 'Plan completado'
                      : isPaused
                        ? `Pausado • Día ${enrollment.current_day} de ${plan.total_days}`
                        : `En curso • Día ${enrollment.current_day} de ${plan.total_days}`}
                  </Text>
                  <Text style={styles.progressPct}>{progress.percentage}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${progress.percentage}%` },
                      isCompleted && styles.progressFillCompleted,
                    ]}
                  />
                </View>
              </View>
            ) : null}

            {/* Botones de acción */}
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
                      <Ionicons name="add-circle-outline" size={18} color={colors.onPrimary} />
                      <Text style={styles.primaryBtnText}>Inscribirme a este plan</Text>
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
                      <Ionicons name="book-outline" size={18} color={colors.onPrimary} />
                      <Text style={styles.primaryBtnText}>
                        Ir a leer hoy (Día {enrollment.current_day})
                      </Text>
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
                          <Ionicons name="play-outline" size={18} color={colors.onPrimary} />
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
                          <Ionicons name="refresh-outline" size={18} color={colors.onPrimary} />
                          <Text style={styles.primaryBtnText}>Reiniciar plan</Text>
                        </>
                      )}
                    </Pressable>
                  )}

                  <View style={styles.secondaryActionsRow}>
                    {isActive ? (
                      <Pressable
                        style={[styles.secondaryBtn, styles.flexBtn]}
                        onPress={() => void handleTogglePause()}
                        disabled={busyAction}
                      >
                        <Ionicons name="pause-outline" size={16} color={colors.primaryText} />
                        <Text style={styles.secondaryBtnText}>Pausar plan</Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      style={[styles.dangerBtn, styles.flexBtn]}
                      onPress={handleConfirmLeave}
                      disabled={busyAction}
                    >
                      <Ionicons name="exit-outline" size={16} color={colors.danger} />
                      <Text style={styles.dangerBtnText}>Abandonar</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>

          <View style={styles.scheduleHeader}>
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
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 16,
      paddingBottom: 36,
      gap: 10,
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
      marginBottom: 4,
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
