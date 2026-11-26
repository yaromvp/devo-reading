import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  BIBLE_BOOKS,
  normalizeSearchText,
  type BibleBook,
} from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

type TestamentFilter = 'ALL' | 'AT' | 'NT';

interface BookSection {
  title: string;
  testament: 'AT' | 'NT';
  data: BibleBook[];
}

interface BookPickerModalProps {
  visible: boolean;
  selectedBookCode?: string | null;
  title?: string;
  onSelect: (book: BibleBook) => void;
  onClose: () => void;
}

export function BookPickerModal({
  visible,
  selectedBookCode,
  title = 'Seleccionar libro bíblico',
  onSelect,
  onClose,
}: BookPickerModalProps) {
  const [query, setQuery] = useState('');
  const [testament, setTestament] = useState<TestamentFilter>('ALL');

  const sections = useMemo<BookSection[]>(() => {
    const normalizedQuery = normalizeSearchText(query);

    const filtered = BIBLE_BOOKS.filter((book) => {
      if (testament !== 'ALL' && book.testament !== testament) {
        return false;
      }

      if (!normalizedQuery) return true;

      return (
        normalizeSearchText(book.name).includes(normalizedQuery) ||
        normalizeSearchText(book.shortName).includes(normalizedQuery) ||
        normalizeSearchText(book.code).includes(normalizedQuery) ||
        normalizeSearchText(book.section).includes(normalizedQuery)
      );
    });

    const map = new Map<string, BookSection>();
    for (const book of filtered) {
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
            accessibilityLabel="Cerrar selector de libro"
          >
            <Ionicons name="close" size={22} color={Colors.textPrimary} />
          </Pressable>
        </View>

        {/* Buscador y filtro AT / NT */}
        <View style={styles.controls}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={Colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar libro (ej. Salmos, Juan, 1 Cor)..."
              placeholderTextColor={Colors.textSecondary}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {(
              [
                { id: 'ALL', label: 'Todos (66)' },
                { id: 'AT', label: 'Antiguo Test. (39)' },
                { id: 'NT', label: 'Nuevo Test. (27)' },
              ] as const
            ).map((option) => {
              const active = testament === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setTestament(option.id)}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Lista de libros agrupados por sección */}
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="book-outline" size={30} color={Colors.textSecondary} />
              <Text style={styles.emptyTitle}>No se encontraron libros</Text>
              <Text style={styles.emptySubtitle}>
                Intenta buscar por nombre, abreviatura o cambia el filtro de Testamento.
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.testamentTag}>
                <Text style={styles.testamentTagText}>{section.testament}</Text>
              </View>
            </View>
          )}
          renderItem={({ item }) => {
            const isSelected = item.code === selectedBookCode;
            return (
              <Pressable
                style={[styles.bookRow, isSelected && styles.bookRowSelected]}
                onPress={() => handleSelect(item)}
              >
                <View style={styles.bookInfo}>
                  <Text style={[styles.bookName, isSelected && styles.bookNameSelected]}>
                    {item.name}
                  </Text>
                  <Text style={styles.bookMeta}>
                    {item.chapters} {item.chapters === 1 ? 'capítulo' : 'capítulos'}
                  </Text>
                </View>
                {isSelected ? (
                  <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary} />
                )}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: {
    padding: 16,
    gap: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: Colors.background,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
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
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  testamentTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
  },
  testamentTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
  },
  bookRowSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  bookInfo: {
    gap: 2,
  },
  bookName: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  bookNameSelected: {
    color: Colors.primary,
    fontWeight: '700',
  },
  bookMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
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
    color: Colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
});
