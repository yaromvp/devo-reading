import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatMonthYearLabel,
  WEEKDAY_NARROW_MON_ES,
  type CalendarDaySummary,
  type CalendarMonthCell,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { getCalendarStatusTheme } from './calendarStatusTheme';

interface MonthlyHeatmapCardProps {
  year: number;
  monthIndex: number;
  cells: CalendarMonthCell[];
  selectedDate: string;
  todayIso: string;
  isCurrentMonth: boolean;
  summariesByDate: Record<string, CalendarDaySummary>;
  loading: boolean;
  onSelectDate: (dateIso: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToToday: () => void;
}

export function MonthlyHeatmapCard({
  year,
  monthIndex,
  cells,
  selectedDate,
  todayIso,
  isCurrentMonth,
  summariesByDate,
  loading,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onJumpToToday,
}: MonthlyHeatmapCardProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const statusTheme = getCalendarStatusTheme(isDark);

  const rows: CalendarMonthCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.cardTitle}>{formatMonthYearLabel(year, monthIndex)}</Text>
          <Text style={styles.subtitle}>Toca un día para ver capítulos y notas SOAP</Text>
        </View>

        <View style={styles.navGroup}>
          {!isCurrentMonth ? (
            <Pressable style={styles.todayChip} onPress={onJumpToToday} hitSlop={6}>
              <Text style={styles.todayChipText}>Hoy</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={styles.navBtn}
            onPress={onPrevMonth}
            hitSlop={6}
            accessibilityLabel="Mes anterior"
          >
            <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            style={styles.navBtn}
            onPress={onNextMonth}
            hitSlop={6}
            accessibilityLabel="Mes siguiente"
          >
            <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekdayHeaderRow}>
        {WEEKDAY_NARROW_MON_ES.map((letter, idx) => (
          <Text key={`${letter}-${idx}`} style={styles.weekdayHeaderText}>
            {letter}
          </Text>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.loadingText}>Cargando mapa del mes...</Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {rows.map((row, rowIdx) => (
            <View key={`row-${rowIdx}`} style={styles.gridRow}>
              {row.map((cell) => {
                if (!cell.inCurrentMonth) {
                  return (
                    <View key={cell.date} style={styles.cellWrapper}>
                      <View style={styles.outsideCell}>
                        <Text style={styles.outsideText}>{cell.dayNumber}</Text>
                      </View>
                    </View>
                  );
                }

                const summary = summariesByDate[cell.date];
                const status = summary?.status ?? (cell.date > todayIso ? 'upcoming' : 'missed');
                const visual = statusTheme[status];
                const isSelected = cell.date === selectedDate;
                const isToday = cell.date === todayIso;

                return (
                  <View key={cell.date} style={styles.cellWrapper}>
                    <Pressable
                      onPress={() => onSelectDate(cell.date)}
                      style={[
                        styles.dayCell,
                        {
                          backgroundColor: visual.cellBackground,
                          borderColor: isSelected
                            ? colors.primaryText
                            : isToday
                              ? colors.accent
                              : visual.cellBorder,
                          borderWidth: isSelected ? 2.5 : isToday ? 2 : 1,
                        },
                      ]}
                      accessibilityLabel={`${cell.dayNumber}, ${visual.label}`}
                    >
                      <Text style={[styles.dayCellText, { color: visual.cellText }]}>
                        {cell.dayNumber}
                      </Text>

                      {status === 'grace_catchup' ? (
                        <View style={styles.graceCornerMark}>
                          <Ionicons name="heart" size={8} color={visual.cellText} />
                        </View>
                      ) : null}

                      {summary?.hasDevotionalNote ? <View style={styles.noteDot} /> : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={styles.legendGrid}>
        <LegendSwatch color={statusTheme.completed.cellBackground} label="Completado" />
        <LegendSwatch
          color={statusTheme.grace_catchup.cellBackground}
          label="Grace Catch-up"
        />
        <LegendSwatch
          color={statusTheme.partial.cellBackground}
          borderColor={statusTheme.partial.cellBorder}
          label="Parcial"
        />
        <LegendSwatch
          color={statusTheme.free_only.cellBackground}
          borderColor={statusTheme.free_only.cellBorder}
          label="Lectura libre"
        />
        <LegendSwatch
          color={statusTheme.missed.cellBackground}
          borderColor={statusTheme.missed.cellBorder}
          label="Sin registro"
        />
        <LegendSwatch color={colors.warning} label="Nota SOAP" isCircle />
      </View>
    </View>
  );
}

function LegendSwatch({
  color,
  borderColor,
  label,
  isCircle = false,
}: {
  color: string;
  borderColor?: string;
  label: string;
  isCircle?: boolean;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendSwatch,
          {
            backgroundColor: color,
            borderColor: borderColor ?? color,
            borderRadius: isCircle ? 999 : 3,
            width: isCircle ? 8 : 11,
            height: isCircle ? 8 : 11,
          },
        ]}
      />
      <Text style={styles.legendText}>{label}</Text>
    </View>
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
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    titleBlock: {
      flex: 1,
      gap: 2,
    },
    cardTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    navGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    todayChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    todayChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    navBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    weekdayHeaderRow: {
      flexDirection: 'row',
      paddingTop: 4,
    },
    weekdayHeaderText: {
      flex: 1,
      textAlign: 'center',
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    loadingBox: {
      paddingVertical: 36,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    grid: {
      gap: 6,
    },
    gridRow: {
      flexDirection: 'row',
      gap: 6,
    },
    cellWrapper: {
      flex: 1,
      aspectRatio: 1,
    },
    outsideCell: {
      flex: 1,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outsideText: {
      fontSize: 12,
      color: colors.textMuted,
      opacity: 0.55,
    },
    dayCell: {
      flex: 1,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    dayCellText: {
      fontSize: 13,
      fontWeight: '700',
    },
    graceCornerMark: {
      position: 'absolute',
      bottom: 2,
      left: 3,
      opacity: 0.9,
    },
    noteDot: {
      position: 'absolute',
      top: 3,
      right: 3,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.warning,
      borderWidth: 1,
      borderColor: colors.surface,
    },
    legendGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    legendSwatch: {
      borderWidth: 1,
    },
    legendText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });
}
