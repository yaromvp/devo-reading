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
  normalizeVerseRange,
  type BibleBook,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface ReadingFeedback {
  type: 'success' | 'info' | 'error';
  text: string;
}

type ActivePickerTarget =
  | null
  | 'single_chapter'
  | 'start_chapter'
  | 'end_chapter'
  | 'start_verse'
  | 'end_verse';

interface ChapterSelectorProps {
  book: BibleBook;
  isRangeMode: boolean;
  startChapter: string;
  endChapter: string;
  useVerses: boolean;
  startVerse: string;
  endVerse: string;
  readChaptersToday: Set<number>;
  readSignaturesToday: Set<string>;
  saving: boolean;
  feedback: ReadingFeedback | null;
  onOpenBookPicker: () => void;
  onToggleRangeMode: (isRange: boolean) => void;
  onChangeStartChapter: (value: string) => void;
  onChangeEndChapter: (value: string) => void;
  onToggleUseVerses: (enabled: boolean) => void;
  onChangeStartVerse: (value: string) => void;
  onChangeEndVerse: (value: string) => void;
  onSubmit: () => void;
  onOpenReader?: (params: {
    bookCode: string;
    chapter: number;
    startVerse?: number | null;
    endVerse?: number | null;
  }) => void;
}

function parsePositiveInt(value: string): number | null {
  const cleaned = value.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function ChapterSelector({
  book,
  isRangeMode,
  startChapter,
  endChapter,
  useVerses,
  startVerse,
  endVerse,
  readChaptersToday,
  readSignaturesToday,
  saving,
  feedback,
  onOpenBookPicker,
  onToggleRangeMode,
  onChangeStartChapter,
  onChangeEndChapter,
  onToggleUseVerses,
  onChangeStartVerse,
  onChangeEndVerse,
  onSubmit,
  onOpenReader,
}: ChapterSelectorProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [activePicker, setActivePicker] = useState<ActivePickerTarget>(null);

  const parsedStart = useMemo(() => {
    const raw = parsePositiveInt(startChapter) ?? 1;
    return Math.min(book.chapters, Math.max(1, raw));
  }, [book.chapters, startChapter]);

  const parsedEnd = useMemo(() => {
    if (!isRangeMode) return parsedStart;
    const raw = parsePositiveInt(endChapter) ?? parsedStart;
    return Math.min(book.chapters, Math.max(parsedStart, raw));
  }, [book.chapters, endChapter, isRangeMode, parsedStart]);

  const chapterVerseCount = useMemo(
    () => getChapterVerseCount(book.code, parsedStart) ?? 1,
    [book.code, parsedStart]
  );

  const normalizedRange = useMemo(
    () => ({
      from: parsedStart,
      to: isRangeMode ? parsedEnd : parsedStart,
      count: isRangeMode ? parsedEnd - parsedStart + 1 : 1,
    }),
    [isRangeMode, parsedEnd, parsedStart]
  );

  const normalizedVerses = useMemo(() => {
    if (isRangeMode || !useVerses) {
      return { startVerse: null, endVerse: null, isValid: true };
    }

    const rawStartV = parsePositiveInt(startVerse);
    const rawEndV = endVerse.trim() ? parsePositiveInt(endVerse) : null;

    if (!rawStartV || rawStartV > chapterVerseCount) {
      return { startVerse: null, endVerse: null, isValid: false };
    }
    if (rawEndV !== null && (rawEndV < rawStartV || rawEndV > chapterVerseCount)) {
      return { startVerse: null, endVerse: null, isValid: false };
    }

    const checked = normalizeVerseRange(rawStartV, rawEndV, chapterVerseCount);
    if (checked.error) {
      return { startVerse: null, endVerse: null, isValid: false };
    }

    return {
      startVerse: checked.startVerse,
      endVerse: checked.endVerse,
      isValid: true,
    };
  }, [chapterVerseCount, endVerse, isRangeMode, startVerse, useVerses]);

  const allSelectedAlreadyRead = useMemo(() => {
    if (!normalizedVerses.isValid) return false;
    for (let ch = normalizedRange.from; ch <= normalizedRange.to; ch++) {
      const signature = buildDailyLogSignature(
        book.code,
        ch,
        normalizedRange.count === 1 ? normalizedVerses.startVerse : null,
        normalizedRange.count === 1 ? normalizedVerses.endVerse : null
      );
      if (!readSignaturesToday.has(signature)) return false;
    }
    return true;
  }, [book.code, normalizedRange, normalizedVerses, readSignaturesToday]);

  function applyQuickRangeSpan(span: number) {
    const end = Math.min(book.chapters, parsedStart + span - 1);
    onChangeStartChapter(String(parsedStart));
    onChangeEndChapter(String(end));
  }

  const verseSuffix = useMemo(() => {
    if (isRangeMode || !useVerses || !normalizedVerses.isValid) return '';
    return formatVerseRangeSuffix(normalizedVerses.startVerse, normalizedVerses.endVerse);
  }, [isRangeMode, normalizedVerses, useVerses]);

  const buttonLabel = useMemo(() => {
    if (!normalizedVerses.isValid) {
      return `Registrar lectura de ${book.name}`;
    }
    if (normalizedRange.count === 1) {
      return `Marcar ${book.name} ${normalizedRange.from}${verseSuffix} como leído`;
    }
    return `Marcar ${book.name} ${normalizedRange.from}–${normalizedRange.to} (${normalizedRange.count} caps)`;
  }, [book.name, normalizedRange, normalizedVerses.isValid, verseSuffix]);

  // Configuración dinámica del selector modal (lista/cuadrícula estricta)
  const pickerConfig = useMemo(() => {
    if (!activePicker) return null;

    if (activePicker === 'single_chapter' || activePicker === 'start_chapter') {
      const options = Array.from({ length: book.chapters }, (_, i) => i + 1);
      return {
        title:
          activePicker === 'single_chapter'
            ? `Capítulo de ${book.name}`
            : `Capítulo inicial — ${book.name}`,
        subtitle: `Selecciona un capítulo existente (1–${book.chapters})`,
        options,
        selectedValue: parsedStart,
        showReadLegend: true,
        allowClearOptional: false,
        clearLabel: '',
      };
    }

    if (activePicker === 'end_chapter') {
      const options = Array.from(
        { length: book.chapters - parsedStart + 1 },
        (_, i) => parsedStart + i
      );
      return {
        title: `Capítulo final — ${book.name}`,
        subtitle: `Selecciona entre el capítulo ${parsedStart} y el ${book.chapters}`,
        options,
        selectedValue: parsedEnd,
        showReadLegend: true,
        allowClearOptional: false,
        clearLabel: '',
      };
    }

    if (activePicker === 'start_verse') {
      const options = Array.from({ length: chapterVerseCount }, (_, i) => i + 1);
      return {
        title: `Versículo inicial — ${book.name} ${parsedStart}`,
        subtitle: `${book.name} ${parsedStart} tiene ${chapterVerseCount} ${chapterVerseCount === 1 ? 'versículo' : 'versículos'} (1–${chapterVerseCount})`,
        options,
        selectedValue: normalizedVerses.startVerse ?? 1,
        showReadLegend: false,
        allowClearOptional: false,
        clearLabel: '',
      };
    }

    // end_verse
    const minEndVerse = normalizedVerses.startVerse ?? 1;
    const options = Array.from(
      { length: Math.max(0, chapterVerseCount - minEndVerse + 1) },
      (_, i) => minEndVerse + i
    );
    return {
      title: `Versículo final — ${book.name} ${parsedStart}`,
      subtitle: `Elige hasta qué versículo leíste (${minEndVerse}–${chapterVerseCount}) o deja solo 1 versículo`,
      options,
      selectedValue: normalizedVerses.endVerse,
      showReadLegend: false,
      allowClearOptional: true,
      clearLabel: `Solo versículo ${minEndVerse} (sin rango)`,
    };
  }, [
    activePicker,
    book.chapters,
    book.name,
    chapterVerseCount,
    normalizedVerses.endVerse,
    normalizedVerses.startVerse,
    parsedEnd,
    parsedStart,
  ]);

  function handleSelectPickerValue(value: number | null) {
    if (!activePicker) return;

    if (activePicker === 'single_chapter' || activePicker === 'start_chapter') {
      if (value !== null) {
        onChangeStartChapter(String(value));
      }
    } else if (activePicker === 'end_chapter') {
      if (value !== null) {
        onChangeEndChapter(String(value));
      }
    } else if (activePicker === 'start_verse') {
      if (value !== null) {
        onChangeStartVerse(String(value));
      }
    } else if (activePicker === 'end_verse') {
      if (value === null || value === (normalizedVerses.startVerse ?? 1)) {
        onChangeEndVerse('');
      } else {
        onChangeEndVerse(String(value));
      }
    }

    setActivePicker(null);
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleGroup}>
          <Text style={styles.cardTitle}>Registrar Lectura Libre</Text>
          <Text style={styles.cardSubtitle}>
            Elige libro, capítulo(s) y opcionalmente los versículos exactos que leíste hoy.
          </Text>
        </View>
      </View>

      {/* Selector de Libro */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>Libro bíblico</Text>
        <Pressable style={styles.bookSelectorBtn} onPress={onOpenBookPicker} disabled={saving}>
          <View style={styles.bookSelectorLeft}>
            <View style={styles.bookIconWrap}>
              <Ionicons name="book-outline" size={18} color={colors.primaryText} />
            </View>
            <View>
              <Text style={styles.bookSelectorName}>{book.name}</Text>
              <Text style={styles.bookSelectorMeta}>
                {book.testament} · {book.section} · {book.chapters}{' '}
                {book.chapters === 1 ? 'capítulo' : 'capítulos'}
              </Text>
            </View>
          </View>
          <View style={styles.changeBadge}>
            <Text style={styles.changeBadgeText}>Cambiar</Text>
            <Ionicons name="chevron-down" size={15} color={colors.primaryText} />
          </View>
        </Pressable>
      </View>

      {/* Selector de modalidad: Un capítulo vs Rango */}
      {book.chapters > 1 ? (
        <View style={styles.modeRow}>
          <Pressable
            style={[styles.modePill, !isRangeMode && styles.modePillActive]}
            onPress={() => onToggleRangeMode(false)}
            disabled={saving}
          >
            <Text style={[styles.modePillText, !isRangeMode && styles.modePillTextActive]}>
              Un capítulo
            </Text>
          </Pressable>
          <Pressable
            style={[styles.modePill, isRangeMode && styles.modePillActive]}
            onPress={() => onToggleRangeMode(true)}
            disabled={saving}
          >
            <Text style={[styles.modePillText, isRangeMode && styles.modePillTextActive]}>
              Rango (ej. 1–3)
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Selectores desplegables de Capítulo(s) */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>
          {isRangeMode
            ? `Rango de capítulos (1–${book.chapters})`
            : `Capítulo (1–${book.chapters})`}
        </Text>

        {!isRangeMode ? (
          <Pressable
            style={({ pressed }) => [
              styles.dropdownBtn,
              pressed && styles.dropdownBtnPressed,
            ]}
            onPress={() => setActivePicker('single_chapter')}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={`Seleccionar capítulo de ${book.name}, actual ${parsedStart}`}
          >
            <View style={styles.dropdownLeft}>
              <Text style={styles.dropdownValue}>Capítulo {parsedStart}</Text>
              <Text style={styles.dropdownMeta}>
                {chapterVerseCount} {chapterVerseCount === 1 ? 'versículo' : 'versículos'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={colors.primaryText} />
          </Pressable>
        ) : (
          <View style={styles.inputsRow}>
            <View style={styles.pickerCol}>
              <Text style={styles.subLabel}>Desde</Text>
              <Pressable
                style={({ pressed }) => [
                  styles.dropdownBtn,
                  pressed && styles.dropdownBtnPressed,
                ]}
                onPress={() => setActivePicker('start_chapter')}
                disabled={saving}
              >
                <Text style={styles.dropdownValue}>Cap. {parsedStart}</Text>
                <Ionicons name="chevron-down" size={18} color={colors.primaryText} />
              </Pressable>
            </View>

            <View style={styles.pickerCol}>
              <Text style={styles.subLabel}>Hasta</Text>
              <Pressable
                style={({ pressed }) => [
                  styles.dropdownBtn,
                  pressed && styles.dropdownBtnPressed,
                ]}
                onPress={() => setActivePicker('end_chapter')}
                disabled={saving}
              >
                <Text style={styles.dropdownValue}>Cap. {parsedEnd}</Text>
                <Ionicons name="chevron-down" size={18} color={colors.primaryText} />
              </Pressable>
            </View>
          </View>
        )}

        {/* Atajos rápidos de rango */}
        {isRangeMode && book.chapters > 1 ? (
          <View style={styles.quickSpanRow}>
            {[2, 3, 5].map((span) => (
              <Pressable
                key={span}
                style={styles.quickSpanChip}
                onPress={() => applyQuickRangeSpan(span)}
                disabled={saving}
              >
                <Text style={styles.quickSpanText}>{span} capítulos</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Selector opcional de versículos (solo en modo Un capítulo) */}
        {!isRangeMode ? (
          <View style={styles.verseSection}>
            <View style={styles.verseHeaderRow}>
              <Text style={styles.label}>
                Alcance en {book.shortName} {parsedStart}
              </Text>
              <Text style={styles.verseCountPill}>1–{chapterVerseCount} vers.</Text>
            </View>

            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modePill, !useVerses && styles.modePillActive]}
                onPress={() => onToggleUseVerses(false)}
                disabled={saving}
              >
                <Text style={[styles.modePillText, !useVerses && styles.modePillTextActive]}>
                  Capítulo completo
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modePill, useVerses && styles.modePillActive]}
                onPress={() => onToggleUseVerses(true)}
                disabled={saving}
              >
                <Text style={[styles.modePillText, useVerses && styles.modePillTextActive]}>
                  Versículo(s)
                </Text>
              </Pressable>
            </View>

            {useVerses ? (
              <View style={styles.verseInputsBlock}>
                <View style={styles.inputsRow}>
                  <View style={styles.pickerCol}>
                    <Text style={styles.subLabel}>Desde versículo</Text>
                    <Pressable
                      style={({ pressed }) => [
                        styles.dropdownBtn,
                        pressed && styles.dropdownBtnPressed,
                      ]}
                      onPress={() => setActivePicker('start_verse')}
                      disabled={saving}
                    >
                      <Text style={styles.dropdownValue}>
                        Vers. {normalizedVerses.startVerse ?? 1}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.primaryText} />
                    </Pressable>
                  </View>

                  <View style={styles.pickerCol}>
                    <View style={styles.optionalLabelRow}>
                      <Text style={styles.subLabel}>Hasta (opcional)</Text>
                      {normalizedVerses.endVerse !== null ? (
                        <Pressable
                          onPress={() => onChangeEndVerse('')}
                          hitSlop={6}
                          disabled={saving}
                        >
                          <Text style={styles.clearVerseText}>Solo 1</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <Pressable
                      style={({ pressed }) => [
                        styles.dropdownBtn,
                        pressed && styles.dropdownBtnPressed,
                      ]}
                      onPress={() => setActivePicker('end_verse')}
                      disabled={saving}
                    >
                      <Text
                        style={[
                          styles.dropdownValue,
                          normalizedVerses.endVerse === null && styles.dropdownPlaceholder,
                        ]}
                        numberOfLines={1}
                      >
                        {normalizedVerses.endVerse !== null
                          ? `Vers. ${normalizedVerses.endVerse}`
                          : 'Solo este vers.'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.primaryText} />
                    </Pressable>
                  </View>
                </View>

                <Text style={styles.verseHelperText}>
                  Solo se muestran los versículos existentes de {book.name} {parsedStart} (1–
                  {chapterVerseCount}). Si lees todos sus versículos en partes, el capítulo se
                  marcará automáticamente como completado en Biblia 66.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {allSelectedAlreadyRead ? (
          <View style={styles.alreadyReadHint}>
            <Ionicons name="checkmark-done-outline" size={15} color={colors.success} />
            <Text style={styles.alreadyReadHintText}>
              {normalizedRange.count === 1
                ? `${book.name} ${normalizedRange.from}${verseSuffix} ya está registrado hoy.`
                : `Todos los capítulos de ${book.name} ${normalizedRange.from}–${normalizedRange.to} ya están registrados hoy.`}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Feedback */}
      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.type === 'success'
              ? styles.feedbackSuccess
              : feedback.type === 'info'
                ? styles.feedbackInfo
                : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={
              feedback.type === 'success'
                ? 'checkmark-circle-outline'
                : feedback.type === 'info'
                  ? 'information-circle-outline'
                  : 'alert-circle-outline'
            }
            size={18}
            color={
              feedback.type === 'success'
                ? colors.success
                : feedback.type === 'info'
                  ? colors.primaryText
                  : colors.danger
            }
          />
          <Text
            style={[
              styles.feedbackText,
              feedback.type === 'success'
                ? styles.feedbackTextSuccess
                : feedback.type === 'info'
                  ? styles.feedbackTextInfo
                  : styles.feedbackTextError,
            ]}
          >
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {/* Botón secundario para leer directamente dentro de la app */}
      {onOpenReader ? (
        <Pressable
          style={styles.readerBtn}
          onPress={() =>
            onOpenReader({
              bookCode: book.code,
              chapter: parsedStart,
              startVerse: !isRangeMode && useVerses ? normalizedVerses.startVerse : null,
              endVerse: !isRangeMode && useVerses ? normalizedVerses.endVerse : null,
            })
          }
          disabled={saving}
        >
          <Ionicons name="book-outline" size={18} color={colors.primaryText} />
          <Text style={styles.readerBtnText}>
            Leer {book.name} {parsedStart}
            {verseSuffix} ahora
          </Text>
        </Pressable>
      ) : null}

      {/* Botón primario */}
      <Pressable
        style={[
          styles.primaryBtn,
          (saving || !normalizedVerses.isValid || allSelectedAlreadyRead) && styles.btnDisabled,
        ]}
        onPress={onSubmit}
        disabled={saving || !normalizedVerses.isValid || allSelectedAlreadyRead}
      >
        {saving ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons name="checkmark-circle-outline" size={19} color={colors.onPrimary} />
            <Text style={styles.primaryBtnText}>{buttonLabel}</Text>
          </>
        )}
      </Pressable>

      {/* Modal Selector de Capítulos / Versículos existentes */}
      <Modal
        visible={pickerConfig !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActivePicker(null)}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          {pickerConfig ? (
            <>
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderCopy}>
                  <Text style={styles.modalTitle}>{pickerConfig.title}</Text>
                  <Text style={styles.modalSubtitle}>{pickerConfig.subtitle}</Text>
                </View>
                <Pressable
                  style={styles.closeBtn}
                  onPress={() => setActivePicker(null)}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={22} color={colors.textPrimary} />
                </Pressable>
              </View>

              {pickerConfig.showReadLegend ? (
                <View style={styles.legendRow}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                    <Text style={styles.legendText}>Seleccionado</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendDot,
                        {
                          backgroundColor: colors.primaryLight,
                          borderWidth: 1,
                          borderColor: colors.success,
                        },
                      ]}
                    />
                    <Text style={styles.legendText}>Con lectura hoy</Text>
                  </View>
                </View>
              ) : null}

              {pickerConfig.allowClearOptional ? (
                <View style={styles.clearOptionWrap}>
                  <Pressable
                    style={[
                      styles.clearOptionBtn,
                      pickerConfig.selectedValue === null && styles.clearOptionBtnActive,
                    ]}
                    onPress={() => handleSelectPickerValue(null)}
                  >
                    <Text
                      style={[
                        styles.clearOptionText,
                        pickerConfig.selectedValue === null && styles.clearOptionTextActive,
                      ]}
                    >
                      {pickerConfig.clearLabel}
                    </Text>
                    {pickerConfig.selectedValue === null ? (
                      <Ionicons name="checkmark-circle" size={18} color={colors.primaryText} />
                    ) : null}
                  </Pressable>
                </View>
              ) : null}

              <FlatList
                data={pickerConfig.options}
                keyExtractor={(item) => String(item)}
                numColumns={5}
                initialNumToRender={50}
                maxToRenderPerBatch={50}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                renderItem={({ item }) => {
                  const isSelected = pickerConfig.selectedValue === item;
                  const isReadToday = pickerConfig.showReadLegend && readChaptersToday.has(item);

                  return (
                    <Pressable
                      style={[
                        styles.gridCell,
                        isReadToday && styles.gridCellRead,
                        isSelected && styles.gridCellSelected,
                      ]}
                      onPress={() => handleSelectPickerValue(item)}
                    >
                      <Text
                        style={[
                          styles.gridCellText,
                          isReadToday && styles.gridCellTextRead,
                          isSelected && styles.gridCellTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    cardTitleGroup: {
      flex: 1,
      gap: 3,
    },
    cardTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    cardSubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    fieldGroup: {
      gap: 8,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    subLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 4,
    },
    bookSelectorBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 10,
    },
    bookSelectorLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    bookIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bookSelectorName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    bookSelectorMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 1,
    },
    changeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    changeBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    modeRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      padding: 3,
      gap: 4,
    },
    modePill: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 8,
      alignItems: 'center',
    },
    modePillActive: {
      backgroundColor: colors.surface,
    },
    modePillText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    modePillTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    inputsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    pickerCol: {
      flex: 1,
    },
    dropdownBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      backgroundColor: colors.background,
      paddingHorizontal: 12,
      paddingVertical: 11,
      minHeight: 46,
      gap: 8,
    },
    dropdownBtnPressed: {
      opacity: 0.78,
      borderColor: colors.primaryText,
    },
    dropdownLeft: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      flex: 1,
    },
    dropdownValue: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    dropdownPlaceholder: {
      fontWeight: '600',
      color: colors.textSecondary,
      fontSize: 13,
    },
    dropdownMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    quickSpanRow: {
      flexDirection: 'row',
      gap: 8,
    },
    quickSpanChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
    },
    quickSpanText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    verseSection: {
      gap: 8,
      marginTop: 4,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.surfaceMuted,
    },
    verseHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    verseCountPill: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    verseInputsBlock: {
      gap: 8,
    },
    optionalLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    clearVerseText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    verseHelperText: {
      fontSize: 11,
      lineHeight: 16,
      color: colors.textSecondary,
    },
    alreadyReadHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.successSoft,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    alreadyReadHintText: {
      flex: 1,
      fontSize: 12,
      color: colors.success,
      fontWeight: '600',
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
    },
    feedbackSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
    feedbackInfo: { backgroundColor: colors.primaryLight, borderColor: colors.primaryBorder },
    feedbackError: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextInfo: { color: colors.primaryText },
    feedbackTextError: { color: colors.danger },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 12,
      minHeight: 48,
    },
    primaryBtnText: {
      color: colors.onPrimary,
      fontWeight: '700',
      fontSize: 15,
    },
    btnDisabled: {
      opacity: 0.5,
    },
    modalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    modalHeaderCopy: {
      flex: 1,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    legendRow: {
      flexDirection: 'row',
      gap: 16,
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    legendDot: {
      width: 12,
      height: 12,
      borderRadius: 4,
    },
    legendText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    clearOptionWrap: {
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    clearOptionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    clearOptionBtnActive: {
      borderColor: colors.primaryText,
      backgroundColor: colors.primaryLight,
    },
    clearOptionText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    clearOptionTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    gridContent: {
      padding: 16,
      gap: 10,
    },
    gridRow: {
      gap: 10,
    },
    gridCell: {
      flex: 1,
      maxWidth: '18.5%',
      aspectRatio: 1,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridCellRead: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.success,
    },
    gridCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    gridCellText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    gridCellTextRead: {
      color: colors.success,
    },
    gridCellTextSelected: {
      color: colors.onPrimary,
    },
    readerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 12,
    },
    readerBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
