import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatEstimatedCompletionDate,
  type CanonOverviewStats,
  type CanonScope,
} from '@reading-devo/shared';
import { SemicircleGauge } from '@/components/ui/SemicircleGauge';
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
  const roundedPct = Math.round(stats.overallPercentage);

  const paceLabel =
    projection.status === 'active'
      ? `Ritmo: ${projection.chaptersPerDay} caps/día`
      : projection.status === 'completed'
        ? '¡Meta completada!'
        : 'Sin ritmo reciente';

  const goalLabel =
    projection.status === 'completed'
      ? 'Biblia completa'
      : projection.status === 'active' && projection.estimatedCompletionDate
        ? `Meta: ${formatEstimatedCompletionDate(projection.estimatedCompletionDate)}`
        : `Faltan ${projection.remainingChapters.toLocaleString('es-ES')} caps`;

  return (
    <View style={styles.card}>
      <SemicircleGauge
        percentage={stats.overallPercentage}
        valueLabel={`${roundedPct}%`}
        subtitle={`${stats.totalChaptersCompleted.toLocaleString('es-ES')} / ${stats.totalChapters.toLocaleString('es-ES')} capítulos`}
      />

      <View style={styles.pillsWrap}>
        <View style={[styles.statPill, styles.booksPill]}>
          <Ionicons name="book-outline" size={13} color={colors.primaryText} />
          <Text style={[styles.statPillText, { color: colors.primaryText }]}>
            {stats.completedBooksCount} / {stats.totalBooks} libros
          </Text>
        </View>

        <View style={[styles.statPill, styles.pacePill]}>
          <Ionicons name="flash" size={13} color={colors.accentText} />
          <Text style={[styles.statPillText, { color: colors.accentText }]}>
            {paceLabel}
          </Text>
        </View>

        <View style={[styles.statPill, styles.goalPill]}>
          <Ionicons name="flag-outline" size={13} color={colors.textSecondary} />
          <Text style={[styles.statPillText, { color: colors.textSecondary }]}>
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
      backgroundColor: colors.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingTop: 20,
      paddingBottom: 18,
      alignItems: 'center',
      gap: 14,
    },
    pillsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
    },
    statPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    booksPill: {
      backgroundColor: colors.primaryLight,
    },
    pacePill: {
      backgroundColor: colors.accentSoft,
    },
    goalPill: {
      backgroundColor: colors.surfaceMuted,
    },
    statPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
  });
}
