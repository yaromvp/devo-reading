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
  normalizeSearchText,
  type BibleBook,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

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
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [query, setQuery] = useState('');
  const [testament, setTestament] = useState<TestamentFilter>('ALL');

  useEffect(() => {
    if (!visible) {
      setQuery('');
    }
  }, [visible]);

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
            sections.map((section) => (
              <View key={`${section.testament}-${section.title}`} style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle} numberOfLines={1}>
                    {section.title}
                  </Text>
                  <View style={styles.testamentTag}>
                    <Text style={styles.testamentTagText}>{section.testament}</Text>
                  </View>
                </View>

                <View style={styles.grid}>
                  {section.data.map((item) => {
                    const isSelected = item.code === selectedBookCode;
                    const isHighlighted = !isSelected && highlightedSet.has(item.code);
                    return (
                      <Pressable
                        key={item.code}
                        style={({ pressed }) => [
                          styles.bookTile,
                          isSelected && styles.bookTileSelected,
                          isHighlighted && styles.bookTileHighlighted,
                          pressed && styles.bookTilePressed,
                        ]}
                        onPress={() => handleSelect(item)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`${item.name}, ${item.chapters} ${
                          item.chapters === 1 ? 'capítulo' : 'capítulos'
                        }`}
                      >
                        <View style={styles.tileTopRow}>
                          <Text
                            style={[
                              styles.tileMeta,
                              isSelected && styles.tileMetaSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {item.chapters} {item.chapters === 1 ? 'cap.' : 'caps.'}
                          </Text>
                          {isSelected ? (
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
                          numberOfLines={2}
                        >
                          {item.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))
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
    sectionTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    testamentTag: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
    },
    testamentTagText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    bookTile: {
      width: '31.4%',
      minHeight: 68,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      padding: 9,
      justifyContent: 'space-between',
      gap: 6,
    },
    bookTileSelected: {
      borderColor: colors.primaryText,
      borderWidth: 1.5,
      backgroundColor: colors.primaryLight,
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
    tileMeta: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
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
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textPrimary,
      lineHeight: 16,
    },
    tileNameSelected: {
      color: colors.primaryText,
      fontWeight: '700',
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
