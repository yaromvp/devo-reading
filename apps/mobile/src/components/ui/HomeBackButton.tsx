import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface HomeBackButtonProps {
  /** Muestra etiqueta "Inicio" junto a la flecha (default: false para cabeceras compactas). */
  showLabel?: boolean;
}

/**
 * Botón sobrio de regreso hacia la Vista Inicial (Hub) en las secciones principales.
 */
export function HomeBackButton({ showLabel = false }: HomeBackButtonProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  function handlePress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Volver al inicio"
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        showLabel && styles.buttonWithLabel,
        pressed && styles.buttonPressed,
      ]}
    >
      <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
      {showLabel ? <Text style={styles.label}>Inicio</Text> : null}
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    button: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonWithLabel: {
      width: 'auto',
      paddingHorizontal: 10,
      paddingRight: 12,
      flexDirection: 'row',
      gap: 2,
    },
    buttonPressed: {
      opacity: 0.78,
      transform: [{ scale: 0.96 }],
    },
    label: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
  });
}
