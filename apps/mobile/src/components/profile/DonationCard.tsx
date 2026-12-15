import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface DonationCardProps {
  onPress: () => void;
}

export function DonationCard({ onPress }: DonationCardProps) {
  const { colors, resolvedTheme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const yapeAccent = resolvedTheme === 'dark' ? '#C084FC' : '#742384';

  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="heart-outline" size={20} color={colors.prayer} />
          <Text style={styles.cardTitle}>Apoya este ministerio</Text>
        </View>
        <View style={[styles.yapeBadge, { borderColor: `${yapeAccent}55` }]}>
          <Text style={[styles.yapeBadgeText, { color: yapeAccent }]}>Yape</Text>
        </View>
      </View>

      <Text style={styles.hint}>
        Reading Devo es gratuito para toda la comunidad. Si esta app bendice tu lectura diaria,
        puedes hacer una donación voluntaria por Yape para ayudarnos a seguir mejorándola.
      </Text>

      <Pressable
        style={({ pressed }) => [styles.donateBtn, pressed && styles.donateBtnPressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Donar con Yape"
      >
        <Ionicons name="gift-outline" size={18} color={colors.onPrimary} />
        <Text style={styles.donateBtnText}>Donar con Yape</Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 1,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    yapeBadge: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
      backgroundColor: colors.surfaceMuted,
    },
    yapeBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
    hint: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    donateBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
    donateBtnPressed: {
      opacity: 0.88,
    },
    donateBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
