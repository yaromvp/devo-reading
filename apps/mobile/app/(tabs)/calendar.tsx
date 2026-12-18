import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  addDaysToDateString,
  buildCalendarDaySummaries,
  calculateActiveStreakStatus,
  calculateMonthlySummary,
  formatIsoDateParts,
  getLocalDateString,
  getMonthDateBounds,
  getMonthGrid,
  getWeekDates,
  getWeekStartMonday,
  parseIsoDateParts,
  WEEKDAY_NARROW_MON_ES,
  type DailyLog,
  type DevotionalNote,
  type GraceCatchUpPlanState,
  type GraceOverdueDay,
  type PlanDayRequirement,
  type PlanPortionChapterItem,
} from '@reading-devo/shared';
import { DayDetailCard } from '@/components/calendar/DayDetailCard';
import {
  FreeGraceCatchUpModal,
  type FreeGraceSubmitPayload,
} from '@/components/calendar/FreeGraceCatchUpModal';
import { GraceModeChooserModal } from '@/components/calendar/GraceModeChooserModal';
import {
  GraceCatchUpModal,
  type GraceFeedback,
} from '@/components/calendar/GraceCatchUpModal';
import { MonthlyHeatmapCard } from '@/components/calendar/MonthlyHeatmapCard';
import { MonthlyStatsCard } from '@/components/calendar/MonthlyStatsCard';
import { WeeklyStripCard } from '@/components/calendar/WeeklyStripCard';
import type { ReadingFeedback } from '@/components/daily/ChapterSelector';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import {
  WeeklyBarChart,
  type WeeklyBarDayItem,
} from '@/components/ui/WeeklyBarChart';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  fetchCalendarRangeData,
  fetchGraceCatchUpPlans,
  fetchUserReadingDatesForStreak,
} from '@/services/calendarService';
import {
  completeGraceCatchUpChapter,
  completeGraceCatchUpDay,
  reschedulePlanWithGrace,
  uncompletePlanChapter,
} from '@/services/planService';
import { logFreeReadingRange } from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

/**
 * Vistas Temporales (M04):
 * - Semanal: tira Lun–Dom navegable, detalle del día y Grace Catch-up.
 * - Mensual: cuadrícula Heatmap (diferenciando completado normal vs. Grace Catch-up),
 *   racha activa y resumen mensual (% constancia, plan vs. lectura libre).
 */
