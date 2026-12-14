import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export interface WeeklyBarDayItem {
  dateIso: string;
  label: string; // L, M, X, J, V, S, D
  chaptersCount: number;
  isGrace: boolean;
  isToday: boolean;
  isSelected: boolean;
}

interface WeeklyBarChartProps {
  title?: string;
  days: WeeklyBarDayItem[];
  onSelectDate?: (dateIso: string) => void;
}

export function WeeklyBarChart({
  title = 'Capítulos esta semana',
  days,
  onSelectDate,
}: WeeklyBarChartProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const totalChapters = days.reduce((sum, day) => sum + day.chaptersCount, 0);
  const maxChapters = Math.max(1, ...days.map((day) => day.chaptersCount));

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.totalPill}>
          <Text style={styles.totalPillText}>
            {totalChapters} {totalChapters === 1 ? 'cap' : 'caps'}
          </Text>
        </View>
      </View>

      <View style={styles.barsRow}>
        {days.map((day) => {
          const fillRatio =
            day.chaptersCount > 0
              ? Math.max(0.24, Math.min(1, day.chaptersCount / maxChapters))
              : 0;
          const barColor = day.isGrace ? colors.grace : colors.primary;

          return (
            <Pressable
              key={day.dateIso}
              style={styles.barColumn}
              onPress={onSelectDate ? () => onSelectDate(day.dateIso) : undefined}
              accessibilityRole={onSelectDate ? 'button' : 'text'}
              accessibilityLabel={`${day.label}: ${day.chaptersCount} capítulos`}
            >
              <View
                style={[
                  styles.capsuleTrack,
                  day.isToday && styles.capsuleToday,
                  day.isSelected && !day.isToday && styles.capsuleSelected,
                ]}
              >
                {fillRatio > 0 ? (
                  <View
                    style={[
                      styles.capsuleFill,
                      {
                        height: `${Math.round(fillRatio * 100)}%`,
                        backgroundColor: barColor,
                      },
                    ]}
                  />
                ) : null}
              </View>
              <Text
                style={[
                  styles.dayLabel,
                  (day.isToday || day.isSelected) && styles.dayLabelActive,
                ]}
              >
                {day.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    title: {
      fontFamily: Fonts.headingSemiBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    totalPill: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    totalPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      fontVariant: ['tabular-nums'],
    },
    barsRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 8,
      paddingTop: 2,
    },
    barColumn: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
    },
    capsuleTrack: {
      width: '100%',
      maxWidth: 34,
      height: 82,
      borderRadius: 17,
      backgroundColor: colors.surfaceMuted,
      padding: 3,
      justifyContent: 'flex-end',
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    capsuleToday: {
      borderColor: colors.accent,
    },
    capsuleSelected: {
      borderColor: colors.primary,
    },
    capsuleFill: {
      width: '100%',
      borderRadius: 14,
    },
    dayLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dayLabelActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.textPrimary,
    },
  });
}
