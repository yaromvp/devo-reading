import { useMemo, useState } from 'react';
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
  buildDailyLogSignature,
  formatVerseRangeSuffix,
  getChapterVerseCount,
  type BibleBook,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface ReadingFeedback {
  type: 'success' | 'info' | 'error';
  text: string;
}

type SmartGridModalKind = null | 'chapters' | 'verses';

interface ChapterSelectorProps {
  book: BibleBook;
  startChapter: number;
  endChapter: number | null;
  startVerse: number | null;
  endVerse: number | null;
  readChaptersToday: Set<number>;
  readSignaturesToday: Set<string>;
  saving: boolean;
  feedback: ReadingFeedback | null;
  onOpenBookPicker: () => void;
  onApplyChapterRange: (startChapter: number, endChapter: number | null) => void;
  onApplyVerseRange: (startVerse: number | null, endVerse: number | null) => void;
  onSubmit: () => void;
  onOpenReader?: (params: {
    bookCode: string;
    chapter: number;
    startVerse?: number | null;
    endVerse?: number | null;
  }) => void;
}

export function ChapterSelector({
  book,
  startChapter,
  endChapter,
  startVerse,
  endVerse,
  readChaptersToday,
  readSignaturesToday,
  saving,
  feedback,
  onOpenBookPicker,
  onApplyChapterRange,
  onApplyVerseRange,
  onSubmit,
  onOpenReader,
}: ChapterSelectorProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [activeModal, setActiveModal] = useState<SmartGridModalKind>(null);
  const [draftStart, setDraftStart] = useState<number | null>(null);
  const [draftEnd, setDraftEnd] = useState<number | null>(null);
  const [hasPickedInSession, setHasPickedInSession] = useState(false);

  const clampedStartChapter = useMemo(
    () => Math.min(book.chapters, Math.max(1, startChapter)),
    [book.chapters, startChapter]
  );

  const clampedEndChapter = useMemo(() => {
    if (endChapter == null || endChapter <= clampedStartChapter) return clampedStartChapter;
    return Math.min(book.chapters, endChapter);
  }, [book.chapters, clampedStartChapter, endChapter]);

  const isChapterRange = clampedEndChapter > clampedStartChapter;
  const chapterCount = clampedEndChapter - clampedStartChapter + 1;

  const chapterVerseCount = useMemo(
    () => getChapterVerseCount(book.code, clampedStartChapter) ?? 1,
    [book.code, clampedStartChapter]
  );

  const effectiveStartVerse = useMemo(() => {
    if (isChapterRange || startVerse == null) return null;
    return Math.min(chapterVerseCount, Math.max(1, startVerse));
  }, [chapterVerseCount, isChapterRange, startVerse]);

  const effectiveEndVerse = useMemo(() => {
    if (effectiveStartVerse == null || endVerse == null || endVerse <= effectiveStartVerse) {
      return null;
    }
    return Math.min(chapterVerseCount, endVerse);
  }, [chapterVerseCount, effectiveStartVerse, endVerse]);

  const hasCustomVerses = !isChapterRange && effectiveStartVerse !== null;

  const verseSuffix = useMemo(() => {
    if (!hasCustomVerses) return '';
    return formatVerseRangeSuffix(effectiveStartVerse, effectiveEndVerse);
  }, [effectiveEndVerse, effectiveStartVerse, hasCustomVerses]);

  const allSelectedAlreadyRead = useMemo(() => {
    for (let ch = clampedStartChapter; ch <= clampedEndChapter; ch++) {
      const signature = buildDailyLogSignature(
        book.code,
        ch,
        isChapterRange ? null : effectiveStartVerse,
        isChapterRange ? null : effectiveEndVerse
      );
      if (!readSignaturesToday.has(signature)) return false;
    }
    return true;
  }, [
    book.code,
    clampedEndChapter,
    clampedStartChapter,
    effectiveEndVerse,
    effectiveStartVerse,
    isChapterRange,
    readSignaturesToday,
  ]);

  const chapterFieldLabel = isChapterRange
    ? `${clampedStartChapter}–${clampedEndChapter}`
    : `${clampedStartChapter}`;

  const verseFieldLabel = useMemo(() => {
    if (isChapterRange) return 'Completos';
    if (effectiveStartVerse == null) return 'Todo';
    if (effectiveEndVerse != null && effectiveEndVerse > effectiveStartVerse) {
      return `${effectiveStartVerse}–${effectiveEndVerse}`;
    }
    return `${effectiveStartVerse}`;
  }, [effectiveEndVerse, effectiveStartVerse, isChapterRange]);

  const passageSummaryText = useMemo(() => {
    if (isChapterRange) {
      return `${book.name} ${clampedStartChapter}–${clampedEndChapter} · ${chapterCount} capítulos completos`;
    }
    if (effectiveStartVerse != null) {
      const verseSpan =
        effectiveEndVerse != null ? effectiveEndVerse - effectiveStartVerse + 1 : 1;
      return `${book.name} ${clampedStartChapter}${verseSuffix} · ${verseSpan} de ${chapterVerseCount} ${chapterVerseCount === 1 ? 'versículo' : 'versículos'}`;
    }
    return `${book.name} ${clampedStartChapter} · Capítulo completo (${chapterVerseCount} ${chapterVerseCount === 1 ? 'vers.' : 'vers.'})`;
  }, [
    book.name,
    chapterCount,
    chapterVerseCount,
    clampedEndChapter,
    clampedStartChapter,
    effectiveEndVerse,
    effectiveStartVerse,
    isChapterRange,
    verseSuffix,
  ]);

  const submitLabel = useMemo(() => {
    if (isChapterRange) {
      return `Marcar ${chapterCount} caps`;
    }
    if (hasCustomVerses) {
      return `Marcar v. ${verseFieldLabel}`;
    }
    return 'Marcar leído';
  }, [chapterCount, hasCustomVerses, isChapterRange, verseFieldLabel]);

  function openChaptersModal() {
    if (book.chapters <= 1) return;
    setDraftStart(clampedStartChapter);
    setDraftEnd(isChapterRange ? clampedEndChapter : null);
    setHasPickedInSession(false);
    setActiveModal('chapters');
  }

  function openVersesModal() {
    if (isChapterRange) return;
    setDraftStart(effectiveStartVerse);
    setDraftEnd(effectiveEndVerse);
    setHasPickedInSession(false);
    setActiveModal('verses');
  }

  function closeModal() {
    setActiveModal(null);
  }

  function handleGridCellPress(value: number) {
    if (!hasPickedInSession) {
      setDraftStart(value);
      setDraftEnd(null);
      setHasPickedInSession(true);
      return;
    }

    if (draftStart !== null && draftEnd === null) {
      // Doble toque sobre el mismo número: aplica de inmediato como selección única
      if (value === draftStart) {
        if (activeModal === 'chapters') {
          onApplyChapterRange(value, null);
        } else if (activeModal === 'verses') {
          onApplyVerseRange(value, null);
        }
        setActiveModal(null);
        return;
      }

      const from = Math.min(draftStart, value);
      const to = Math.max(draftStart, value);
      setDraftStart(from);
      setDraftEnd(to);
      return;
    }

    // Si ya había un rango activo o estaba vacío, inicia una nueva selección única
    setDraftStart(value);
    setDraftEnd(null);
  }

  function handleApplyModal() {
    if (activeModal === 'chapters') {
      const finalStart = draftStart ?? clampedStartChapter;
      const finalEnd = draftEnd !== null && draftEnd > finalStart ? draftEnd : null;
      onApplyChapterRange(finalStart, finalEnd);
    } else if (activeModal === 'verses') {
      if (draftStart === null) {
        onApplyVerseRange(null, null);
      } else {
        const finalEnd = draftEnd !== null && draftEnd > draftStart ? draftEnd : null;
        onApplyVerseRange(draftStart, finalEnd);
      }
    }
    setActiveModal(null);
  }

  function handleClearVersesInline() {
    onApplyVerseRange(null, null);
  }

  function handleApplyFullChapterInModal() {
    onApplyVerseRange(null, null);
    setActiveModal(null);
  }

  const gridOptions = useMemo(() => {
    if (activeModal === 'chapters') {
      return Array.from({ length: book.chapters }, (_, i) => i + 1);
    }
    if (activeModal === 'verses') {
      return Array.from({ length: chapterVerseCount }, (_, i) => i + 1);
    }
    return [];
  }, [activeModal, book.chapters, chapterVerseCount]);

  const modalTitle =
    activeModal === 'chapters'
      ? `Capítulos · ${book.name}`
      : `Versículos · ${book.name} ${clampedStartChapter}`;

  const modalPreview = useMemo(() => {
    if (activeModal === 'chapters') {
      const start = draftStart ?? clampedStartChapter;
      if (draftEnd !== null && draftEnd > start) {
        const count = draftEnd - start + 1;
        return `${book.name} ${start}–${draftEnd} (${count} caps)`;
      }
      return `${book.name} ${start}`;
    }
    if (draftStart === null) {
      return `${book.name} ${clampedStartChapter} · Capítulo completo`;
    }
    if (draftEnd !== null && draftEnd > draftStart) {
      return `${book.name} ${clampedStartChapter}:${draftStart}–${draftEnd}`;
    }
    return `${book.name} ${clampedStartChapter}:${draftStart}`;
  }, [activeModal, book.name, clampedStartChapter, draftEnd, draftStart]);

  const modalHint = useMemo(() => {
    if (!hasPickedInSession) {
      return 'Toca un número. Toca otro distinto para crear un rango.';
    }
    if (draftStart !== null && draftEnd === null) {
      return `Toca otro número para crear rango desde ${draftStart}, o toca ${draftStart} de nuevo para aplicar.`;
    }
    return 'Rango listo. Pulsa Aplicar o toca otro número para elegir de nuevo.';
  }, [draftEnd, draftStart, hasPickedInSession]);

  const applyModalButtonLabel = useMemo(() => {
    if (activeModal === 'chapters') {
      const start = draftStart ?? clampedStartChapter;
      if (draftEnd !== null && draftEnd > start) {
        return `Aplicar caps. ${start}–${draftEnd}`;
      }
      return `Aplicar cap. ${start}`;
    }
    if (draftStart === null) {
      return 'Usar capítulo completo';
    }
    if (draftEnd !== null && draftEnd > draftStart) {
      return `Aplicar v. ${draftStart}–${draftEnd}`;
    }
    return `Aplicar v. ${draftStart}`;
  }, [activeModal, clampedStartChapter, draftEnd, draftStart]);

  return (
    <View style={styles.card}>
      {/* Cabecera compacta */}
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Lectura Libre</Text>
        {allSelectedAlreadyRead ? (
          <View style={styles.readTodayPill}>
            <Ionicons name="checkmark-circle" size={13} color={colors.success} />
            <Text style={styles.readTodayPillText}>Leído hoy</Text>
          </View>
        ) : (
          <Text style={styles.headerMeta}>
            {book.chapters} {book.chapters === 1 ? 'cap' : 'caps'}
          </Text>
        )}
      </View>

      {/* Fila unificada: [Libro] [Cap.] [Vers.] */}
      <View style={styles.unifiedRow}>
        {/* Libro */}
        <Pressable
          style={({ pressed }) => [
            styles.selectorCell,
            styles.bookCell,
            pressed && styles.selectorCellPressed,
          ]}
          onPress={onOpenBookPicker}
          accessibilityRole="button"
          accessibilityLabel={`Libro seleccionado: ${book.name}. Toca para cambiar`}
        >
          <Text style={styles.cellLabel}>Libro</Text>
          <View style={styles.cellValueRow}>
            <Text style={styles.cellValue} numberOfLines={1}>
              {book.name}
            </Text>
            <Ionicons name="chevron-down" size={15} color={colors.textSecondary} />
          </View>
        </Pressable>

        {/* Capítulo(s) */}
        <Pressable
          style={({ pressed }) => [
            styles.selectorCell,
            styles.chapterCell,
            isChapterRange && styles.selectorCellHighlighted,
            book.chapters <= 1 && styles.selectorCellStatic,
            pressed && book.chapters > 1 && styles.selectorCellPressed,
          ]}
          onPress={openChaptersModal}
          disabled={book.chapters <= 1}
          accessibilityRole="button"
          accessibilityLabel={`Capítulo seleccionado: ${chapterFieldLabel}`}
        >
          <Text style={styles.cellLabel}>Cap.</Text>
          <View style={styles.cellValueRow}>
            <Text
              style={[
                styles.cellValue,
                isChapterRange && styles.cellValueHighlighted,
              ]}
              numberOfLines={1}
            >
              {chapterFieldLabel}
            </Text>
            {book.chapters > 1 ? (
              <Ionicons
                name="chevron-down"
                size={15}
                color={isChapterRange ? colors.primaryText : colors.textSecondary}
              />
            ) : null}
          </View>
        </Pressable>

        {/* Versículo(s) opcional */}
        {isChapterRange ? (
          <View
            style={[styles.selectorCell, styles.verseCell, styles.selectorCellMuted]}
            accessible
            accessibilityLabel="Capítulos completos al seleccionar un rango"
          >
            <Text style={styles.cellLabel}>Vers.</Text>
            <Text style={styles.cellValueMuted} numberOfLines={1}>
              Completos
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.selectorCell,
              styles.verseCell,
              styles.verseCellWrap,
              hasCustomVerses && styles.selectorCellHighlighted,
            ]}
          >
            <Pressable
              style={({ pressed }) => [
                styles.verseCellMainPress,
                pressed && styles.verseCellMainPressed,
              ]}
              onPress={openVersesModal}
              accessibilityRole="button"
              accessibilityLabel={`Versículos: ${verseFieldLabel}. Toca para elegir versículos`}
            >
              <Text style={styles.cellLabel}>Vers.</Text>
              <View style={styles.cellValueRow}>
                <Text
                  style={[
                    styles.cellValue,
                    !hasCustomVerses && styles.cellValuePlaceholder,
                    hasCustomVerses && styles.cellValueHighlighted,
                  ]}
                  numberOfLines={1}
                >
                  {verseFieldLabel}
                </Text>
                {!hasCustomVerses ? (
                  <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
                ) : null}
              </View>
            </Pressable>

            {hasCustomVerses ? (
              <Pressable
                style={styles.clearVerseBtn}
                onPress={handleClearVersesInline}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Volver a capítulo completo"
              >
                <Ionicons name="close-circle" size={17} color={colors.primaryText} />
              </Pressable>
            ) : null}
          </View>
        )}
      </View>

      {/* Resumen compacto del pasaje */}
      <Text style={styles.summaryLine} numberOfLines={1}>
        {passageSummaryText}
      </Text>

      {/* Feedback */}
      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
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
                  ? colors.primaryText
                  : colors.success
            }
          />
          <Text style={styles.feedbackText}>{feedback.text}</Text>
        </View>
      ) : null}

      {/* Acciones */}
      <View style={styles.actionsRow}>
        {onOpenReader ? (
          <Pressable
            style={[styles.readerBtn, saving && styles.submitBtnDisabled]}
            onPress={() =>
              onOpenReader({
                bookCode: book.code,
                chapter: clampedStartChapter,
                startVerse: effectiveStartVerse,
                endVerse: effectiveEndVerse,
              })
            }
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={`Leer ${book.name} ${clampedStartChapter}${verseSuffix} en el lector`}
          >
            <Ionicons name="book-outline" size={17} color={colors.primaryText} />
            <Text style={styles.readerBtnText}>Leer</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={[styles.submitBtn, saving && styles.submitBtnDisabled]}
          onPress={onSubmit}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={submitLabel}
        >
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} size="small" />
          ) : (
            <Ionicons
              name={allSelectedAlreadyRead ? 'checkmark-done-outline' : 'checkmark-circle-outline'}
              size={18}
              color={colors.onPrimary}
            />
          )}
          <Text style={styles.submitBtnText}>
            {saving ? 'Guardando...' : submitLabel}
          </Text>
        </Pressable>
      </View>

      {/* Modal Cuadrícula Inteligente de Rangos (Capítulos o Versículos) */}
      <Modal
        visible={activeModal !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeModal}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTextWrap}>
              <Text style={styles.modalTitle}>{modalTitle}</Text>
              <View style={styles.modalPreviewPill}>
                <Ionicons name="bookmark-outline" size={13} color={colors.primaryText} />
                <Text style={styles.modalPreviewText}>{modalPreview}</Text>
              </View>
              <Text style={styles.modalSubtitle}>{modalHint}</Text>
            </View>
            <Pressable
              style={styles.modalCloseBtn}
              onPress={closeModal}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cerrar selector"
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          {activeModal === 'chapters' && readChaptersToday.size > 0 ? (
            <View style={styles.modalLegendRow}>
              <View style={styles.legendDot} />
              <Text style={styles.modalLegendText}>
                Leído hoy ({readChaptersToday.size}{' '}
                {readChaptersToday.size === 1 ? 'capítulo' : 'capítulos'})
              </Text>
            </View>
          ) : null}

          <FlatList
            data={gridOptions}
            keyExtractor={(item) => String(item)}
            numColumns={5}
            initialNumToRender={45}
            maxToRenderPerBatch={35}
            contentContainerStyle={styles.gridContent}
            columnWrapperStyle={styles.gridRow}
            extraData={{ draftStart, draftEnd, activeModal }}
            renderItem={({ item }) => {
              const isEndpoint = item === draftStart || item === draftEnd;
              const isInRange =
                draftStart !== null &&
                draftEnd !== null &&
                item > draftStart &&
                item < draftEnd;
              const isReadToday =
                activeModal === 'chapters' && readChaptersToday.has(item);

              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.gridCell,
                    isInRange && styles.gridCellInRange,
                    isEndpoint && styles.gridCellSelected,
                    pressed && styles.gridCellPressed,
                  ]}
                  onPress={() => handleGridCellPress(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isEndpoint || isInRange }}
                >
                  <Text
                    style={[
                      styles.gridCellText,
                      isInRange && styles.gridCellTextInRange,
                      isEndpoint && styles.gridCellTextSelected,
                    ]}
                  >
                    {item}
                  </Text>
                  {isReadToday ? (
                    <View
                      style={[
                        styles.gridReadDot,
                        isEndpoint && styles.gridReadDotSelected,
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            }}
          />

          <View style={styles.modalFooter}>
            {activeModal === 'verses' ? (
              <Pressable
                style={styles.modalSecondaryBtn}
                onPress={handleApplyFullChapterInModal}
                accessibilityRole="button"
                accessibilityLabel="Usar capítulo completo"
              >
                <Text style={styles.modalSecondaryBtnText}>Todo el cap.</Text>
              </Pressable>
            ) : null}

            <Pressable
              style={styles.modalPrimaryBtn}
              onPress={handleApplyModal}
              accessibilityRole="button"
              accessibilityLabel={applyModalButtonLabel}
            >
              <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
              <Text style={styles.modalPrimaryBtnText}>{applyModalButtonLabel}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    headerMeta: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    readTodayPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    readTodayPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.success,
    },
    unifiedRow: {
      flexDirection: 'row',
      gap: 8,
    },
    selectorCell: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 11,
      paddingVertical: 9,
      minHeight: 56,
      justifyContent: 'center',
      gap: 2,
    },
    bookCell: {
      flex: 1.55,
    },
    chapterCell: {
      flex: 0.95,
    },
    verseCell: {
      flex: 1.1,
    },
    verseCellWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 0,
      paddingVertical: 0,
      overflow: 'hidden',
    },
    verseCellMainPress: {
      flex: 1,
      paddingHorizontal: 11,
      paddingVertical: 9,
      justifyContent: 'center',
      gap: 2,
    },
    verseCellMainPressed: {
      opacity: 0.72,
    },
    clearVerseBtn: {
      paddingRight: 8,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectorCellPressed: {
      opacity: 0.78,
      borderColor: colors.primaryText,
    },
    selectorCellHighlighted: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    selectorCellStatic: {
      backgroundColor: colors.surfaceMuted,
    },
    selectorCellMuted: {
      backgroundColor: colors.surfaceMuted,
      opacity: 0.75,
    },
    cellLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    cellValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    cellValue: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    cellValuePlaceholder: {
      color: colors.textSecondary,
      fontWeight: '600',
    },
    cellValueHighlighted: {
      color: colors.primaryText,
    },
    cellValueMuted: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    summaryLine: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.textSecondary,
      marginTop: -2,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      borderRadius: 10,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackInfo: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textPrimary,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    readerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 12,
      paddingHorizontal: 15,
      minHeight: 46,
    },
    readerBtnText: {
      color: colors.primaryText,
      fontSize: 14,
      fontWeight: '700',
    },
    submitBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      minHeight: 46,
    },
    submitBtnDisabled: {
      opacity: 0.6,
    },
    submitBtnText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    modalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
      gap: 12,
    },
    modalHeaderTextWrap: {
      flex: 1,
      gap: 6,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalPreviewPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    modalPreviewText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    modalSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    modalCloseBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalLegendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 16,
      paddingTop: 10,
    },
    legendDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.success,
    },
    modalLegendText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    gridContent: {
      padding: 16,
      paddingBottom: 24,
      gap: 8,
    },
    gridRow: {
      gap: 8,
    },
    gridCell: {
      flex: 1,
      maxWidth: '19%',
      aspectRatio: 1.15,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    gridCellInRange: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    gridCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    gridCellPressed: {
      opacity: 0.75,
    },
    gridCellText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    gridCellTextInRange: {
      color: colors.primaryText,
    },
    gridCellTextSelected: {
      color: colors.onPrimary,
    },
    gridReadDot: {
      position: 'absolute',
      bottom: 5,
      right: 5,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.success,
    },
    gridReadDotSelected: {
      backgroundColor: colors.onPrimary,
    },
    modalFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    modalSecondaryBtn: {
      paddingHorizontal: 14,
      minHeight: 46,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalSecondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalPrimaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 46,
      borderRadius: 12,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
    },
    modalPrimaryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
