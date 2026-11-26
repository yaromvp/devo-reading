import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BIBLE_BOOKS } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

/**
 * Vista Diaria: soporta Modo Plan y Modo Lectura Libre (sin plan obligatorio)
 * junto con el espacio de reflexión devocional SOAP.
 */
export default function DailyScreen() {
  const [mode, setMode] = useState<'plan' | 'free'>('free');
  const [selectedBookIndex, setSelectedBookIndex] = useState(18); // Salmos por defecto
  const [chapterInput, setChapterInput] = useState('23');
  const [reflection, setReflection] = useState('');

  const selectedBook = BIBLE_BOOKS[selectedBookIndex];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.greeting}>Tu tiempo con la Palabra</Text>

      {/* Selector de modalidad: Con Plan vs Lectura Libre */}
      <View style={styles.segment}>
        <Pressable
          style={[styles.segmentBtn, mode === 'plan' && styles.segmentBtnActive]}
          onPress={() => setMode('plan')}
        >
          <Text style={[styles.segmentText, mode === 'plan' && styles.segmentTextActive]}>
            Mi Plan Diario
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, mode === 'free' && styles.segmentBtnActive]}
          onPress={() => setMode('free')}
        >
          <Text style={[styles.segmentText, mode === 'free' && styles.segmentTextActive]}>
            Lectura Libre
          </Text>
        </Pressable>
      </View>

      {mode === 'plan' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Porción del Plan Activo</Text>
          <Text style={styles.cardBody}>
            Activa un plan en la pestaña "Planes" para ver aquí tus capítulos diarios asignados.
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Registrar Lectura a tu Propio Ritmo</Text>
          <Text style={styles.label}>Libro seleccionado: {selectedBook.name}</Text>
          <View style={styles.row}>
            <Pressable
              style={styles.smallBtn}
              onPress={() =>
                setSelectedBookIndex((prev) => (prev > 0 ? prev - 1 : BIBLE_BOOKS.length - 1))
              }
            >
              <Text style={styles.smallBtnText}>◀ Anterior</Text>
            </Pressable>
            <Pressable
              style={styles.smallBtn}
              onPress={() =>
                setSelectedBookIndex((prev) => (prev + 1) % BIBLE_BOOKS.length)
              }
            >
              <Text style={styles.smallBtnText}>Siguiente ▶</Text>
            </Pressable>
          </View>
          <Text style={styles.label}>Capítulo (1 - {selectedBook.chapters})</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            value={chapterInput}
            onChangeText={setChapterInput}
            placeholder="Ej. 23"
          />
          <Pressable style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>
              Marcar {selectedBook.name} {chapterInput || '1'} como leído
            </Text>
          </Pressable>
        </View>
      )}

      {/* Reflexión Devocional SOAP */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Reflexión Devocional (SOAP)</Text>
        <Text style={styles.privacyHint}>🔒 100% privada — solo tú puedes ver tus notas.</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          multiline
          value={reflection}
          onChangeText={setReflection}
          placeholder="¿Qué te habló Dios hoy? (Escritura, Observación, Aplicación, Oración)"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 16 },
  greeting: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  segment: { flexDirection: 'row', backgroundColor: Colors.surfaceMuted, borderRadius: 12, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: Colors.primary },
  segmentText: { fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: Colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  cardBody: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  row: { flexDirection: 'row', gap: 8 },
  smallBtn: { flex: 1, backgroundColor: Colors.surfaceMuted, padding: 10, borderRadius: 8, alignItems: 'center' },
  smallBtnText: { color: Colors.textPrimary, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12, backgroundColor: Colors.background },
  textArea: { minHeight: 110, textAlignVertical: 'top' },
  primaryBtn: { backgroundColor: Colors.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  privacyHint: { fontSize: 12, color: Colors.textSecondary },
});
