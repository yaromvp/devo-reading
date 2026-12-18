import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BIBLE_BOOK_MAP,
  formatChapterNumbersSummary,
  formatChapterWithVersesLabel,
  formatDailyLogLabel,
  type DailyLog,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface TodayReadingsListProps {
  logs: DailyLog[];
  loading: boolean;
  deletingId: string | null;
  pendingIds?: ReadonlySet<string>;
  onRemoveLog: (log: DailyLog) => void;
  onUseForSoap?: (
    bookCode: string,
    chapter: number,
    startVerse?: number | null,
    endVerse?: number | null
  ) => void;
  onOpenReader?: (
    bookCode: string,
    chapter: number,
    startVerse?: number | null,
    endVerse?: number | null
  ) => void;
}

interface BookGroup {
  bookCode: string;
  bookName: string;
  summary: string;
  items: DailyLog[];
}

export function TodayReadingsList({
  logs,
  loading,
  deletingId,
  pendingIds,
  onRemoveLog,
  onUseForSoap,
  onOpenReader,
}: TodayReadingsListProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const groups = useMemo<BookGroup[]>(() => {
    const byBook = new Map<string, DailyLog[]>();
    for (const log of logs) {
      if (!byBook.has(log.book_code)) {
        byBook.set(log.book_code, []);
      }
      byBook.get(log.book_code)!.push(log);
    }

    return Array.from(byBook.entries()).map(([bookCode, items]) => {
      const sortedItems = [...items].sort((a, b) => {
        if (a.chapter !== b.chapter) return a.chapter - b.chapter;
        const startA = a.start_verse ?? 0;
        const startB = b.start_verse ?? 0;
        if (startA !== startB) return startA - startB;
        return (a.end_verse ?? 0) - (b.end_verse ?? 0);
      });
      const book = BIBLE_BOOK_MAP.get(bookCode);
      return {
        bookCode,
        bookName: book?.name ?? bookCode,
        summary: formatChapterNumbersSummary(sortedItems.map((item) => item.chapter)),
        items: sortedItems,
      };
    });
  }, [logs]);

  const hasVerseLogs = useMemo(() => logs.some((log) => log.start_verse != null), [logs]);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="checkmark-done-circle-outline" size={20} color={colors.primaryText} />
          <Text style={styles.title}>Lecturas de hoy</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>
            {logs.length}{' '}
            {hasVerseLogs
              ? logs.length === 1
                ? 'lectura'
                : 'lecturas'
              : logs.length === 1
                ? 'cap'
                : 'caps'}
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.loadingText}>Cargando tus lecturas de hoy...</Text>
        </View>
      ) : logs.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Aún no has registrado capítulos hoy</Text>
          <Text style={styles.emptySubtitle}>
            Selecciona un libro y capítulo arriba para comenzar tu lectura de hoy.
          </Text>
        </View>
      ) : (
        <View style={styles.groupsList}>
          {groups.map((group) => (
            <View key={group.bookCode} style={styles.groupBlock}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupTitle}>
                  {group.bookName} {group.summary}
                </Text>
              </View>
              <View style={styles.chipsWrap}>
                {group.items.map((log) => {
                  const isDeleting = deletingId === log.id;
                  const chipLabel = formatChapterWithVersesLabel(
                    log.chapter,
                    log.start_verse,
                    log.end_verse
                  );
                  const fullLabel = formatDailyLogLabel(log);

                  return (
                    <View
                      key={log.id}
                      style={[
                        styles.logChip,
                        log.start_verse != null && styles.logChipPartial,
                      ]}
                    >
                      <Pressable
                        style={styles.logChipMain}
                        onPress={() =>
                          onUseForSoap?.(
                            log.book_code,
                            log.chapter,
                            log.start_verse,
                            log.end_verse
                          )
                        }
                        disabled={isDeleting}
                      >
                        <Text
                          style={[
                            styles.logChipText,
                            log.start_verse != null && styles.logChipTextPartial,
                          ]}
                        >
                          {chipLabel}
                        </Text>
                        {!log.is_free_reading ? (
                          <View style={styles.planMiniBadge}>
                            <Text style={styles.planMiniBadgeText}>Plan</Text>
                          </View>
                        ) : null}
                        {pendingIds?.has(log.id) ? (
                          <Ionicons
                            name="cloud-offline-outline"
                            size={13}
                            color={colors.warningText}
                          />
                        ) : null}
                      </Pressable>
                      {onOpenReader ? (
                        <Pressable
                          style={styles.readChipBtn}
                          onPress={() =>
                            onOpenReader(
                              log.book_code,
                              log.chapter,
                              log.start_verse,
                              log.end_verse
                            )
                          }
                          disabled={isDeleting}
                          hitSlop={6}
                          accessibilityLabel={`Leer ${fullLabel}`}
                        >
                          <Ionicons name="book-outline" size={14} color={colors.primaryText} />
                        </Pressable>
                      ) : null}
                      <Pressable
                        style={styles.removeBtn}
                        onPress={() => onRemoveLog(log)}
                        disabled={isDeleting}
                        hitSlop={6}
                        accessibilityLabel={`Desmarcar ${fullLabel}`}
                      >
                        {isDeleting ? (
                          <ActivityIndicator size="small" color={colors.danger} />
                        ) : (
                          <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
          <Text style={styles.tipText}>
            Toca un capítulo para enlazarlo al Diario Devocional, el libro para leerlo o × para desmarcarlo.
          </Text>
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    countBadge: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    countBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    loadingBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    emptyBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 14,
      gap: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    groupsList: {
      gap: 12,
    },
    groupBlock: {
      gap: 8,
    },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    groupTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    logChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 999,
      paddingLeft: 12,
      paddingRight: 6,
      paddingVertical: 6,
      gap: 6,
    },
    logChipPartial: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
    },
    logChipMain: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    logChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    logChipTextPartial: {
      color: colors.warningText,
    },
    planMiniBadge: {
      backgroundColor: colors.accent,
      borderRadius: 999,
      paddingHorizontal: 6,
      paddingVertical: 1,
    },
    planMiniBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: isDark ? colors.background : colors.onPrimary,
    },
    readChipBtn: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    removeBtn: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    tipText: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
  });
}
