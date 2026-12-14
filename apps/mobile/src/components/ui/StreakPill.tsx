import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface StreakPillProps {
  days: number;
  onPress?: () => void;
}

export function StreakPill({ days, onPress }: StreakPillProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const safeDays = Math.max(0, days);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.pill, pressed && onPress ? styles.pressed : null]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`Racha actual: ${safeDays} ${safeDays === 1 ? 'día' : 'días'}`}
    >
      <Ionicons
        name="flame"
        size={15}
        color={safeDays > 0 ? colors.accent : colors.textMuted}
      />
      <Text style={styles.text}>
        {safeDays} {safeDays === 1 ? 'día' : 'días'}
      </Text>
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 6,
    },
    pressed: {
      opacity: 0.85,
    },
    text: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
    },
  });
}
