import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PLAN_CATEGORY_OPTIONS, type PlanCategory } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface CategoryFilterBarProps {
  selected: PlanCategory | 'all';
  onSelect: (category: PlanCategory | 'all') => void;
}

const CATEGORY_ICONS: Record<PlanCategory | 'all', keyof typeof Ionicons.glyphMap | null> = {
  all: null,
  book_study: 'book-outline',
  thematic: 'sparkles-outline',
  yearly: 'calendar-outline',
  chronological: 'compass-outline',
  seasonal: 'star-outline',
  church: 'people-outline',
};

export function CategoryFilterBar({ selected, onSelect }: CategoryFilterBarProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {PLAN_CATEGORY_OPTIONS.map((option) => {
        const isActive = selected === option.value;
        const iconName = CATEGORY_ICONS[option.value];
        return (
          <Pressable
            key={option.value}
            style={[styles.chip, isActive && styles.chipActive]}
            onPress={() => onSelect(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            {iconName ? (
              <Ionicons
                name={iconName}
                size={14}
                color={isActive ? colors.onPrimary : colors.textSecondary}
              />
            ) : null}
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      gap: 8,
      paddingVertical: 2,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
