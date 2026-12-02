import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calculatePlanProgress,
  expandPlanPortionChapters,
  type ActivePlanDailyState,
  type DailyLog,
  type PlanPortionChapterItem,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface PlanUndoAdvanceInfo {
  enrollmentId: string;
  planId: string;
  previousDay: number;
  logIdToDelete: string;
}

export interface PlanDailyFeedback {
  type: 'success' | 'error' | 'info';
  text: string;
  undoInfo?: PlanUndoAdvanceInfo | null;
}

interface ActivePlanCardProps {
  activePlans: ActivePlanDailyState[];
  selectedPlanId: string | null;
  loading: boolean;
  busyChapterKey: string | null;
  undoingAdvance: boolean;
  feedback: PlanDailyFeedback | null;
  onSelectPlan: (planId: string) => void;
  onToggleChapter: (
    planState: ActivePlanDailyState,
    item: PlanPortionChapterItem,
    existingLog?: DailyLog
  ) => void;
  onUndoAdvance: (undoInfo: PlanUndoAdvanceInfo) => void;
  onDismissFeedback: () => void;
  onOpenPlanDetail: (planId: string) => void;
  onExplorePlans: () => void;
  onSwitchToFree: () => void;
  onUseForSoap: (bookCode: string, chapter: number) => void;
  onOpenReader?: (params: {
    bookCode: string;
    chapter: number;
    planId: string;
    planPortionId: string;
  }) => void;
}

