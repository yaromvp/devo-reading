import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatShortDateLabel, type GraceCatchUpPlanState } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface GraceCatchUpBannerProps {
  activePlansCount: number;
  behindPlans: GraceCatchUpPlanState[];
  recentMissedDates?: string[];
  onOpenCatchUp: (planId?: string) => void;
  onOpenFreeGraceCatchUp?: (dateIso: string) => void;
  onExplorePlans: () => void;
}

export function GraceCatchUpBanner({
  activePlansCount,
  behindPlans,
  recentMissedDates = [],
  onOpenCatchUp,
  onOpenFreeGraceCatchUp,
  onExplorePlans,
}: GraceCatchUpBannerProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  if (behindPlans.length > 0) {
    const totalBehindDays = behindPlans.reduce(
      (sum, entry) => sum + entry.schedule.behindDays,
      0
    );
    const primaryPlan = behindPlans[0];

    return (
      <View style={styles.behindCard}>
        <View style={styles.topRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="leaf-outline" size={20} color={colors.graceText} />
          </View>
          <View style={styles.textBlock}>
            <Text style={styles.behindTitle}>Modo Gracia disponible</Text>
            <Text style={styles.behindSubtitle}>
              {behindPlans.length === 1
                ? `Tienes ${primaryPlan.schedule.behindDays} ${
                    primaryPlan.schedule.behindDays === 1 ? 'día pendiente' : 'días pendientes'
                  } en "${primaryPlan.plan.title}". Ponte al día sin culpa o reprograma a tu ritmo.`
                : `Tienes ${totalBehindDays} días pendientes en ${behindPlans.length} planes activos. Ponte al día sin culpa o reprograma a tu ritmo.`}
            </Text>
            <Pressable
              style={styles.catchUpBtn}
              onPress={() => onOpenCatchUp(primaryPlan.plan.id)}
            >
              <Text style={styles.catchUpBtnText}>Ponerme al día</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (recentMissedDates.length > 0 && onOpenFreeGraceCatchUp) {
    const latestMissed = recentMissedDates[0];
    const missedCount = recentMissedDates.length;

    return (
      <View style={styles.behindCard}>
        <View style={styles.topRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="heart-outline" size={20} color={colors.graceText} />
          </View>
          <View style={styles.textBlock}>
            <Text style={styles.behindTitle}>Modo Gracia · Lectura libre</Text>
            <Text style={styles.behindSubtitle}>
              {missedCount === 1
                ? `Tienes 1 día reciente sin lectura (${formatShortDateLabel(latestMissed)}). Puedes registrarla a tu ritmo, sin culpa.`
                : `Tienes ${missedCount} días recientes sin lectura (el más reciente: ${formatShortDateLabel(latestMissed)}). Puedes ponerte al día a tu ritmo, sin culpa.`}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            style={[styles.catchUpBtn, styles.catchUpBtnFlex]}
            onPress={() => onOpenFreeGraceCatchUp(latestMissed)}
          >
            <Ionicons name="sparkles-outline" size={17} color={colors.onPrimary} />
            <Text style={styles.catchUpBtnText}>
              Recuperar {formatShortDateLabel(latestMissed)}
            </Text>
          </Pressable>
          {activePlansCount === 0 ? (
            <Pressable style={styles.exploreBtn} onPress={onExplorePlans}>
              <Text style={styles.exploreBtnText}>Ver planes</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  if (activePlansCount > 0) {
    return (
      <View style={styles.onTrackCard}>
        <Ionicons name="checkmark-circle" size={20} color={colors.success} />
        <View style={styles.textBlock}>
          <Text style={styles.onTrackTitle}>¡Vas al día con tus planes!</Text>
          <Text style={styles.onTrackSubtitle}>
            No tienes días atrasados en {activePlansCount === 1 ? 'tu plan activo' : `tus ${activePlansCount} planes activos`}.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.emptyPlanCard}>
      <View style={styles.textBlock}>
        <Text style={styles.emptyPlanTitle}>Lectura a tu ritmo</Text>
        <Text style={styles.emptyPlanSubtitle}>
          ¡Vas al día con tu lectura libre! También puedes tocar cualquier día pasado del calendario para usar Modo Gracia, o explorar un plan.
        </Text>
      </View>
      <Pressable style={styles.exploreBtn} onPress={onExplorePlans}>
        <Text style={styles.exploreBtnText}>Ver planes</Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    behindCard: {
      backgroundColor: colors.graceLight,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      gap: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textBlock: {
      flex: 1,
      gap: 5,
    },
    behindTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.graceText,
    },
    behindSubtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.graceText,
      lineHeight: 19,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    catchUpBtn: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.grace,
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 999,
      marginTop: 4,
    },
    catchUpBtnFlex: {
      flex: 1,
    },
    catchUpBtnText: {
      fontFamily: Fonts.bodyBold,
      color: colors.onPrimary,
      fontWeight: '700',
      fontSize: 13,
    },
    onTrackCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.primaryLight,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    onTrackTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
    onTrackSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    emptyPlanCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyPlanTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptyPlanSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    exploreBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
    exploreBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
