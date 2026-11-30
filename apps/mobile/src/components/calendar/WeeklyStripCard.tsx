import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatWeekRangeLabel,
  parseIsoDateParts,
  WEEKDAY_SHORT_MON_ES,
  type CalendarDaySummary,
} from '@reading-devo/shared';
import { Colors } from '@/theme/colors';
import { CALENDAR_STATUS_THEME } from './calendarStatusTheme';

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
            <Ionicons name="chevron-back" size={18} color={Colors.textPrimary} />
          </Pressable>
          <Pressable
            style={styles.navBtn}
            onPress={onNextWeek}
            hitSlop={6}
            accessibilityLabel="Semana siguiente"
          >
            <Ionicons name="chevron-forward" size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingText}>Actualizando tu semana...</Text>
        </View>
      ) : (
        <View style={styles.weekRow}>
          {weekDates.map((dateIso, index) => {
            const summary = summariesByDate[dateIso];
            const status = summary?.status ?? (dateIso > todayIso ? 'upcoming' : 'missed');
            const visual = CALENDAR_STATUS_THEME[status];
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
          <Ionicons name="calendar-clear-outline" size={14} color={Colors.primary} />
          <Text style={styles.metricText}>
            {weekStats.activeDays}/7 días con lectura
          </Text>
        </View>
        <View style={styles.metricPill}>
          <Ionicons name="book-outline" size={14} color={Colors.accent} />
          <Text style={styles.metricText}>
            {weekStats.totalChapters}{' '}
            {weekStats.totalChapters === 1 ? 'capítulo' : 'capítulos'}
          </Text>
        </View>
        {weekStats.graceDays > 0 ? (
          <View style={[styles.metricPill, styles.graceMetricPill]}>
            <Ionicons name="heart-outline" size={14} color={Colors.grace} />
            <Text style={[styles.metricText, styles.graceMetricText]}>
              {weekStats.graceDays} con Gracia
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.legendRow}>
        <LegendItem color={CALENDAR_STATUS_THEME.completed.dotColor} label="Normal" />
        <LegendItem color={CALENDAR_STATUS_THEME.grace_catchup.dotColor} label="Grace Catch-up" />
        <LegendItem color={CALENDAR_STATUS_THEME.partial.dotColor} label="Parcial" />
        <LegendItem color={CALENDAR_STATUS_THEME.free_only.dotColor} label="Libre" />
        <LegendItem color="#D97706" label="Nota SOAP" isNoteDot />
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

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
  },
  rangeText: {
    fontSize: 13,
    color: Colors.textSecondary,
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
    backgroundColor: Colors.primaryLight,
  },
  todayChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.surfaceMuted,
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
    color: Colors.textSecondary,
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
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  dayPillToday: {
    borderColor: Colors.accent,
    backgroundColor: '#FCF8F3',
  },
  dayLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  dayLabelToday: {
    color: Colors.accent,
    fontWeight: '700',
  },
  dayLabelSelected: {
    color: Colors.primary,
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
    backgroundColor: '#D97706',
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  subDateText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  subDateTextSelected: {
    color: Colors.primary,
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
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metricText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  graceMetricPill: {
    backgroundColor: Colors.graceLight,
  },
  graceMetricText: {
    color: Colors.grace,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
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
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
