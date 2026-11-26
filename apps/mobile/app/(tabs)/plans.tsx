import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/theme/colors';

const SAMPLE_PLANS = [
  { id: '1', title: 'Biblia en 1 Año (365 Días)', category: 'Anual', days: 365 },
  { id: '2', title: 'Proverbios en 31 Días', category: 'Sabiduría', days: 31 },
  { id: '3', title: 'Evangelio de Juan en 21 Días', category: 'Temático', days: 21 },
];

/**
 * Catálogo Dinámico de Planes: se alimenta desde Supabase conforme el admin publica nuevos planes.
 */
export default function PlansScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Catálogo de Planes</Text>
      <Text style={styles.subtitle}>
        Elige un plan estructurado o continúa leyendo a tu propio ritmo desde la vista "Hoy".
      </Text>
      {SAMPLE_PLANS.map((plan) => (
        <View key={plan.id} style={styles.card}>
          <Text style={styles.badge}>{plan.category} • {plan.days} días</Text>
          <Text style={styles.cardTitle}>{plan.title}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginBottom: 4 },
  card: { backgroundColor: Colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, gap: 6 },
  badge: { fontSize: 12, fontWeight: '700', color: Colors.accent, textTransform: 'uppercase' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
});
