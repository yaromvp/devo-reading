import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatEstimatedCompletionDate,
  formatRemainingDurationLabel,
  type CanonOverviewStats,
  type CanonScope,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface CanonStatsHeaderCardProps {
  stats: CanonOverviewStats;
  scope: CanonScope;
  currentYear: number;
  onChangeScope: (nextScope: CanonScope) => void;
}

export function CanonStatsHeaderCard({
  stats,
  scope,
  currentYear,
  onChangeScope,
}: CanonStatsHeaderCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const { projection, oldTestament, newTestament } = stats;

  const progressWidth = `${Math.min(100, Math.max(0, stats.overallPercentage))}%` as const;
  const atWidth = `${Math.min(100, Math.max(0, oldTestament.percentage))}%` as const;
  const ntWidth = `${Math.min(100, Math.max(0, newTestament.percentage))}%` as const;

  function renderProjectionContent() {
    if (projection.status === 'completed') {
      return (
        <View style={[styles.projectionBox, styles.projectionCompleted]}>
          <View style={styles.projectionIconWrap}>
            <Ionicons name="trophy-outline" size={18} color={colors.success} />
          </View>
          <View style={styles.projectionCopy}>
            <Text style={styles.projectionTitle}>¡Biblia completada al 100%!</Text>
            <Text style={styles.projectionSubtitle}>
              Has recorrido los 66 libros y los {stats.totalChapters.toLocaleString('es-ES')}{' '}
              capítulos del canon.
            </Text>
          </View>
        </View>
      );
    }

    if (projection.status === 'active') {
      const durationText =
        projection.estimatedDaysRemaining !== null
          ? formatRemainingDurationLabel(projection.estimatedDaysRemaining)
          : null;
      const dateText = projection.estimatedCompletionDate
        ? formatEstimatedCompletionDate(projection.estimatedCompletionDate)
        : null;

      return (
        <View style={styles.projectionBox}>
          <View style={styles.projectionIconWrap}>
            <Ionicons name="compass-outline" size={18} color={colors.primaryText} />
          </View>
          <View style={styles.projectionCopy}>
            <Text style={styles.projectionTitle}>
              {dateText && durationText
                ? `Proyección: ${dateText} (${durationText})`
                : 'Proyección: más de 10 años al ritmo actual'}
            </Text>
            <Text style={styles.projectionSubtitle}>
              Ritmo reciente ({projection.windowDays}{' '}
              {projection.windowDays === 1 ? 'día' : 'días'}): {projection.chaptersPerDay} cap./día
              {' · '}
              {projection.chaptersPerWeek} cap./sem. ({projection.remainingChapters} restantes)
            </Text>
            <Text style={styles.projectionHint}>
              Referencia: ~3.3 cap./día completan la Biblia entera en 1 año.
            </Text>
          </View>
        </View>
      );
    }

    if (projection.status === 'paused') {
      return (
        <View style={[styles.projectionBox, styles.projectionGrace]}>
          <View style={styles.projectionIconWrap}>
            <Ionicons name="leaf-outline" size={18} color={colors.graceText} />
          </View>
          <View style={styles.projectionCopy}>
            <Text style={styles.projectionTitle}>Sin lecturas en los últimos 30 días</Text>
            <Text style={styles.projectionSubtitle}>
              Te quedan {projection.remainingChapters} capítulos. Retoma un capítulo hoy para
              calcular tu fecha estimada de finalización.
            </Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.projectionBox}>
        <View style={styles.projectionIconWrap}>
          <Ionicons name="sparkles-outline" size={18} color={colors.accent} />
        </View>
        <View style={styles.projectionCopy}>
          <Text style={styles.projectionTitle}>Comienza tu recorrido por los 66 libros</Text>
          <Text style={styles.projectionSubtitle}>
            Marca capítulos desde Hoy, un Plan o tocando cualquier libro aquí abajo para calcular
            tu proyección anual.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {/* Cabecera + selector Histórico / Año actual */}
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>PROGRESO CANÓNICO</Text>
          <Text style={styles.headline}>
            {stats.overallPercentage.toFixed(1)}%
            <Text style={styles.headlineUnit}> de la Biblia</Text>
          </Text>
        </View>

        <View style={styles.scopeSwitch}>
          <Pressable
            style={[styles.scopeBtn, scope === 'all' && styles.scopeBtnActive]}
            onPress={() => onChangeScope('all')}
          >
            <Text style={[styles.scopeText, scope === 'all' && styles.scopeTextActive]}>
              Histórico
            </Text>
          </Pressable>
          <Pressable
            style={[styles.scopeBtn, scope === 'current_year' && styles.scopeBtnActive]}
            onPress={() => onChangeScope('current_year')}
          >
            <Text style={[styles.scopeText, scope === 'current_year' && styles.scopeTextActive]}>
              {currentYear}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Barra global */}
      <View style={styles.progressSection}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
        <View style={styles.progressLabels}>
          <Text style={styles.progressMainText}>
            {stats.totalChaptersCompleted.toLocaleString('es-ES')} /{' '}
            {stats.totalChapters.toLocaleString('es-ES')} capítulos únicos
          </Text>
          <Text style={styles.progressSubText}>
            {stats.uniquePlanChapters} plan · {stats.uniqueFreeOnlyChapters} libre
          </Text>
        </View>
      </View>

      {/* Métricas clave */}
      <View style={styles.metricsRow}>
        <View style={styles.metricBox}>
          <Text style={styles.metricValue}>
            {stats.completedBooksCount}
            <Text style={styles.metricDenom}>/{stats.totalBooks}</Text>
          </Text>
          <Text style={styles.metricLabel}>Libros completos</Text>
          <Text style={styles.metricMeta}>
            {stats.inProgressBooksCount}{' '}
            {stats.inProgressBooksCount === 1 ? 'en progreso' : 'en progreso'}
          </Text>
        </View>

        <View style={styles.metricBox}>
          <Text style={styles.metricValue}>
            {projection.status === 'active'
              ? projection.chaptersPerDay.toFixed(1)
              : projection.status === 'completed'
                ? '100%'
                : '0.0'}
          </Text>
          <Text style={styles.metricLabel}>
            {projection.status === 'completed' ? 'Meta alcanzada' : 'Capítulos / día'}
          </Text>
          <Text style={styles.metricMeta}>
            {projection.status === 'active'
              ? `${projection.chaptersInWindow} en ${projection.windowDays}d`
              : `${stats.remainingChapters} pendientes`}
          </Text>
        </View>
      </View>

      {/* Subtotales AT / NT */}
      <View style={styles.testamentsRow}>
        <View style={styles.testamentCard}>
          <View style={styles.testamentHeader}>
            <Text style={styles.testamentLabel}>Antiguo Test.</Text>
            <Text style={styles.testamentPct}>{oldTestament.percentage.toFixed(1)}%</Text>
          </View>
          <View style={styles.miniTrack}>
            <View style={[styles.miniFillAt, { width: atWidth }]} />
          </View>
          <Text style={styles.testamentMeta}>
            {oldTestament.completedBooks}/{oldTestament.totalBooks} libros ·{' '}
            {oldTestament.completedChapters}/{oldTestament.totalChapters} cap.
          </Text>
        </View>

        <View style={styles.testamentCard}>
          <View style={styles.testamentHeader}>
            <Text style={styles.testamentLabel}>Nuevo Test.</Text>
            <Text style={styles.testamentPct}>{newTestament.percentage.toFixed(1)}%</Text>
          </View>
          <View style={styles.miniTrack}>
            <View style={[styles.miniFillNt, { width: ntWidth }]} />
          </View>
          <Text style={styles.testamentMeta}>
            {newTestament.completedBooks}/{newTestament.totalBooks} libros ·{' '}
            {newTestament.completedChapters}/{newTestament.totalChapters} cap.
          </Text>
        </View>
      </View>

      {/* Proyección estimada */}
      {renderProjectionContent()}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    titleBlock: {
      flex: 1,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: colors.textSecondary,
    },
    headline: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.primaryText,
      marginTop: 2,
    },
    headlineUnit: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    scopeSwitch: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      padding: 3,
    },
    scopeBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    scopeBtnActive: {
      backgroundColor: colors.primary,
    },
    scopeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    scopeTextActive: {
      color: colors.onPrimary,
    },
    progressSection: {
      gap: 6,
    },
    progressTrack: {
      height: 10,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    progressLabels: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    progressMainText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    progressSubText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    metricsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    metricBox: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
    },
    metricValue: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    metricDenom: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    metricLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 2,
    },
    metricMeta: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    testamentsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    testamentCard: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 6,
    },
    testamentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    testamentLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    testamentPct: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.primaryText,
    },
    miniTrack: {
      height: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    miniFillAt: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    miniFillNt: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.accent,
    },
    testamentMeta: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    projectionBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: colors.primaryLight,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    projectionCompleted: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    projectionGrace: {
      backgroundColor: colors.graceLight,
      borderColor: colors.graceBorder,
    },
    projectionIconWrap: {
      width: 30,
      height: 30,
      borderRadius: 999,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    projectionCopy: {
      flex: 1,
      gap: 2,
    },
    projectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    projectionSubtitle: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.textSecondary,
    },
    projectionHint: {
      fontSize: 11,
      color: colors.primaryText,
      fontWeight: '600',
      marginTop: 2,
    },
  });
}
