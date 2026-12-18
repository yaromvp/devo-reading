import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface GraceModeChooserModalProps {
  visible: boolean;
  activePlansCount: number;
  behindPlansCount: number;
  totalBehindDays: number;
  onClose: () => void;
  onSelectPlan: () => void;
  onSelectFree: () => void;
}

export function GraceModeChooserModal({
  visible,
  activePlansCount,
  behindPlansCount,
  totalBehindDays,
  onClose,
  onSelectPlan,
  onSelectFree,
}: GraceModeChooserModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();

  const canRecoverPlan = behindPlansCount > 0;
  const planSubtitle = canRecoverPlan
    ? `${totalBehindDays} ${totalBehindDays === 1 ? 'día pendiente' : 'días pendientes'} · Marca o reprograma`
    : activePlansCount === 0
      ? 'Sin planes activos'
      : 'Vas al día';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.dismissArea}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cerrar Modo Gracia"
        />

        <View
          style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 8) }]}
          accessibilityViewIsModal
        >
          <View style={styles.handleBar} />

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <Ionicons name="leaf-outline" size={20} color={colors.graceText} />
              </View>
              <View style={styles.headerText}>
                <Text style={styles.title}>Modo Gracia</Text>
                <Text style={styles.subtitle}>Ponte al día a tu ritmo, sin culpa.</Text>
              </View>
            </View>

            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.options}>
            <Pressable
              style={({ pressed }) => [
                styles.optionCard,
                !canRecoverPlan && styles.optionCardDisabled,
                pressed && canRecoverPlan && styles.optionPressed,
              ]}
              onPress={onSelectPlan}
              disabled={!canRecoverPlan}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canRecoverPlan }}
              accessibilityLabel={`Plan de lectura. ${planSubtitle}`}
            >
              <View
                style={[
                  styles.optionIcon,
                  canRecoverPlan ? styles.optionIconGrace : styles.optionIconMuted,
                ]}
              >
                <Ionicons
                  name="layers-outline"
                  size={20}
                  color={canRecoverPlan ? colors.graceText : colors.textMuted}
                />
              </View>
              <View style={styles.optionText}>
                <Text
                  style={[styles.optionTitle, !canRecoverPlan && styles.optionTitleDisabled]}
                >
                  Plan de lectura
                </Text>
                <Text style={styles.optionSubtitle}>{planSubtitle}</Text>
              </View>
              {canRecoverPlan ? (
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              ) : (
                <Ionicons
                  name={activePlansCount > 0 ? 'checkmark-circle' : 'remove-circle-outline'}
                  size={18}
                  color={activePlansCount > 0 ? colors.success : colors.textMuted}
                />
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.optionCard, pressed && styles.optionPressed]}
              onPress={onSelectFree}
              accessibilityRole="button"
              accessibilityLabel="Lectura libre. Registra capítulos de un día pasado"
            >
              <View style={[styles.optionIcon, styles.optionIconGrace]}>
                <Ionicons name="book-outline" size={20} color={colors.graceText} />
              </View>
              <View style={styles.optionText}>
                <Text style={styles.optionTitle}>Lectura libre</Text>
                <Text style={styles.optionSubtitle}>Registra capítulos de un día pasado</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    dismissArea: {
      flex: 1,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 10,
      paddingHorizontal: 18,
      gap: 14,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    headerIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.graceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      color: colors.textPrimary,
      includeFontPadding: false,
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.textSecondary,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    options: {
      gap: 10,
      paddingBottom: 4,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 68,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 16,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionCardDisabled: {
      opacity: 0.65,
    },
    optionPressed: {
      opacity: 0.85,
    },
    optionIcon: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionIconGrace: {
      backgroundColor: colors.graceLight,
    },
    optionIconMuted: {
      backgroundColor: colors.surfaceMuted,
    },
    optionText: {
      flex: 1,
      gap: 2,
    },
    optionTitle: {
      fontFamily: Fonts.bodyBold,
      fontSize: 15,
      color: colors.textPrimary,
      includeFontPadding: false,
    },
    optionTitleDisabled: {
      color: colors.textSecondary,
    },
    optionSubtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.textSecondary,
    },
  });
}
