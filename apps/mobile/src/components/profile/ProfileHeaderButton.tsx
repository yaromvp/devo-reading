import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { Colors } from '@/theme/colors';

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Botón persistente de Perfil en la esquina superior derecha de las pestañas principales.
 * Muestra las iniciales del usuario y un pequeño indicador si hay cambios offline pendientes.
 */
export function ProfileHeaderButton() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { isOnline, pendingCount, failedCount } = useOffline();

  const initials = getInitials(profile?.full_name, profile?.email || user?.email);
  const hasAttentionDot = !isOnline || pendingCount > 0 || failedCount > 0;

  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Abrir mi perfil y configuración"
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>
      {hasAttentionDot ? (
        <View
          style={[
            styles.dot,
            failedCount > 0 ? styles.dotError : styles.dotPending,
          ]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginRight: 14,
    position: 'relative',
  },
  buttonPressed: {
    opacity: 0.75,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.primaryLight,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  dotPending: {
    backgroundColor: Colors.warning,
  },
  dotError: {
    backgroundColor: Colors.danger,
  },
});
