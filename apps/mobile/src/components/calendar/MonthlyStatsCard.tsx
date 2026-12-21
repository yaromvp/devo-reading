import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ActiveStreakStatus, MonthlyCalendarSummary } from '@reading-devo/shared';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface MonthlyStatsCardProps {
  streak: ActiveStreakStatus;
  summary: MonthlyCalendarSummary;
}

export function MonthlyStatsCard({ streak, summary }: MonthlyStatsCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const daysLabel =
    summary.elapsedDays > 0
      ? `${summary.activeDays}/${summary.elapsedDays} días`
      : `${summary.activeDays} días`;

  return (
    <View style={styles.row}>
      {/* Tarjeta 1: Racha activa (compacta) */}
      <View style={styles.streakCard}>
        <View style={styles.flameCircle}>
          <Ionicons
            name="flame"
            size={18}
            color={streak.currentStreak > 0 ? colors.accent : colors.textMuted}
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.valueRow}>
            <Text style={styles.streakNumber} numberOfLines={1}>
              {streak.currentStreak}
            </Text>
            <Text style={styles.bestText} numberOfLines={1}>
              Mejor {streak.bestStreak}
            </Text>
          </View>
          <Text style={styles.streakLabel} numberOfLines={1}>
            Racha activa
          </Text>
        </View>
      </View>

      {/* Tarjeta 2: Constancia del mes (compacta) */}
      <View style={styles.consistencyCard}>
        <ProgressRing
          percentage={summary.consistencyPercentage}
          size={40}
          strokeWidth={4.5}
          progressColor={colors.primary}
          trackColor={colors.surface}
          labelFontSize={10.5}
        />
        <View style={styles.cardBody}>
          <Text style={styles.daysFraction} numberOfLines={1}>
            {daysLabel}
          </Text>
          <Text style={styles.consistencyLabel} numberOfLines={1}>
            Constancia
          </Text>
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: 10,
    },
    streakCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.accentSoft,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 11,
      paddingVertical: 10,
      gap: 10,
    },
    flameCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    cardBody: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 6,
    },
    streakNumber: {
      fontFamily: Fonts.headingBold,
      fontSize: 19,
      fontWeight: '700',
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
    },
    bestText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11,
      color: colors.accentText,
      opacity: 0.8,
      fontVariant: ['tabular-nums'],
    },
    streakLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.accentText,
      opacity: 0.9,
    },
    consistencyCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primaryLight,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      paddingHorizontal: 11,
      paddingVertical: 10,
      gap: 10,
    },
    daysFraction: {
      fontFamily: Fonts.headingBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.primaryText,
      fontVariant: ['tabular-nums'],
    },
    consistencyLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.primaryText,
      opacity: 0.88,
    },
  });
}
