import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatWeekRangeLabel,
  parseIsoDateParts,
  WEEKDAY_SHORT_MON_ES,
  type CalendarDaySummary,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { getCalendarStatusTheme } from './calendarStatusTheme';

interface WeeklyStripCardProps {
  weekStartMonday: string;
  weekDates: string[];
  selectedDate: string;
  todayIso: string;
  isCurrentWeek: boolean;
  summariesByDate: Record<string, CalendarDaySummary>;
  loading: boolean;
  onSelectDate: (dateIso: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onJumpToToday: () => void;
}

export function WeeklyStripCard({
  weekStartMonday,
  weekDates,
  selectedDate,
  todayIso,
  isCurrentWeek,
  summariesByDate,
  loading,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onJumpToToday,
}: WeeklyStripCardProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const statusTheme = getCalendarStatusTheme(isDark);

  const weekStats = useMemo(() => {
    let activeDays = 0;
    let totalChapters = 0;
    let graceDays = 0;

    for (const date of weekDates) {
      const summary = summariesByDate[date];
      if (!summary) continue;
      if (summary.chaptersRead > 0) activeDays++;
      totalChapters += summary.chaptersRead;
      if (summary.status === 'grace_catchup') graceDays++;
    }

    return { activeDays, totalChapters, graceDays };
  }, [weekDates, summariesByDate]);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.cardTitle}>Ritmo semanal</Text>
          <Text style={styles.rangeText}>{formatWeekRangeLabel(weekStartMonday)}</Text>
        </View>

        <View style={styles.navGroup}>
          {!isCurrentWeek || selectedDate !== todayIso ? (
            <Pressable style={styles.todayChip} onPress={onJumpToToday} hitSlop={6}>
              <Text style={styles.todayChipText}>Hoy</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={styles.navBtn}
            onPress={onPrevWeek}
            hitSlop={6}
            accessibilityLabel="Semana anterior"
          >
            <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            style={styles.navBtn}
            onPress={onNextWeek}
            hitSlop={6}
            accessibilityLabel="Semana siguiente"
          >
            <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.loadingText}>Actualizando tu semana...</Text>
        </View>
      ) : (
        <View style={styles.weekRow}>
          {weekDates.map((dateIso, index) => {
            const summary = summariesByDate[dateIso];
            const status = summary?.status ?? (dateIso > todayIso ? 'upcoming' : 'missed');
            const visual = statusTheme[status];
            const isSelected = dateIso === selectedDate;
            const isToday = dateIso === todayIso;
            const dayNumber = parseIsoDateParts(dateIso)?.day ?? '';

            return (
              <Pressable
                key={dateIso}
                onPress={() => onSelectDate(dateIso)}
                style={[
                  styles.dayPill,
                  isSelected && styles.dayPillSelected,
                  isToday && !isSelected && styles.dayPillToday,
                ]}
                accessibilityLabel={`${WEEKDAY_SHORT_MON_ES[index]} ${dayNumber}, ${visual.label}`}
              >
                <Text
                  style={[
                    styles.dayLabel,
                    isToday && styles.dayLabelToday,
                    isSelected && styles.dayLabelSelected,
                  ]}
                >
                  {WEEKDAY_SHORT_MON_ES[index]}
                </Text>

                <View
                  style={[
                    styles.statusCircle,
                    {
                      backgroundColor: visual.cellBackground,
                      borderColor: visual.cellBorder,
                    },
                  ]}
                >
                  {status === 'completed' ? (
                    <Ionicons name="checkmark" size={16} color={visual.cellText} />
                  ) : status === 'grace_catchup' ? (
                    <Ionicons name="heart" size={14} color={visual.cellText} />
                  ) : (
                    <Text style={[styles.dayNumberText, { color: visual.cellText }]}>
                      {dayNumber}
                    </Text>
                  )}

                  {summary?.hasDevotionalNote ? <View style={styles.noteIndicatorDot} /> : null}
                </View>

                <Text
                  style={[
                    styles.subDateText,
                    isSelected && styles.subDateTextSelected,
                  ]}
                >
                  {status === 'completed' || status === 'grace_catchup'
                    ? String(dayNumber)
                    : summary && summary.chaptersRead > 0
                      ? `${summary.chaptersRead} cap`
                      : '·'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.footerRow}>
        <View style={styles.metricPill}>
          <Ionicons name="calendar-clear-outline" size={14} color={colors.primaryText} />
          <Text style={styles.metricText}>
            {weekStats.activeDays}/7 días con lectura
          </Text>
        </View>
        <View style={styles.metricPill}>
          <Ionicons name="book-outline" size={14} color={colors.accent} />
          <Text style={styles.metricText}>
            {weekStats.totalChapters}{' '}
            {weekStats.totalChapters === 1 ? 'capítulo' : 'capítulos'}
          </Text>
        </View>
        {weekStats.graceDays > 0 ? (
          <View style={[styles.metricPill, styles.graceMetricPill]}>
            <Ionicons name="heart-outline" size={14} color={colors.graceText} />
            <Text style={[styles.metricText, styles.graceMetricText]}>
              {weekStats.graceDays} con Gracia
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.legendRow}>
        <LegendItem color={statusTheme.completed.dotColor} label="Normal" />
        <LegendItem color={statusTheme.grace_catchup.dotColor} label="Grace Catch-up" />
        <LegendItem color={statusTheme.partial.dotColor} label="Parcial" />
        <LegendItem color={statusTheme.free_only.dotColor} label="Libre" />
        <LegendItem color={colors.warning} label="Nota SOAP" isNoteDot />
      </View>
    </View>
  );
}

function LegendItem({
  color,
  label,
  isNoteDot = false,
}: {
  color: string;
  label: string;
  isNoteDot?: boolean;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendDot,
          { backgroundColor: color },
          isNoteDot && styles.legendNoteDot,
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
      gap: 14,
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
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    rangeText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '500',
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
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 22,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    weekRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 4,
    },
    dayPill: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 2,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: 'transparent',
      gap: 6,
    },
    dayPillSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryText,
    },
    dayPillToday: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
    },
    dayLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dayLabelToday: {
      color: colors.accent,
      fontWeight: '700',
    },
    dayLabelSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    statusCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    dayNumberText: {
      fontSize: 12,
      fontWeight: '700',
    },
    noteIndicatorDot: {
      position: 'absolute',
      top: -2,
      right: -2,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.warning,
      borderWidth: 1.5,
      borderColor: colors.surface,
    },
    subDateText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    subDateTextSelected: {
      color: colors.primaryText,
    },
    footerRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    metricPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    metricText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    graceMetricPill: {
      backgroundColor: colors.graceLight,
    },
    graceMetricText: {
      color: colors.graceText,
    },
    legendRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    legendDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },
    legendNoteDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    legendText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });
}
