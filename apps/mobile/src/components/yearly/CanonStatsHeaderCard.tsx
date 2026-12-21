import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatEstimatedCompletionDate,
  type CanonOverviewStats,
  type CanonScope,
} from '@reading-devo/shared';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface CanonStatsHeaderCardProps {
  stats: CanonOverviewStats;
  scope: CanonScope;
  currentYear: number;
  onChangeScope?: (nextScope: CanonScope) => void;
}

export function CanonStatsHeaderCard({ stats }: CanonStatsHeaderCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const { projection } = stats;

  const paceLabel =
    projection.status === 'active'
      ? `${projection.chaptersPerDay} caps/día`
      : projection.status === 'completed'
        ? '¡Completada!'
        : 'Sin ritmo';

  const goalLabel =
    projection.status === 'completed'
      ? 'Biblia completa'
      : projection.status === 'active' && projection.estimatedCompletionDate
        ? `Meta: ${formatEstimatedCompletionDate(projection.estimatedCompletionDate)}`
        : `Faltan ${projection.remainingChapters.toLocaleString('es-ES')} caps`;

  return (
    <View style={styles.card}>
      <ProgressRing
        percentage={stats.overallPercentage}
        size={68}
        strokeWidth={6.5}
        progressColor={colors.primary}
        trackColor={colors.surfaceMuted}
        labelFontSize={15}
      />

      <View style={styles.infoCol}>
        <Text style={styles.chaptersHeadline} numberOfLines={1}>
          {stats.totalChaptersCompleted.toLocaleString('es-ES')} /{' '}
          {stats.totalChapters.toLocaleString('es-ES')} capítulos
        </Text>

        <View style={styles.pillsRow}>
          <View style={[styles.statPill, styles.booksPill]}>
            <Ionicons name="book-outline" size={12} color={colors.primaryText} />
            <Text style={[styles.statPillText, { color: colors.primaryText }]}>
              {stats.completedBooksCount}/{stats.totalBooks} libros
            </Text>
          </View>

          <View style={[styles.statPill, styles.pacePill]}>
            <Ionicons name="flash" size={12} color={colors.accentText} />
            <Text style={[styles.statPillText, { color: colors.accentText }]}>
              {paceLabel}
            </Text>
          </View>
        </View>

        <View style={styles.goalRow}>
          <Ionicons name="flag-outline" size={12} color={colors.textSecondary} />
          <Text style={styles.goalText} numberOfLines={1}>
            {goalLabel}
          </Text>
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 14,
    },
    infoCol: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    chaptersHeadline: {
      fontFamily: Fonts.headingBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    pillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    statPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    booksPill: {
      backgroundColor: colors.primaryLight,
    },
    pacePill: {
      backgroundColor: colors.accentSoft,
    },
    statPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    goalText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11.5,
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
  });
}
