import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  type PlanCategory,
  type ReadingPlan,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { CategoryFilterBar } from '@/components/plans/CategoryFilterBar';
import { PlanCard } from '@/components/plans/PlanCard';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { useAuth } from '@/context/AuthContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  enrollInPlan,
  fetchPublishedPlans,
  fetchUserEnrollments,
  restartUserPlan,
  setPlanActiveState,
} from '@/services/planService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface PlansFeedback {
  type: 'success' | 'error';
  text: string;
}

/**
 * Catálogo Dinámico de Planes:
 * - Lista planes publicados desde Supabase (`reading_plans`) con filtro por categoría.
 * - Muestra las inscripciones del usuario (`user_reading_plans`) con soporte para múltiples planes activos,
 *   pausa/reanudación y acceso directo al detalle y a la vista "Hoy".
 */
export default function PlansScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const userId = user?.id ?? null;

  const [plans, setPlans] = useState<ReadingPlan[]>([]);
  const [enrollments, setEnrollments] = useState<UserReadingPlanWithPlan[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<PlanCategory | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PlansFeedback | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const loadCatalog = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedOnceRef.current) {
        setLoading(true);
      }

      try {
        const [plansRes, enrollmentsRes] = await Promise.all([
          fetchPublishedPlans('all'),
          userId ? fetchUserEnrollments(userId) : Promise.resolve({ data: [], error: null }),
        ]);

        if (plansRes.error) {
          setFeedback({
            type: 'error',
            text: `No se pudo cargar el catálogo de planes: ${plansRes.error.message}`,
          });
        } else {
          setPlans(plansRes.data ?? []);
        }

        if (enrollmentsRes.error) {
          setFeedback({
            type: 'error',
            text: `No se pudieron cargar tus inscripciones: ${enrollmentsRes.error}`,
          });
        } else {
          setEnrollments(enrollmentsRes.data);
        }
      } finally {
        hasLoadedOnceRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadCatalog(false);
    }, [loadCatalog])
  );

  const enrollmentByPlanId = useMemo(() => {
    const map = new Map<string, UserReadingPlanWithPlan>();
    for (const item of enrollments) {
      map.set(item.plan_id, item);
    }
    return map;
  }, [enrollments]);

  const activeCount = useMemo(
    () => enrollments.filter((item) => item.is_active && !item.completed_at).length,
    [enrollments]
  );

  const filteredPlans = useMemo(() => {
    if (selectedCategory === 'all') return plans;
    return plans.filter((plan) => plan.category === selectedCategory);
  }, [plans, selectedCategory]);

  function handleOpenDetail(planId: string) {
    router.push({ pathname: '/plan/[id]', params: { id: planId } });
  }

  function handleGoToTodayPlan(planId: string) {
    router.push({ pathname: '/(tabs)', params: { mode: 'plan', planId } });
  }

  async function handleEnroll(plan: ReadingPlan) {
    if (!userId) return;
    setBusyPlanId(plan.id);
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

      setEnrollments((prev) => {
        const exists = prev.some((item) => item.id === data.id);
        if (exists) {
          return prev.map((item) => (item.id === data.id ? data : item));
        }
        return [data, ...prev];
      });

      setFeedback({
        type: 'success',
        text:
          data.current_day > 1
            ? `Te inscribiste en "${plan.title}". Retomando desde el Día ${data.current_day} según tus capítulos ya leídos.`
            : `Te inscribiste en "${plan.title}". Ya está listo en tu pestaña Hoy.`,
      });
    } finally {
      setBusyPlanId(null);
    }
  }

  async function handleTogglePause(enrollment: UserReadingPlanWithPlan) {
    if (!userId) return;
    const nextActive = !enrollment.is_active;
    setBusyPlanId(enrollment.plan_id);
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

      setEnrollments((prev) =>
        prev.map((item) =>
          item.id === enrollment.id
            ? { ...item, is_active: data.is_active }
            : item
        )
      );

      setFeedback({
        type: 'success',
        text: nextActive
          ? `"${enrollment.reading_plans.title}" está activo nuevamente.`
          : `"${enrollment.reading_plans.title}" fue pausado. Tu progreso quedó guardado.`,
      });
    } finally {
      setBusyPlanId(null);
    }
  }

  async function handleRestart(enrollment: UserReadingPlanWithPlan) {
    if (!userId) return;
    setBusyPlanId(enrollment.plan_id);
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

      setEnrollments((prev) =>
        prev.map((item) =>
          item.id === enrollment.id
            ? {
                ...item,
                current_day: data.current_day,
                is_active: data.is_active,
                completed_at: data.completed_at,
                started_at: data.started_at,
              }
            : item
        )
      );

      setFeedback({
        type: 'success',
        text: `Reiniciaste "${enrollment.reading_plans.title}" desde el Día 1.`,
      });
    } finally {
      setBusyPlanId(null);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadCatalog(true)}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
          />
        }
      >
        <OfflineStatusBanner />

        <View style={styles.headerRow}>
          <Text style={styles.heading}>Planes de lectura</Text>
          {activeCount > 0 ? (
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>
                {activeCount} {activeCount === 1 ? 'activo' : 'activos'}
              </Text>
            </View>
          ) : null}
        </View>

        <CategoryFilterBar
          selected={selectedCategory}
          onSelect={setSelectedCategory}
        />

        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
            ]}
          >
            <Ionicons
              name={feedback.type === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'}
              size={18}
              color={feedback.type === 'error' ? colors.danger : colors.success}
            />
            <Text
              style={[
                styles.feedbackText,
                feedback.type === 'error' ? styles.feedbackErrorText : styles.feedbackSuccessText,
              ]}
            >
              {feedback.text}
            </Text>
            <Pressable onPress={() => setFeedback(null)} hitSlop={8}>
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {/* Sección: Tus planes activos */}
        {enrollments.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tus planes activos</Text>

            <View style={styles.listGap}>
              {enrollments.map((enrollment) => (
                <PlanCard
                  key={enrollment.id}
                  plan={enrollment.reading_plans}
                  enrollment={enrollment}
                  variant="enrolled"
                  busy={busyPlanId === enrollment.plan_id}
                  onPress={() => handleOpenDetail(enrollment.plan_id)}
                  onContinue={() => handleGoToTodayPlan(enrollment.plan_id)}
                  onTogglePause={() => void handleTogglePause(enrollment)}
                  onRestart={() => void handleRestart(enrollment)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {/* Sección: Explorar catálogo */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Explorar catálogo</Text>
            <Text style={styles.sectionMeta}>
              {filteredPlans.length} {filteredPlans.length === 1 ? 'plan' : 'planes'}
            </Text>
          </View>

          {loading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={colors.primaryText} />
              <Text style={styles.stateText}>Cargando planes publicados...</Text>
            </View>
          ) : filteredPlans.length === 0 ? (
            <View style={styles.stateBox}>
              <Ionicons name="layers-outline" size={28} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>
                {selectedCategory === 'all'
                  ? 'Aún no hay planes publicados'
                  : 'No hay planes en esta categoría'}
              </Text>
              <Text style={styles.stateText}>
                {selectedCategory === 'all'
                  ? 'Cuando el administrador publique planes en Supabase aparecerán aquí automáticamente.'
                  : 'Prueba seleccionando otra categoría para ver todos los planes disponibles.'}
              </Text>
              {selectedCategory !== 'all' ? (
                <Pressable
                  style={styles.resetFilterBtn}
                  onPress={() => setSelectedCategory('all')}
                >
                  <Text style={styles.resetFilterBtnText}>Ver todos los planes</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.listGap}>
              {filteredPlans.map((plan) => {
                const enrollment = enrollmentByPlanId.get(plan.id) ?? null;
                return (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    enrollment={enrollment}
                    variant="catalog"
                    busy={busyPlanId === plan.id}
                    onPress={() => handleOpenDetail(plan.id)}
                    onEnroll={() => void handleEnroll(plan)}
                    onContinue={() => handleGoToTodayPlan(plan.id)}
                  />
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      gap: 16,
      paddingBottom: 36,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    heading: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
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
    section: {
      gap: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    sectionMeta: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    countPill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    countPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    listGap: {
      gap: 12,
    },
    stateBox: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    stateText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    resetFilterBtn: {
      marginTop: 4,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    resetFilterBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
