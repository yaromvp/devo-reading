import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface ProfileHeaderButtonProps {
  compact?: boolean;
}

/**
 * Botón persistente de Perfil en la esquina superior derecha de las pestañas principales.
 * Muestra las iniciales del usuario y un pequeño indicador de estado/sincronización.
 */
export function ProfileHeaderButton({ compact = false }: ProfileHeaderButtonProps) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { isOnline, pendingCount, failedCount } = useOffline();
  const styles = useThemedStyles(createStyles);

  const initials = getInitials(profile?.full_name, profile?.email || user?.email);
  const hasError = failedCount > 0;
  const hasPending = !isOnline || pendingCount > 0;

  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Abrir mi perfil y configuración"
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        pressed && styles.buttonPressed,
      ]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>
      <View
        style={[
          styles.dot,
          hasError ? styles.dotError : hasPending ? styles.dotPending : styles.dotOnline,
        ]}
      />
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    button: {
      marginRight: 14,
      position: 'relative',
    },
    buttonCompact: {
      marginRight: 0,
    },
    buttonPressed: {
      opacity: 0.78,
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
    },
    avatarText: {
      color: colors.primaryText,
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    dot: {
      position: 'absolute',
      bottom: -1,
      right: -1,
      width: 11,
      height: 11,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.background,
    },
    dotOnline: {
      backgroundColor: colors.primary,
    },
    dotPending: {
      backgroundColor: colors.warning,
    },
    dotError: {
      backgroundColor: colors.danger,
    },
  });
}
