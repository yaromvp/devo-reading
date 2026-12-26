import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  addDaysToDateString,
  BIBLE_BOOKS,
  buildDailyLogSignature,
  formatLongDateLabel,
  formatShortDateLabel,
  type BibleBook,
  type DailyLog,
} from '@reading-devo/shared';
import { BookPickerModal } from '@/components/daily/BookPickerModal';
import { ChapterSelector, type ReadingFeedback } from '@/components/daily/ChapterSelector';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface FreeGraceSubmitPayload {
  bookCode: string;
  startChapter: number;
  endChapter: number | null;
  startVerse: number | null;
  endVerse: number | null;
}

interface FreeGraceCatchUpModalProps {
  visible: boolean;
  targetDate: string | null;
  todayIso: string;
  recentMissedDates?: string[];
  existingLogsForDate: DailyLog[];
  saving: boolean;
  feedback: ReadingFeedback | null;
  onChangeDate: (dateIso: string) => void;
  onClose: () => void;
  onSubmit: (payload: FreeGraceSubmitPayload) => Promise<void> | void;
}

export function FreeGraceCatchUpModal({
  visible,
  targetDate,
  todayIso,
  recentMissedDates = [],
  existingLogsForDate,
  saving,
  feedback,
  onChangeDate,
  onClose,
  onSubmit,
}: FreeGraceCatchUpModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [selectedBook, setSelectedBook] = useState<BibleBook>(BIBLE_BOOKS[0]);
  const [startChapter, setStartChapter] = useState<number>(1);
  const [endChapter, setEndChapter] = useState<number | null>(null);
  const [startVerse, setStartVerse] = useState<number | null>(null);
  const [endVerse, setEndVerse] = useState<number | null>(null);
  const [bookPickerVisible, setBookPickerVisible] = useState(false);

  const isValidPastDate = Boolean(targetDate && targetDate < todayIso);
  const yesterdayIso = useMemo(() => addDaysToDateString(todayIso, -1), [todayIso]);
  const prevDateIso = targetDate ? addDaysToDateString(targetDate, -1) : null;
  const nextDateIso = targetDate ? addDaysToDateString(targetDate, 1) : null;
  const canGoNext = Boolean(nextDateIso && nextDateIso < todayIso);

  useEffect(() => {
    if (!visible) {
      setBookPickerVisible(false);
    }
  }, [visible]);

  const readChaptersForDate = useMemo(() => {
    const set = new Set<number>();
    for (const log of existingLogsForDate) {
      if (log.book_code === selectedBook.code && log.start_verse == null) {
        set.add(log.chapter);
      }
    }
    return set;
  }, [existingLogsForDate, selectedBook.code]);

  const readSignaturesForDate = useMemo(() => {
    const set = new Set<string>();
    for (const log of existingLogsForDate) {
      if (log.book_code === selectedBook.code) {
        set.add(buildDailyLogSignature(log.book_code, log.chapter, log.start_verse, log.end_verse));
      }
    }
    return set;
  }, [existingLogsForDate, selectedBook.code]);

  function handleSelectBook(book: BibleBook) {
    setSelectedBook(book);
    setStartChapter(1);
    setEndChapter(null);
    setStartVerse(null);
    setEndVerse(null);
    setBookPickerVisible(false);
  }

  function handleApplyChapterRange(nextStart: number, nextEnd: number | null) {
    setStartChapter(nextStart);
    setEndChapter(nextEnd);
    if (nextEnd !== null && nextEnd > nextStart) {
      setStartVerse(null);
      setEndVerse(null);
    }
  }

  function handleApplyVerseRange(nextStart: number | null, nextEnd: number | null) {
    setStartVerse(nextStart);
    setEndVerse(nextEnd);
  }

  function handleSubmit() {
    if (!isValidPastDate || saving) return;
    void onSubmit({
      bookCode: selectedBook.code,
      startChapter,
      endChapter,
      startVerse,
      endVerse,
    });
  }

  return (
    <>
      <Modal
        visible={visible && isValidPastDate && !bookPickerVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={onClose}
      >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerTitleBlock}>
            <View style={styles.badgeRow}>
              <Ionicons name="heart" size={14} color={colors.graceText} />
              <Text style={styles.badgeText}>Modo Gracia · Lectura Libre</Text>
            </View>
            <Text style={styles.headerTitle}>
              {targetDate ? formatLongDateLabel(targetDate) : ''}
            </Text>
          </View>
          <Pressable
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cerrar Modo Gracia"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.datePickerCard}>
            <View style={styles.dateStepperRow}>
              <Pressable
                style={styles.dateStepBtn}
                onPress={() => {
                  if (prevDateIso) onChangeDate(prevDateIso);
                }}
                disabled={saving || !prevDateIso}
                accessibilityRole="button"
                accessibilityLabel="Día anterior"
              >
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </Pressable>

              <Text style={styles.dateStepperLabel} numberOfLines={1}>
                {targetDate === yesterdayIso
                  ? `Ayer · ${formatShortDateLabel(targetDate)}`
                  : targetDate
                    ? formatLongDateLabel(targetDate)
                    : ''}
              </Text>

              <Pressable
                style={[styles.dateStepBtn, !canGoNext && styles.dateStepBtnDisabled]}
                onPress={() => {
                  if (nextDateIso && canGoNext) onChangeDate(nextDateIso);
                }}
                disabled={saving || !canGoNext}
                accessibilityRole="button"
                accessibilityLabel="Día siguiente"
                accessibilityState={{ disabled: !canGoNext }}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={canGoNext ? colors.textPrimary : colors.textMuted}
                />
              </Pressable>
            </View>

            {recentMissedDates.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dateChipsRow}
              >
                {recentMissedDates.map((dateIso) => {
                  const active = dateIso === targetDate;
                  return (
                    <Pressable
                      key={dateIso}
                      style={[styles.dateChip, active && styles.dateChipActive]}
                      onPress={() => onChangeDate(dateIso)}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.dateChipText, active && styles.dateChipTextActive]}>
                        {dateIso === yesterdayIso ? 'Ayer' : formatShortDateLabel(dateIso)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          <View style={styles.graceNote}>
            <Ionicons name="sparkles-outline" size={18} color={colors.graceText} />
            <Text style={styles.graceNoteText}>
              Registra tus capítulos leídos para esta fecha sin culpa. Se reflejarán en tu
              calendario como Modo Gracia y sumarán a tu racha y a Biblia 66.
            </Text>
          </View>

          <ChapterSelector
            book={selectedBook}
            startChapter={startChapter}
            endChapter={endChapter}
            startVerse={startVerse}
            endVerse={endVerse}
            readChaptersToday={readChaptersForDate}
            readSignaturesToday={readSignaturesForDate}
            saving={saving}
            feedback={feedback}
            onOpenBookPicker={() => setBookPickerVisible(true)}
            onApplyChapterRange={handleApplyChapterRange}
            onApplyVerseRange={handleApplyVerseRange}
            onSubmit={handleSubmit}
          />
        </ScrollView>
      </SafeAreaView>
    </Modal>

    <BookPickerModal
      visible={visible && isValidPastDate && bookPickerVisible}
      selectedBookCode={selectedBook.code}
      onSelect={handleSelectBook}
      onClose={() => setBookPickerVisible(false)}
    />
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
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
    headerTitleBlock: {
      flex: 1,
      gap: 4,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    badgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.graceText,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      textTransform: 'capitalize',
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: 16,
      gap: 14,
      paddingBottom: 32,
    },
    datePickerCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 10,
    },
    dateStepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    dateStepBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateStepBtnDisabled: {
      opacity: 0.45,
    },
    dateStepperLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      textTransform: 'capitalize',
    },
    dateChipsRow: {
      gap: 8,
      paddingHorizontal: 2,
    },
    dateChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dateChipActive: {
      backgroundColor: colors.grace,
      borderColor: colors.grace,
    },
    dateChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dateChipTextActive: {
      color: colors.onPrimary,
    },
    graceNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: colors.graceLight,
      borderColor: colors.graceBorder,
      borderWidth: 1,
      borderRadius: 14,
      padding: 13,
    },
    graceNoteText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      color: colors.graceText,
    },
  });
}
