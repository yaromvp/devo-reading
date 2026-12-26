import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  expandPlanPortionChapters,
  formatShortDateLabel,
  type DailyLog,
  type GraceCatchUpPlanState,
  type GraceOverdueDay,
  type PlanPortionChapterItem,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { confirmAction } from '@/utils/confirmDialog';

const PAGE_SIZE = 7;

export interface GraceFeedback {
  type: 'success' | 'error' | 'info';
  text: string;
}

interface GraceCatchUpModalProps {
  visible: boolean;
  behindPlans: GraceCatchUpPlanState[];
  initialPlanId: string | null;
  busyKey: string | null;
  rescheduling: boolean;
  feedback: GraceFeedback | null;
  onClose: () => void;
  onToggleOverdueChapter: (
    planState: GraceCatchUpPlanState,
    overdueDay: GraceOverdueDay,
    item: PlanPortionChapterItem,
    existingLog?: DailyLog
  ) => void;
  onCompleteOverdueDay: (
    planState: GraceCatchUpPlanState,
    overdueDay: GraceOverdueDay
  ) => void;
  onRescheduleWithGrace: (planState: GraceCatchUpPlanState) => void;
  onGoToPlanInToday: (planId: string) => void;
}

export function GraceCatchUpModal({
  visible,
  behindPlans,
  initialPlanId,
  busyKey,
  rescheduling,
  feedback,
  onClose,
  onToggleOverdueChapter,
  onCompleteOverdueDay,
  onRescheduleWithGrace,
  onGoToPlanInToday,
}: GraceCatchUpModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(initialPlanId);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const wasVisibleRef = useRef(false);

  // Solo reiniciar plan seleccionado y paginación al abrir el modal (`false -> true`),
  // no cada vez que `behindPlans` se actualiza tras marcar un capítulo.
  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) return;

    setVisibleLimit(PAGE_SIZE);
    if (initialPlanId && behindPlans.some((p) => p.plan.id === initialPlanId)) {
      setSelectedPlanId(initialPlanId);
    } else {
      setSelectedPlanId(behindPlans[0]?.plan.id ?? null);
    }
  }, [visible, initialPlanId, behindPlans]);

  const currentPlanState = useMemo(() => {
    if (behindPlans.length === 0) return null;
    if (selectedPlanId) {
      const matched = behindPlans.find((item) => item.plan.id === selectedPlanId);
      if (matched) return matched;
    }
    return behindPlans[0];
  }, [behindPlans, selectedPlanId]);

  const displayedOverdueDays = useMemo(() => {
    if (!currentPlanState) return [];
    return currentPlanState.overdueDays.slice(0, visibleLimit);
  }, [currentPlanState, visibleLimit]);

  const hasMoreOverdueDays =
    currentPlanState !== null && currentPlanState.overdueDays.length > visibleLimit;

  function confirmReschedule(planState: GraceCatchUpPlanState) {
    confirmAction({
      title: 'Reajustar fechas con Gracia',
      message: `Tu Día ${planState.enrollment.current_day} de "${planState.plan.title}" pasará a corresponder a hoy. No perderás ningún capítulo ya leído ni tu avance actual.`,
      confirmLabel: 'Reajustar ahora',
      cancelLabel: 'Cancelar',
      onConfirm: () => onRescheduleWithGrace(planState),
    });
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Cabecera serena estilo Stitch (Modo Gracia) */}
          <View style={styles.graceHeaderBanner}>
            <View style={styles.handleBar} />
            <View style={styles.header}>
              <View style={styles.headerTitleRow}>
                <View style={styles.headerIcon}>
                  <Ionicons name="leaf-outline" size={20} color={colors.graceText} />
                </View>
                <View style={styles.headerTextBlock}>
                  <Text style={styles.title}>Ponte al día sin culpa</Text>
                  <Text style={styles.subtitle}>Modo Gracia · Cero penalización</Text>
                </View>
              </View>
              <Pressable
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={20} color={colors.graceText} />
              </Pressable>
            </View>
          </View>

          {feedback ? (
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
                size={16}
                color={
                  feedback.type === 'error'
                    ? colors.danger
                    : feedback.type === 'info'
                      ? colors.graceText
                      : colors.success
                }
              />
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'error' && styles.feedbackErrorText,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          {!currentPlanState ? (
            <View style={styles.allCaughtUpBox}>
              <Ionicons name="checkmark-circle" size={44} color={colors.success} />
              <Text style={styles.allCaughtUpTitle}>¡Ya estás al día!</Text>
              <Text style={styles.allCaughtUpText}>
                Todos tus planes activos están sincronizados con el calendario de hoy.
              </Text>
              <Pressable style={styles.doneBtn} onPress={onClose}>
                <Text style={styles.doneBtnText}>Volver al calendario</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Selector si hay múltiples planes atrasados */}
              {behindPlans.length > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.planTabsRow}
                >
                  {behindPlans.map((entry) => {
                    const active = entry.plan.id === currentPlanState.plan.id;
                    return (
                      <Pressable
                        key={entry.plan.id}
                        style={[styles.planTab, active && styles.planTabActive]}
                        onPress={() => {
                          setSelectedPlanId(entry.plan.id);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        <Text
                          style={[styles.planTabText, active && styles.planTabTextActive]}
                          numberOfLines={1}
                        >
                          {entry.plan.title} ({entry.schedule.behindDays}d)
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {/* Resumen del atraso */}
              <View style={styles.summaryBox}>
                <Text style={styles.planName}>{currentPlanState.plan.title}</Text>
                <Text style={styles.planScheduleInfo}>
                  Vas en el Día {currentPlanState.enrollment.current_day} de{' '}
                  {currentPlanState.plan.total_days} · Tienes{' '}
                  <Text style={styles.boldGrace}>
                    {currentPlanState.schedule.behindDays}{' '}
                    {currentPlanState.schedule.behindDays === 1
                      ? 'día pendiente'
                      : 'días pendientes'}
                  </Text>{' '}
                  para alcanzar el Día {currentPlanState.schedule.expectedDay} de hoy.
                </Text>
                <Text style={styles.colorNote}>
                  Los días que completes desde aquí se reflejarán en el calendario con el tono
                  distintivo de Modo Gracia.
                </Text>
              </View>

              {/* Opción recomendada: Reprogramar calendario sin culpa */}
              <View style={styles.rescheduleCard}>
                <View style={styles.rescheduleTextBlock}>
                  <View style={styles.rescheduleTitleRow}>
                    <Text style={styles.rescheduleTitle}>Reprogramar mi plan desde hoy</Text>
                    <View style={styles.recommendedPill}>
                      <Text style={styles.recommendedPillText}>Recomendado</Text>
                    </View>
                  </View>
                  <Text style={styles.rescheduleDesc}>
                    Ajusta tu calendario suavemente desde hoy (Día {currentPlanState.enrollment.current_day}), sin perder tu racha ni lo que ya leíste.
                  </Text>
                </View>

                <Pressable
                  style={[styles.rescheduleBtn, rescheduling && styles.btnDisabled]}
                  onPress={() => confirmReschedule(currentPlanState)}
                  disabled={rescheduling || busyKey !== null}
                >
                  {rescheduling ? (
                    <ActivityIndicator size="small" color={colors.graceText} />
                  ) : (
                    <Ionicons name="calendar-outline" size={16} color={colors.graceText} />
                  )}
                  <Text style={styles.rescheduleBtnText}>
                    {rescheduling ? 'Reajustando...' : 'Reajustar fechas a hoy'}
                  </Text>
                </Pressable>
              </View>

              {/* Opción A: Completar días atrasados */}
              <View style={styles.overdueSection}>
                <Text style={styles.overdueSectionTitle}>
                  O completa tus días pendientes ahora
                </Text>

                {displayedOverdueDays.map((overdueDay) => {
                  const items = expandPlanPortionChapters(overdueDay.dayData.plan_portions);
                  const completedCount = items.filter((item) =>
                    Boolean(overdueDay.completedLogsByKey[item.key])
                  ).length;
                  const dayComplete = items.length > 0 && completedCount === items.length;
                  const dayBusyKey = `day:${currentPlanState.plan.id}:${overdueDay.dayData.day_number}`;
                  const isDayBusy = busyKey === dayBusyKey;

                  return (
                    <View key={overdueDay.dayData.id} style={styles.overdueDayCard}>
                      <View style={styles.overdueDayHeader}>
                        <View style={styles.overdueDayMeta}>
                          <View style={styles.dayPill}>
                            <Text style={styles.dayPillText}>
                              Día {overdueDay.dayData.day_number}
                            </Text>
                          </View>
                          <Text style={styles.scheduledDateText}>
                            {formatShortDateLabel(overdueDay.scheduledDate)}
                          </Text>
                        </View>

                        {!dayComplete ? (
                          <Pressable
                            style={[
                              styles.completeDayBtn,
                              (isDayBusy || rescheduling) && styles.btnDisabled,
                            ]}
                            onPress={() =>
                              onCompleteOverdueDay(currentPlanState, overdueDay)
                            }
                            disabled={busyKey !== null || rescheduling}
                          >
                            {isDayBusy ? (
                              <ActivityIndicator size="small" color={colors.onPrimary} />
                            ) : (
                              <>
                                <Ionicons name="checkmark-done" size={14} color={colors.onPrimary} />
                                <Text style={styles.completeDayBtnText}>Completar día</Text>
                              </>
                            )}
                          </Pressable>
                        ) : (
                          <View style={styles.dayDoneChip}>
                            <Ionicons name="heart" size={12} color={colors.graceText} />
                            <Text style={styles.dayDoneChipText}>Al día</Text>
                          </View>
                        )}
                      </View>

                      {overdueDay.dayData.devotional_title ? (
                        <Text style={styles.devotionalTitle}>
                          {overdueDay.dayData.devotional_title}
                        </Text>
                      ) : null}

                      <View style={styles.chaptersList}>
                        {items.map((item) => {
                          const existingLog = overdueDay.completedLogsByKey[item.key];
                          const checked = Boolean(existingLog);
                          const itemBusyKey = `${currentPlanState.plan.id}:${item.key}`;
                          const isItemBusy = busyKey === itemBusyKey;

                          return (
                            <Pressable
                              key={item.key}
                              style={[
                                styles.chapterRow,
                                checked && styles.chapterRowChecked,
                              ]}
                              onPress={() =>
                                onToggleOverdueChapter(
                                  currentPlanState,
                                  overdueDay,
                                  item,
                                  existingLog
                                )
                              }
                              disabled={busyKey !== null || rescheduling}
                            >
                              <View
                                style={[
                                  styles.checkbox,
                                  checked && styles.checkboxChecked,
                                ]}
                              >
                                {isItemBusy ? (
                                  <ActivityIndicator size="small" color={colors.graceText} />
                                ) : checked ? (
                                  <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                                ) : null}
                              </View>
                              <Text
                                style={[
                                  styles.chapterLabel,
                                  checked && styles.chapterLabelChecked,
                                ]}
                              >
                                {item.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}

                {hasMoreOverdueDays ? (
                  <Pressable
                    style={styles.loadMoreBtn}
                    onPress={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                  >
                    <Text style={styles.loadMoreText}>
                      Ver más días pendientes (
                      {currentPlanState.overdueDays.length - visibleLimit} restantes)
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                style={styles.goTodayLinkBtn}
                onPress={() => onGoToPlanInToday(currentPlanState.plan.id)}
              >
                <Ionicons name="sunny-outline" size={16} color={colors.primaryText} />
                <Text style={styles.goTodayLinkText}>Abrir este plan en Hoy</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '88%',
      overflow: 'hidden',
      paddingBottom: 20,
      gap: 12,
    },
    graceHeaderBanner: {
      backgroundColor: colors.graceLight,
      borderBottomWidth: 1,
      borderBottomColor: colors.graceBorder,
      paddingTop: 10,
      paddingHorizontal: 16,
      paddingBottom: 14,
      gap: 10,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.graceBorder,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    headerIcon: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTextBlock: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 19,
      fontWeight: '700',
      color: colors.graceText,
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.graceText,
    },
    rescheduleTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    recommendedPill: {
      backgroundColor: colors.graceLight,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    recommendedPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.graceText,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackInfo: {
      backgroundColor: colors.graceLight,
      borderColor: colors.graceBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    feedbackErrorText: {
      color: colors.danger,
    },
    allCaughtUpBox: {
      alignItems: 'center',
      paddingVertical: 28,
      paddingHorizontal: 16,
      gap: 10,
    },
    allCaughtUpTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    allCaughtUpText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    doneBtn: {
      marginTop: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderRadius: 12,
    },
    doneBtnText: {
      color: colors.onPrimary,
      fontWeight: '700',
      fontSize: 14,
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      paddingHorizontal: 16,
      gap: 14,
      paddingBottom: 16,
    },
    planTabsRow: {
      gap: 8,
      paddingVertical: 2,
    },
    planTab: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 220,
    },
    planTabActive: {
      backgroundColor: colors.grace,
      borderColor: colors.grace,
    },
    planTabText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    planTabTextActive: {
      color: colors.onPrimary,
    },
    summaryBox: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    planName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    planScheduleInfo: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    boldGrace: {
      color: colors.graceText,
      fontWeight: '700',
    },
    colorNote: {
      fontSize: 11,
      color: colors.graceText,
      backgroundColor: colors.graceLight,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
      overflow: 'hidden',
      lineHeight: 16,
    },
    rescheduleCard: {
      backgroundColor: colors.graceLight,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      gap: 10,
    },
    rescheduleTextBlock: {
      gap: 3,
    },
    rescheduleTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.graceText,
    },
    rescheduleDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    rescheduleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      paddingVertical: 10,
      borderRadius: 10,
    },
    rescheduleBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.graceText,
    },
    overdueSection: {
      gap: 10,
    },
    overdueSectionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    overdueDayCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    overdueDayHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    overdueDayMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    dayPill: {
      backgroundColor: colors.graceLight,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    dayPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.graceText,
    },
    scheduledDateText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    completeDayBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.grace,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    completeDayBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    dayDoneChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.graceLight,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
    },
    dayDoneChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.graceText,
    },
    devotionalTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    chaptersList: {
      gap: 6,
    },
    chapterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chapterRowChecked: {
      backgroundColor: colors.graceLight,
      borderColor: colors.graceBorder,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.grace,
      borderColor: colors.grace,
    },
    chapterLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    chapterLabelChecked: {
      color: colors.graceText,
    },
    loadMoreBtn: {
      alignItems: 'center',
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
    },
    loadMoreText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    goTodayLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
    },
    goTodayLinkText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    btnDisabled: {
      opacity: 0.6,
    },
  });
}
