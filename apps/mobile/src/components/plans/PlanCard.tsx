import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calculatePlanProgress,
  getPlanCategoryLabel,
  type ReadingPlan,
  type UserReadingPlan,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface PlanCardProps {
  plan: ReadingPlan;
  enrollment?: UserReadingPlan | null;
  variant: 'enrolled' | 'catalog';
  busy?: boolean;
  onPress: () => void;
  onEnroll?: () => void;
  onContinue?: () => void;
  onTogglePause?: () => void;
  onRestart?: () => void;
}

export function PlanCard({
  plan,
  enrollment,
  variant,
  busy = false,
  onPress,
  onEnroll,
  onContinue,
  onTogglePause,
  onRestart,
}: PlanCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const categoryLabel = getPlanCategoryLabel(plan.category);
  const progress = enrollment
    ? calculatePlanProgress(enrollment.current_day, plan.total_days, enrollment.completed_at)
    : null;

  const isCompleted = Boolean(enrollment?.completed_at);
  const isActive = Boolean(enrollment && enrollment.is_active && !isCompleted);
  const isPaused = Boolean(enrollment && !enrollment.is_active && !isCompleted);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      {/* Cabecera de insignias */}
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View style={styles.categoryPill}>
            <Text style={styles.categoryPillText}>{categoryLabel}</Text>
          </View>
          <Text style={styles.daysMeta}>
            {plan.total_days} {plan.total_days === 1 ? 'día' : 'días'}
          </Text>
          {plan.is_official ? (
            <View style={styles.officialBadge}>
              <Ionicons name="ribbon-outline" size={12} color={colors.accent} />
              <Text style={styles.officialText}>Oficial</Text>
            </View>
          ) : null}
        </View>

        {isActive ? (
          <View style={[styles.statusBadge, styles.statusActive]}>
            <Text style={[styles.statusText, styles.statusActiveText]}>Activo</Text>
          </View>
        ) : isPaused ? (
          <View style={[styles.statusBadge, styles.statusPaused]}>
            <Text style={[styles.statusText, styles.statusPausedText]}>Pausado</Text>
          </View>
        ) : isCompleted ? (
          <View style={[styles.statusBadge, styles.statusCompleted]}>
            <Ionicons name="checkmark-circle" size={12} color={colors.success} />
            <Text style={[styles.statusText, styles.statusCompletedText]}>Completado</Text>
          </View>
        ) : null}
      </View>

      {/* Título y descripción */}
      <View style={styles.bodyGroup}>
        <Text style={styles.title}>{plan.title}</Text>
        {plan.description ? (
          <Text style={styles.description} numberOfLines={variant === 'enrolled' ? 2 : 3}>
            {plan.description}
          </Text>
        ) : null}
      </View>

      {/* Barra de progreso si está inscrito */}
      {enrollment && progress ? (
        <View style={styles.progressSection}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>
              {isCompleted
                ? `${plan.total_days} de ${plan.total_days} días completados`
                : `Día ${enrollment.current_day} de ${plan.total_days}`}
            </Text>
            <Text style={styles.progressPct}>{progress.percentage}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress.percentage}%` },
                isCompleted && styles.progressFillCompleted,
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* Acciones */}
      <View style={styles.actionsRow}>
        {variant === 'enrolled' && enrollment ? (
          <>
            {isActive && onContinue ? (
              <Pressable
                style={styles.primaryBtn}
                onPress={onContinue}
                disabled={busy}
              >
                <Ionicons name="book-outline" size={15} color={colors.onPrimary} />
                <Text style={styles.primaryBtnText}>Continuar en Hoy</Text>
              </Pressable>
            ) : null}

            {isPaused && onTogglePause ? (
              <Pressable
                style={styles.primaryBtn}
                onPress={onTogglePause}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="play-outline" size={15} color={colors.onPrimary} />
                    <Text style={styles.primaryBtnText}>Reanudar</Text>
                  </>
                )}
              </Pressable>
            ) : null}

            {isCompleted && onRestart ? (
              <Pressable
                style={styles.secondaryBtn}
                onPress={onRestart}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.primaryText} />
                ) : (
                  <>
                    <Ionicons name="refresh-outline" size={15} color={colors.primaryText} />
                    <Text style={styles.secondaryBtnText}>Reiniciar plan</Text>
                  </>
                )}
              </Pressable>
            ) : null}

            {isActive && onTogglePause ? (
              <Pressable
                style={styles.secondaryBtn}
                onPress={onTogglePause}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.primaryText} />
                ) : (
                  <>
                    <Ionicons name="pause-outline" size={15} color={colors.primaryText} />
                    <Text style={styles.secondaryBtnText}>Pausar</Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            {!enrollment && onEnroll ? (
              <Pressable
                style={styles.primaryBtn}
                onPress={onEnroll}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="add-circle-outline" size={16} color={colors.onPrimary} />
                    <Text style={styles.primaryBtnText}>Inscribirme</Text>
                  </>
                )}
              </Pressable>
            ) : enrollment && isActive && onContinue ? (
              <Pressable
                style={styles.secondaryBtn}
                onPress={onContinue}
                disabled={busy}
              >
                <Ionicons name="book-outline" size={15} color={colors.primaryText} />
                <Text style={styles.secondaryBtnText}>Ir a Hoy</Text>
              </Pressable>
            ) : null}

            <Pressable style={styles.ghostBtn} onPress={onPress}>
              <Text style={styles.ghostBtnText}>Ver detalle</Text>
              <Ionicons name="chevron-forward" size={15} color={colors.textSecondary} />
            </Pressable>
          </>
        )}
      </View>
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    cardPressed: {
      opacity: 0.94,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    badgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      flex: 1,
    },
    categoryPill: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    categoryPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accent,
      textTransform: 'uppercase',
    },
    daysMeta: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    officialBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    officialText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.accent,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusActive: {
      backgroundColor: colors.primaryLight,
    },
    statusActiveText: {
      color: colors.primaryText,
    },
    statusPaused: {
      backgroundColor: colors.warningSoft,
    },
    statusPausedText: {
      color: colors.warningText,
    },
    statusCompleted: {
      backgroundColor: colors.successSoft,
    },
    statusCompletedText: {
      color: colors.success,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    bodyGroup: {
      gap: 4,
    },
    title: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 22,
    },
    description: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    progressSection: {
      gap: 6,
    },
    progressHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    progressLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    progressPct: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    progressFillCompleted: {
      backgroundColor: colors.success,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 2,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
    },
    primaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    ghostBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 8,
      paddingHorizontal: 6,
      marginLeft: 'auto',
    },
    ghostBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });
}
