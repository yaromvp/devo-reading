import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface DailyHeroCardProps {
  mode: 'plan' | 'free';
  completedCount: number;
  targetCount: number;
  freeChaptersToday: number;
  ctaLabel: string;
  onPressCta: () => void;
}

export function DailyHeroCard({
  mode,
  completedCount,
  targetCount,
  freeChaptersToday,
  ctaLabel,
  onPressCta,
}: DailyHeroCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const isPlanWithChapters = mode === 'plan' && targetCount > 0;
  const safeTarget = isPlanWithChapters ? targetCount : 1;
  const effectiveCompleted = isPlanWithChapters
    ? Math.min(completedCount, safeTarget)
    : Math.min(freeChaptersToday, 1);

  const percentage = Math.round((effectiveCompleted / safeTarget) * 100);
  const remaining = Math.max(0, safeTarget - effectiveCompleted);
  const isGoalDone = percentage >= 100;

  const sublabel = isPlanWithChapters
    ? `${completedCount} de ${safeTarget}`
    : freeChaptersToday > 0
      ? `${freeChaptersToday} hoy`
      : '0 de 1';

  const message = isPlanWithChapters
    ? isGoalDone
      ? '¡Completaste toda tu lectura de hoy! Excelente constancia.'
      : remaining === 1
        ? '¡Solo te falta 1 capítulo para mantener tu racha!'
        : `Te faltan ${remaining} capítulos para completar tu día.`
    : isGoalDone
      ? '¡Lectura diaria cumplida! Sigue disfrutando la Palabra a tu ritmo.'
      : 'Lee 1 capítulo hoy para mantener viva tu racha diaria.';

  const counterText = isPlanWithChapters
    ? `${completedCount} de ${safeTarget} ${safeTarget === 1 ? 'capítulo hoy' : 'capítulos hoy'}`
    : `${freeChaptersToday} ${freeChaptersToday === 1 ? 'capítulo leído hoy' : 'capítulos leídos hoy'}`;

  return (
    <View style={styles.card}>
      <ProgressRing
        percentage={percentage}
        size={94}
        strokeWidth={8}
        centerLabel={`${percentage}%`}
        centerSublabel={sublabel}
        showCheckBadge
      />

      <View style={styles.content}>
        <Text style={styles.title}>Tu meta de hoy</Text>
        <Text style={styles.subtitle}>{message}</Text>
        <Text style={styles.counterText}>{counterText}</Text>

        <Pressable
          onPress={onPressCta}
          style={({ pressed }) => [styles.ctaButton, pressed && styles.ctaPressed]}
          accessibilityRole="button"
          accessibilityLabel={ctaLabel}
        >
          <Text style={styles.ctaText}>{ctaLabel}</Text>
          <Ionicons name="arrow-forward" size={16} color={colors.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      padding: 18,
    },
    content: {
      flex: 1,
      gap: 6,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 19,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.2,
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: colors.textSecondary,
    },
    counterText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      fontVariant: ['tabular-nums'],
    },
    ctaButton: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 999,
      paddingHorizontal: 16,
      paddingVertical: 9,
      marginTop: 4,
    },
    ctaPressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    ctaText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
