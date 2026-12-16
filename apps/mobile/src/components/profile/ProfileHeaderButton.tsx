import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getFirstName(name?: string | null): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const first = trimmed.split(/\s+/)[0];
  return first || null;
}

interface ProfileHeaderButtonProps {
  compact?: boolean;
  showFirstName?: boolean;
}

/**
 * Botón persistente de Perfil en la esquina superior derecha de las pestañas principales.
 * Muestra las iniciales (o el primer nombre cuando `showFirstName` está activo)
 * y un pequeño indicador de estado/sincronización.
 */
export function ProfileHeaderButton({
  compact = false,
  showFirstName = false,
}: ProfileHeaderButtonProps) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { isOnline, pendingCount, failedCount } = useOffline();
  const styles = useThemedStyles(createStyles);

  const firstName = showFirstName ? getFirstName(profile?.full_name) : null;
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
      {firstName ? (
        <View style={[styles.avatar, styles.namePill]}>
          <Text style={[styles.avatarText, styles.namePillText]} numberOfLines={1}>
            {firstName}
          </Text>
        </View>
      ) : (
        <UserAvatar
          uri={profile?.avatar_url}
          name={profile?.full_name}
          fallbackText={profile?.email || user?.email}
          size={38}
          borderWidth={1.5}
          fontSize={13}
        />
      )}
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
    namePill: {
      width: undefined,
      minWidth: 44,
      maxWidth: 108,
      height: 36,
      borderRadius: 999,
      paddingHorizontal: 12,
    },
    avatarText: {
      color: colors.primaryText,
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    namePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      letterSpacing: 0,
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
