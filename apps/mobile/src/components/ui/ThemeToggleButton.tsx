import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

/**
 * Selector minimalista de tema claro/oscuro con dos botones de ícono (Sol / Luna).
 */
export function ThemeToggleButton() {
  const { isDark, colors, setPreference } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.pill} accessibilityRole="radiogroup" accessibilityLabel="Tema de la aplicación">
      <Pressable
        onPress={() => setPreference('light')}
        hitSlop={4}
        accessibilityRole="radio"
        accessibilityState={{ selected: !isDark }}
        accessibilityLabel="Tema claro"
        style={({ pressed }) => [
          styles.iconBtn,
          !isDark && styles.iconBtnActive,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons
          name={!isDark ? 'sunny' : 'sunny-outline'}
          size={15}
          color={!isDark ? colors.accentText : colors.textSecondary}
        />
      </Pressable>

      <Pressable
        onPress={() => setPreference('dark')}
        hitSlop={4}
        accessibilityRole="radio"
        accessibilityState={{ selected: isDark }}
        accessibilityLabel="Tema oscuro"
        style={({ pressed }) => [
          styles.iconBtn,
          isDark && styles.iconBtnActive,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons
          name={isDark ? 'moon' : 'moon-outline'}
          size={15}
          color={isDark ? colors.primaryText : colors.textSecondary}
        />
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 2,
      gap: 2,
    },
    iconBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnActive: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pressed: {
      opacity: 0.75,
    },
  });
}
