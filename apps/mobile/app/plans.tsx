import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  normalizeSearchText,
  type PlanCategory,
  type ReadingPlan,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { CategoryFilterBar } from '@/components/plans/CategoryFilterBar';
import { PlanCard } from '@/components/plans/PlanCard';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { HomeBackButton } from '@/components/ui/HomeBackButton';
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
  const [activeTab, setActiveTab] = useState<'mine' | 'explore'>('explore');
  const [mineFilter, setMineFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [selectedCategory, setSelectedCategory] = useState<PlanCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PlansFeedback | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const hasUserPickedTabRef = useRef(false);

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
          if (!hasUserPickedTabRef.current) {
            setActiveTab(enrollmentsRes.data.length > 0 ? 'mine' : 'explore');
          }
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

  const completedCount = useMemo(
    () => enrollments.filter((item) => Boolean(item.completed_at)).length,
    [enrollments]
  );

  const filteredEnrollments = useMemo(() => {
    if (mineFilter === 'active') {
      return enrollments.filter((item) => item.is_active && !item.completed_at);
    }
    if (mineFilter === 'completed') {
      return enrollments.filter((item) => Boolean(item.completed_at));
    }
    return enrollments;
  }, [enrollments, mineFilter]);

  const filteredPlans = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);
    return plans.filter((plan) => {
      if (selectedCategory !== 'all' && plan.category !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = `${normalizeSearchText(plan.title)} ${normalizeSearchText(plan.description ?? '')}`;
      return haystack.includes(normalizedQuery);
    });
  }, [plans, searchQuery, selectedCategory]);

  function handleOpenDetail(planId: string) {
    router.push({ pathname: '/plan/[id]', params: { id: planId } });
  }

  function handleGoToTodayPlan(planId: string) {
    router.push({ pathname: '/today', params: { mode: 'plan', planId } });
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
            <HomeBackButton />
            <Text style={styles.heading}>Planes</Text>
          </View>
          <View style={styles.segment}>
            <Pressable
              style={[styles.segmentBtn, activeTab === 'mine' && styles.segmentBtnActive]}
              onPress={() => {
                hasUserPickedTabRef.current = true;
                setActiveTab('mine');
              }}
            >
              <Text
                style={[styles.segmentText, activeTab === 'mine' && styles.segmentTextActive]}
              >
                Mis planes
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentBtn, activeTab === 'explore' && styles.segmentBtnActive]}
              onPress={() => {
                hasUserPickedTabRef.current = true;
                setActiveTab('explore');
              }}
            >
              <Text
                style={[styles.segmentText, activeTab === 'explore' && styles.segmentTextActive]}
              >
                Explorar
              </Text>
            </Pressable>
          </View>
        </View>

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

        {activeTab === 'mine' ? (
          <View style={styles.section}>
            {/* Filtros de Mis planes: Todos / Activos / Terminados */}
            <View style={styles.filterChipsRow}>
              {(
                [
                  { key: 'all', label: `Todos (${enrollments.length})` },
                  { key: 'active', label: `Activos (${activeCount})` },
                  { key: 'completed', label: `Terminados (${completedCount})` },
                ] as const
              ).map((chip) => {
                const active = mineFilter === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setMineFilter(chip.key)}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {loading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator size="small" color={colors.primaryText} />
                <Text style={styles.stateText}>Cargando tus planes...</Text>
              </View>
            ) : filteredEnrollments.length === 0 ? (
              <View style={styles.stateBox}>
                <Ionicons name="layers-outline" size={28} color={colors.textSecondary} />
                <Text style={styles.emptyTitle}>
                  {enrollments.length === 0
                    ? 'Aún no te has inscrito en ningún plan'
                    : mineFilter === 'completed'
                      ? 'Todavía no tienes planes terminados'
                      : 'No tienes planes activos en este momento'}
                </Text>
                <Text style={styles.stateText}>
                  {enrollments.length === 0
                    ? 'Explora el catálogo para comenzar un plan diario a tu ritmo.'
                    : 'Puedes explorar nuevos planes en el catálogo o ver todos tus planes.'}
                </Text>
                <Pressable
                  style={styles.resetFilterBtn}
                  onPress={() => {
                    hasUserPickedTabRef.current = true;
                    setActiveTab('explore');
                  }}
                >
                  <Text style={styles.resetFilterBtnText}>Explorar catálogo</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.listGap}>
                {filteredEnrollments.map((enrollment) => (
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
            )}
          </View>
        ) : (
          <View style={styles.section}>
            {/* Buscador de catálogo */}
            <View style={styles.searchBar}>
              <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Buscar plan por título o tema..."
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
              />
              {searchQuery.trim().length > 0 ? (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  hitSlop={8}
                  accessibilityLabel="Limpiar búsqueda"
                >
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <CategoryFilterBar
              selected={selectedCategory}
              onSelect={setSelectedCategory}
            />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Catálogo disponible</Text>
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
                  {searchQuery.trim().length > 0 || selectedCategory !== 'all'
                    ? 'No encontramos planes con ese filtro'
                    : 'Aún no hay planes publicados'}
                </Text>
                <Text style={styles.stateText}>
                  {searchQuery.trim().length > 0 || selectedCategory !== 'all'
                    ? 'Prueba con otra búsqueda o limpia la categoría seleccionada.'
                    : 'Cuando el administrador publique planes aparecerán aquí automáticamente.'}
                </Text>
                {searchQuery.trim().length > 0 || selectedCategory !== 'all' ? (
                  <Pressable
                    style={styles.resetFilterBtn}
                    onPress={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                    }}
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
        )}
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
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentBtn: {
      paddingVertical: 7,
      paddingHorizontal: 12,
      borderRadius: 999,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    filterChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    filterChipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.primaryText,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    searchInput: {
      flex: 1,
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 0,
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
