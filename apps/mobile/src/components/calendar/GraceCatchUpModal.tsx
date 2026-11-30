import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { Colors } from '@/theme/colors';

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
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(initialPlanId);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    if (visible) {
      setVisibleLimit(PAGE_SIZE);
      if (initialPlanId && behindPlans.some((p) => p.plan.id === initialPlanId)) {
        setSelectedPlanId(initialPlanId);
      } else {
        setSelectedPlanId(behindPlans[0]?.plan.id ?? null);
      }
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
    Alert.alert(
      'Reajustar fechas con Gracia',
      `Tu Día ${planState.enrollment.current_day} de "${planState.plan.title}" pasará a corresponder a hoy. No perderás ningún capítulo ya leído ni tu avance actual.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reajustar ahora',
          onPress: () => onRescheduleWithGrace(planState),
        },
      ]
    );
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
          {/* Cabecera */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIcon}>
                <Ionicons name="heart" size={18} color={Colors.grace} />
              </View>
              <View style={styles.headerTextBlock}>
                <Text style={styles.title}>Grace Catch-up</Text>
                <Text style={styles.subtitle}>Retoma tu plan con paz y sin frustración</Text>
              </View>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={8}
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={20} color={Colors.textPrimary} />
            </Pressable>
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
                    ? Colors.danger
                    : feedback.type === 'info'
                      ? Colors.grace
                      : Colors.success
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
              <Ionicons name="checkmark-circle" size={44} color={Colors.success} />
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
                  distintivo de Grace Catch-up.
                </Text>
              </View>

              {/* Opción B: Reajustar calendario sin culpa */}
              <View style={styles.rescheduleCard}>
                <View style={styles.rescheduleTextBlock}>
                  <Text style={styles.rescheduleTitle}>
                    Opción rápida: Reajustar calendario con Gracia
                  </Text>
                  <Text style={styles.rescheduleDesc}>
                    ¿Prefieres seguir desde el Día {currentPlanState.enrollment.current_day} hoy sin
                    acumular atrasos? Ajustamos la fecha de inicio manteniendo intacto todo lo que ya
                    leíste.
                  </Text>
                </View>

                <Pressable
                  style={[styles.rescheduleBtn, rescheduling && styles.btnDisabled]}
                  onPress={() => confirmReschedule(currentPlanState)}
                  disabled={rescheduling || busyKey !== null}
                >
                  {rescheduling ? (
                    <ActivityIndicator size="small" color={Colors.grace} />
                  ) : (
                    <Ionicons name="calendar-outline" size={16} color={Colors.grace} />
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
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <>
                                <Ionicons name="checkmark-done" size={14} color="#FFFFFF" />
                                <Text style={styles.completeDayBtnText}>Completar día</Text>
                              </>
                            )}
                          </Pressable>
                        ) : (
                          <View style={styles.dayDoneChip}>
                            <Ionicons name="heart" size={12} color={Colors.grace} />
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
                                  <ActivityIndicator size="small" color={Colors.grace} />
                                ) : checked ? (
                                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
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
                <Ionicons name="sunny-outline" size={16} color={Colors.primary} />
                <Text style={styles.goTodayLinkText}>Abrir este plan en Hoy</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 26, 23, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 12,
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
    gap: 10,
    flex: 1,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.graceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextBlock: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: '#E8F5EE',
    borderColor: '#C5E4D3',
  },
  feedbackInfo: {
    backgroundColor: Colors.graceLight,
    borderColor: '#BCDCE3',
  },
  feedbackError: {
    backgroundColor: '#FDECEC',
    borderColor: '#F3C6C6',
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  feedbackErrorText: {
    color: Colors.danger,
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
    color: Colors.textPrimary,
  },
  allCaughtUpText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  doneBtn: {
    marginTop: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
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
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    maxWidth: 220,
  },
  planTabActive: {
    backgroundColor: Colors.grace,
    borderColor: Colors.grace,
  },
  planTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  planTabTextActive: {
    color: '#FFFFFF',
  },
  summaryBox: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  planName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  planScheduleInfo: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  boldGrace: {
    color: Colors.grace,
    fontWeight: '700',
  },
  colorNote: {
    fontSize: 11,
    color: Colors.grace,
    backgroundColor: Colors.graceLight,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: 'hidden',
    lineHeight: 16,
  },
  rescheduleCard: {
    backgroundColor: Colors.graceLight,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BCDCE3',
    gap: 10,
  },
  rescheduleTextBlock: {
    gap: 3,
  },
  rescheduleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.grace,
  },
  rescheduleDesc: {
    fontSize: 12,
    color: '#254C56',
    lineHeight: 17,
  },
  rescheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.grace,
    paddingVertical: 10,
    borderRadius: 10,
  },
  rescheduleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.grace,
  },
  overdueSection: {
    gap: 10,
  },
  overdueSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  overdueDayCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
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
    backgroundColor: Colors.graceLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.grace,
  },
  scheduledDateText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  completeDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.grace,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  completeDayBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dayDoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.graceLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dayDoneChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.grace,
  },
  devotionalTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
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
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chapterRowChecked: {
    backgroundColor: Colors.graceLight,
    borderColor: '#BCDCE3',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: Colors.grace,
    borderColor: Colors.grace,
  },
  chapterLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  chapterLabelChecked: {
    color: Colors.grace,
  },
  loadMoreBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.surfaceMuted,
  },
  loadMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  goTodayLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: Colors.primaryLight,
  },
  goTodayLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
