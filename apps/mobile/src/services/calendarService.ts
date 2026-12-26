import {
  addDaysToDateString,
  applyPendingDailyLogMutations,
  applyPendingSoapNoteMutations,
  buildPlanChapterKey,
  calculatePlanScheduleStatus,
  expandPlanPortionChapters,
  getLocalDateString,
  sortPlanPortions,
  type DailyLog,
  type DevotionalNote,
  type GraceCatchUpPlanState,
  type GraceOverdueDay,
  type PlanDayRequirement,
  type PlanDayWithPortions,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import {
  chunkUniqueIds,
  fetchAllSupabasePages,
  type SupabasePageError,
} from '../lib/supabasePagination';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  mergeCachedCalendarMeta,
  mergeCachedDailyLogs,
  mergeCachedDevotionalNotes,
  readCachedActivePlans,
  readCachedCalendarMeta,
  readCachedDailyLogs,
  readCachedDevotionalNotes,
} from '../offline/offlineCache';
import { readOfflineQueue } from '../offline/offlineQueue';
import { waitForActiveUserSync } from '../offline/syncEngine';

export interface CalendarRangeDataResult {
  logs: DailyLog[];
  priorPlanLogs: DailyLog[];
  notes: DevotionalNote[];
  portionToPlanDayId: Record<string, string>;
  planDayRequirements: Record<string, PlanDayRequirement>;
  planTitlesById: Record<string, string>;
  fromCache?: boolean;
  error: string | null;
}

export interface GraceCatchUpOverviewResult {
  activePlansCount: number;
  behindPlans: GraceCatchUpPlanState[];
  fromCache?: boolean;
  error: string | null;
}

interface PlanDayWithRelations extends PlanDayWithPortions {
  reading_plans?: { id: string; title: string } | Array<{ id: string; title: string }> | null;
}

function extractPlanTitle(
  rel: { id: string; title: string } | Array<{ id: string; title: string }> | null | undefined
): string {
  if (!rel) return '';
  if (Array.isArray(rel)) return rel[0]?.title ?? '';
  return rel.title ?? '';
}

async function fetchInBatches<T>(
  ids: readonly string[],
  fetchChunk: (
    chunk: string[]
  ) => PromiseLike<{ data: T[] | null; error: SupabasePageError | null }>
): Promise<{ data: T[]; error: SupabasePageError | null }> {
  const chunks = chunkUniqueIds(ids, 100);
  if (chunks.length === 0) return { data: [], error: null };

  const results = await Promise.all(chunks.map((chunk) => fetchChunk(chunk)));
  const rows: T[] = [];
  for (const res of results) {
    if (res.error) {
      return { data: [], error: res.error };
    }
    if (res.data) {
      rows.push(...res.data);
    }
  }
  return { data: rows, error: null };
}

/**
 * Carga lecturas (`daily_logs`) y notas SOAP privadas (`devotional_notes`) del usuario
 * dentro de `[startDate, endDate]`, con soporte completo offline desde caché + cola pendiente.
 */
