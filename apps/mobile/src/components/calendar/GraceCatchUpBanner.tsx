import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GraceCatchUpPlanState } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

interface GraceCatchUpBannerProps {
  activePlansCount: number;
  behindPlans: GraceCatchUpPlanState[];
  onOpenCatchUp: (planId?: string) => void;
  onExplorePlans: () => void;
}

export function GraceCatchUpBanner({
  activePlansCount,
  behindPlans,
  onOpenCatchUp,
  onExplorePlans,
}: GraceCatchUpBannerProps) {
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
            <Ionicons name="heart-outline" size={20} color={Colors.grace} />
          </View>
          <View style={styles.textBlock}>
            <Text style={styles.behindTitle}>Modo Gracia (Grace Catch-up)</Text>
            <Text style={styles.behindSubtitle}>
              {behindPlans.length === 1
                ? `Tienes ${primaryPlan.schedule.behindDays} ${
                    primaryPlan.schedule.behindDays === 1 ? 'día pendiente' : 'días pendientes'
                  } en "${primaryPlan.plan.title}". Retómalo a tu ritmo, sin culpa.`
                : `Tienes ${totalBehindDays} días pendientes en ${behindPlans.length} planes activos. Retómalo con tranquilidad y gracia.`}
            </Text>
          </View>
        </View>

        <Pressable
          style={styles.catchUpBtn}
          onPress={() => onOpenCatchUp(primaryPlan.plan.id)}
        >
          <Ionicons name="sparkles-outline" size={17} color="#FFFFFF" />
          <Text style={styles.catchUpBtnText}>Ponerse al día (Grace Catch-up)</Text>
        </Pressable>
      </View>
    );
  }

  if (activePlansCount > 0) {
    return (
      <View style={styles.onTrackCard}>
        <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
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
          Tu calendario registra todas tus lecturas libres. Si deseas seguimiento diario con Grace Catch-up, explora un plan.
        </Text>
      </View>
      <Pressable style={styles.exploreBtn} onPress={onExplorePlans}>
        <Text style={styles.exploreBtnText}>Ver planes</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  behindCard: {
    backgroundColor: Colors.graceLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BCDCE3',
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    flex: 1,
    gap: 3,
  },
  behindTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.grace,
  },
  behindSubtitle: {
    fontSize: 13,
    color: '#254C56',
    lineHeight: 19,
  },
  catchUpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.grace,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  catchUpBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  onTrackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBE0D6',
  },
  onTrackTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  onTrackSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  emptyPlanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyPlanTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  emptyPlanSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  exploreBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
  },
  exploreBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
});
