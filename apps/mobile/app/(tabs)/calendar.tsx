import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/theme/colors';

/**
 * Vistas Temporales: Semanal (con Grace Catch-up) y Mensual (Heatmap de hábito).
 */
export default function CalendarScreen() {
  const [view, setView] = useState<'weekly' | 'monthly'>('weekly');
  const weekDays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.segment}>
        <Pressable
          style={[styles.segmentBtn, view === 'weekly' && styles.segmentBtnActive]}
          onPress={() => setView('weekly')}
        >
          <Text style={[styles.segmentText, view === 'weekly' && styles.segmentTextActive]}>
            Semanal
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, view === 'monthly' && styles.segmentBtnActive]}
          onPress={() => setView('monthly')}
        >
          <Text style={[styles.segmentText, view === 'monthly' && styles.segmentTextActive]}>
            Mensual
          </Text>
        </Pressable>
      </View>

      {view === 'weekly' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ritmo Semanal & Modo Gracia</Text>
          <View style={styles.weekRow}>
            {weekDays.map((day) => (
              <View key={day} style={styles.dayPill}>
                <Text style={styles.dayLabel}>{day}</Text>
                <View style={styles.dot} />
              </View>
            ))}
          </View>
          <Text style={styles.hint}>
            Si dejaste algún día pendiente, el modo Grace Catch-up te ayuda a retomarlo sin frustración.
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Calendario Mensual (Heatmap)</Text>
          <Text style={styles.hint}>
            Aquí se mostrará la cuadrícula del mes con tus días completados (plan y lectura libre), racha activa y porcentaje mensual.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 16 },
  segment: { flexDirection: 'row', backgroundColor: Colors.surfaceMuted, borderRadius: 12, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: Colors.primary },
  segmentText: { fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: Colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  dayPill: { alignItems: 'center', gap: 6 },
  dayLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.primaryLight, borderWidth: 1, borderColor: Colors.primary },
  hint: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20 },
});
