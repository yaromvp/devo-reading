import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calculatePlanProgress,
  getPlanCategoryLabel,
  type ReadingPlan,
  type UserReadingPlan,
} from '@reading-devo/shared';
import { PlanCoverIllustration } from '@/components/ui/PlanCoverIllustration';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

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

  if (variant === 'enrolled') {
    return (
      <Pressable
        style={({ pressed }) => [styles.enrolledCard, pressed && styles.cardPressed]}
        onPress={onPress}
      >
        <PlanCoverIllustration
          category={plan.category}
          coverImageUrl={plan.cover_image_url}
          variant="banner"
          height={132}
        />

        <View style={styles.enrolledBody}>
          <View style={styles.metaTopRow}>
            <View style={styles.pillsRow}>
              <View style={styles.neutralPill}>
                <Text style={styles.neutralPillText}>{categoryLabel}</Text>
              </View>

              {isActive ? (
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>Activo</Text>
                </View>
              ) : isPaused ? (
                <View style={styles.pausedPill}>
                  <Text style={styles.pausedPillText}>Pausado</Text>
                </View>
              ) : isCompleted ? (
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>Completado</Text>
                </View>
              ) : null}
            </View>

            {enrollment && progress ? (
              <Text style={styles.dayProgressText}>
                Día {enrollment.current_day} de {plan.total_days} · {progress.percentage}%
              </Text>
            ) : null}
          </View>

          <Text style={styles.enrolledTitle} numberOfLines={2}>
            {plan.title}
          </Text>

          {progress ? (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.max(progress.percentage > 0 ? 6 : 0, progress.percentage)}%` },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.enrolledActions}>
            {isActive && onContinue ? (
              <Pressable
                style={styles.primaryActionBtn}
                onPress={onContinue}
                disabled={busy}
              >
                <Text style={styles.primaryActionText}>Ir a hoy</Text>
              </Pressable>
            ) : isPaused && onTogglePause ? (
              <Pressable
                style={styles.primaryActionBtn}
                onPress={onTogglePause}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryActionText}>Reanudar plan</Text>
                )}
              </Pressable>
            ) : isCompleted && onRestart ? (
              <Pressable
                style={styles.primaryActionBtn}
                onPress={onRestart}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryActionText}>Reiniciar plan</Text>
                )}
              </Pressable>
            ) : null}

            {!isCompleted && onTogglePause ? (
              <Pressable
                style={styles.iconSquareBtn}
                onPress={onTogglePause}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={isPaused ? 'Reanudar plan' : 'Pausar plan'}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                ) : (
                  <Ionicons
                    name={isPaused ? 'play' : 'pause'}
                    size={17}
                    color={colors.textSecondary}
                  />
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }

  // Variante 'catalog' (horizontal con miniatura ilustrada a la izquierda)
  const categoryTint =
    plan.category === 'thematic'
      ? { bg: colors.graceLight, text: colors.graceText }
      : plan.category === 'book_study'
        ? { bg: colors.accentSoft, text: colors.accentText }
        : { bg: colors.primaryLight, text: colors.primaryText };

  return (
    <Pressable
      style={({ pressed }) => [styles.catalogCard, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      <PlanCoverIllustration
        category={plan.category}
        coverImageUrl={plan.cover_image_url}
        variant="thumbnail"
        height={108}
      />

      <View style={styles.catalogBody}>
        <View style={styles.pillsRow}>
          <View style={[styles.catBadge, { backgroundColor: categoryTint.bg }]}>
            <Text style={[styles.catBadgeText, { color: categoryTint.text }]}>
              {categoryLabel}
            </Text>
          </View>

          {plan.is_official ? (
            <View style={styles.officialBadge}>
              <Text style={styles.officialBadgeText}>Oficial</Text>
            </View>
          ) : null}

          <View style={styles.neutralPill}>
            <Text style={styles.neutralPillText}>
              {plan.total_days} {plan.total_days === 1 ? 'día' : 'días'}
            </Text>
          </View>
        </View>

        <Text style={styles.catalogTitle} numberOfLines={2}>
          {plan.title}
        </Text>

        {plan.description ? (
          <Text style={styles.catalogDesc} numberOfLines={2}>
            {plan.description}
          </Text>
        ) : null}

        <View style={styles.catalogFooter}>
          {enrollment ? (
            <Pressable
              style={styles.secondaryCompactBtn}
              onPress={isActive && onContinue ? onContinue : onPress}
            >
              <Text style={styles.secondaryCompactText}>
                {isActive ? 'Ir a hoy' : 'Ver plan'}
              </Text>
            </Pressable>
          ) : onEnroll ? (
            <Pressable
              style={styles.primaryCompactBtn}
              onPress={onEnroll}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryCompactText}>Iniciar plan</Text>
              )}
            </Pressable>
          ) : (
            <Pressable style={styles.secondaryCompactBtn} onPress={onPress}>
              <Text style={styles.secondaryCompactText}>Ver plan</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    cardPressed: {
      opacity: 0.94,
    },
    enrolledCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    enrolledBody: {
      padding: 16,
      gap: 11,
    },
    metaTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    pillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    neutralPill: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    neutralPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    activePill: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    activePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    pausedPill: {
      backgroundColor: colors.accentSoft,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    pausedPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    dayProgressText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    enrolledTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 23,
    },
    progressTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    enrolledActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 2,
    },
    primaryActionBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryActionText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    iconSquareBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catalogCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 14,
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
    },
    catalogBody: {
      flex: 1,
      gap: 6,
    },
    catBadge: {
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3.5,
    },
    catBadgeText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
    },
    officialBadge: {
      backgroundColor: colors.accentSoft,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3.5,
    },
    officialBadgeText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    catalogTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 21,
    },
    catalogDesc: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 17.5,
    },
    catalogFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
    },
    primaryCompactBtn: {
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 10,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    primaryCompactText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    secondaryCompactBtn: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    secondaryCompactText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
  });
}