export default function CalendarScreen() {
  const { user } = useAuth();
  const { syncVersion } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const userId = user?.id ?? null;

  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const todayParts = useMemo(
    () => parseIsoDateParts(todayIso) ?? { year: new Date().getFullYear(), month: new Date().getMonth() + 1, day: new Date().getDate() },
    [todayIso]
  );

  const [view, setView] = useState<'weekly' | 'monthly'>('monthly');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [weekStartMonday, setWeekStartMonday] = useState<string>(() =>
    getWeekStartMonday(todayIso)
  );
  const [visibleYear, setVisibleYear] = useState<number>(todayParts.year);
  const [visibleMonth, setVisibleMonth] = useState<number>(todayParts.month - 1);

  // Datos reales desde Supabase
  const [rangeLogs, setRangeLogs] = useState<DailyLog[]>([]);
  const [priorPlanLogs, setPriorPlanLogs] = useState<DailyLog[]>([]);
  const [rangeNotes, setRangeNotes] = useState<DevotionalNote[]>([]);
  const [portionToPlanDayId, setPortionToPlanDayId] = useState<Record<string, string>>({});
  const [planDayRequirements, setPlanDayRequirements] = useState<
    Record<string, PlanDayRequirement>
  >({});
  const [planTitlesById, setPlanTitlesById] = useState<Record<string, string>>({});
  const [allReadingDates, setAllReadingDates] = useState<string[]>([]);
  const [activePlansCount, setActivePlansCount] = useState<number>(0);
  const [behindPlans, setBehindPlans] = useState<GraceCatchUpPlanState[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Estado del selector unificado de Modo Gracia
  const [graceChooserVisible, setGraceChooserVisible] = useState<boolean>(false);

  // Estado del modal Grace Catch-up (Planes)
  const [catchUpVisible, setCatchUpVisible] = useState<boolean>(false);
  const [catchUpPlanId, setCatchUpPlanId] = useState<string | null>(null);
  const [graceBusyKey, setGraceBusyKey] = useState<string | null>(null);
  const [reschedulingGrace, setReschedulingGrace] = useState<boolean>(false);
  const [graceFeedback, setGraceFeedback] = useState<GraceFeedback | null>(null);

  // Estado del modal Modo Gracia (Lectura Libre retroactiva)
  const [freeGraceDate, setFreeGraceDate] = useState<string | null>(null);
  const [savingFreeGrace, setSavingFreeGrace] = useState<boolean>(false);
  const [freeGraceFeedback, setFreeGraceFeedback] = useState<ReadingFeedback | null>(null);

  const hasLoadedOnceRef = useRef<boolean>(false);
  const rangeRequestSeqRef = useRef<number>(0);
  const metaRequestSeqRef = useRef<number>(0);

  const weekDates = useMemo(() => getWeekDates(weekStartMonday), [weekStartMonday]);
  const monthBounds = useMemo(
    () => getMonthDateBounds(visibleYear, visibleMonth),
    [visibleYear, visibleMonth]
  );
  const monthGridCells = useMemo(
    () => getMonthGrid(visibleYear, visibleMonth),
    [visibleYear, visibleMonth]
  );

  const rangeStart = view === 'weekly' ? weekDates[0] : monthBounds.startDate;
  const rangeEnd = view === 'weekly' ? weekDates[6] : monthBounds.endDate;
  const visibleDates = view === 'weekly' ? weekDates : monthBounds.monthDates;

  const currentWeekStart = useMemo(() => getWeekStartMonday(todayIso), [todayIso]);
  const isCurrentWeek = weekStartMonday === currentWeekStart;
  const isCurrentMonth =
    visibleYear === todayParts.year && visibleMonth === todayParts.month - 1;

  const loadRangeData = useCallback(
    async (isRefresh = false, silent = false) => {
      const currentToday = getLocalDateString();
      setTodayIso(currentToday);

      if (!userId) {
        setRangeLogs([]);
        setPriorPlanLogs([]);
        setRangeNotes([]);
        setPortionToPlanDayId({});
        setPlanDayRequirements({});
        setPlanTitlesById({});
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const seq = ++rangeRequestSeqRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      try {
        const rangeRes = await fetchCalendarRangeData(userId, rangeStart, rangeEnd);

        if (seq !== rangeRequestSeqRef.current) return;

        if (rangeRes.error) {
          setErrorMessage(`No se pudo cargar tu calendario: ${rangeRes.error}`);
        } else {
          setErrorMessage(null);
          setRangeLogs(rangeRes.logs);
          setPriorPlanLogs(rangeRes.priorPlanLogs);
          setRangeNotes(rangeRes.notes);
          setPortionToPlanDayId(rangeRes.portionToPlanDayId);
          setPlanDayRequirements(rangeRes.planDayRequirements);
          setPlanTitlesById(rangeRes.planTitlesById);
        }
      } finally {
        if (seq === rangeRequestSeqRef.current) {
          hasLoadedOnceRef.current = true;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId, rangeStart, rangeEnd]
  );

  const loadStreakAndGrace = useCallback(async () => {
    const currentToday = getLocalDateString();
    setTodayIso(currentToday);

    if (!userId) {
      setAllReadingDates([]);
      setActivePlansCount(0);
      setBehindPlans([]);
      return;
    }

    const seq = ++metaRequestSeqRef.current;
    const [streakRes, graceRes] = await Promise.all([
      fetchUserReadingDatesForStreak(userId),
      fetchGraceCatchUpPlans(userId, currentToday),
    ]);

    if (seq !== metaRequestSeqRef.current) return;

    if (!streakRes.error) {
      setAllReadingDates(streakRes.dates);
    }

    if (!graceRes.error) {
      setActivePlansCount(graceRes.activePlansCount);
      setBehindPlans(graceRes.behindPlans);
    }
  }, [userId]);

  const reloadAllCalendarData = useCallback(
    async (isRefresh = false, silent = false) => {
      await Promise.all([loadRangeData(isRefresh, silent), loadStreakAndGrace()]);
    },
    [loadRangeData, loadStreakAndGrace]
  );

  // Recarga ligera solo del rango visible cuando cambia semana o mes (sin redescargar racha histórica)
  useEffect(() => {
    void loadRangeData(false, false);
  }, [loadRangeData]);

  // Carga inicial de racha y Modo Gracia al montar / cambiar usuario
  useEffect(() => {
    void loadStreakAndGrace();
  }, [loadStreakAndGrace]);

  // Recarga en vivo al regresar desde Hoy o Planes
  useFocusEffect(
    useCallback(() => {
      if (hasLoadedOnceRef.current) {
        void reloadAllCalendarData(false, true);
      }
    }, [reloadAllCalendarData])
  );

  // Recarga silenciosa tras sincronizar cola offline
  useEffect(() => {
    if (syncVersion > 0 && hasLoadedOnceRef.current) {
      void reloadAllCalendarData(false, true);
    }
  }, [reloadAllCalendarData, syncVersion]);

  const summariesByDate = useMemo(
    () =>
      buildCalendarDaySummaries({
        dates: visibleDates,
        todayIso,
        logs: [...priorPlanLogs, ...rangeLogs],
        notes: rangeNotes,
        portionToPlanDayId,
        planDayRequirements,
      }),
    [visibleDates, todayIso, priorPlanLogs, rangeLogs, rangeNotes, portionToPlanDayId, planDayRequirements]
  );

  const streakStatus = useMemo(
    () => calculateActiveStreakStatus(allReadingDates, todayIso, 0),
    [allReadingDates, todayIso]
  );

  const monthlySummary = useMemo(
    () =>
      calculateMonthlySummary(
        visibleYear,
        visibleMonth,
        monthBounds.monthDates,
        summariesByDate,
        todayIso
      ),
    [visibleYear, visibleMonth, monthBounds.monthDates, summariesByDate, todayIso]
  );

  const selectedDayLogs = useMemo(
    () => rangeLogs.filter((log) => log.log_date === selectedDate),
    [rangeLogs, selectedDate]
  );

  const selectedDayNotes = useMemo(
    () => rangeNotes.filter((note) => note.note_date === selectedDate),
    [rangeNotes, selectedDate]
  );

  function handleSwitchView(nextView: 'weekly' | 'monthly') {
    if (nextView === view) return;

    if (nextView === 'monthly') {
      const parts = parseIsoDateParts(selectedDate) ?? todayParts;
      setVisibleYear(parts.year);
      setVisibleMonth(parts.month - 1);
    } else {
      setWeekStartMonday(getWeekStartMonday(selectedDate));
    }

    setView(nextView);
  }

  function handlePrevWeek() {
    setWeekStartMonday((prev) => addDaysToDateString(prev, -7));
    setSelectedDate((prev) => addDaysToDateString(prev, -7));
  }

  function handleNextWeek() {
    setWeekStartMonday((prev) => addDaysToDateString(prev, 7));
    setSelectedDate((prev) => addDaysToDateString(prev, 7));
  }

  function handlePrevMonth() {
    const nextMonth = visibleMonth === 0 ? 11 : visibleMonth - 1;
    const nextYear = visibleMonth === 0 ? visibleYear - 1 : visibleYear;
    setVisibleYear(nextYear);
    setVisibleMonth(nextMonth);

    if (nextYear === todayParts.year && nextMonth === todayParts.month - 1) {
      setSelectedDate(todayIso);
    } else {
      setSelectedDate(formatIsoDateParts(nextYear, nextMonth + 1, 1));
    }
  }

  function handleNextMonth() {
    const nextMonth = visibleMonth === 11 ? 0 : visibleMonth + 1;
    const nextYear = visibleMonth === 11 ? visibleYear + 1 : visibleYear;
    setVisibleYear(nextYear);
    setVisibleMonth(nextMonth);

    if (nextYear === todayParts.year && nextMonth === todayParts.month - 1) {
      setSelectedDate(todayIso);
    } else {
      setSelectedDate(formatIsoDateParts(nextYear, nextMonth + 1, 1));
    }
  }

  function handleJumpToToday() {
    const freshToday = getLocalDateString();
    const parts = parseIsoDateParts(freshToday) ?? todayParts;
    setTodayIso(freshToday);
    setSelectedDate(freshToday);
    setWeekStartMonday(getWeekStartMonday(freshToday));
    setVisibleYear(parts.year);
    setVisibleMonth(parts.month - 1);
  }

  function handleOpenCatchUp(planId?: string) {
    setGraceFeedback(null);
    setCatchUpPlanId(planId ?? behindPlans[0]?.plan.id ?? null);
    setCatchUpVisible(true);
  }

  async function handleToggleOverdueChapter(
    planState: GraceCatchUpPlanState,
    overdueDay: GraceOverdueDay,
    item: PlanPortionChapterItem,
    existingLog?: DailyLog
  ) {
    if (!userId) return;
    const busyId = `${planState.plan.id}:${item.key}`;
    setGraceBusyKey(busyId);
    setGraceFeedback(null);

    try {
      if (existingLog) {
        const { error } = await uncompletePlanChapter(userId, existingLog.id, existingLog);

        if (error) {
          setGraceFeedback({
            type: 'error',
            text: `No se pudo desmarcar ${item.label}: ${error}`,
          });
          return;
        }

        setGraceFeedback({
          type: 'info',
          text: `${item.label} se desmarcó.`,
        });
        await reloadAllCalendarData(false, true);
        return;
      }

      const result = await completeGraceCatchUpChapter({
        userId,
        enrollment: planState.enrollment,
        plan: planState.plan,
        dayData: overdueDay.dayData,
        scheduledDate: overdueDay.scheduledDate,
        portionId: item.portionId,
        bookCode: item.bookCode,
        chapter: item.chapter,
        completedKeysBefore: Object.keys(overdueDay.completedLogsByKey),
      });

      if (result.error) {
        setGraceFeedback({
          type: 'error',
          text: `No se pudo registrar ${item.label}: ${result.error}`,
        });
        return;
      }

      if (result.completedPlan) {
        setGraceFeedback({
          type: 'success',
          text: `¡Felicidades! Completaste "${planState.plan.title}" con Modo Gracia.`,
        });
      } else if (result.advancedToDay !== null) {
        setGraceFeedback({
          type: 'success',
          text: `¡Día ${overdueDay.dayData.day_number} completado con Gracia! Avanzaste al Día ${result.advancedToDay}.`,
        });
      } else {
        setGraceFeedback({
          type: 'success',
          text: `${item.label} registrado con Modo Gracia.`,
        });
      }

      await reloadAllCalendarData(false, true);
    } finally {
      setGraceBusyKey(null);
    }
  }

  async function handleCompleteOverdueDay(
    planState: GraceCatchUpPlanState,
    overdueDay: GraceOverdueDay
  ) {
    if (!userId) return;
    const dayBusyKey = `day:${planState.plan.id}:${overdueDay.dayData.day_number}`;
    setGraceBusyKey(dayBusyKey);
    setGraceFeedback(null);

    try {
      const { error, lastResult } = await completeGraceCatchUpDay({
        userId,
        enrollment: planState.enrollment,
        plan: planState.plan,
        dayData: overdueDay.dayData,
        scheduledDate: overdueDay.scheduledDate,
        completedKeysBefore: Object.keys(overdueDay.completedLogsByKey),
      });

      if (error) {
        setGraceFeedback({
          type: 'error',
          text: `No se pudo completar el Día ${overdueDay.dayData.day_number}: ${error}`,
        });
        return;
      }

      if (lastResult?.completedPlan) {
        setGraceFeedback({
          type: 'success',
          text: `¡Felicidades! Terminaste "${planState.plan.title}".`,
        });
      } else if (lastResult?.advancedToDay !== null && lastResult?.advancedToDay !== undefined) {
        setGraceFeedback({
          type: 'success',
          text: `¡Día ${overdueDay.dayData.day_number} al día con Gracia! Ahora vas en el Día ${lastResult.advancedToDay}.`,
        });
      } else {
        setGraceFeedback({
          type: 'success',
          text: `¡Día ${overdueDay.dayData.day_number} marcado con Modo Gracia!`,
        });
      }

      await reloadAllCalendarData(false, true);
    } finally {
      setGraceBusyKey(null);
    }
  }

  async function handleRescheduleWithGrace(planState: GraceCatchUpPlanState) {
    if (!userId) return;
    setReschedulingGrace(true);
    setGraceFeedback(null);

    try {
      const { error } = await reschedulePlanWithGrace({
        userId,
        enrollmentId: planState.enrollment.id,
        currentDay: planState.enrollment.current_day,
        todayIso,
      });

      if (error) {
        setGraceFeedback({
          type: 'error',
          text: `No se pudo reajustar el calendario: ${error}`,
        });
        return;
      }

      setGraceFeedback({
        type: 'success',
        text: `¡Listo! "${planState.plan.title}" ahora está alineado con hoy en el Día ${planState.enrollment.current_day}.`,
      });

      await reloadAllCalendarData(false, true);
    } finally {
      setReschedulingGrace(false);
    }
  }

  const recentMissedDates = useMemo(() => {
    const readSet = new Set<string>(allReadingDates);
    for (const log of rangeLogs) {
      readSet.add(log.log_date);
    }
    const missed: string[] = [];
    for (let offset = 1; offset <= 7; offset++) {
      const candidate = addDaysToDateString(todayIso, -offset);
      if (!readSet.has(candidate)) {
        missed.push(candidate);
      }
    }
    return missed;
  }, [allReadingDates, rangeLogs, todayIso]);

  const freeGraceDateLogs = useMemo(
    () => (freeGraceDate ? rangeLogs.filter((log) => log.log_date === freeGraceDate) : []),
    [freeGraceDate, rangeLogs]
  );

  const totalBehindDays = useMemo(
    () => behindPlans.reduce((sum, entry) => sum + entry.schedule.behindDays, 0),
    [behindPlans]
  );

  function handleOpenFreeGraceCatchUp(dateIso: string) {
    if (dateIso >= todayIso) return;
    const parts = parseIsoDateParts(dateIso);
    if (parts) {
      setVisibleYear(parts.year);
      setVisibleMonth(parts.month - 1);
    }
    setWeekStartMonday(getWeekStartMonday(dateIso));
    setSelectedDate(dateIso);
    setFreeGraceFeedback(null);
    setFreeGraceDate(dateIso);
  }

  function handleSelectFreeGraceFromChooser() {
    setGraceChooserVisible(false);
    const initialDate =
      selectedDate < todayIso
        ? selectedDate
        : (recentMissedDates[0] ?? addDaysToDateString(todayIso, -1));
    handleOpenFreeGraceCatchUp(initialDate);
  }

  async function handleSubmitFreeGrace(payload: FreeGraceSubmitPayload) {
    if (!userId || !freeGraceDate || freeGraceDate >= todayIso) return;
    setSavingFreeGrace(true);
    setFreeGraceFeedback(null);

    try {
      const res = await logFreeReadingRange({
        userId,
        bookCode: payload.bookCode,
        startChapter: payload.startChapter,
        endChapter: payload.endChapter ?? payload.startChapter,
        startVerse: payload.startVerse,
        endVerse: payload.endVerse,
        logDate: freeGraceDate,
      });

      if (res.error) {
        setFreeGraceFeedback({ type: 'error', text: res.error });
        return;
      }

      if (res.data.length === 0) {
        setFreeGraceFeedback({
          type: 'info',
          text: 'Esos capítulos ya estaban registrados en esta fecha.',
        });
        return;
      }

      setFreeGraceFeedback({
        type: 'success',
        text: res.queuedOffline
          ? `Lectura guardada sin conexión para esta fecha (${res.data.length} ${res.data.length === 1 ? 'registro' : 'registros'}).`
          : `¡Lectura registrada en Modo Gracia! (${res.data.length} ${res.data.length === 1 ? 'registro' : 'registros'}).`,
      });

      await reloadAllCalendarData(false, true);
    } finally {
      setSavingFreeGrace(false);
    }
  }

  function handleGoToToday() {
    router.push('/(tabs)');
  }

  function handleGoToPlanInToday(planId: string) {
    setCatchUpVisible(false);
    router.push({
      pathname: '/(tabs)',
      params: { mode: 'plan', planId },
    });
  }

  const weeklyBarDays = useMemo<WeeklyBarDayItem[]>(() => {
    const currentWeekDates = getWeekDates(getWeekStartMonday(todayIso));
    return currentWeekDates.map((dateIso, idx) => {
      const summary = summariesByDate[dateIso];
      return {
        dateIso,
        label: WEEKDAY_NARROW_MON_ES[idx] ?? '',
        chaptersCount: summary?.chaptersRead ?? 0,
        isGrace: summary?.status === 'grace_catchup',
        isToday: dateIso === todayIso,
        isSelected: dateIso === selectedDate,
      };
    });
  }, [selectedDate, summariesByDate, todayIso]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void reloadAllCalendarData(true, false)}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
          />
        }
      >
        <OfflineStatusBanner />

        {/* Cabecera estilo Stitch: Título + Toggle Semanal / Mensual */}
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Calendario</Text>
          <View style={styles.segment}>
            <Pressable
              style={[styles.segmentBtn, view === 'weekly' && styles.segmentBtnActive]}
              onPress={() => handleSwitchView('weekly')}
            >
              <Text style={[styles.segmentText, view === 'weekly' && styles.segmentTextActive]}>
                Semanal
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentBtn, view === 'monthly' && styles.segmentBtnActive]}
              onPress={() => handleSwitchView('monthly')}
            >
              <Text style={[styles.segmentText, view === 'monthly' && styles.segmentTextActive]}>
                Mensual
              </Text>
            </Pressable>
          </View>
        </View>

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Tarjetas Racha activa + Dona Constancia del mes */}
        <MonthlyStatsCard streak={streakStatus} summary={monthlySummary} />

        {/* Gráfico de barras semanal */}
        <WeeklyBarChart
          days={weeklyBarDays}
          onSelectDate={(dateIso) => setSelectedDate(dateIso)}
        />

        {view === 'weekly' ? (
          <WeeklyStripCard
            weekStartMonday={weekStartMonday}
            weekDates={weekDates}
            selectedDate={selectedDate}
            todayIso={todayIso}
            isCurrentWeek={isCurrentWeek}
            summariesByDate={summariesByDate}
            loading={loading}
            onSelectDate={setSelectedDate}
            onPrevWeek={handlePrevWeek}
            onNextWeek={handleNextWeek}
            onJumpToToday={handleJumpToToday}
          />
        ) : (
          <MonthlyHeatmapCard
            year={visibleYear}
            monthIndex={visibleMonth}
            cells={monthGridCells}
            selectedDate={selectedDate}
            todayIso={todayIso}
            isCurrentMonth={isCurrentMonth}
            summariesByDate={summariesByDate}
            loading={loading}
            onSelectDate={setSelectedDate}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onJumpToToday={handleJumpToToday}
          />
        )}

        {/* Botón único de Modo Gracia */}
        <Pressable
          style={({ pressed }) => [styles.graceBtn, pressed && styles.graceBtnPressed]}
          onPress={() => setGraceChooserVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={
            totalBehindDays > 0
              ? `Modo Gracia, ${totalBehindDays} ${totalBehindDays === 1 ? 'día pendiente' : 'días pendientes'}`
              : 'Modo Gracia'
          }
        >
          <View style={styles.graceBtnLeft}>
            <Ionicons name="leaf-outline" size={18} color={colors.graceText} />
            <Text style={styles.graceBtnText}>Modo Gracia</Text>
          </View>
          <View style={styles.graceBtnRight}>
            {totalBehindDays > 0 ? (
              <View style={styles.graceBadge}>
                <Text style={styles.graceBadgeText}>
                  {totalBehindDays} {totalBehindDays === 1 ? 'pendiente' : 'pendientes'}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={colors.graceText} />
          </View>
        </Pressable>

        <DayDetailCard
          selectedDate={selectedDate}
          todayIso={todayIso}
          summary={summariesByDate[selectedDate]}
          logs={selectedDayLogs}
          notes={selectedDayNotes}
          planTitlesById={planTitlesById}
          onGoToToday={handleGoToToday}
        />
      </ScrollView>

      <GraceModeChooserModal
        visible={graceChooserVisible}
        activePlansCount={activePlansCount}
        behindPlansCount={behindPlans.length}
        totalBehindDays={totalBehindDays}
        onClose={() => setGraceChooserVisible(false)}
        onSelectPlan={() => {
          setGraceChooserVisible(false);
          handleOpenCatchUp();
        }}
        onSelectFree={handleSelectFreeGraceFromChooser}
      />

      <GraceCatchUpModal
        visible={catchUpVisible}
        behindPlans={behindPlans}
        initialPlanId={catchUpPlanId}
        busyKey={graceBusyKey}
        rescheduling={reschedulingGrace}
        feedback={graceFeedback}
        onClose={() => setCatchUpVisible(false)}
        onToggleOverdueChapter={handleToggleOverdueChapter}
        onCompleteOverdueDay={handleCompleteOverdueDay}
        onRescheduleWithGrace={handleRescheduleWithGrace}
        onGoToPlanInToday={handleGoToPlanInToday}
      />

      <FreeGraceCatchUpModal
        visible={Boolean(freeGraceDate)}
        targetDate={freeGraceDate}
        todayIso={todayIso}
        recentMissedDates={recentMissedDates}
        existingLogsForDate={freeGraceDateLogs}
        saving={savingFreeGrace}
        feedback={freeGraceFeedback}
        onChangeDate={handleOpenFreeGraceCatchUp}
        onClose={() => {
          setFreeGraceDate(null);
          setFreeGraceFeedback(null);
        }}
        onSubmit={handleSubmitFreeGrace}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 32,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    screenTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentBtn: {
      paddingVertical: 7,
      paddingHorizontal: 14,
      borderRadius: 999,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderWidth: 1,
      borderRadius: 14,
      padding: 12,
    },
    errorText: {
      flex: 1,
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      color: colors.danger,
      fontWeight: '600',
    },
    graceBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 50,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 16,
      backgroundColor: colors.graceLight,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      gap: 10,
    },
    graceBtnPressed: {
      opacity: 0.85,
    },
    graceBtnLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    graceBtnText: {
      flex: 1,
      fontFamily: Fonts.bodyBold,
      fontSize: 15,
      color: colors.graceText,
    },
    graceBtnRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    graceBadge: {
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderWidth: 1,
      borderColor: colors.graceBorder,
    },
    graceBadgeText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      color: colors.graceText,
      includeFontPadding: false,
    },
  });
}
