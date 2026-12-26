import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  buildBookChaptersGrid,
  formatShortDateLabel,
  type BookChapterStatus,
  type BookProgress,
  type CanonScope,
  type DailyLog,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { getChapterCellVisualStyle } from './canonProgressTheme';

export interface BookModalFeedback {
  type: 'success' | 'info' | 'error';
  text: string;
}

interface PendingConfirmAction {
  label: string;
  tone: 'primary' | 'secondary' | 'danger';
  onPress: () => void;
}

interface PendingConfirmState {
  title: string;
  message: string;
  tone: 'primary' | 'warning';
  actions: PendingConfirmAction[];
}

interface BookChaptersModalProps {
  visible: boolean;
  book: BookProgress | null;
  logs: DailyLog[];
  scope: CanonScope;
  currentYear: number;
  busyChapter: number | null;
  markingRemaining: boolean;
  feedback: BookModalFeedback | null;
  onClose: () => void;
  onMarkChapter: (book: BookProgress, chapter: number) => void;
  onUnmarkLogs: (book: BookProgress, chapter: number, logIds: string[], label: string) => void;
  onMarkRemaining: (book: BookProgress, chapters: number[]) => void;
  onReadChapter?: (book: BookProgress, chapter: number) => void;
}

export function BookChaptersModal({
  visible,
  book,
  logs,
  scope,
  currentYear,
  busyChapter,
  markingRemaining,
  feedback,
  onClose,
  onMarkChapter,
  onUnmarkLogs,
  onMarkRemaining,
  onReadChapter,
}: BookChaptersModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);

  const hasReadChapter = Boolean(onReadChapter);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);
  const [tapMode, setTapMode] = useState<'progress' | 'read'>(
    hasReadChapter ? 'read' : 'progress'
  );

  useEffect(() => {
    setPendingConfirm(null);
    setTapMode(hasReadChapter ? 'read' : 'progress');
  }, [visible, book?.code, hasReadChapter]);

  const chaptersGrid = useMemo<BookChapterStatus[]>(() => {
    if (!book) return [];
    return buildBookChaptersGrid(book.code, logs);
  }, [book, logs]);

  const remainingChapters = useMemo(
    () => chaptersGrid.filter((item) => !item.isRead).map((item) => item.chapter),
    [chaptersGrid]
  );

  const completedCount = book ? book.totalChapters - remainingChapters.length : 0;
  const percentage =
    book && book.totalChapters > 0 ? Math.round((completedCount / book.totalChapters) * 100) : 0;
  const progressWidth = `${Math.min(100, Math.max(0, percentage))}%` as const;

  function handlePressChapter(item: BookChapterStatus) {
    if (!book || busyChapter !== null || markingRemaining) return;

    if (tapMode === 'read' && onReadChapter) {
      onReadChapter(book, item.chapter);
      return;
    }

    const passageLabel = `${book.name} ${item.chapter}`;

    if (!item.isRead) {
      if (item.source === 'partial_verses' && item.partialVerseLogs.length > 0) {
        const cov = item.verseCoverage;
        const partialIds = item.partialVerseLogs.map((l) => l.id);
        const detailMessage = cov
          ? `Leíste ${cov.coveredVersesCount}/${cov.totalVerses} versículos (v. ${cov.coveredRangesSummary}). Faltan: v. ${cov.missingRangesSummary}. Cuando completes todos los versículos o lo marques completo, contará en Biblia.`
          : `Tienes registrados solo versículos en este capítulo. Cuando completes todos sus versículos o lo marques completo, contará en Biblia.`;

        setPendingConfirm({
          title: `${passageLabel} (lectura parcial)`,
          message: detailMessage,
          tone: 'primary',
          actions: [
            {
              label: 'Quitar parciales',
              tone: 'secondary',
              onPress: () => {
                setPendingConfirm(null);
                onUnmarkLogs(book, item.chapter, partialIds, `${passageLabel} (parcial)`);
              },
            },
            {
              label: 'Marcar completo',
              tone: 'primary',
              onPress: () => {
                setPendingConfirm(null);
                onMarkChapter(book, item.chapter);
              },
            },
          ],
        });
        return;
      }

      setPendingConfirm(null);
      onMarkChapter(book, item.chapter);
      return;
    }

    const dateSuffix = item.lastReadDate
      ? ` (última lectura: ${formatShortDateLabel(item.lastReadDate)})`
      : '';

    // Capítulo vinculado a Plan + Lectura Libre
    if (item.source === 'both') {
      const freeLogIds = item.logs.filter((l) => l.is_free_reading).map((l) => l.id);
      const allLogIds = item.logs.map((l) => l.id);

      setPendingConfirm({
        title: `${passageLabel} está en un plan y en lectura libre`,
        message: `Este capítulo tiene registros de un plan de lectura y también de lectura libre${dateSuffix}. ¿Qué deseas desmarcar?`,
        tone: 'warning',
        actions: [
          {
            label: 'Solo libre',
            tone: 'secondary',
            onPress: () => {
              setPendingConfirm(null);
              onUnmarkLogs(book, item.chapter, freeLogIds, passageLabel);
            },
          },
          {
            label: 'Desmarcar todo',
            tone: 'danger',
            onPress: () => {
              setPendingConfirm(null);
              onUnmarkLogs(book, item.chapter, allLogIds, passageLabel);
            },
          },
        ],
      });
      return;
    }

    // Capítulo registrado únicamente dentro de un Plan
    if (item.source === 'plan') {
      const allLogIds = item.logs.map((l) => l.id);

      setPendingConfirm({
        title: `Desmarcar ${passageLabel} (Plan)`,
        message: `${passageLabel} fue marcado dentro de un plan de lectura${dateSuffix}. Si lo desmarcas, también se quitará del registro de ese plan.`,
        tone: 'warning',
        actions: [
          {
            label: 'Desmarcar igualmente',
            tone: 'danger',
            onPress: () => {
              setPendingConfirm(null);
              onUnmarkLogs(book, item.chapter, allLogIds, passageLabel);
            },
          },
        ],
      });
      return;
    }

    // Solo lectura libre: si se completó en partes o tiene múltiples registros, pide confirmación
    const allLogIds = item.logs.map((l) => l.id);
    if (item.verseCoverage?.completedViaParts) {
      setPendingConfirm({
        title: `Desmarcar ${passageLabel} (completado en partes)`,
        message: `Completaste los ${item.verseCoverage.totalVerses} versículos de ${passageLabel} en ${allLogIds.length} ${allLogIds.length === 1 ? 'registro' : 'registros'}${dateSuffix}. ¿Deseas eliminar esos registros?`,
        tone: 'warning',
        actions: [
          {
            label: 'Desmarcar',
            tone: 'danger',
            onPress: () => {
              setPendingConfirm(null);
              onUnmarkLogs(book, item.chapter, allLogIds, passageLabel);
            },
          },
        ],
      });
      return;
    }

    if (allLogIds.length > 1) {
      setPendingConfirm({
        title: `Desmarcar ${passageLabel}`,
        message: `Registraste este capítulo ${allLogIds.length} veces en lectura libre${dateSuffix}. ¿Deseas eliminar esos registros?`,
        tone: 'warning',
        actions: [
          {
            label: 'Desmarcar',
            tone: 'danger',
            onPress: () => {
              setPendingConfirm(null);
              onUnmarkLogs(book, item.chapter, allLogIds, passageLabel);
            },
          },
        ],
      });
      return;
    }

    setPendingConfirm(null);
    onUnmarkLogs(book, item.chapter, allLogIds, passageLabel);
  }

  function handleConfirmMarkRemaining() {
    if (!book || remainingChapters.length === 0 || busyChapter !== null || markingRemaining) {
      return;
    }

    const count = remainingChapters.length;
    const chaptersToMark = [...remainingChapters];

    setPendingConfirm({
      title: `Completar ${book.name}`,
      message:
        count === 1
          ? `Se marcará el capítulo faltante (${book.name} ${chaptersToMark[0]}) como lectura libre de hoy.`
          : `Se marcarán los ${count} capítulos faltantes de ${book.name} como lectura libre de hoy.`,
      tone: 'primary',
      actions: [
        {
          label: count === 1 ? 'Marcar capítulo' : `Marcar ${count} capítulos`,
          tone: 'primary',
          onPress: () => {
            setPendingConfirm(null);
            onMarkRemaining(book, chaptersToMark);
          },
        },
      ],
    });
  }

  const legendStyles = useMemo(
    () => ({
      none: getChapterCellVisualStyle('none', isDark),
      partial: getChapterCellVisualStyle('partial_verses', isDark),
      free: getChapterCellVisualStyle('free', isDark),
      plan: getChapterCellVisualStyle('plan', isDark),
      both: getChapterCellVisualStyle('both', isDark),
    }),
    [isDark]
  );

  return (
    <Modal
      visible={visible && book !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {book ? (
          <>
            {/* Cabecera */}
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title}>{book.name}</Text>
                <Text style={styles.subtitle}>
                  {book.testament === 'AT' ? 'Antiguo Testamento' : 'Nuevo Testamento'} ·{' '}
                  {book.section}
                  {scope === 'current_year' ? ` · Año ${currentYear}` : ''}
                </Text>
              </View>
              <Pressable
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={8}
                accessibilityLabel="Cerrar detalle del libro"
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            {/* Resumen de progreso del libro */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryTopRow}>
                <Text style={styles.summaryFraction}>
                  {completedCount} / {book.totalChapters}{' '}
                  {book.totalChapters === 1 ? 'capítulo' : 'capítulos'}
                </Text>
                <Text
                  style={[
                    styles.summaryPct,
                    percentage === 100 && styles.summaryPctComplete,
                  ]}
                >
                  {percentage}%
                </Text>
              </View>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: progressWidth }]} />
              </View>

              <View style={styles.summaryBottomRow}>
                <Text style={styles.summaryHint}>
                  {remainingChapters.length === 0
                    ? '¡Libro completado!'
                    : remainingChapters.length === 1
                      ? 'Falta 1 capítulo por leer'
                      : `Faltan ${remainingChapters.length} capítulos por leer`}
                </Text>

                {remainingChapters.length > 0 ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.markAllBtn,
                      (pressed || markingRemaining || busyChapter !== null) &&
                        styles.markAllBtnDisabled,
                    ]}
                    onPress={handleConfirmMarkRemaining}
                    disabled={markingRemaining || busyChapter !== null}
                  >
                    {markingRemaining ? (
                      <ActivityIndicator size="small" color={colors.primaryText} />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-done-outline"
                          size={15}
                          color={colors.primaryText}
                        />
                        <Text style={styles.markAllText}>Marcar faltantes</Text>
                      </>
                    )}
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Confirmación inline (compatible con iOS, Android y Web) */}
            {pendingConfirm ? (
              <View
                style={[
                  styles.confirmCard,
                  pendingConfirm.tone === 'warning'
                    ? styles.confirmCardWarning
                    : styles.confirmCardPrimary,
                ]}
              >
                <View style={styles.confirmHeader}>
                  <Ionicons
                    name={
                      pendingConfirm.tone === 'warning'
                        ? 'alert-circle-outline'
                        : 'checkmark-done-circle-outline'
                    }
                    size={18}
                    color={
                      pendingConfirm.tone === 'warning' ? colors.warning : colors.primaryText
                    }
                  />
                  <Text style={styles.confirmTitle}>{pendingConfirm.title}</Text>
                </View>

                <Text style={styles.confirmMessage}>{pendingConfirm.message}</Text>

                <View style={styles.confirmActions}>
                  <Pressable
                    style={styles.confirmCancelBtn}
                    onPress={() => setPendingConfirm(null)}
                  >
                    <Text style={styles.confirmCancelText}>Cancelar</Text>
                  </Pressable>

                  {pendingConfirm.actions.map((action) => (
                    <Pressable
                      key={action.label}
                      style={[
                        styles.confirmActionBtn,
                        action.tone === 'danger'
                          ? styles.confirmDangerBtn
                          : action.tone === 'secondary'
                            ? styles.confirmSecondaryBtn
                            : styles.confirmPrimaryBtn,
                      ]}
                      onPress={action.onPress}
                    >
                      <Text
                        style={[
                          styles.confirmActionText,
                          action.tone === 'secondary' && styles.confirmSecondaryText,
                          action.tone === 'danger' && styles.confirmDangerText,
                        ]}
                      >
                        {action.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Selector rápido de modo: Leer capítulo vs Marcar progreso */}
            {onReadChapter ? (
              <View style={styles.tapModeRow}>
                <Pressable
                  style={[
                    styles.tapModePill,
                    tapMode === 'read' && styles.tapModePillActive,
                  ]}
                  onPress={() => {
                    setPendingConfirm(null);
                    setTapMode('read');
                  }}
                >
                  <Ionicons
                    name="book-outline"
                    size={15}
                    color={tapMode === 'read' ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.tapModeText,
                      tapMode === 'read' && styles.tapModeTextActive,
                    ]}
                  >
                    Leer capítulo
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.tapModePill,
                    tapMode === 'progress' && styles.tapModePillActive,
                  ]}
                  onPress={() => setTapMode('progress')}
                >
                  <Ionicons
                    name="checkmark-done-outline"
                    size={15}
                    color={tapMode === 'progress' ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.tapModeText,
                      tapMode === 'progress' && styles.tapModeTextActive,
                    ]}
                  >
                    Marcar progreso
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Leyenda */}
            <View style={styles.legendRow}>
              <LegendItem
                color={legendStyles.none.backgroundColor}
                borderColor={legendStyles.none.borderColor}
                label="Pendiente"
              />
              <LegendItem
                color={legendStyles.partial.backgroundColor}
                borderColor={legendStyles.partial.borderColor}
                label="Parcial"
              />
              <LegendItem
                color={legendStyles.free.backgroundColor}
                borderColor={legendStyles.free.borderColor}
                label="Libre"
              />
              <LegendItem
                color={legendStyles.plan.backgroundColor}
                borderColor={legendStyles.plan.borderColor}
                label="Plan"
              />
              <LegendItem
                color={legendStyles.both.backgroundColor}
                borderColor={legendStyles.both.borderColor}
                label="Ambos"
              />
            </View>

            {/* Feedback inline */}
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
                  size={17}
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

            {/* Cuadrícula interactiva virtualizada de capítulos (rápida incluso en Salmos 150) */}
            <FlatList
              style={styles.gridScroll}
              contentContainerStyle={styles.gridContent}
              data={chaptersGrid}
              keyExtractor={(item) => String(item.chapter)}
              numColumns={5}
              columnWrapperStyle={styles.chaptersRow}
              initialNumToRender={35}
              maxToRenderPerBatch={35}
              windowSize={7}
              showsVerticalScrollIndicator
              extraData={{ busyChapter, markingRemaining, isDark }}
              renderItem={({ item }) => {
                const visual = getChapterCellVisualStyle(item.source, isDark);
                const isBusy = busyChapter === item.chapter;

                return (
                  <Pressable
                    style={({ pressed }) => [
                      styles.chapterCell,
                      {
                        backgroundColor: visual.backgroundColor,
                        borderColor: visual.borderColor,
                      },
                      pressed && styles.chapterCellPressed,
                    ]}
                    onPress={() => handlePressChapter(item)}
                    disabled={busyChapter !== null || markingRemaining}
                    accessibilityRole="button"
                    accessibilityLabel={`${book.name} capítulo ${item.chapter}, ${visual.label}`}
                  >
                    {isBusy ? (
                      <ActivityIndicator
                        size="small"
                        color={
                          item.source === 'plan' || item.source === 'both'
                            ? colors.onPrimary
                            : colors.primaryText
                        }
                      />
                    ) : (
                      <>
                        <Text style={[styles.chapterNumber, { color: visual.textColor }]}>
                          {item.chapter}
                        </Text>
                        {visual.dotColor ? (
                          <View
                            style={[styles.sourceDot, { backgroundColor: visual.dotColor }]}
                          />
                        ) : null}
                      </>
                    )}
                  </Pressable>
                );
              }}
              ListFooterComponent={
                <Text style={styles.footerTip}>
                  {tapMode === 'read'
                    ? `Toca cualquier número para abrir ese capítulo de ${book.name} en el lector bíblico.`
                    : 'Toca un capítulo pendiente para marcarlo como lectura libre de hoy, o toca un capítulo leído para desmarcarlo.'}
                </Text>
              }
            />
          </>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function LegendItem({
  color,
  borderColor,
  label,
}: {
  color: string;
  borderColor: string;
  label: string;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color, borderColor }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    headerText: {
      flex: 1,
    },
    title: {
      fontSize: 21,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 2,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryCard: {
      marginHorizontal: 16,
      marginTop: 14,
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    summaryTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    summaryFraction: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    summaryPct: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.primaryText,
    },
    summaryPctComplete: {
      color: colors.success,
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
    summaryBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    summaryHint: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
      flex: 1,
    },
    markAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    markAllBtnDisabled: {
      opacity: 0.6,
    },
    markAllText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    confirmCard: {
      marginHorizontal: 16,
      marginTop: 10,
      borderRadius: 14,
      borderWidth: 1,
      padding: 13,
      gap: 8,
    },
    confirmCardPrimary: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    confirmCardWarning: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
    },
    confirmHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    confirmTitle: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    confirmMessage: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.textSecondary,
    },
    confirmActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 2,
    },
    confirmCancelBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 9,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    confirmCancelText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    confirmActionBtn: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 9,
    },
    confirmPrimaryBtn: {
      backgroundColor: colors.primary,
    },
    confirmSecondaryBtn: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryText,
    },
    confirmDangerBtn: {
      backgroundColor: colors.dangerSolid,
    },
    confirmActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    confirmSecondaryText: {
      color: colors.primaryText,
    },
    confirmDangerText: {
      color: colors.onDanger,
    },
    legendRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 6,
      gap: 8,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    legendSwatch: {
      width: 13,
      height: 13,
      borderRadius: 4,
      borderWidth: 1,
    },
    legendLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginTop: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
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
    gridScroll: {
      flex: 1,
    },
    gridContent: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 14,
    },
    chaptersRow: {
      justifyContent: 'flex-start',
      gap: 8,
      marginBottom: 8,
    },
    chapterCell: {
      flex: 1,
      maxWidth: '18.5%',
      aspectRatio: 1.08,
      borderRadius: 11,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    chapterCellPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.96 }],
    },
    chapterNumber: {
      fontSize: 15,
      fontWeight: '700',
    },
    sourceDot: {
      width: 5,
      height: 5,
      borderRadius: 999,
      position: 'absolute',
      bottom: 6,
    },
    footerTip: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.textSecondary,
      textAlign: 'center',
      paddingHorizontal: 8,
    },
    tapModeRow: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginTop: 10,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 11,
      padding: 3,
      gap: 4,
    },
    tapModePill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 8,
      borderRadius: 9,
    },
    tapModePillActive: {
      backgroundColor: colors.primary,
    },
    tapModeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    tapModeTextActive: {
      color: colors.onPrimary,
    },
  });
}
