import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BIBLE_BOOKS, TOTAL_BIBLE_CHAPTERS } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

/**
 * Vista Anual: Matriz Canónica de los 66 Libros (1,189 capítulos).
 * Integra automáticamente lecturas de planes y lecturas libres.
 */
export default function YearlyCanonScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Matriz Canónica (66 Libros)</Text>
      <Text style={styles.subtitle}>
        0 / {TOTAL_BIBLE_CHAPTERS} capítulos completados (0.0%)
      </Text>

      <View style={styles.grid}>
        {BIBLE_BOOKS.map((book) => (
          <View key={book.code} style={styles.bookTile}>
            <Text style={styles.bookShort}>{book.shortName}</Text>
            <Text style={styles.bookChapters}>0/{book.chapters}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  subtitle: { fontSize: 14, color: Colors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bookTile: {
    width: '23%',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  bookShort: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  bookChapters: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
});
