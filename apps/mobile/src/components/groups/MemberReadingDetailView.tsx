import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  addDaysToDateString,
  BIBLE_BOOK_MAP,
  buildCalendarDaySummaries,
  calculateActiveStreakStatus,
  calculateCanonProgress,
  calculateMonthlySummary,
  formatChapterNumbersSummary,
  formatDailyLogLabel,
  formatLongDateLabel,
  formatMonthYearLabel,
  formatShortDateLabel,
  formatWeekRangeLabel,
  getLocalDateString,
  getMonthDateBounds,
  getMonthGrid,
  getWeekDates,
  getWeekStartMonday,
  isGraceCatchUpLog,
  parseIsoDateParts,
  TOTAL_BIBLE_CHAPTERS,
  WEEKDAY_SHORT_MON_ES,
  type DailyLog,
  type DayCompletionStatus,
  type MemberPastoralSummary,
} from '@reading-devo/shared';
import {
  fetchMemberReadingDetail,
  type MemberReadingDetailData,
} from '@/services/groupService';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface MemberReadingDetailViewProps {
  member: MemberPastoralSummary;
  groupName: string;
  onEncourage: (member: MemberPastoralSummary) => void;
}

type CalendarMode = 'weekly' | 'monthly';

interface BookBreakdownItem {
  bookCode: string;
  bookName: string;
  chaptersSummary: string;
  uniqueCount: number;
  planCount: number;
  freeCount: number;
}

function getCalendarStatusColors(
  status: DayCompletionStatus,
  colors: ThemeColors,
  isDark: boolean
): {
  bg: string;
  border: string;
  text: string;
} {
  if (isDark) {
    switch (status) {
      case 'completed':
        return { bg: colors.successSoft, border: colors.successBorder, text: colors.success };
      case 'grace_catchup':
        return { bg: colors.graceLight, border: colors.graceBorder, text: colors.graceText };
      case 'partial':
        return { bg: colors.warningSoft, border: colors.warningBorder, text: colors.warningText };
      case 'free_only':
        return { bg: colors.accentSoft, border: colors.accentBorder, text: colors.accentText };
      case 'missed':
        return { bg: colors.surface, border: colors.border, text: colors.textSecondary };
      case 'upcoming':
        return { bg: colors.surfaceMuted, border: 'transparent', text: colors.textMuted };
    }
  }

  switch (status) {
    case 'completed':
      return { bg: '#D7EBE2', border: '#9ECBB7', text: '#1E4D38' };
    case 'grace_catchup':
      return { bg: '#D8EDF2', border: '#99CBD7', text: '#1F5460' };
    case 'partial':
      return { bg: '#F5EBD4', border: '#DEC387', text: '#7D5712' };
    case 'free_only':
      return { bg: '#F8E9D9', border: '#E2BD96', text: '#7C4A1D' };
    case 'missed':
      return { bg: colors.surface, border: colors.border, text: colors.textSecondary };
    case 'upcoming':
      return { bg: colors.surfaceMuted, border: 'transparent', text: colors.textMuted };
  }
}

