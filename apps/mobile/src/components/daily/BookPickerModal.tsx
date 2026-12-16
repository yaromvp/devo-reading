import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  BIBLE_BOOK_MAP,
  BIBLE_BOOKS,
  calculateCanonOverview,
  getLocalDateString,
  normalizeSearchText,
  type BibleBook,
  type BookProgress,
} from '@reading-devo/shared';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useAuth } from '@/context/AuthContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { fetchAllUserCanonLogs } from '@/services/canonService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

function getSectionIcon(sectionName: string): keyof typeof Ionicons.glyphMap {
  const lower = sectionName.toLowerCase();
  if (lower.includes('pentateuco')) return 'document-text-outline';
  if (lower.includes('histór') || lower.includes('hechos')) return 'compass-outline';
  if (lower.includes('poét') || lower.includes('sabidur')) return 'musical-notes-outline';
  if (lower.includes('profet') || lower.includes('apocalipsis')) return 'flame-outline';
  if (lower.includes('evangel')) return 'book-outline';
  return 'mail-outline';
}

type TestamentFilter = 'ALL' | 'AT' | 'NT';

interface BookSection {
  title: string;
  testament: 'AT' | 'NT';
  data: BibleBook[];
}

const PRECOMPUTED_BOOK_HAYSTACKS = BIBLE_BOOKS.map((book) => ({
  book,
  haystack: normalizeSearchText(`${book.name} ${book.shortName} ${book.code} ${book.section}`),
}));

interface BookPickerModalProps {
  visible: boolean;
  selectedBookCode?: string | null;
  highlightedBookCodes?: string[];
  title?: string;
  onSelect: (book: BibleBook) => void;
  onClose: () => void;
}