export async function fetchCalendarRangeData(
  userId: string,
  startDate: string,
  endDate: string
): Promise<CalendarRangeDataResult> {
  const readFromCache = async (): Promise<CalendarRangeDataResult> => {
    const [cachedLogs, cachedNotes, meta, queue] = await Promise.all([
      readCachedDailyLogs(userId),
      readCachedDevotionalNotes(userId),
      readCachedCalendarMeta(userId),
      readOfflineQueue(userId),
    ]);

    const allLogs = applyPendingDailyLogMutations(cachedLogs, queue, userId);
    const allNotes = applyPendingSoapNoteMutations(cachedNotes, queue, userId);

    const logs = allLogs.filter(
      (log) => log.log_date >= startDate && log.log_date <= endDate
    );
    const priorPlanLogs = allLogs.filter(
      (log) => !log.is_free_reading && log.log_date < startDate
    );
    const notes = allNotes.filter(
      (note) => note.note_date >= startDate && note.note_date <= endDate
    );

    return {
      logs,
      priorPlanLogs,
      notes,
      portionToPlanDayId: meta.portionToPlanDayId,
      planDayRequirements: meta.planDayRequirements,
      planTitlesById: meta.planTitlesById,
      fromCache: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    await waitForActiveUserSync(userId);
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

    if (logsRes.error || notesRes.error) {
      const err = logsRes.error ?? notesRes.error;
      if (isLikelyNetworkError(err)) {
        return readFromCache();
      }
      return {
        logs: [],
        priorPlanLogs: [],
        notes: [],
        portionToPlanDayId: {},
        planDayRequirements: {},
        planTitlesById: {},
        error: err?.message ?? 'No se pudo cargar el calendario.',
      };
    }

    const remoteLogs = logsRes.data ?? [];
    const remoteNotes = notesRes.data ?? [];

    const latestQueue = await readOfflineQueue(userId);
    const logs = applyPendingDailyLogMutations(remoteLogs, latestQueue, userId).filter(
      (log) => log.log_date >= startDate && log.log_date <= endDate
    );
    const notes = applyPendingSoapNoteMutations(remoteNotes, latestQueue, userId).filter(
      (note) => note.note_date >= startDate && note.note_date <= endDate
    );

    await Promise.all([
      mergeCachedDailyLogs(userId, logs, { startDate, endDate }),
      mergeCachedDevotionalNotes(userId, notes, { startDate, endDate }),
    ]);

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

    const [plansRes, portionsRes] = await Promise.all([
      fetchInBatches<{ id: string; title: string }>(uniquePlanIds, (chunk) =>
        supabase
          .from('reading_plans')
          .select('id, title')
          .in('id', chunk)
          .returns<Array<{ id: string; title: string }>>()
      ),
      fetchInBatches<{ id: string; plan_day_id: string }>(uniquePortionIds, (chunk) =>
        supabase
          .from('plan_portions')
          .select('id, plan_day_id')
          .in('id', chunk)
          .returns<Array<{ id: string; plan_day_id: string }>>()
      ),
    ]);

    if (plansRes.error || portionsRes.error) {
      const err = plansRes.error ?? portionsRes.error;
      if (isLikelyNetworkError(err)) {
        return readFromCache();
      }
      return {
        logs: [],
        priorPlanLogs: [],
        notes: [],
        portionToPlanDayId: {},
        planDayRequirements: {},
        planTitlesById: {},
        error: err?.message ?? 'No se pudieron cargar los metadatos de planes del calendario.',
      };
    }

    for (const plan of plansRes.data) {
      planTitlesById[plan.id] = plan.title;
    }

    if (uniquePortionIds.length > 0) {
      const uniquePlanDayIds = Array.from(
        new Set(portionsRes.data.map((row) => row.plan_day_id))
      );

      if (uniquePlanDayIds.length > 0) {
        const dayRowsRes = await fetchInBatches<PlanDayWithRelations>(uniquePlanDayIds, (chunk) =>
          supabase
            .from('plan_days')
            .select('*, plan_portions(*), reading_plans(id, title)')
            .in('id', chunk)
            .returns<PlanDayWithRelations[]>()
        );

        if (dayRowsRes.error) {
          if (isLikelyNetworkError(dayRowsRes.error)) {
            return readFromCache();
          }
          return {
            logs: [],
            priorPlanLogs: [],
            notes: [],
            portionToPlanDayId: {},
            planDayRequirements: {},
            planTitlesById: {},
            error: dayRowsRes.error.message,
          };
        }

        const allSiblingPortionIds: string[] = [];

        for (const rawDay of dayRowsRes.data) {
          const sortedPortions = sortPlanPortions(rawDay.plan_portions ?? []);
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

        if (allSiblingPortionIds.length > 0) {
          const earlierLogsRes = await fetchInBatches<DailyLog>(allSiblingPortionIds, (chunk) =>
            supabase
              .from('daily_logs')
              .select('*')
              .eq('user_id', userId)
              .eq('is_free_reading', false)
              .in('plan_portion_id', chunk)
              .lt('log_date', startDate)
              .returns<DailyLog[]>()
          );

          if (earlierLogsRes.error) {
            if (isLikelyNetworkError(earlierLogsRes.error)) {
              return readFromCache();
            }
            return {
              logs: [],
              priorPlanLogs: [],
              notes: [],
              portionToPlanDayId: {},
              planDayRequirements: {},
              planTitlesById: {},
              error: earlierLogsRes.error.message,
            };
          }

          priorPlanLogs = earlierLogsRes.data;
        }
      }
    }

    await mergeCachedCalendarMeta(userId, {
      portionToPlanDayId,
      planDayRequirements,
      planTitlesById,
    });

    return {
      logs,
      priorPlanLogs,
      notes,
      portionToPlanDayId,
      planDayRequirements,
      planTitlesById,
      fromCache: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      logs: [],
      priorPlanLogs: [],
      notes: [],
      portionToPlanDayId: {},
      planDayRequirements: {},
      planTitlesById: {},
      error: err instanceof Error ? err.message : 'No se pudo cargar el calendario.',
    };
  }
}

/**
 * Consulta ligera de fechas con lectura del usuario para calcular la racha activa
 * (incluyendo las lecturas registradas en modo offline).
 */
export async function fetchUserReadingDatesForStreak(userId: string): Promise<{
  dates: string[];
  error: string | null;
}> {
  const readFromCache = async () => {
    const [cached, queue] = await Promise.all([
      readCachedDailyLogs(userId),
      readOfflineQueue(userId),
    ]);
    const overlaid = applyPendingDailyLogMutations(cached, queue, userId);
    return {
      dates: overlaid.map((row) => row.log_date),
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    const { data: remoteRows, error } = await fetchAllSupabasePages<{
      id: string;
      log_date: string;
    }>((from, to) =>
      supabase
        .from('daily_logs')
        .select('id, log_date')
        .eq('user_id', userId)
        .order('log_date', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
        .returns<Array<{ id: string; log_date: string }>>()
    );

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readFromCache();
      }
      return { dates: [], error: error.message };
    }

    // Descontar eliminaciones pendientes offline y sumar creaciones pendientes offline
    const latestQueue = await readOfflineQueue(userId);
    const deletedIds = new Set<string>();
    const pendingDates: string[] = [];
    for (const item of latestQueue) {
      if (item.userId !== userId) continue;
      if (item.type === 'DAILY_LOG_DELETE') {
        deletedIds.add(item.payload.logId);
      } else if (item.type === 'DAILY_LOG_CREATE_FREE' || item.type === 'DAILY_LOG_CREATE_PLAN') {
        pendingDates.push(item.payload.log.log_date);
      }
    }

    const dates = remoteRows
      .filter((row) => !deletedIds.has(row.id))
      .map((row) => row.log_date);
    dates.push(...pendingDates);

    return { dates, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      dates: [],
      error: err instanceof Error ? err.message : 'No se pudo calcular la racha.',
    };
  }
}

/**
 * Carga los planes activos del usuario y detecta cuáles tienen días atrasados
 * (`current_day < expectedDay`) para el módulo Grace Catch-up.
 */
export async function fetchGraceCatchUpPlans(
  userId: string,
  todayIso: string = getLocalDateString()
): Promise<GraceCatchUpOverviewResult> {
  const readOfflineFallback = async (): Promise<GraceCatchUpOverviewResult> => {
    const cachedPlans = await readCachedActivePlans(userId);
    return {
      activePlansCount: cachedPlans.length,
      behindPlans: [],
      fromCache: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readOfflineFallback();
  }

  try {
    const { data: enrollments, error: enrollError } = await supabase
      .from('user_reading_plans')
      .select('*, reading_plans(*)')
      .eq('user_id', userId)
      .eq('is_active', true)
      .is('completed_at', null)
      .order('started_at', { ascending: false })
      .returns<UserReadingPlanWithPlan[]>();

    if (enrollError) {
      if (isLikelyNetworkError(enrollError)) {
        return readOfflineFallback();
      }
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

    const behindPlanResults = await Promise.all(
      candidates.map(
        async ({
          enrollment,
          plan,
          schedule,
        }): Promise<{
          state: GraceCatchUpPlanState | null;
          error: SupabasePageError | null;
        }> => {
          const maxOverdueDay = Math.max(enrollment.current_day, schedule.expectedDay - 1);

          const [overdueDaysRes, allPlanLogsRes] = await Promise.all([
            fetchAllSupabasePages<PlanDayWithPortions>((from, to) =>
              supabase
                .from('plan_days')
                .select('*, plan_portions(*)')
                .eq('plan_id', plan.id)
                .gte('day_number', enrollment.current_day)
                .lte('day_number', maxOverdueDay)
                .order('day_number', { ascending: true })
                .order('id', { ascending: true })
                .range(from, to)
                .returns<PlanDayWithPortions[]>()
            ),
            fetchAllSupabasePages<DailyLog>((from, to) =>
              supabase
                .from('daily_logs')
                .select('*')
                .eq('user_id', userId)
                .eq('plan_id', plan.id)
                .eq('is_free_reading', false)
                .gte('log_date', enrollment.started_at)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .range(from, to)
                .returns<DailyLog[]>()
            ),
          ]);

          if (overdueDaysRes.error) {
            return { state: null, error: overdueDaysRes.error };
          }
          if (allPlanLogsRes.error) {
            return { state: null, error: allPlanLogsRes.error };
          }

          const sortedDays: PlanDayWithPortions[] = overdueDaysRes.data.map((day) => ({
            ...day,
            plan_portions: sortPlanPortions(day.plan_portions ?? []),
          }));

          const allPlanLogs = allPlanLogsRes.data;
          const datesWithPlanLogs = new Set<string>(allPlanLogs.map((log) => log.log_date));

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
            return { state: null, error: null };
          }

          return {
            state: {
              enrollment,
              plan,
              schedule: {
                ...schedule,
                behindDays: overdueDays.length,
                isBehind: overdueDays.length > 0,
              },
              overdueDays,
            },
            error: null,
          };
        }
      )
    );

    const firstError = behindPlanResults.find((item) => item.error)?.error ?? null;
    if (firstError) {
      if (isLikelyNetworkError(firstError)) {
        return readOfflineFallback();
      }
      return { activePlansCount: validEnrollments.length, behindPlans: [], error: firstError.message };
    }

    const behindPlans = behindPlanResults
      .map((entry) => entry.state)
      .filter((entry): entry is GraceCatchUpPlanState => entry !== null);

    return {
      activePlansCount: validEnrollments.length,
      behindPlans,
      fromCache: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readOfflineFallback();
    }
    return {
      activePlansCount: 0,
      behindPlans: [],
      error: err instanceof Error ? err.message : 'No se pudo consultar Modo Gracia.',
    };
  }
}