export function MemberReadingDetailView({
  member,
  groupName,
  onEncourage,
}: MemberReadingDetailViewProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);

  const todayIso = useMemo(() => getLocalDateString(), []);
  const todayParts = useMemo(
    () => parseIsoDateParts(todayIso) ?? { year: 2026, month: 1, day: 1 },
    [todayIso]
  );

  const [detail, setDetail] = useState<MemberReadingDetailData>({
    logs: [],
    enrollments: [],
    planTitlesById: {},
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [calendarMode, setCalendarMode] = useState<CalendarMode>('monthly');
  const [weekStart, setWeekStart] = useState<string>(() =>
    getWeekStartMonday(member.lastReadingDate ?? todayIso)
  );
  const [monthCursor, setMonthCursor] = useState<{ year: number; monthIndex: number }>(() => {
    const p = parseIsoDateParts(member.lastReadingDate ?? todayIso) ?? todayParts;
    return { year: p.year, monthIndex: p.month - 1 };
  });
  const [selectedDate, setSelectedDate] = useState<string>(member.lastReadingDate ?? todayIso);

  useEffect(() => {
    const initialDate = member.lastReadingDate ?? todayIso;
    const p = parseIsoDateParts(initialDate) ?? todayParts;
    setSelectedDate(initialDate);
    setWeekStart(getWeekStartMonday(initialDate));
    setMonthCursor({ year: p.year, monthIndex: p.month - 1 });
    setCalendarMode('monthly');

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMemberReadingDetail(member.userId)
      .then((res) => {
        if (cancelled) return;
        if (res.error) setError(res.error);
        setDetail(res.data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [member.lastReadingDate, member.userId, todayIso, todayParts]);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);

  const monthBounds = useMemo(
    () => getMonthDateBounds(monthCursor.year, monthCursor.monthIndex),
    [monthCursor.monthIndex, monthCursor.year]
  );

  const monthGrid = useMemo(
    () => getMonthGrid(monthCursor.year, monthCursor.monthIndex),
    [monthCursor.monthIndex, monthCursor.year]
  );

  const monthWeeks = useMemo(() => {
    const rows = [];
    for (let i = 0; i < monthGrid.length; i += 7) {
      rows.push(monthGrid.slice(i, i + 7));
    }
    return rows;
  }, [monthGrid]);

  const allRelevantDates = useMemo(() => {
    const set = new Set<string>([...weekDates, ...monthGrid.map((c) => c.date), selectedDate]);
    return Array.from(set);
  }, [monthGrid, selectedDate, weekDates]);

  const summariesByDate = useMemo(
    () =>
      buildCalendarDaySummaries({
        dates: allRelevantDates,
        todayIso,
        logs: detail.logs,
        notes: [], // Privacidad: nunca se consultan notas devocionales
      }),
    [allRelevantDates, detail.logs, todayIso]
  );

  const monthlySummary = useMemo(
    () =>
      calculateMonthlySummary(
        monthCursor.year,
        monthCursor.monthIndex,
        monthBounds.monthDates,
        summariesByDate,
        todayIso
      ),
    [monthBounds.monthDates, monthCursor.monthIndex, monthCursor.year, summariesByDate, todayIso]
  );

  const weeklyStats = useMemo(() => {
    let activeDays = 0;
    let totalChapters = 0;
    let planChapters = 0;
    let freeChapters = 0;
    for (const d of weekDates) {
      const s = summariesByDate[d];
      if (!s) continue;
      if (s.chaptersRead > 0) activeDays += 1;
      totalChapters += s.chaptersRead;
      planChapters += s.planChaptersRead;
      freeChapters += s.freeChaptersRead;
    }
    return { activeDays, totalChapters, planChapters, freeChapters };
  }, [summariesByDate, weekDates]);

  const streakStatus = useMemo(
    () =>
      calculateActiveStreakStatus(
        detail.logs.map((l) => l.log_date),
        todayIso
      ),
    [detail.logs, todayIso]
  );

  const canonProgress = useMemo(() => calculateCanonProgress(detail.logs), [detail.logs]);

  const completedBooksCount = useMemo(
    () => canonProgress.books.filter((b) => b.completedChapters >= b.totalChapters).length,
    [canonProgress.books]
  );

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog[]>();
    for (const log of detail.logs) {
      const bucket = map.get(log.log_date);
      if (bucket) {
        bucket.push(log);
      } else {
        map.set(log.log_date, [log]);
      }
    }
    return map;
  }, [detail.logs]);

  const selectedDayLogs = useMemo(
    () => logsByDate.get(selectedDate) ?? [],
    [logsByDate, selectedDate]
  );

  const recentDays = useMemo(() => {
    return Array.from(logsByDate.keys())
      .sort()
      .reverse()
      .slice(0, 7)
      .map((date) => ({ date, logs: logsByDate.get(date) ?? [] }));
  }, [logsByDate]);

  const bookBreakdowns = useMemo<BookBreakdownItem[]>(() => {
    const map = new Map<string, { chapters: number[]; planCount: number; freeCount: number }>();
    for (const log of detail.logs) {
      let bucket = map.get(log.book_code);
      if (!bucket) {
        bucket = { chapters: [], planCount: 0, freeCount: 0 };
        map.set(log.book_code, bucket);
      }
      bucket.chapters.push(log.chapter);
      if (log.is_free_reading) {
        bucket.freeCount += 1;
      } else {
        bucket.planCount += 1;
      }
    }

    const items: BookBreakdownItem[] = [];
    for (const [bookCode, entry] of map.entries()) {
      items.push({
        bookCode,
        bookName: BIBLE_BOOK_MAP.get(bookCode)?.name ?? bookCode,
        chaptersSummary: formatChapterNumbersSummary(entry.chapters),
        uniqueCount: new Set(entry.chapters).size,
        planCount: entry.planCount,
        freeCount: entry.freeCount,
      });
    }
    return items.sort((a, b) => b.uniqueCount - a.uniqueCount);
  }, [detail.logs]);

  function handleSelectDate(dateIso: string) {
    setSelectedDate(dateIso);
    setWeekStart(getWeekStartMonday(dateIso));
    const p = parseIsoDateParts(dateIso);
    if (p) {
      setMonthCursor({ year: p.year, monthIndex: p.month - 1 });
    }
  }

  function handlePrevPeriod() {
    if (calendarMode === 'weekly') {
      setWeekStart((prev) => addDaysToDateString(prev, -7));
    } else {
      setMonthCursor((prev) =>
        prev.monthIndex === 0
          ? { year: prev.year - 1, monthIndex: 11 }
          : { year: prev.year, monthIndex: prev.monthIndex - 1 }
      );
    }
  }

  function handleNextPeriod() {
    if (calendarMode === 'weekly') {
      setWeekStart((prev) => addDaysToDateString(prev, 7));
    } else {
      setMonthCursor((prev) =>
        prev.monthIndex === 11
          ? { year: prev.year + 1, monthIndex: 0 }
          : { year: prev.year, monthIndex: prev.monthIndex + 1 }
      );
    }
  }

  const legendColors = useMemo(
    () => ({
      completed: getCalendarStatusColors('completed', colors, isDark),
      free: getCalendarStatusColors('free_only', colors, isDark),
      grace: getCalendarStatusColors('grace_catchup', colors, isDark),
      missed: getCalendarStatusColors('missed', colors, isDark),
    }),
    [colors, isDark]
  );

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.mutedText}>Cargando calendario y lecturas de {member.fullName}...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* Botón rápido de ánimo */}
      <View style={styles.topActionBar}>
        <View style={styles.topActionInfo}>
          <Text style={styles.groupContextText}>Grupo: {groupName}</Text>
          {member.joinedAt ? (
            <Text style={styles.joinedText}>
              Ingreso:{' '}
              {new Date(member.joinedAt).toLocaleDateString('es-ES', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
          ) : null}
        </View>
        <Pressable
          style={[styles.encourageBtn, member.needsFollowUp && styles.encourageBtnAlert]}
          onPress={() => onEncourage(member)}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.onPrimary} />
          <Text style={styles.encourageBtnText}>Enviar ánimo</Text>
        </Pressable>
      </View>

      {/* Indicadores Cuantitativos Detallados */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>Racha actual</Text>
          <Text style={styles.kpiValue}>{streakStatus.currentStreak}d</Text>
          <Text style={styles.kpiSub}>Mejor: {streakStatus.bestStreak}d</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>Constancia mes</Text>
          <Text style={styles.kpiValue}>{monthlySummary.consistencyPercentage}%</Text>
          <Text style={styles.kpiSub}>
            {monthlySummary.activeDays}/{monthlySummary.elapsedDays} días
          </Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>Cap. 7d / 30d</Text>
          <Text style={styles.kpiValue}>
            {member.chaptersLast7Days} / {member.chaptersLast30Days}
          </Text>
          <Text style={styles.kpiSub}>Histórico: {detail.logs.length}</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>Biblia</Text>
          <Text style={styles.kpiValue}>{canonProgress.overallPercentage}%</Text>
          <Text style={styles.kpiSub}>
            {canonProgress.totalChaptersCompleted}/{TOTAL_BIBLE_CHAPTERS} · {completedBooksCount} lib.
          </Text>
        </View>
      </View>

      {/* Planes inscritos */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Planes inscritos</Text>
        <View style={styles.chipsWrap}>
          {detail.enrollments.length === 0 ? (
            <View style={styles.neutralChip}>
              <Text style={styles.neutralChipText}>Sin plan afiliado (lectura libre)</Text>
            </View>
          ) : (
            detail.enrollments.map((enrollment) => (
              <View
                key={enrollment.id}
                style={[styles.planChip, !enrollment.is_active && styles.neutralChip]}
              >
                <Text
                  style={[styles.planChipText, !enrollment.is_active && styles.neutralChipText]}
                >
                  {enrollment.reading_plans.title} · Día{' '}
                  {Math.min(enrollment.current_day, enrollment.reading_plans.total_days)}/
                  {enrollment.reading_plans.total_days}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>

      {/* Calendario Semanal / Mensual */}
      <View style={styles.card}>
        <View style={styles.modeSwitch}>
          <Pressable
            style={[styles.modeBtn, calendarMode === 'weekly' && styles.modeBtnActive]}
            onPress={() => setCalendarMode('weekly')}
          >
            <Text style={[styles.modeBtnText, calendarMode === 'weekly' && styles.modeBtnTextActive]}>
              Semanal
            </Text>
          </Pressable>
          <Pressable
            style={[styles.modeBtn, calendarMode === 'monthly' && styles.modeBtnActive]}
            onPress={() => setCalendarMode('monthly')}
          >
            <Text style={[styles.modeBtnText, calendarMode === 'monthly' && styles.modeBtnTextActive]}>
              Mensual
            </Text>
          </Pressable>
        </View>

        {/* Navegación del periodo */}
        <View style={styles.periodNav}>
          <Pressable style={styles.navIconBtn} onPress={handlePrevPeriod}>
            <Ionicons name="chevron-back" size={18} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.periodTitle}>
            {calendarMode === 'weekly'
              ? formatWeekRangeLabel(weekStart)
              : formatMonthYearLabel(monthCursor.year, monthCursor.monthIndex)}
          </Text>
          <View style={styles.periodNavRight}>
            <Pressable style={styles.todayBtn} onPress={() => handleSelectDate(todayIso)}>
              <Text style={styles.todayBtnText}>Hoy</Text>
            </Pressable>
            <Pressable style={styles.navIconBtn} onPress={handleNextPeriod}>
              <Ionicons name="chevron-forward" size={18} color={colors.primaryText} />
            </Pressable>
          </View>
        </View>

        {calendarMode === 'weekly' ? (
          <>
            <Text style={styles.periodSummaryText}>
              {weeklyStats.activeDays}/7 días activos · {weeklyStats.totalChapters} cap. (Plan:{' '}
              {weeklyStats.planChapters} · Libre: {weeklyStats.freeChapters})
            </Text>

            <View style={styles.weekRow}>
              {weekDates.map((dateIso, idx) => {
                const summary = summariesByDate[dateIso];
                const status = summary?.status ?? (dateIso > todayIso ? 'upcoming' : 'missed');
                const cellColors = getCalendarStatusColors(status, colors, isDark);
                const dayNum = parseIsoDateParts(dateIso)?.day ?? '';
                const isSelected = dateIso === selectedDate;
                const isToday = dateIso === todayIso;

                return (
                  <Pressable
                    key={dateIso}
                    style={[
                      styles.weekCell,
                      { backgroundColor: cellColors.bg, borderColor: cellColors.border },
                      isToday && styles.todayOutline,
                      isSelected && styles.selectedOutline,
                    ]}
                    onPress={() => setSelectedDate(dateIso)}
                  >
                    <Text style={[styles.weekCellDay, { color: cellColors.text }]}>
                      {WEEKDAY_SHORT_MON_ES[idx]}
                    </Text>
                    <Text style={[styles.weekCellNum, { color: cellColors.text }]}>{dayNum}</Text>
                    <Text style={[styles.weekCellCount, { color: cellColors.text }]}>
                      {summary && summary.chaptersRead > 0 ? `${summary.chaptersRead}c` : '—'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.periodSummaryText}>
              {monthlySummary.activeDays}/{monthlySummary.elapsedDays} días (
              {monthlySummary.consistencyPercentage}%) · Plan: {monthlySummary.planChapters} cap. ·
              Libre: {monthlySummary.freeChapters} cap.
            </Text>

            <View style={styles.monthHeaderRow}>
              {WEEKDAY_SHORT_MON_ES.map((label) => (
                <Text key={label} style={styles.monthHeaderLabel}>
                  {label}
                </Text>
              ))}
            </View>

            <View style={styles.monthGrid}>
              {monthWeeks.map((row, rowIndex) => (
                <View key={rowIndex} style={styles.monthRow}>
                  {row.map((cell) => {
                    const summary = summariesByDate[cell.date];
                    const status = summary?.status ?? (cell.date > todayIso ? 'upcoming' : 'missed');
                    const cellColors = getCalendarStatusColors(status, colors, isDark);
                    const isSelected = cell.date === selectedDate;
                    const isToday = cell.date === todayIso;

                    return (
                      <Pressable
                        key={cell.date}
                        style={[
                          styles.monthCell,
                          { backgroundColor: cellColors.bg, borderColor: cellColors.border },
                          !cell.inCurrentMonth && styles.outMonthCell,
                          isToday && styles.todayOutline,
                          isSelected && styles.selectedOutline,
                        ]}
                        onPress={() => handleSelectDate(cell.date)}
                      >
                        <Text style={[styles.monthCellNum, { color: cellColors.text }]}>
                          {cell.dayNumber}
                        </Text>
                        {summary && summary.chaptersRead > 0 ? (
                          <Text style={[styles.monthCellBadge, { color: cellColors.text }]}>
                            {summary.chaptersRead}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </>
        )}

        {/* Leyenda */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                {
                  backgroundColor: legendColors.completed.bg,
                  borderColor: legendColors.completed.border,
                },
              ]}
            />
            <Text style={styles.legendText}>Plan</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                {
                  backgroundColor: legendColors.free.bg,
                  borderColor: legendColors.free.border,
                },
              ]}
            />
            <Text style={styles.legendText}>Libre</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                {
                  backgroundColor: legendColors.grace.bg,
                  borderColor: legendColors.grace.border,
                },
              ]}
            />
            <Text style={styles.legendText}>Modo Gracia</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                {
                  backgroundColor: legendColors.missed.bg,
                  borderColor: legendColors.missed.border,
                },
              ]}
            />
            <Text style={styles.legendText}>Sin lectura</Text>
          </View>
        </View>
      </View>

      {/* Qué leyó en el día seleccionado */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Qué leyó el {formatLongDateLabel(selectedDate)}</Text>
        {selectedDayLogs.length === 0 ? (
          <Text style={styles.mutedText}>
            Sin lecturas registradas en esta fecha. Toca cualquier día coloreado del calendario para
            inspeccionar qué leyó.
          </Text>
        ) : (
          <View style={styles.logsList}>
            {selectedDayLogs.map((log) => {
              const planTitle = log.plan_id ? detail.planTitlesById[log.plan_id] : null;
              const isGrace = isGraceCatchUpLog(log);
              return (
                <View key={log.id} style={styles.logItem}>
                  <Text style={styles.logPassage}>{formatDailyLogLabel(log)}</Text>
                  <View style={styles.logBadges}>
                    <View
                      style={[
                        styles.miniBadge,
                        log.is_free_reading ? styles.miniBadgeFree : styles.miniBadgePlan,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniBadgeText,
                          log.is_free_reading ? styles.miniBadgeTextFree : styles.miniBadgeTextPlan,
                        ]}
                      >
                        {log.is_free_reading
                          ? 'Libre'
                          : planTitle
                            ? planTitle
                            : 'Plan'}
                      </Text>
                    </View>
                    {isGrace ? (
                      <View style={styles.miniBadgeGrace}>
                        <Text style={styles.miniBadgeTextGrace}>Modo Gracia</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {recentDays.length > 0 ? (
          <View style={styles.recentWrap}>
            <Text style={styles.subSectionTitle}>Últimos días con lectura</Text>
            {recentDays.map((item) => (
              <Pressable
                key={item.date}
                style={[styles.recentRow, item.date === selectedDate && styles.recentRowActive]}
                onPress={() => handleSelectDate(item.date)}
              >
                <Text style={styles.recentDate}>{formatShortDateLabel(item.date)}</Text>
                <Text style={styles.recentPassages} numberOfLines={1}>
                  {item.logs.map((l) => formatDailyLogLabel(l)).join(', ')}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {/* Libros y capítulos leídos */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Libros y capítulos leídos ({bookBreakdowns.length})</Text>
        {bookBreakdowns.length === 0 ? (
          <Text style={styles.mutedText}>Aún no registra capítulos leídos.</Text>
        ) : (
          <View style={styles.booksList}>
            {bookBreakdowns.map((book) => (
              <View key={book.bookCode} style={styles.bookItem}>
                <View style={styles.bookItemTop}>
                  <Text style={styles.bookName}>{book.bookName}</Text>
                  <Text style={styles.bookCount}>{book.uniqueCount} cap.</Text>
                </View>
                <Text style={styles.bookChapters}>Capítulos: {book.chaptersSummary}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Aviso de privacidad */}
      <View style={styles.privacyFooter}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.primaryText} />
        <Text style={styles.privacyFooterText}>
          Solo se muestran registros cuantitativos de lectura. Las notas devocionales SOAP y
          peticiones de oración son 100% privadas.
        </Text>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { gap: 12 },
    centerBox: { paddingVertical: 32, alignItems: 'center', gap: 10 },
    mutedText: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 12,
      padding: 12,
    },
    errorText: { flex: 1, fontSize: 13, color: colors.danger },
    topActionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 10,
    },
    topActionInfo: { flex: 1, gap: 2 },
    groupContextText: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
    joinedText: { fontSize: 12, color: colors.textSecondary },
    encourageBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    encourageBtnAlert: { backgroundColor: colors.accent },
    encourageBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    kpiGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    kpiBox: {
      flexBasis: '48%',
      flexGrow: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 11,
      gap: 2,
    },
    kpiLabel: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
    kpiValue: { fontSize: 18, fontWeight: '800', color: colors.primaryText },
    kpiSub: { fontSize: 11, color: colors.textSecondary },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
    subSectionTitle: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 },
    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    planChip: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    planChipText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    neutralChip: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    neutralChipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    modeSwitch: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      padding: 3,
      gap: 4,
    },
    modeBtn: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 8,
      alignItems: 'center',
    },
    modeBtnActive: { backgroundColor: colors.surface },
    modeBtnText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    modeBtnTextActive: { color: colors.primaryText, fontWeight: '700' },
    periodNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    periodNavRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    navIconBtn: {
      width: 32,
      height: 32,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    todayBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.primaryLight,
    },
    todayBtnText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    periodTitle: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.textPrimary },
    periodSummaryText: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
    weekRow: { flexDirection: 'row', gap: 4 },
    weekCell: {
      flex: 1,
      borderWidth: 1,
      borderRadius: 10,
      paddingVertical: 8,
      paddingHorizontal: 2,
      alignItems: 'center',
      gap: 2,
    },
    weekCellDay: { fontSize: 10, fontWeight: '700' },
    weekCellNum: { fontSize: 15, fontWeight: '800' },
    weekCellCount: { fontSize: 10, fontWeight: '600' },
    monthHeaderRow: { flexDirection: 'row', gap: 4 },
    monthHeaderLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 10,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    monthGrid: { gap: 4 },
    monthRow: { flexDirection: 'row', gap: 4 },
    monthCell: {
      flex: 1,
      minHeight: 38,
      borderWidth: 1,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 4,
    },
    outMonthCell: { opacity: 0.35 },
    monthCellNum: { fontSize: 12, fontWeight: '700' },
    monthCellBadge: { fontSize: 9, fontWeight: '800' },
    todayOutline: { borderWidth: 2, borderColor: colors.accent },
    selectedOutline: { borderWidth: 2, borderColor: colors.primaryText },
    legendRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      paddingTop: 4,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendDot: { width: 11, height: 11, borderRadius: 3, borderWidth: 1 },
    legendText: { fontSize: 11, color: colors.textSecondary },
    logsList: { gap: 8 },
    logItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    logPassage: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, flex: 1 },
    logBadges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    miniBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    miniBadgePlan: { backgroundColor: colors.primaryLight },
    miniBadgeFree: { backgroundColor: colors.accentSoft },
    miniBadgeGrace: {
      backgroundColor: colors.graceLight,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    miniBadgeText: { fontSize: 11, fontWeight: '700' },
    miniBadgeTextPlan: { color: colors.primaryText },
    miniBadgeTextFree: { color: colors.accentText },
    miniBadgeTextGrace: { fontSize: 11, fontWeight: '700', color: colors.graceText },
    recentWrap: { marginTop: 4, gap: 5 },
    recentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    recentRowActive: {
      borderColor: colors.primaryText,
      backgroundColor: colors.primaryLight,
    },
    recentDate: { fontSize: 12, fontWeight: '700', color: colors.primaryText, minWidth: 46 },
    recentPassages: { flex: 1, fontSize: 12, color: colors.textSecondary },
    booksList: { gap: 8 },
    bookItem: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 10,
      gap: 3,
    },
    bookItemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    bookName: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
    bookCount: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    bookChapters: { fontSize: 12, color: colors.textSecondary },
    privacyFooter: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderRadius: 12,
      padding: 12,
    },
    privacyFooterText: { flex: 1, fontSize: 12, color: colors.primaryText, lineHeight: 17 },
  });
}
