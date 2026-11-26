import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors } from '@/theme/colors';

/**
 * Perfil y Comunidad: permite unirse al grupo de un pastor/líder mediante código
 * y, si el usuario es líder/admin, consultar el avance de su grupo.
 */
export default function ProfileGroupScreen() {
  const [inviteCode, setInviteCode] = useState('');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Mi Grupo de Discipulado</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Unirse con Código de Invitación</Text>
        <Text style={styles.hint}>
          Tu pastor o líder podrá acompañar tu constancia de lectura. Tus reflexiones y oraciones seguirán siendo 100% privadas.
        </Text>
        <TextInput
          style={styles.input}
          autoCapitalize="characters"
          value={inviteCode}
          onChangeText={setInviteCode}
          placeholder="Ej. JOV202"
        />
        <Pressable style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Unirme al Grupo</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  card: { backgroundColor: Colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  hint: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12, backgroundColor: Colors.background },
  primaryBtn: { backgroundColor: Colors.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