export function ActivePlanCard({
  activePlans,
  selectedPlanId,
  loading,
  busyChapterKey,
  undoingAdvance,
  feedback,
  onSelectPlan,
  onToggleChapter,
  onUndoAdvance,
  onDismissFeedback,
  onOpenPlanDetail,
  onExplorePlans,
  onSwitchToFree,
  onUseForSoap,
  onOpenReader,
}: ActivePlanCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const currentState = useMemo(() => {
    if (activePlans.length === 0) return null;
    if (selectedPlanId) {
      const matched = activePlans.find((item) => item.plan.id === selectedPlanId);
      if (matched) return matched;
    }
    return activePlans[0];
  }, [activePlans, selectedPlanId]);

  const chapterItems = useMemo(() => {
    if (!currentState?.currentDayData) return [];
    return expandPlanPortionChapters(currentState.currentDayData.plan_portions);
  }, [currentState]);

  const completedInDayCount = useMemo(() => {
    if (!currentState) return 0;
    return chapterItems.filter((item) => Boolean(currentState.completedLogsByKey[item.key])).length;
  }, [chapterItems, currentState]);

  const feedbackBanner = feedback ? (
    <View
      style={[
        styles.feedbackBanner,
        feedback.type === 'error'
          ? styles.feedbackError
          : feedback.type === 'info'
            ? styles.feedbackInfo
            : styles.feedbackSuccess,
      ]}
    >
      <Ionicons
        name={
          feedback.type === 'error'
            ? 'alert-circle-outline'
            : feedback.type === 'info'
              ? 'information-circle-outline'
              : 'checkmark-circle-outline'
        }
        size={18}
        color={
          feedback.type === 'error'
            ? colors.danger
            : feedback.type === 'info'
              ? colors.primaryText
              : colors.success
        }
      />
      <View style={styles.feedbackBody}>
        <Text
          style={[
            styles.feedbackText,
            feedback.type === 'error'
              ? styles.feedbackErrorText
              : feedback.type === 'info'
                ? styles.feedbackInfoText
                : styles.feedbackSuccessText,
          ]}
        >
          {feedback.text}
        </Text>
        {feedback.undoInfo ? (
          <Pressable
            style={styles.undoBtn}
            onPress={() => onUndoAdvance(feedback.undoInfo!)}
            disabled={undoingAdvance}
          >
            {undoingAdvance ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <>
                <Ionicons name="arrow-undo-outline" size={13} color={colors.primaryText} />
                <Text style={styles.undoBtnText}>Deshacer</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
      <Pressable onPress={onDismissFeedback} hitSlop={8}>
        <Ionicons name="close" size={16} color={colors.textSecondary} />
      </Pressable>
    </View>
  ) : null;

  if (loading && activePlans.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.loadingText}>Cargando tu plan diario...</Text>
        </View>
      </View>
    );
  }

  if (!currentState) {
    return (
      <View style={styles.card}>
        {feedbackBanner}
        <View style={styles.emptyHeader}>
          <View style={styles.emptyIconBox}>
            <Ionicons name="layers-outline" size={22} color={colors.primaryText} />
          </View>
          <View style={styles.emptyTitleGroup}>
            <Text style={styles.cardTitle}>Aún no tienes un plan activo</Text>
            <Text style={styles.cardBody}>
              Explora el catálogo e inscríbete en uno o varios planes para ver aquí tus porciones diarias.
            </Text>
          </View>
        </View>

        <View style={styles.emptyActions}>
          <Pressable style={styles.primaryBtn} onPress={onExplorePlans}>
            <Ionicons name="compass-outline" size={16} color={colors.onPrimary} />
            <Text style={styles.primaryBtnText}>Explorar catálogo</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={onSwitchToFree}>
            <Text style={styles.secondaryBtnText}>Lectura Libre</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const progress = calculatePlanProgress(
    currentState.enrollment.current_day,
    currentState.plan.total_days,
    currentState.enrollment.completed_at
  );

  return (
    <View style={styles.wrapper}>
      {feedbackBanner}

      {/* Selector horizontal cuando el usuario tiene múltiples planes activos */}
      {activePlans.length > 1 ? (
        <View style={styles.switcherBlock}>
          <Text style={styles.switcherLabel}>
            Tus planes activos ({activePlans.length})
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switcherRow}
          >
            {activePlans.map((planState) => {
              const isSelected = planState.plan.id === currentState.plan.id;
              return (
                <Pressable
                  key={planState.enrollment.id}
                  style={[styles.planPill, isSelected && styles.planPillActive]}
                  onPress={() => onSelectPlan(planState.plan.id)}
                >
                  <Text
                    style={[styles.planPillTitle, isSelected && styles.planPillTitleActive]}
                    numberOfLines={1}
                  >
                    {planState.plan.title}
                  </Text>
                  <Text style={[styles.planPillMeta, isSelected && styles.planPillMetaActive]}>
                    Día {planState.enrollment.current_day}/{planState.plan.total_days}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.card}>
        {/* Cabecera del plan seleccionado */}
        <View style={styles.planHeader}>
          <Pressable
            style={styles.planTitleGroup}
            onPress={() => onOpenPlanDetail(currentState.plan.id)}
          >
            <View style={styles.planTitleRow}>
              <Text style={styles.planTitle} numberOfLines={2}>
                {currentState.plan.title}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </View>
            <Text style={styles.dayCounter}>
              Día {currentState.enrollment.current_day} de {currentState.plan.total_days} •{' '}
              {progress.percentage}% completado
            </Text>
          </Pressable>
        </View>

        {/* Barra de progreso */}
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress.percentage}%` }]} />
        </View>

        {/* Devocional del día (si existe en plan_days) */}
        {currentState.currentDayData?.devotional_title ||
        currentState.currentDayData?.devotional_text ||
        currentState.currentDayData?.memory_verse ? (
          <View style={styles.devotionalBox}>
            {currentState.currentDayData.devotional_title ? (
              <Text style={styles.devotionalTitle}>
                {currentState.currentDayData.devotional_title}
              </Text>
            ) : null}
            {currentState.currentDayData.devotional_text ? (
              <Text style={styles.devotionalText}>
                {currentState.currentDayData.devotional_text}
              </Text>
            ) : null}
            {currentState.currentDayData.memory_verse ? (
              <Text style={styles.memoryVerse}>
                “{currentState.currentDayData.memory_verse}”
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Checklist de porciones del día actual */}
        <View style={styles.portionsSection}>
          <View style={styles.portionsHeader}>
            <Text style={styles.portionsTitle}>Lecturas de hoy</Text>
            <Text style={styles.portionsCount}>
              {completedInDayCount}/{chapterItems.length}{' '}
              {chapterItems.length === 1 ? 'capítulo' : 'capítulos'}
            </Text>
          </View>

          {chapterItems.length === 0 ? (
            <Text style={styles.cardBody}>
              Este día no tiene capítulos configurados en el plan.
            </Text>
          ) : (
            <View style={styles.checklist}>
              {chapterItems.map((item) => {
                const existingLog = currentState.completedLogsByKey[item.key];
                const isChecked = Boolean(existingLog);
                const fullBusyKey = `${currentState.plan.id}:${item.key}`;
                const isBusy = busyChapterKey === fullBusyKey;

                return (
                  <View
                    key={item.key}
                    style={[styles.checkRow, isChecked && styles.checkRowChecked]}
                  >
                    <Pressable
                      style={styles.checkRowMain}
                      onPress={() => onToggleChapter(currentState, item, existingLog)}
                      disabled={Boolean(busyChapterKey) || undoingAdvance}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isChecked }}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.primaryText} />
                      ) : (
                        <Ionicons
                          name={isChecked ? 'checkbox' : 'square-outline'}
                          size={24}
                          color={isChecked ? colors.success : colors.primaryText}
                        />
                      )}
                      <View style={styles.checkTextGroup}>
                        <Text
                          style={[
                            styles.checkLabel,
                            isChecked && styles.checkLabelChecked,
                          ]}
                        >
                          {item.label}
                        </Text>
                        <Text style={styles.checkSub}>
                          {isChecked ? 'Completado' : 'Toca para marcar como leído'}
                        </Text>
                      </View>
                    </Pressable>

                    <View style={styles.rowActions}>
                      {onOpenReader ? (
                        <Pressable
                          style={styles.readLinkBtn}
                          onPress={() =>
                            onOpenReader({
                              bookCode: item.bookCode,
                              chapter: item.chapter,
                              planId: currentState.plan.id,
                              planPortionId: item.portionId,
                            })
                          }
                          hitSlop={6}
                          accessibilityLabel={`Leer ${item.label}`}
                        >
                          <Ionicons name="book-outline" size={15} color={colors.accentText} />
                          <Text style={styles.readLinkText}>Leer</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        style={styles.soapLinkBtn}
                        onPress={() => onUseForSoap(item.bookCode, item.chapter)}
                        hitSlop={6}
                        accessibilityLabel={`Reflexionar en SOAP sobre ${item.label}`}
                      >
                        <Ionicons name="create-outline" size={15} color={colors.primaryText} />
                        <Text style={styles.soapLinkText}>SOAP</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      gap: 12,
    },
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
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
    feedbackInfo: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    feedbackBody: {
      flex: 1,
      gap: 6,
    },
    feedbackText: {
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
    feedbackInfoText: {
      color: colors.primaryText,
    },
    undoBtn: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    undoBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    emptyHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    emptyIconBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitleGroup: {
      flex: 1,
      gap: 4,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    cardBody: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    emptyActions: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 10,
    },
    primaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    secondaryBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 10,
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    switcherBlock: {
      gap: 6,
    },
    switcherLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    switcherRow: {
      gap: 8,
    },
    planPill: {
      maxWidth: 210,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 2,
    },
    planPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    planPillTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    planPillTitleActive: {
      color: colors.onPrimary,
    },
    planPillMeta: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    planPillMetaActive: {
      color: colors.onPrimary,
      opacity: 0.82,
    },
    planHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    planTitleGroup: {
      flex: 1,
      gap: 4,
    },
    planTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    planTitle: {
      flex: 1,
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 22,
    },
    dayCounter: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.accent,
    },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    devotionalBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    devotionalTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    devotionalText: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    memoryVerse: {
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.primaryText,
      lineHeight: 19,
    },
    portionsSection: {
      gap: 10,
    },
    portionsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    portionsTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    portionsCount: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    checklist: {
      gap: 8,
    },
    checkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    checkRowChecked: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    checkRowMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    checkTextGroup: {
      flex: 1,
      gap: 2,
    },
    checkLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    checkLabelChecked: {
      color: colors.success,
      textDecorationLine: 'line-through',
    },
    checkSub: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    rowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    readLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.accentSoft,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
    },
    readLinkText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    soapLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
    },
    soapLinkText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
