import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { type BibleBook } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

export interface ReadingFeedback {
  type: 'success' | 'info' | 'error';
  text: string;
}

interface ChapterSelectorProps {
  book: BibleBook;
  isRangeMode: boolean;
  startChapter: string;
  endChapter: string;
  readChaptersToday: Set<number>;
  saving: boolean;
  feedback: ReadingFeedback | null;
  onOpenBookPicker: () => void;
  onToggleRangeMode: (isRange: boolean) => void;
  onChangeStartChapter: (value: string) => void;
  onChangeEndChapter: (value: string) => void;
  onSubmit: () => void;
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
  readChaptersToday,
  saving,
  feedback,
  onOpenBookPicker,
  onToggleRangeMode,
  onChangeStartChapter,
  onChangeEndChapter,
  onSubmit,
}: ChapterSelectorProps) {
  const [gridVisible, setGridVisible] = useState(false);
  const [draftStart, setDraftStart] = useState<number | null>(null);
  const [draftEnd, setDraftEnd] = useState<number | null>(null);

  const chapterNumbers = useMemo(
    () => Array.from({ length: book.chapters }, (_, index) => index + 1),
    [book.chapters]
  );

  const parsedStart = parsePositiveInt(startChapter);
  const parsedEnd = isRangeMode ? parsePositiveInt(endChapter) : parsedStart;

  const normalizedRange = useMemo(() => {
    if (!parsedStart) return null;
    if (!isRangeMode) {
      if (parsedStart > book.chapters) return null;
      return { from: parsedStart, to: parsedStart, count: 1 };
    }
    if (!parsedEnd) return null;
    if (parsedStart > book.chapters || parsedEnd > book.chapters) return null;
    const from = Math.min(parsedStart, parsedEnd);
    const to = Math.max(parsedStart, parsedEnd);
    return { from, to, count: to - from + 1 };
  }, [book.chapters, isRangeMode, parsedEnd, parsedStart]);

  const allSelectedAlreadyRead = useMemo(() => {
    if (!normalizedRange) return false;
    for (let ch = normalizedRange.from; ch <= normalizedRange.to; ch++) {
      if (!readChaptersToday.has(ch)) return false;
    }
    return true;
  }, [normalizedRange, readChaptersToday]);

  function stepValue(current: string, delta: number, setter: (next: string) => void) {
    const base = parsePositiveInt(current) ?? 1;
    const next = Math.min(book.chapters, Math.max(1, base + delta));
    setter(String(next));
  }

  function applyQuickRangeSpan(span: number) {
    const base = Math.min(book.chapters, Math.max(1, parsePositiveInt(startChapter) ?? 1));
    const end = Math.min(book.chapters, base + span - 1);
    onChangeStartChapter(String(base));
    onChangeEndChapter(String(end));
  }

  function openGridModal() {
    setDraftStart(parsedStart && parsedStart <= book.chapters ? parsedStart : 1);
    setDraftEnd(
      isRangeMode && parsedEnd && parsedEnd <= book.chapters
        ? parsedEnd
        : parsedStart && parsedStart <= book.chapters
          ? parsedStart
          : 1
    );
    setGridVisible(true);
  }

  function handleGridChapterPress(chapter: number) {
    if (!isRangeMode) {
      onChangeStartChapter(String(chapter));
      setGridVisible(false);
      return;
    }

    // En modo rango: primer toque fija inicio; segundo toque fija fin
    if (draftStart === null || (draftStart !== null && draftEnd !== null && draftEnd !== draftStart)) {
      setDraftStart(chapter);
      setDraftEnd(chapter);
    } else {
      const from = Math.min(draftStart, chapter);
      const to = Math.max(draftStart, chapter);
      setDraftStart(from);
      setDraftEnd(to);
    }
  }

  function confirmGridRange() {
    if (draftStart !== null) {
      const finalEnd = draftEnd ?? draftStart;
      onChangeStartChapter(String(Math.min(draftStart, finalEnd)));
      onChangeEndChapter(String(Math.max(draftStart, finalEnd)));
    }
    setGridVisible(false);
  }

  const buttonLabel = useMemo(() => {
    if (!normalizedRange) {
      return `Registrar lectura de ${book.name}`;
    }
    if (normalizedRange.count === 1) {
      return `Marcar ${book.name} ${normalizedRange.from} como leído`;
    }
    return `Marcar ${book.name} ${normalizedRange.from}–${normalizedRange.to} (${normalizedRange.count} caps)`;
  }, [book.name, normalizedRange]);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleGroup}>
          <Text style={styles.cardTitle}>Registrar Lectura Libre</Text>
          <Text style={styles.cardSubtitle}>
            Lee a tu propio ritmo en cualquier horario y marca un capítulo o un rango.
          </Text>
        </View>
      </View>

      {/* Selector de Libro */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>Libro bíblico</Text>
        <Pressable style={styles.bookSelectorBtn} onPress={onOpenBookPicker} disabled={saving}>
          <View style={styles.bookSelectorLeft}>
            <View style={styles.bookIconWrap}>
              <Ionicons name="book-outline" size={18} color={Colors.primary} />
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
            <Ionicons name="chevron-down" size={15} color={Colors.primary} />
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

      {/* Controles de Capítulo(s) */}
      <View style={styles.fieldGroup}>
        <View style={styles.chapterHeaderRow}>
          <Text style={styles.label}>
            {isRangeMode
              ? `Rango de capítulos (1–${book.chapters})`
              : `Capítulo (1–${book.chapters})`}
          </Text>
          <Pressable style={styles.gridTrigger} onPress={openGridModal} disabled={saving}>
            <Ionicons name="grid-outline" size={14} color={Colors.primary} />
            <Text style={styles.gridTriggerText}>Cuadrícula</Text>
          </Pressable>
        </View>

        <View style={styles.inputsRow}>
          {/* Capítulo único o Desde */}
          <View style={styles.stepperGroup}>
            {isRangeMode ? <Text style={styles.subLabel}>Desde</Text> : null}
            <View style={styles.stepperControl}>
              <Pressable
                style={styles.stepBtn}
                onPress={() => stepValue(startChapter, -1, onChangeStartChapter)}
                disabled={saving}
              >
                <Ionicons name="remove" size={18} color={Colors.textPrimary} />
              </Pressable>
              <TextInput
                style={styles.chapterInput}
                keyboardType="number-pad"
                maxLength={3}
                value={startChapter}
                onChangeText={(text) => onChangeStartChapter(text.replace(/[^0-9]/g, ''))}
                placeholder="1"
                placeholderTextColor={Colors.textSecondary}
                editable={!saving}
              />
              <Pressable
                style={styles.stepBtn}
                onPress={() => stepValue(startChapter, 1, onChangeStartChapter)}
                disabled={saving}
              >
                <Ionicons name="add" size={18} color={Colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Hasta (solo modo rango) */}
          {isRangeMode ? (
            <View style={styles.stepperGroup}>
              <Text style={styles.subLabel}>Hasta</Text>
              <View style={styles.stepperControl}>
                <Pressable
                  style={styles.stepBtn}
                  onPress={() => stepValue(endChapter, -1, onChangeEndChapter)}
                  disabled={saving}
                >
                  <Ionicons name="remove" size={18} color={Colors.textPrimary} />
                </Pressable>
                <TextInput
                  style={styles.chapterInput}
                  keyboardType="number-pad"
                  maxLength={3}
                  value={endChapter}
                  onChangeText={(text) => onChangeEndChapter(text.replace(/[^0-9]/g, ''))}
                  placeholder={String(Math.min(book.chapters, (parsedStart ?? 1) + 2))}
                  placeholderTextColor={Colors.textSecondary}
                  editable={!saving}
                />
                <Pressable
                  style={styles.stepBtn}
                  onPress={() => stepValue(endChapter, 1, onChangeEndChapter)}
                  disabled={saving}
                >
                  <Ionicons name="add" size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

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

        {allSelectedAlreadyRead && normalizedRange ? (
          <View style={styles.alreadyReadHint}>
            <Ionicons name="checkmark-done-outline" size={15} color={Colors.success} />
            <Text style={styles.alreadyReadHintText}>
              {normalizedRange.count === 1
                ? `${book.name} ${normalizedRange.from} ya está registrado hoy.`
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
                ? Colors.success
                : feedback.type === 'info'
                  ? Colors.primary
                  : Colors.danger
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

      {/* Botón primario */}
      <Pressable
        style={[
          styles.primaryBtn,
          (saving || !normalizedRange || allSelectedAlreadyRead) && styles.btnDisabled,
        ]}
        onPress={onSubmit}
        disabled={saving || !normalizedRange || allSelectedAlreadyRead}
      >
        {saving ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>{buttonLabel}</Text>
          </>
        )}
      </Pressable>

      {/* Modal Cuadrícula de Capítulos */}
      <Modal
        visible={gridVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setGridVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>{book.name}</Text>
              <Text style={styles.modalSubtitle}>
                {isRangeMode
                  ? 'Toca el capítulo inicial y luego el final del rango'
                  : 'Toca un capítulo para seleccionarlo'}
              </Text>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={() => setGridVisible(false)}
              hitSlop={8}
            >
              <Ionicons name="close" size={22} color={Colors.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.primary }]} />
              <Text style={styles.legendText}>Seleccionado</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.success },
                ]}
              />
              <Text style={styles.legendText}>Leído hoy</Text>
            </View>
          </View>

          <FlatList
            data={chapterNumbers}
            keyExtractor={(item) => String(item)}
            numColumns={5}
            initialNumToRender={45}
            maxToRenderPerBatch={45}
            contentContainerStyle={styles.gridContent}
            columnWrapperStyle={styles.gridRow}
            renderItem={({ item }) => {
              const isReadToday = readChaptersToday.has(item);
              const isInDraftRange =
                draftStart !== null &&
                draftEnd !== null &&
                item >= Math.min(draftStart, draftEnd) &&
                item <= Math.max(draftStart, draftEnd);

              return (
                <Pressable
                  style={[
                    styles.gridCell,
                    isReadToday && styles.gridCellRead,
                    isInDraftRange && styles.gridCellSelected,
                  ]}
                  onPress={() => handleGridChapterPress(item)}
                >
                  <Text
                    style={[
                      styles.gridCellText,
                      isReadToday && styles.gridCellTextRead,
                      isInDraftRange && styles.gridCellTextSelected,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            }}
          />

          {isRangeMode ? (
            <View style={styles.modalFooter}>
              <Pressable style={styles.primaryBtn} onPress={confirmGridRange}>
                <Text style={styles.primaryBtnText}>
                  {draftStart !== null
                    ? draftEnd !== null && draftEnd !== draftStart
                      ? `Usar rango ${book.name} ${Math.min(draftStart, draftEnd)}–${Math.max(draftStart, draftEnd)}`
                      : `Usar ${book.name} ${draftStart}`
                    : 'Confirmar selección'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
  },
  cardSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  bookSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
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
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookSelectorName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  bookSelectorMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  changeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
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
    backgroundColor: Colors.surface,
  },
  modePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  modePillTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  chapterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: Colors.primaryLight,
  },
  gridTriggerText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  stepperGroup: {
    flex: 1,
  },
  stepperControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceMuted,
  },
  chapterInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    paddingVertical: 8,
  },
  quickSpanRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickSpanChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
  },
  quickSpanText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  alreadyReadHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EDF7F2',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  alreadyReadHintText: {
    flex: 1,
    fontSize: 12,
    color: Colors.success,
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
  feedbackSuccess: { backgroundColor: '#EDF7F2', borderColor: '#C5E6D6' },
  feedbackInfo: { backgroundColor: Colors.primaryLight, borderColor: '#C6DCD3' },
  feedbackError: { backgroundColor: '#FDF2F2', borderColor: '#F3D0D0' },
  feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
  feedbackTextSuccess: { color: Colors.success },
  feedbackTextInfo: { color: Colors.primary },
  feedbackTextError: { color: Colors.danger },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    minHeight: 48,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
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
    color: Colors.textSecondary,
    fontWeight: '600',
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
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellRead: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.success,
  },
  gridCellSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  gridCellText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  gridCellTextRead: {
    color: Colors.success,
  },
  gridCellTextSelected: {
    color: '#FFFFFF',
  },
  modalFooter: {
    padding: 16,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