export function BookPickerModal({
  visible,
  selectedBookCode,
  highlightedBookCodes,
  title = 'Seleccionar libro bíblico',
  onSelect,
  onClose,
}: BookPickerModalProps) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [query, setQuery] = useState('');
  const [testament, setTestament] = useState<TestamentFilter>('ALL');
  const [progressByCode, setProgressByCode] = useState<Map<string, BookProgress>>(() => new Map());

  useEffect(() => {
    if (!visible) {
      setQuery('');
      return;
    }

    const userId = user?.id;
    if (!userId) return;

    let cancelled = false;
    void fetchAllUserCanonLogs(userId).then(({ logs, error }) => {
      if (cancelled || error) return;
      const overview = calculateCanonOverview(logs, getLocalDateString());
      const map = new Map<string, BookProgress>();
      for (const bp of overview.books) {
        map.set(bp.code, bp);
      }
      setProgressByCode(map);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.id, visible]);

  const highlightedSet = useMemo(
    () => new Set(highlightedBookCodes ?? []),
    [highlightedBookCodes]
  );

  const highlightedBooks = useMemo<BibleBook[]>(() => {
    if (!highlightedBookCodes || highlightedBookCodes.length === 0) return [];
    const seen = new Set<string>();
    const list: BibleBook[] = [];
    for (const code of highlightedBookCodes) {
      if (seen.has(code)) continue;
      const book = BIBLE_BOOK_MAP.get(code);
      if (book) {
        seen.add(code);
        list.push(book);
      }
    }
    return list;
  }, [highlightedBookCodes]);

  const sections = useMemo<BookSection[]>(() => {
    const normalizedQuery = normalizeSearchText(query);

    const map = new Map<string, BookSection>();
    for (const entry of PRECOMPUTED_BOOK_HAYSTACKS) {
      const { book, haystack } = entry;
      if (testament !== 'ALL' && book.testament !== testament) {
        continue;
      }
      if (normalizedQuery && !haystack.includes(normalizedQuery)) {
        continue;
      }

      const key = `${book.testament}-${book.section}`;
      if (!map.has(key)) {
        map.set(key, {
          title: book.section,
          testament: book.testament,
          data: [],
        });
      }
      map.get(key)!.data.push(book);
    }

    return Array.from(map.values());
  }, [query, testament]);

  function handleSelect(book: BibleBook) {
    onSelect(book);
    setQuery('');
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{title}</Text>
          <Pressable
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cerrar selector de libro"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Buscador y filtro AT / NT */}
        <View style={styles.controls}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar libro (ej. Salmos, Juan, 1 Cor)..."
              placeholderTextColor={colors.textSecondary}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => setQuery('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Limpiar búsqueda"
              >
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {(
              [
                { id: 'ALL', label: 'Todos (66)' },
                { id: 'AT', label: 'Antiguo (39)' },
                { id: 'NT', label: 'Nuevo (27)' },
              ] as const
            ).map((option) => {
              const active = testament === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setTestament(option.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!query.trim() && highlightedBooks.length > 0 ? (
            <View style={styles.quickRow}>
              <Text style={styles.quickLabel}>Leídos hoy</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickChipsContent}
                keyboardShouldPersistTaps="handled"
              >
                {highlightedBooks.map((book) => {
                  const isSelected = book.code === selectedBookCode;
                  return (
                    <Pressable
                      key={book.code}
                      style={[styles.quickChip, isSelected && styles.quickChipSelected]}
                      onPress={() => handleSelect(book)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          isSelected && styles.quickChipTextSelected,
                        ]}
                      >
                        {book.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </View>

        {/* Cuadrícula de libros agrupados por sección (estilo Biblia) */}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
        >
          {sections.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="book-outline" size={30} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>No se encontraron libros</Text>
              <Text style={styles.emptySubtitle}>
                Intenta buscar por nombre, abreviatura o cambia el filtro de Testamento.
              </Text>
            </View>
          ) : (
            sections.map((section) => {
              const totalBooks = section.data.length;
              let completedBooks = 0;
              let completedChapters = 0;
              let totalChapters = 0;

              for (const b of section.data) {
                const bp = progressByCode.get(b.code);
                const done = bp?.completedChapters ?? 0;
                const total = bp?.totalChapters ?? b.chapters;
                completedChapters += done;
                totalChapters += total;
                if (total > 0 && done >= total) {
                  completedBooks += 1;
                }
              }

              const isSectionComplete = totalChapters > 0 && completedChapters >= totalChapters;
              const isSectionStarted = completedChapters > 0 && !isSectionComplete;
              const iconName = getSectionIcon(section.title);
              const iconColor = isSectionComplete
                ? colors.primaryText
                : isSectionStarted
                  ? colors.accentText
                  : colors.textSecondary;

              return (
                <View key={`${section.testament}-${section.title}`} style={styles.sectionCard}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionHeaderLeft}>
                      <Ionicons name={iconName} size={17} color={iconColor} />
                      <Text style={styles.sectionTitle} numberOfLines={1}>
                        {section.title}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.sectionPill,
                        isSectionComplete
                          ? styles.sectionPillComplete
                          : isSectionStarted
                            ? styles.sectionPillStarted
                            : styles.sectionPillNeutral,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sectionPillText,
                          isSectionComplete
                            ? styles.sectionPillTextComplete
                            : isSectionStarted
                              ? styles.sectionPillTextStarted
                              : styles.sectionPillTextNeutral,
                        ]}
                      >
                        {completedBooks} / {totalBooks} libros
                        {isSectionComplete ? ' · 100%' : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.grid}>
                    {section.data.map((item) => {
                      const isSelected = item.code === selectedBookCode;
                      const isHighlighted = !isSelected && highlightedSet.has(item.code);
                      const bp = progressByCode.get(item.code);
                      const completedCh = bp?.completedChapters ?? 0;
                      const totalCh = bp?.totalChapters ?? item.chapters;
                      const isComplete = totalCh > 0 && completedCh >= totalCh;
                      const isInProgress = completedCh > 0 && !isComplete;
                      const fillPct = bp ? Math.min(100, Math.max(0, bp.percentage)) : 0;

                      return (
                        <Pressable
                          key={item.code}
                          style={({ pressed }) => [
                            styles.bookTile,
                            isComplete
                              ? styles.tileComplete
                              : isInProgress
                                ? styles.tileInProgress
                                : styles.tileEmpty,
                            isHighlighted && !isComplete && !isInProgress && styles.bookTileHighlighted,
                            isSelected && styles.bookTileSelected,
                            pressed && styles.bookTilePressed,
                          ]}
                          onPress={() => handleSelect(item)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          accessibilityLabel={`${item.name}, ${completedCh} de ${totalCh} capítulos completados`}
                        >
                          <View style={styles.tileTopRow}>
                            <Text
                              style={[
                                styles.fractionText,
                                isComplete
                                  ? styles.fractionComplete
                                  : isInProgress
                                    ? styles.fractionInProgress
                                    : styles.fractionEmpty,
                                isSelected && !isInProgress && styles.tileMetaSelected,
                              ]}
                              numberOfLines={1}
                            >
                              {completedCh}/{totalCh}
                            </Text>
                            {isComplete ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={16}
                                color={colors.primary}
                              />
                            ) : isInProgress ? (
                              <ProgressRing
                                percentage={fillPct}
                                size={16}
                                strokeWidth={2.5}
                                progressColor={colors.accent}
                                trackColor={colors.accentSoft}
                                centerLabel=""
                              />
                            ) : isSelected ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={15}
                                color={colors.primaryText}
                              />
                            ) : isHighlighted ? (
                              <View style={styles.tileReadDot} />
                            ) : null}
                          </View>

                          <Text
                            style={[
                              styles.tileName,
                              isSelected && styles.tileNameSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {item.name}
                          </Text>

                          {isComplete || isInProgress ? (
                            <View
                              style={[
                                styles.miniTrack,
                                {
                                  backgroundColor: isComplete
                                    ? colors.surface
                                    : colors.accentSoft,
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.miniFill,
                                  {
                                    width: `${Math.max(8, fillPct)}%`,
                                    backgroundColor: isComplete ? colors.primary : colors.accent,
                                  },
                                ]}
                              />
                            </View>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    controls: {
      padding: 16,
      gap: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: colors.background,
      minHeight: 44,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      paddingVertical: 8,
    },
    filterRow: {
      flexDirection: 'row',
      gap: 8,
    },
    filterChip: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
    },
    filterChipActive: {
      backgroundColor: colors.primary,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      color: colors.onPrimary,
    },
    quickRow: {
      gap: 6,
    },
    quickLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    quickChipsContent: {
      gap: 8,
      paddingRight: 8,
    },
    quickChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickChipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryText,
    },
    quickChipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    quickChipTextSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    listContent: {
      padding: 16,
      paddingBottom: 32,
      gap: 12,
    },
    sectionCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    sectionHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flex: 1,
    },
    sectionTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    sectionPill: {
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    sectionPillComplete: {
      backgroundColor: colors.primaryLight,
    },
    sectionPillStarted: {
      backgroundColor: colors.accentSoft,
    },
    sectionPillNeutral: {
      backgroundColor: colors.surfaceMuted,
    },
    sectionPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    sectionPillTextComplete: {
      color: colors.primaryText,
    },
    sectionPillTextStarted: {
      color: colors.accentText,
    },
    sectionPillTextNeutral: {
      color: colors.textSecondary,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    bookTile: {
      width: '31.4%',
      minHeight: 74,
      borderRadius: 12,
      borderWidth: 1,
      padding: 9,
      justifyContent: 'space-between',
      gap: 5,
    },
    tileComplete: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    tileInProgress: {
      backgroundColor: colors.surface,
      borderColor: colors.accent,
      borderWidth: 1.5,
    },
    tileEmpty: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    bookTileSelected: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    bookTileHighlighted: {
      borderColor: colors.accent,
      backgroundColor: colors.surface,
    },
    bookTilePressed: {
      opacity: 0.82,
    },
    tileTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    fractionText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    fractionComplete: {
      color: colors.primaryText,
    },
    fractionInProgress: {
      color: colors.accentText,
    },
    fractionEmpty: {
      color: colors.textSecondary,
    },
    tileMetaSelected: {
      color: colors.primaryText,
    },
    tileReadDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.accent,
    },
    tileName: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    tileNameSelected: {
      color: colors.primaryText,
    },
    miniTrack: {
      height: 4,
      borderRadius: 999,
      overflow: 'hidden',
    },
    miniFill: {
      height: '100%',
      borderRadius: 999,
    },
    emptyBox: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 48,
      paddingHorizontal: 24,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
  });
}
