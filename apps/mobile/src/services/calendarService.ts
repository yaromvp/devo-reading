import {
  addDaysToDateString,
  buildPlanChapterKey,
  calculatePlanScheduleStatus,
  expandPlanPortionChapters,
  getLocalDateString,
  type DailyLog,
  type DevotionalNote,
  type GraceCatchUpPlanState,
  type GraceOverdueDay,
  type PlanDayRequirement,
  type PlanDayWithPortions,
  type PlanPortion,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

export interface CalendarRangeDataResult {
  logs: DailyLog[];
  priorPlanLogs: DailyLog[];
  notes: DevotionalNote[];
  portionToPlanDayId: Record<string, string>;
  planDayRequirements: Record<string, PlanDayRequirement>;
  planTitlesById: Record<string, string>;
  error: string | null;
}

export interface GraceCatchUpOverviewResult {
  activePlansCount: number;
  behindPlans: GraceCatchUpPlanState[];
  error: string | null;
}

interface PlanDayWithRelations extends PlanDayWithPortions {
  reading_plans?: { id: string; title: string } | Array<{ id: string; title: string }> | null;
}

function sortPortions(portions: PlanPortion[] | null | undefined): PlanPortion[] {
  return [...(portions ?? [])].sort((a, b) => {
    if (a.book_code !== b.book_code) return a.book_code.localeCompare(b.book_code);
    return a.start_chapter - b.start_chapter;
  });
}

function extractPlanTitle(
  rel: { id: string; title: string } | Array<{ id: string; title: string }> | null | undefined
): string {
  if (!rel) return '';
  if (Array.isArray(rel)) return rel[0]?.title ?? '';
  return rel.title ?? '';
}

/**
 * Carga lecturas (`daily_logs`) y notas SOAP privadas (`devotional_notes`) del usuario
 * dentro de `[startDate, endDate]`, además de las porciones de los días de plan tocados
 * para clasificar con precisión días completados, Grace Catch-up y parciales.
 */
export async function fetchCalendarRangeData(
  userId: string,
  startDate: string,
  endDate: string
): Promise<CalendarRangeDataResult> {
  const [logsRes, notesRes] = await Promise.all([
    supabase
      .from('daily_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('log_date', startDate)
      .lte('log_date', endDate)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .returns<DailyLog[]>(),
    supabase
      .from('devotional_notes')
      .select('*')
      .eq('user_id', userId)
      .gte('note_date', startDate)
      .lte('note_date', endDate)
      .order('note_date', { ascending: false })
      .order('updated_at', { ascending: false })
      .returns<DevotionalNote[]>(),
  ]);

  if (logsRes.error) {
    return {
      logs: [],
      priorPlanLogs: [],
      notes: [],
      portionToPlanDayId: {},
      planDayRequirements: {},
      planTitlesById: {},
      error: logsRes.error.message,
    };
  }

  if (notesRes.error) {
    return {
      logs: [],
      priorPlanLogs: [],
      notes: [],
      portionToPlanDayId: {},
      planDayRequirements: {},
      planTitlesById: {},
      error: notesRes.error.message,
    };
  }

  const logs = logsRes.data ?? [];
  const notes = notesRes.data ?? [];

  const uniquePortionIds = Array.from(
    new Set(
      logs
        .filter((log) => !log.is_free_reading && Boolean(log.plan_portion_id))
        .map((log) => log.plan_portion_id as string)
    )
  );

  const uniquePlanIds = Array.from(
    new Set(
      logs
        .filter((log) => !log.is_free_reading && Boolean(log.plan_id))
        .map((log) => log.plan_id as string)
    )
  );

  const portionToPlanDayId: Record<string, string> = {};
  const planDayRequirements: Record<string, PlanDayRequirement> = {};
  const planTitlesById: Record<string, string> = {};
  let priorPlanLogs: DailyLog[] = [];

  if (uniquePlanIds.length > 0) {
    const { data: plansData } = await supabase
      .from('reading_plans')
      .select('id, title')
      .in('id', uniquePlanIds)
      .returns<Array<{ id: string; title: string }>>();

    for (const plan of plansData ?? []) {
      planTitlesById[plan.id] = plan.title;
    }
  }

  if (uniquePortionIds.length > 0) {
    const { data: portionRows } = await supabase
      .from('plan_portions')
      .select('id, plan_day_id')
      .in('id', uniquePortionIds)
      .returns<Array<{ id: string; plan_day_id: string }>>();

    const uniquePlanDayIds = Array.from(
      new Set((portionRows ?? []).map((row) => row.plan_day_id))
    );

    if (uniquePlanDayIds.length > 0) {
      const { data: dayRows } = await supabase
        .from('plan_days')
        .select('*, plan_portions(*), reading_plans(id, title)')
        .in('id', uniquePlanDayIds)
        .returns<PlanDayWithRelations[]>();

      const allSiblingPortionIds: string[] = [];

      for (const rawDay of dayRows ?? []) {
        const sortedPortions = sortPortions(rawDay.plan_portions);
        const chapterItems = expandPlanPortionChapters(sortedPortions);
        const planTitle =
          extractPlanTitle(rawDay.reading_plans) || planTitlesById[rawDay.plan_id] || '';

        if (planTitle) {
          planTitlesById[rawDay.plan_id] = planTitle;
        }

        planDayRequirements[rawDay.id] = {
          planDayId: rawDay.id,
          planId: rawDay.plan_id,
          planTitle,
          dayNumber: rawDay.day_number,
          requiredChapterKeys: chapterItems.map((item) => item.key),
        };

        for (const portion of sortedPortions) {
          portionToPlanDayId[portion.id] = rawDay.id;
          if (chapterItems.length > 1) {
            allSiblingPortionIds.push(portion.id);
          }
        }
      }

      // Si algún día de plan tocado tiene múltiples capítulos y se empezó antes de `startDate`,
      // incluimos los logs previos de esas porciones para detectar el día como completado.
      if (allSiblingPortionIds.length > 0) {
        const { data: earlierLogs } = await supabase
          .from('daily_logs')
          .select('*')
          .eq('user_id', userId)
          .eq('is_free_reading', false)
          .in('plan_portion_id', allSiblingPortionIds)
          .lt('log_date', startDate)
          .returns<DailyLog[]>();

        priorPlanLogs = earlierLogs ?? [];
      }
    }
  }

  return {
    logs,
    priorPlanLogs,
    notes,
    portionToPlanDayId,
    planDayRequirements,
    planTitlesById,
    error: null,
  };
}

/**
 * Consulta ligera de fechas con lectura del usuario para calcular la racha activa
 * incluso cuando cruza límites de mes o año.
 */
export async function fetchUserReadingDatesForStreak(userId: string): Promise<{
  dates: string[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('daily_logs')
    .select('log_date')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .returns<Array<{ log_date: string }>>();

  if (error) {
    return { dates: [], error: error.message };
  }

  return {
    dates: (data ?? []).map((row) => row.log_date),
    error: null,
  };
}

/**
 * Carga los planes activos del usuario y detecta cuáles tienen días atrasados
 * (`current_day < expectedDay`) para el módulo Grace Catch-up.
 */
export async function fetchGraceCatchUpPlans(
  userId: string,
  todayIso: string = getLocalDateString()
): Promise<GraceCatchUpOverviewResult> {
  const { data: enrollments, error: enrollError } = await supabase
    .from('user_reading_plans')
    .select('*, reading_plans(*)')
    .eq('user_id', userId)
    .eq('is_active', true)
    .is('completed_at', null)
    .order('started_at', { ascending: false })
    .returns<UserReadingPlanWithPlan[]>();

  if (enrollError) {
    return { activePlansCount: 0, behindPlans: [], error: enrollError.message };
  }

  const validEnrollments = (enrollments ?? []).filter((row) => Boolean(row.reading_plans));
  if (validEnrollments.length === 0) {
    return { activePlansCount: 0, behindPlans: [], error: null };
  }

  const candidates = validEnrollments
    .map((row) => {
      const { reading_plans: plan, ...enrollment } = row;
      const schedule = calculatePlanScheduleStatus(
        enrollment.started_at,
        enrollment.current_day,
        plan.total_days,
        todayIso
      );
      return { enrollment, plan, schedule };
    })
    .filter((entry) => entry.schedule.isBehind);

  if (candidates.length === 0) {
    return {
      activePlansCount: validEnrollments.length,
      behindPlans: [],
      error: null,
    };
  }

  const behindPlansRaw = await Promise.all(
    candidates.map(async ({ enrollment, plan, schedule }): Promise<GraceCatchUpPlanState | null> => {
      const maxOverdueDay = Math.max(enrollment.current_day, schedule.expectedDay - 1);

      const [overdueDaysRes, allPlanLogsRes] = await Promise.all([
        supabase
          .from('plan_days')
          .select('*, plan_portions(*)')
          .eq('plan_id', plan.id)
          .gte('day_number', enrollment.current_day)
          .lte('day_number', maxOverdueDay)
          .order('day_number', { ascending: true })
          .returns<PlanDayWithPortions[]>(),
        supabase
          .from('daily_logs')
          .select('*')
          .eq('user_id', userId)
          .eq('plan_id', plan.id)
          .eq('is_free_reading', false)
          .gte('log_date', enrollment.started_at)
          .order('created_at', { ascending: false })
          .returns<DailyLog[]>(),
      ]);

      const sortedDays: PlanDayWithPortions[] = (overdueDaysRes.data ?? []).map((day) => ({
        ...day,
        plan_portions: sortPortions(day.plan_portions),
      }));

      const allPlanLogs = allPlanLogsRes.data ?? [];
      const datesWithPlanLogs = new Set<string>(allPlanLogs.map((log) => log.log_date));

      // Construir lista cronológica de fechas sin lectura de este plan entre `started_at` y ayer
      const yesterdayIso = addDaysToDateString(todayIso, -1);
      const missedDatesQueue: string[] = [];
      let cursor = enrollment.started_at;
      let guard = 0;
      while (cursor <= yesterdayIso && guard < 400) {
        if (!datesWithPlanLogs.has(cursor)) {
          missedDatesQueue.push(cursor);
        }
        cursor = addDaysToDateString(cursor, 1);
        guard++;
      }

      let missedCursor = 0;
      const overdueDays: GraceOverdueDay[] = [];

      for (const day of sortedDays) {
        const dayPortionIds = new Set(day.plan_portions.map((portion) => portion.id));
        const completedLogsByKey: Record<string, DailyLog> = {};
        let existingPartialDate: string | null = null;

        for (const log of allPlanLogs) {
          if (log.plan_portion_id && dayPortionIds.has(log.plan_portion_id)) {
            const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
            if (!completedLogsByKey[key]) {
              completedLogsByKey[key] = log;
            }
            if (!existingPartialDate || log.log_date < existingPartialDate) {
              existingPartialDate = log.log_date;
            }
          }
        }

        const chapterItems = expandPlanPortionChapters(day.plan_portions);
        const isAlreadyComplete =
          chapterItems.length > 0 &&
          chapterItems.every((item) => Boolean(completedLogsByKey[item.key]));

        if (isAlreadyComplete) {
          continue;
        }

        const fallbackDate = addDaysToDateString(enrollment.started_at, day.day_number - 1);
        const assignedDate =
          existingPartialDate ??
          (missedCursor < missedDatesQueue.length
            ? missedDatesQueue[missedCursor++]
            : fallbackDate);

        overdueDays.push({
          dayData: day,
          scheduledDate: assignedDate,
          completedLogsByKey,
        });
      }

      if (overdueDays.length === 0) {
        return null;
      }

      return {
        enrollment,
        plan,
        schedule: {
          ...schedule,
          behindDays: overdueDays.length,
          isBehind: overdueDays.length > 0,
        },
        overdueDays,
      };
    })
  );

  const behindPlans = behindPlansRaw.filter(
    (entry): entry is GraceCatchUpPlanState => entry !== null
  );

  return {
    activePlansCount: validEnrollments.length,
    behindPlans,
    error: null,
  };
}
