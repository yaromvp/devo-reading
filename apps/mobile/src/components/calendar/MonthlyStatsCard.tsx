import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatMonthYearLabel,
  type ActiveStreakStatus,
  type MonthlyCalendarSummary,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface MonthlyStatsCardProps {
  streak: ActiveStreakStatus;
  summary: MonthlyCalendarSummary;
}

export function MonthlyStatsCard({ streak, summary }: MonthlyStatsCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const planShare =
    summary.totalChapters > 0
      ? Math.round((summary.planChapters / summary.totalChapters) * 100)
      : 0;
  const freeShare = summary.totalChapters > 0 ? 100 - planShare : 0;

  const streakHint =
    streak.currentStreak === 0
      ? 'Registra una lectura hoy para iniciar una nueva racha.'
      : streak.hasReadToday
        ? '¡Racha asegurada por hoy!'
        : 'Lee hoy para mantener activa tu racha.';

  return (
    <View style={styles.container}>
      {/* Racha Activa */}
      <View style={styles.streakCard}>
        <View style={styles.streakHeader}>
          <View style={styles.streakIconBox}>
            <Ionicons
              name="flame"
              size={22}
              color={streak.currentStreak > 0 ? colors.accent : colors.textSecondary}
            />
          </View>
          <View style={styles.streakTextBlock}>
            <View style={styles.streakTitleRow}>
              <Text style={styles.streakNumber}>
                {streak.currentStreak}{' '}
                {streak.currentStreak === 1 ? 'día de racha' : 'días de racha'}
              </Text>
              {streak.hasReadToday ? (
                <View style={styles.securedBadge}>
                  <Text style={styles.securedBadgeText}>Hoy listo</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.streakHint}>{streakHint}</Text>
          </View>
        </View>

        <View style={styles.bestStreakRow}>
          <Ionicons name="trophy-outline" size={14} color={colors.primaryText} />
          <Text style={styles.bestStreakText}>
            Mejor racha histórica: {streak.bestStreak}{' '}
            {streak.bestStreak === 1 ? 'día' : 'días'}
          </Text>
        </View>
      </View>

      {/* Resumen Mensual */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <Text style={styles.summaryTitle}>
            Resumen de {formatMonthYearLabel(summary.year, summary.monthIndex)}
          </Text>
          <Text style={styles.consistencyPill}>{summary.consistencyPercentage}% constancia</Text>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiValue}>{summary.activeDays}</Text>
            <Text style={styles.kpiLabel}>
              {summary.elapsedDays > 0
                ? `de ${summary.elapsedDays} días`
                : 'días activos'}
            </Text>
          </View>

          <View style={styles.kpiBox}>
            <Text style={styles.kpiValue}>{summary.totalChapters}</Text>
            <Text style={styles.kpiLabel}>
              {summary.totalChapters === 1 ? 'capítulo' : 'capítulos'}
            </Text>
          </View>

          <View style={styles.kpiBox}>
            <Text style={styles.kpiValue}>{summary.notesCount}</Text>
            <Text style={styles.kpiLabel}>
              {summary.notesCount === 1 ? 'nota SOAP' : 'notas SOAP'}
            </Text>
          </View>
        </View>

        {/* Plan vs Lectura Libre */}
        <View style={styles.splitSection}>
          <View style={styles.splitHeader}>
            <Text style={styles.splitTitle}>Capítulos de plan vs. lectura libre</Text>
            <Text style={styles.splitTotal}>
              {summary.planChapters} plan · {summary.freeChapters} libre
            </Text>
          </View>

          <View style={styles.progressTrack}>
            {summary.totalChapters > 0 ? (
              <>
                {summary.planChapters > 0 ? (
                  <View style={[styles.planBar, { flex: summary.planChapters }]} />
                ) : null}
                {summary.freeChapters > 0 ? (
                  <View style={[styles.freeBar, { flex: summary.freeChapters }]} />
                ) : null}
              </>
            ) : (
              <View style={styles.emptyBar} />
            )}
          </View>

          <View style={styles.splitLegendRow}>
            <View style={styles.splitLegendItem}>
              <View style={[styles.splitDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.splitLegendText}>Plan ({planShare}%)</Text>
            </View>
            <View style={styles.splitLegendItem}>
              <View style={[styles.splitDot, { backgroundColor: colors.accent }]} />
              <Text style={styles.splitLegendText}>Lectura libre ({freeShare}%)</Text>
            </View>
          </View>
        </View>

        {summary.graceCatchUpDays > 0 ? (
          <View style={styles.graceNoteRow}>
            <Ionicons name="heart" size={14} color={colors.graceText} />
            <Text style={styles.graceNoteText}>
              Incluye {summary.graceCatchUpDays}{' '}
              {summary.graceCatchUpDays === 1
                ? 'día recuperado con Grace Catch-up'
                : 'días recuperados con Grace Catch-up'}
              .
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      gap: 12,
    },
    streakCard: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    streakHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    streakIconBox: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    streakTextBlock: {
      flex: 1,
      gap: 3,
    },
    streakTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
    },
    streakNumber: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    securedBadge: {
      backgroundColor: colors.successSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    securedBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.success,
    },
    streakHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    bestStreakRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    bestStreakText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primaryText,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
    },
    summaryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    summaryTitle: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    consistencyPill: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      overflow: 'hidden',
    },
    kpiRow: {
      flexDirection: 'row',
      gap: 8,
    },
    kpiBox: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 8,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      gap: 2,
    },
    kpiValue: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    kpiLabel: {
      fontSize: 11,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    splitSection: {
      gap: 8,
    },
    splitHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    splitTitle: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    splitTotal: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    progressTrack: {
      height: 10,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
      flexDirection: 'row',
    },
    planBar: {
      backgroundColor: colors.primary,
      height: '100%',
    },
    freeBar: {
      backgroundColor: colors.accent,
      height: '100%',
    },
    emptyBar: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
    },
    splitLegendRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    splitLegendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    splitDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    splitLegendText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    graceNoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.graceLight,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
    },
    graceNoteText: {
      flex: 1,
      fontSize: 12,
      color: colors.graceText,
      fontWeight: '600',
    },
  });
}
