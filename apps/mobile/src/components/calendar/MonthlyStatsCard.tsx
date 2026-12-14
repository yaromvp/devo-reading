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
      ? `${summary.activeDays} de ${summary.elapsedDays} días`
      : `${summary.activeDays} días activos`;

  return (
    <View style={styles.row}>
      {/* Tarjeta 1: Racha activa (Ámbar cálido) */}
      <View style={styles.streakCard}>
        <View style={styles.streakTopRow}>
          <View style={styles.flameCircle}>
            <Ionicons
              name="flame"
              size={20}
              color={streak.currentStreak > 0 ? colors.accent : colors.textMuted}
            />
          </View>
          <Text style={styles.bestText}>Mejor: {streak.bestStreak}</Text>
        </View>

        <View style={styles.streakBottom}>
          <Text style={styles.streakNumber}>
            {streak.currentStreak} {streak.currentStreak === 1 ? 'día' : 'días'}
          </Text>
          <Text style={styles.streakLabel}>Racha activa</Text>
        </View>
      </View>

      {/* Tarjeta 2: Constancia del mes (Esmeralda suave + Dona SVG) */}
      <View style={styles.consistencyCard}>
        <View style={styles.consistencyTopRow}>
          <ProgressRing
            percentage={summary.consistencyPercentage}
            size={48}
            strokeWidth={5}
            progressColor={colors.primary}
            trackColor={colors.surface}
            labelFontSize={12}
          />
          <Text style={styles.daysFraction} numberOfLines={2}>
            {daysLabel}
          </Text>
        </View>

        <Text style={styles.consistencyLabel}>Constancia del mes</Text>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: 12,
    },
    streakCard: {
      flex: 1,
      backgroundColor: colors.accentSoft,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      padding: 15,
      justifyContent: 'space-between',
      minHeight: 118,
      gap: 10,
    },
    streakTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    flameCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bestText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
    },
    streakBottom: {
      gap: 2,
    },
    streakNumber: {
      fontFamily: Fonts.headingBold,
      fontSize: 22,
      fontWeight: '700',
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
    },
    streakLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.accentText,
    },
    consistencyCard: {
      flex: 1,
      backgroundColor: colors.primaryLight,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      padding: 15,
      justifyContent: 'space-between',
      minHeight: 118,
      gap: 10,
    },
    consistencyTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    daysFraction: {
      flex: 1,
      fontFamily: Fonts.bodyBold,
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.primaryText,
      lineHeight: 17,
      fontVariant: ['tabular-nums'],
    },
    consistencyLabel: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
