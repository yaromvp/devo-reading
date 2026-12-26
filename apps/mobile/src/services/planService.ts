import {
  addDaysToDateString,
  applyPendingDailyLogMutations,
  buildPlanChapterKey,
  expandPlanPortionChapters,
  getLocalDateString,
  sortPlanPortions,
  type ActivePlanDailyState,
  type DailyLog,
  type PlanCategory,
  type PlanDayWithPortions,
  type PlanPortion,
  type ReadingPlan,
  type ReadingPlanDetail,
  type UserReadingPlan,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchAllSupabasePages, type SupabasePageError } from '../lib/supabasePagination';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  clearCachedActivePlans,
  mergeCachedDailyLogs,
  readCachedActivePlans,
  readCachedDailyLogs,
  removeCachedDailyLogsByIds,
  writeCachedActivePlans,
} from '../offline/offlineCache';
import { enqueueOfflineMutation, readOfflineQueue } from '../offline/offlineQueue';
import { generateUuidV4 } from '../offline/uuid';

export interface CompletePlanChapterParams {
  userId: string;
  enrollment: UserReadingPlan;
  plan: ReadingPlan;
  currentDayPortions: PlanPortion[];
  portionId: string;
  bookCode: string;
  chapter: number;
  completedKeysBefore: string[];
  logDate?: string;
}

export interface CompletePlanChapterResult {
  log: DailyLog | null;
  updatedEnrollment: UserReadingPlan | null;
  advancedFromDay: number | null;
  advancedToDay: number | null;
  completedPlan: boolean;
  queuedOffline?: boolean;
  error: string | null;
}

export interface ReconcilePlanLogRemovalResult {
  planId: string | null;
  planTitle: string | null;
  revertedToDay: number | null;
  error: string | null;
}

export async function fetchPublishedPlans(category?: PlanCategory | 'all') {
  let query = supabase
    .from('reading_plans')
    .select('*')
    .eq('is_published', true)
    .order('is_official', { ascending: false })
    .order('created_at', { ascending: true });

  if (category && category !== 'all') {
    query = query.eq('category', category);
  }

  return query.returns<ReadingPlan[]>();
}

export async function fetchPlanDetail(planId: string): Promise<{
  data: ReadingPlanDetail | null;
  error: string | null;
}> {
  const [planRes, daysRes] = await Promise.all([
    supabase
      .from('reading_plans')
      .select('*')
      .eq('id', planId)
      .single<ReadingPlan>(),
    fetchAllSupabasePages<PlanDayWithPortions>((from, to) =>
      supabase
        .from('plan_days')
        .select('*, plan_portions(*)')
        .eq('plan_id', planId)
        .order('day_number', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
        .returns<PlanDayWithPortions[]>()
    ),
  ]);

  if (planRes.error || !planRes.data) {
    return {
      data: null,
      error: planRes.error?.message ?? 'No se encontró el plan solicitado.',
    };
  }

  if (daysRes.error) {
    return {
      data: null,
      error: daysRes.error.message,
    };
  }

  const sortedDays: PlanDayWithPortions[] = daysRes.data
    .sort((a, b) => a.day_number - b.day_number)
    .map((day) => ({
      ...day,
      plan_portions: sortPlanPortions(day.plan_portions ?? []),
    }));

  return {
    data: {
      ...planRes.data,
      plan_days: sortedDays,
    },
    error: null,
  };
}

export async function fetchUserEnrollments(userId: string): Promise<{
  data: UserReadingPlanWithPlan[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('user_reading_plans')
    .select('*, reading_plans(*)')
    .eq('user_id', userId)
    .order('is_active', { ascending: false })
    .order('started_at', { ascending: false })
    .returns<UserReadingPlanWithPlan[]>();

  if (error) {
    return { data: [], error: error.message };
  }

  const valid = (data ?? []).filter((item) => Boolean(item.reading_plans));
  return { data: valid, error: null };
}

export async function fetchUserEnrollmentForPlan(
  userId: string,
  planId: string
): Promise<{ data: UserReadingPlan | null; error: string | null }> {
  const { data, error } = await supabase
    .from('user_reading_plans')
    .select('*')
    .eq('user_id', userId)
    .eq('plan_id', planId)
    .maybeSingle<UserReadingPlan>();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: data ?? null, error: null };
}

/**
 * Calcula los días completados y el primer día pendiente de un plan a partir de `daily_logs`.
 * Si `minLogDate` se omite, considera todo el historial previo del usuario en ese plan.
 */
async function computePlanProgressFromLogs(
  userId: string,
  planId: string,
  minLogDate?: string
): Promise<{
  completedDayNumbers: number[];
  firstIncompleteDay: PlanDayWithPortions | null;
  earliestLogDate: string | null;
  error: string | null;
}> {
  const [daysRes, logsRes] = await Promise.all([
    fetchAllSupabasePages<PlanDayWithPortions>((from, to) =>
      supabase
        .from('plan_days')
        .select('*, plan_portions(*)')
        .eq('plan_id', planId)
        .order('day_number', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
        .returns<PlanDayWithPortions[]>()
    ),
    fetchAllSupabasePages<{ plan_portion_id: string | null; chapter: number; log_date: string }>(
      (from, to) => {
        let query = supabase
          .from('daily_logs')
          .select('plan_portion_id, chapter, log_date')
          .eq('user_id', userId)
          .eq('plan_id', planId)
          .eq('is_free_reading', false);

        if (minLogDate) {
          query = query.gte('log_date', minLogDate);
        }

        return query
          .order('log_date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
          .returns<Array<{ plan_portion_id: string | null; chapter: number; log_date: string }>>();
      }
    ),
  ]);

  if (daysRes.error) {
    return {
      completedDayNumbers: [],
      firstIncompleteDay: null,
      earliestLogDate: null,
      error: daysRes.error.message,
    };
  }

  if (logsRes.error) {
    return {
      completedDayNumbers: [],
      firstIncompleteDay: null,
      earliestLogDate: null,
      error: logsRes.error.message,
    };
  }

  const loggedKeys = new Set<string>();
  let earliestLogDate: string | null = null;

  for (const row of logsRes.data) {
    if (row.plan_portion_id) {
      loggedKeys.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
      if (!earliestLogDate || row.log_date < earliestLogDate) {
        earliestLogDate = row.log_date;
      }
    }
  }

  const completedDayNumbers: number[] = [];
  let firstIncompleteDay: PlanDayWithPortions | null = null;

  for (const rawDay of daysRes.data) {
    const day: PlanDayWithPortions = {
      ...rawDay,
      plan_portions: sortPlanPortions(rawDay.plan_portions ?? []),
    };
    const items = expandPlanPortionChapters(day.plan_portions);
    const isComplete = items.length > 0 && items.every((item) => loggedKeys.has(item.key));

    if (isComplete) {
      completedDayNumbers.push(day.day_number);
    } else if (!firstIncompleteDay) {
      firstIncompleteDay = day;
    }
  }

  return {
    completedDayNumbers,
    firstIncompleteDay,
    earliestLogDate,
    error: null,
  };
}

/**
 * Inscribe al usuario en un plan.
 * - Si ya estaba inscrito y pausado, lo reactiva.
 * - Si ya estaba inscrito y completado, lo reinicia desde el Día 1.
 * - Si es una nueva inscripción (o re-inscripción tras abandonar) y ya existen capítulos
 *   parciales de este plan en `daily_logs`, retoma automáticamente desde el primer día pendiente.
 */
export async function enrollInPlan(
  userId: string,
  planId: string
): Promise<{ data: UserReadingPlanWithPlan | null; error: string | null }> {
  try {
    const existingRes = await fetchUserEnrollmentForPlan(userId, planId);
    if (existingRes.error) {
      return { data: null, error: existingRes.error };
    }

    const existing = existingRes.data;
    if (existing) {
      if (existing.completed_at) {
        const { data, error } = await supabase
          .from('user_reading_plans')
          .update({
            current_day: 1,
            is_active: true,
            completed_at: null,
            started_at: getLocalDateString(),
          })
          .eq('id', existing.id)
          .eq('user_id', userId)
          .select('*, reading_plans(*)')
          .single<UserReadingPlanWithPlan>();

        if (!error) await clearCachedActivePlans(userId);
        return { data: data ?? null, error: error?.message ?? null };
      }

      if (!existing.is_active) {
        const { data, error } = await supabase
          .from('user_reading_plans')
          .update({ is_active: true })
          .eq('id', existing.id)
          .eq('user_id', userId)
          .select('*, reading_plans(*)')
          .single<UserReadingPlanWithPlan>();

        if (!error) await clearCachedActivePlans(userId);
        return { data: data ?? null, error: error?.message ?? null };
      }

      const { data, error } = await supabase
        .from('user_reading_plans')
        .select('*, reading_plans(*)')
        .eq('id', existing.id)
        .eq('user_id', userId)
        .single<UserReadingPlanWithPlan>();

      return { data: data ?? null, error: error?.message ?? null };
    }

    // Verificar si el usuario ya tiene avance parcial previo de este plan en `daily_logs`
    let initialDay = 1;
    let initialStartedAt = getLocalDateString();

    const priorProgress = await computePlanProgressFromLogs(userId, planId);
    if (
      !priorProgress.error &&
      priorProgress.completedDayNumbers.length > 0 &&
      priorProgress.firstIncompleteDay !== null
    ) {
      initialDay = priorProgress.firstIncompleteDay.day_number;
      if (priorProgress.earliestLogDate) {
        initialStartedAt = priorProgress.earliestLogDate;
      }
    }

    const { data, error } = await supabase
      .from('user_reading_plans')
      .insert({
        user_id: userId,
        plan_id: planId,
        started_at: initialStartedAt,
        current_day: initialDay,
        is_active: true,
        completed_at: null,
      })
      .select('*, reading_plans(*)')
      .single<UserReadingPlanWithPlan>();

    if (!error) await clearCachedActivePlans(userId);
    return { data: data ?? null, error: error?.message ?? null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'No se pudo inscribir en el plan.',
    };
  }
}

export async function setPlanActiveState(
  userId: string,
  enrollmentId: string,
  isActive: boolean
): Promise<{ data: UserReadingPlan | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('user_reading_plans')
      .update({ is_active: isActive })
      .eq('id', enrollmentId)
      .eq('user_id', userId)
      .select('*')
      .single<UserReadingPlan>();

    if (!error) await clearCachedActivePlans(userId);
    return { data: data ?? null, error: error?.message ?? null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'No se pudo actualizar el estado del plan.',
    };
  }
}

export async function restartUserPlan(
  userId: string,
  enrollmentId: string
): Promise<{ data: UserReadingPlan | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('user_reading_plans')
      .update({
        current_day: 1,
        is_active: true,
        completed_at: null,
        started_at: getLocalDateString(),
      })
      .eq('id', enrollmentId)
      .eq('user_id', userId)
      .select('*')
      .single<UserReadingPlan>();

    if (!error) await clearCachedActivePlans(userId);
    return { data: data ?? null, error: error?.message ?? null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'No se pudo reiniciar el plan.',
    };
  }
}

export async function leaveUserPlan(
  userId: string,
  enrollmentId: string
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from('user_reading_plans')
      .delete()
      .eq('id', enrollmentId)
      .eq('user_id', userId);

    if (!error) await clearCachedActivePlans(userId);
    return { error: error?.message ?? null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'No se pudo abandonar el plan.',
    };
  }
}

/**
 * Carga todos los planes activos del usuario junto con las porciones de su `current_day`
 * y los capítulos ya registrados en `daily_logs` para ese día desde `started_at`.
 * En modo offline responde desde caché local aplicando los logs locales pendientes.
 */
export async function fetchActivePlansWithCurrentDay(userId: string): Promise<{
  data: ActivePlanDailyState[];
  fromCache?: boolean;
  error: string | null;
}> {
  const hydrateFromCache = async (): Promise<{
    data: ActivePlanDailyState[];
    fromCache: boolean;
    error: null;
  }> => {
    const [cachedPlans, cachedLogs, queue] = await Promise.all([
      readCachedActivePlans(userId),
      readCachedDailyLogs(userId),
      readOfflineQueue(userId),
    ]);
    const localLogs = applyPendingDailyLogMutations(cachedLogs, queue, userId);

    const overlaid = cachedPlans.map((state) => {
      const currentPortionIds = new Set(
        (state.currentDayData?.plan_portions ?? []).map((p) => p.id)
      );
      const completedLogsByKey: Record<string, DailyLog> = {};
      for (const log of localLogs) {
        if (
          !log.is_free_reading &&
          log.plan_id === state.plan.id &&
          log.plan_portion_id &&
          currentPortionIds.has(log.plan_portion_id) &&
          log.log_date >= state.enrollment.started_at
        ) {
          const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
          if (!completedLogsByKey[key]) {
            completedLogsByKey[key] = log;
          }
        }
      }
      return {
        ...state,
        completedLogsByKey,
      };
    });

    return { data: overlaid, fromCache: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return hydrateFromCache();
  }

  let enrollments: UserReadingPlanWithPlan[] | null = null;
  let enrollError: { message: string } | null = null;
  try {
    const res = await supabase
      .from('user_reading_plans')
      .select('*, reading_plans(*)')
      .eq('user_id', userId)
      .eq('is_active', true)
      .is('completed_at', null)
      .order('started_at', { ascending: false })
      .returns<UserReadingPlanWithPlan[]>();
    enrollments = res.data;
    enrollError = res.error;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return hydrateFromCache();
    }
    return {
      data: [],
      error: err instanceof Error ? err.message : 'No se pudieron cargar tus planes activos.',
    };
  }

  if (enrollError) {
    if (isLikelyNetworkError(enrollError)) {
      return hydrateFromCache();
    }
    return { data: [], error: enrollError.message };
  }

  const validEnrollments = (enrollments ?? []).filter((row) => Boolean(row.reading_plans));
  if (validEnrollments.length === 0) {
    await writeCachedActivePlans(userId, []);
    return { data: [], fromCache: false, error: null };
  }

  // Batch-query de `plan_days` para todos los planes activos (1 consulta en vez de N)
  let dayResults: Array<{
    row: UserReadingPlanWithPlan;
    dayData: PlanDayWithPortions | null;
  }> = [];

  try {
    const planIds = Array.from(new Set(validEnrollments.map((r) => r.plan_id)));
    const dayNumbers = Array.from(new Set(validEnrollments.map((r) => r.current_day)));

    const { data: batchDays, error: batchDaysError } = await supabase
      .from('plan_days')
      .select('*, plan_portions(*)')
      .in('plan_id', planIds)
      .in('day_number', dayNumbers)
      .returns<PlanDayWithPortions[]>();

    if (batchDaysError) {
      if (isLikelyNetworkError(batchDaysError)) {
        return hydrateFromCache();
      }
      return { data: [], error: batchDaysError.message };
    }

    const dayMap = new Map<string, PlanDayWithPortions>();
    for (const day of batchDays ?? []) {
      dayMap.set(`${day.plan_id}:${day.day_number}`, day);
    }

    dayResults = validEnrollments.map((row) => ({
      row,
      dayData: dayMap.get(`${row.plan_id}:${row.current_day}`) ?? null,
    }));
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return hydrateFromCache();
    }
    return {
      data: [],
      error: err instanceof Error ? err.message : 'No se pudieron cargar los días del plan.',
    };
  }

  const allPortionIds = Array.from(
    new Set(
      dayResults.flatMap((item) =>
        (item.dayData?.plan_portions ?? []).map((portion) => portion.id)
      )
    )
  );

  let portionLogs: DailyLog[] = [];
  if (allPortionIds.length > 0) {
    try {
      const { data: logsData, error: logsError } = await supabase
        .from('daily_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('is_free_reading', false)
        .in('plan_portion_id', allPortionIds)
        .order('created_at', { ascending: false })
        .returns<DailyLog[]>();

      if (logsError) {
        if (isLikelyNetworkError(logsError)) {
          return hydrateFromCache();
        }
        return { data: [], error: logsError.message };
      }

      portionLogs = logsData ?? [];
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        return hydrateFromCache();
      }
      return {
        data: [],
        error: err instanceof Error ? err.message : 'No se pudieron cargar tus lecturas del plan.',
      };
    }
  }

  const initialStates: ActivePlanDailyState[] = dayResults.map(({ row, dayData }) => {
    const { reading_plans: plan, ...enrollment } = row;
    const sortedDay: PlanDayWithPortions | null = dayData
      ? {
          ...dayData,
          plan_portions: sortPlanPortions(dayData.plan_portions),
        }
      : null;

    const currentPortionIds = new Set(
      (sortedDay?.plan_portions ?? []).map((portion) => portion.id)
    );
    const completedLogsByKey: Record<string, DailyLog> = {};

    for (const log of portionLogs) {
      if (
        log.plan_id === enrollment.plan_id &&
        log.plan_portion_id &&
        currentPortionIds.has(log.plan_portion_id) &&
        log.log_date >= enrollment.started_at
      ) {
        const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
        if (!completedLogsByKey[key]) {
          completedLogsByKey[key] = log;
        }
      }
    }

    return {
      enrollment,
      plan,
      currentDayData: sortedDay,
      completedLogsByKey,
    };
  });

  // Si algún plan activo quedó con su `current_day` ya 100% completado en `daily_logs`,
  // sincroniza automáticamente hacia el primer día pendiente real (o marca el plan completado).
  const syncedStatesOrNull = await Promise.all(
    initialStates.map(async (state): Promise<ActivePlanDailyState | null> => {
      const items = state.currentDayData
        ? expandPlanPortionChapters(state.currentDayData.plan_portions)
        : [];
      const currentDayAlreadyDone =
        items.length > 0 && items.every((item) => Boolean(state.completedLogsByKey[item.key]));

      if (!currentDayAlreadyDone) {
        return state;
      }

      // Avanzar estrictamente hacia adelante (`day_number > current_day`) para no revertir
      // progreso cuando `reschedulePlanWithGrace` adelanta `started_at`.
      const advanced = await advancePlanEnrollmentFromCompletedDay({
        userId,
        enrollment: state.enrollment,
        planId: state.plan.id,
        planTotalDays: state.plan.total_days,
      });

      if (advanced.error) {
        return state;
      }

      if (advanced.completedPlan) {
        return null;
      }

      const updatedEnrollment = advanced.updatedEnrollment;
      if (
        !updatedEnrollment ||
        !advanced.advancedToDay ||
        advanced.advancedToDay === state.enrollment.current_day
      ) {
        return state;
      }
      const { data: nextDayRow, error: nextDayError } = await supabase
        .from('plan_days')
        .select('*, plan_portions(*)')
        .eq('plan_id', state.plan.id)
        .eq('day_number', advanced.advancedToDay)
        .maybeSingle<PlanDayWithPortions>();

      if (nextDayError || !nextDayRow) {
        return state;
      }

      const nextDay: PlanDayWithPortions = {
        ...nextDayRow,
        plan_portions: sortPlanPortions(nextDayRow.plan_portions ?? []),
      };

      const nextPortionIds = nextDay.plan_portions.map((portion) => portion.id);
      const nextCompletedByKey: Record<string, DailyLog> = {};

      if (nextPortionIds.length > 0) {
        const { data: nextLogs } = await supabase
          .from('daily_logs')
          .select('*')
          .eq('user_id', userId)
          .eq('plan_id', state.plan.id)
          .eq('is_free_reading', false)
          .in('plan_portion_id', nextPortionIds)
          .gte('log_date', updatedEnrollment.started_at)
          .order('created_at', { ascending: false })
          .returns<DailyLog[]>();

        for (const log of nextLogs ?? []) {
          if (log.plan_portion_id) {
            const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
            if (!nextCompletedByKey[key]) {
              nextCompletedByKey[key] = log;
            }
          }
        }
      }

      return {
        ...state,
        enrollment: updatedEnrollment,
        currentDayData: nextDay,
        completedLogsByKey: nextCompletedByKey,
      };
    })
  );

  const syncedStates = syncedStatesOrNull.filter(
    (item): item is ActivePlanDailyState => item !== null
  );

  const queue = await readOfflineQueue(userId);
  const overlaidStates = syncedStates.map((state) => {
    const currentPortionIds = new Set(
      (state.currentDayData?.plan_portions ?? []).map((p) => p.id)
    );
    const completedLogsByKey = { ...state.completedLogsByKey };
    for (const item of queue) {
      if (item.userId !== userId) continue;
      if (item.type === 'DAILY_LOG_CREATE_PLAN') {
        const log = item.payload.log;
        if (
          log.plan_id === state.plan.id &&
          log.plan_portion_id &&
          currentPortionIds.has(log.plan_portion_id)
        ) {
          completedLogsByKey[buildPlanChapterKey(log.plan_portion_id, log.chapter)] = log;
        }
      } else if (item.type === 'DAILY_LOG_DELETE') {
        for (const [k, existing] of Object.entries(completedLogsByKey)) {
          if (existing.id === item.payload.logId) {
            delete completedLogsByKey[k];
          }
        }
      }
    }
    return {
      ...state,
      completedLogsByKey,
    };
  });

  await writeCachedActivePlans(userId, overlaidStates);
  return { data: overlaidStates, fromCache: false, error: null };
}

/**
 * Avanza una inscripción de plan cuyo día actual ya fue completado hacia el siguiente día
 * pendiente (o marca el plan como completado si ya no quedan días incompletos).
 * Pagina tanto `plan_days` como `daily_logs` y propaga cualquier error de Supabase.
 */
export async function advancePlanEnrollmentFromCompletedDay(params: {
  userId: string;
  enrollment: UserReadingPlan;
  planId: string;
  planTotalDays: number;
}): Promise<{
  updatedEnrollment: UserReadingPlan | null;
  advancedFromDay: number | null;
  advancedToDay: number | null;
  completedPlan: boolean;
  error: SupabasePageError | null;
}> {
  const targetDay = params.enrollment.current_day;

  if (targetDay < params.planTotalDays) {
    const [remainingDaysRes, planLogsRes] = await Promise.all([
      fetchAllSupabasePages<{ day_number: number; plan_portions: PlanPortion[] }>((from, to) =>
        supabase
          .from('plan_days')
          .select('day_number, plan_portions(*)')
          .eq('plan_id', params.planId)
          .gt('day_number', targetDay)
          .order('day_number', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
          .returns<Array<{ day_number: number; plan_portions: PlanPortion[] }>>()
      ),
      fetchAllSupabasePages<{ plan_portion_id: string | null; chapter: number }>((from, to) =>
        supabase
          .from('daily_logs')
          .select('plan_portion_id, chapter')
          .eq('user_id', params.userId)
          .eq('plan_id', params.planId)
          .eq('is_free_reading', false)
          .gte('log_date', params.enrollment.started_at)
          .order('log_date', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
          .returns<Array<{ plan_portion_id: string | null; chapter: number }>>()
      ),
    ]);

    if (remainingDaysRes.error) {
      return {
        updatedEnrollment: params.enrollment,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: remainingDaysRes.error,
      };
    }

    if (planLogsRes.error) {
      return {
        updatedEnrollment: params.enrollment,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: planLogsRes.error,
      };
    }

    const loggedKeys = new Set<string>();
    for (const row of planLogsRes.data) {
      if (row.plan_portion_id) {
        loggedKeys.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
      }
    }

    const firstIncompleteDay = remainingDaysRes.data.find((day) => {
      const items = expandPlanPortionChapters(day.plan_portions ?? []);
      return items.length === 0 || items.some((item) => !loggedKeys.has(item.key));
    });

    const nextDay = firstIncompleteDay ? firstIncompleteDay.day_number : null;

    if (nextDay !== null && nextDay <= params.planTotalDays) {
      const { data: updatedEnrollment, error: updateError } = await supabase
        .from('user_reading_plans')
        .update({ current_day: nextDay })
        .eq('id', params.enrollment.id)
        .eq('user_id', params.userId)
        .select('*')
        .single<UserReadingPlan>();

      if (updateError || !updatedEnrollment) {
        return {
          updatedEnrollment: params.enrollment,
          advancedFromDay: null,
          advancedToDay: null,
          completedPlan: false,
          error: updateError ?? {
            message: 'El capítulo se guardó, pero no se pudo avanzar automáticamente al siguiente día.',
          },
        };
      }

      return {
        updatedEnrollment,
        advancedFromDay: targetDay,
        advancedToDay: nextDay,
        completedPlan: false,
        error: null,
      };
    }
  }

  // Todos los días del plan completados
  const { data: completedEnrollment, error: completeError } = await supabase
    .from('user_reading_plans')
    .update({
      completed_at: new Date().toISOString(),
      is_active: false,
    })
    .eq('id', params.enrollment.id)
    .eq('user_id', params.userId)
    .select('*')
    .single<UserReadingPlan>();

  if (completeError || !completedEnrollment) {
    return {
      updatedEnrollment: params.enrollment,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error: completeError ?? {
        message: 'El capítulo se guardó, pero no se pudo marcar el plan como completado.',
      },
    };
  }

  return {
    updatedEnrollment: completedEnrollment,
    advancedFromDay: targetDay,
    advancedToDay: null,
    completedPlan: true,
    error: null,
  };
}

/**
 * Registra un capítulo de plan en `daily_logs` (`is_free_reading = false`)
 * y avanza automáticamente `current_day` (o marca el plan como completado) cuando
 * todos los capítulos del día actual han sido completados.
 * Soporta registro sin conexión encolando la sincronización del log y avance de día.
 */
export async function completePlanChapter(
  params: CompletePlanChapterParams
): Promise<CompletePlanChapterResult> {
  const logDate = params.logDate ?? getLocalDateString();

  const savePlanChapterOffline = async (): Promise<CompletePlanChapterResult> => {
    const optimisticLog: DailyLog = {
      id: generateUuidV4(),
      user_id: params.userId,
      plan_id: params.plan.id,
      plan_portion_id: params.portionId,
      book_code: params.bookCode,
      chapter: params.chapter,
      start_verse: null,
      end_verse: null,
      log_date: logDate,
      is_free_reading: false,
      created_at: new Date().toISOString(),
    };

    try {
      await enqueueOfflineMutation(params.userId, optimisticLog.id, {
        type: 'DAILY_LOG_CREATE_PLAN',
        payload: {
          log: optimisticLog,
          enrollmentId: params.enrollment.id,
          planTotalDays: params.plan.total_days,
          enrollmentCurrentDay: params.enrollment.current_day,
          enrollmentStartedAt: params.enrollment.started_at,
          currentDayPortions: params.currentDayPortions,
          completedKeysBefore: params.completedKeysBefore,
        },
      });
      await mergeCachedDailyLogs(params.userId, [optimisticLog]);
    } catch (err) {
      return {
        log: null,
        updatedEnrollment: null,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error:
          err instanceof Error
            ? `No se pudo guardar localmente el capítulo: ${err.message}`
            : 'No se pudo guardar localmente el capítulo (almacenamiento lleno).',
      };
    }

    return {
      log: optimisticLog,
      updatedEnrollment: params.enrollment,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      queuedOffline: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return savePlanChapterOffline();
  }

  // Verifica si este capítulo ya estaba registrado en la corrida actual del plan
  let existingLogs: DailyLog[] | null = null;
  let existingError: { message: string } | null = null;
  try {
    const res = await supabase
      .from('daily_logs')
      .select('*')
      .eq('user_id', params.userId)
      .eq('plan_id', params.plan.id)
      .eq('plan_portion_id', params.portionId)
      .eq('chapter', params.chapter)
      .eq('is_free_reading', false)
      .gte('log_date', params.enrollment.started_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .returns<DailyLog[]>();
    existingLogs = res.data;
    existingError = res.error;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return savePlanChapterOffline();
    }
    return {
      log: null,
      updatedEnrollment: null,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error: err instanceof Error ? err.message : 'No se pudo registrar el capítulo del plan.',
    };
  }

  if (existingError) {
    if (isLikelyNetworkError(existingError)) {
      return savePlanChapterOffline();
    }
    return {
      log: null,
      updatedEnrollment: null,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error: existingError.message,
    };
  }

  let savedLog: DailyLog | null = existingLogs?.[0] ?? null;

  if (!savedLog) {
    try {
      const { data: inserted, error: insertError } = await supabase
        .from('daily_logs')
        .insert({
          id: generateUuidV4(),
          user_id: params.userId,
          plan_id: params.plan.id,
          plan_portion_id: params.portionId,
          book_code: params.bookCode,
          chapter: params.chapter,
          log_date: logDate,
          is_free_reading: false,
        })
        .select('*')
        .single<DailyLog>();

      if (insertError) {
        if (isLikelyNetworkError(insertError)) {
          return savePlanChapterOffline();
        }
        return {
          log: null,
          updatedEnrollment: null,
          advancedFromDay: null,
          advancedToDay: null,
          completedPlan: false,
          error: insertError.message,
        };
      }

      if (!inserted) {
        return {
          log: null,
          updatedEnrollment: null,
          advancedFromDay: null,
          advancedToDay: null,
          completedPlan: false,
          error: 'No se pudo registrar el capítulo del plan.',
        };
      }

      savedLog = inserted;
      await mergeCachedDailyLogs(params.userId, [savedLog]);
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        return savePlanChapterOffline();
      }
      return {
        log: null,
        updatedEnrollment: null,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: err instanceof Error ? err.message : 'No se pudo registrar el capítulo del plan.',
      };
    }
  }

  const allDayItems = expandPlanPortionChapters(params.currentDayPortions);
  const completedSet = new Set<string>(params.completedKeysBefore);
  completedSet.add(buildPlanChapterKey(params.portionId, params.chapter));

  const isDayComplete =
    allDayItems.length > 0 && allDayItems.every((item) => completedSet.has(item.key));

  if (!isDayComplete) {
    return {
      log: savedLog,
      updatedEnrollment: params.enrollment,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error: null,
    };
  }

  const advanceRes = await advancePlanEnrollmentFromCompletedDay({
    userId: params.userId,
    enrollment: params.enrollment,
    planId: params.plan.id,
    planTotalDays: params.plan.total_days,
  });

  return {
    log: savedLog,
    updatedEnrollment: advanceRes.updatedEnrollment,
    advancedFromDay: advanceRes.advancedFromDay,
    advancedToDay: advanceRes.advancedToDay,
    completedPlan: advanceRes.completedPlan,
    error: advanceRes.error?.message ?? null,
  };
}

export async function uncompletePlanChapter(
  userId: string,
  logId: string,
  meta?: Pick<DailyLog, 'plan_id' | 'plan_portion_id' | 'book_code' | 'chapter' | 'log_date' | 'is_free_reading'>
): Promise<{ queuedOffline?: boolean; error: string | null }> {
  const removeOffline = async () => {
    try {
      await enqueueOfflineMutation(userId, logId, {
        type: 'DAILY_LOG_DELETE',
        payload: {
          logId,
          planId: meta?.plan_id ?? null,
          planPortionId: meta?.plan_portion_id ?? null,
          bookCode: meta?.book_code,
          chapter: meta?.chapter,
          logDate: meta?.log_date,
          isFreeReading: meta?.is_free_reading ?? false,
        },
      });
      await removeCachedDailyLogsByIds(userId, [logId]);
      return { queuedOffline: true, error: null };
    } catch (err) {
      return {
        queuedOffline: false,
        error:
          err instanceof Error
            ? `No se pudo guardar localmente el cambio: ${err.message}`
            : 'No se pudo guardar localmente el cambio (almacenamiento lleno).',
      };
    }
  };

  if (!getGlobalOnlineState()) {
    return removeOffline();
  }

  try {
    const { error } = await supabase
      .from('daily_logs')
      .delete()
      .eq('id', logId)
      .eq('user_id', userId);

    if (error) {
      if (isLikelyNetworkError(error)) {
        return removeOffline();
      }
      return { queuedOffline: false, error: error.message };
    }

    await removeCachedDailyLogsByIds(userId, [logId]);
    return { queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return removeOffline();
    }
    return {
      queuedOffline: false,
      error: err instanceof Error ? err.message : 'No se pudo desmarcar el capítulo.',
    };
  }
}

/**
 * Obtiene los números de día realmente completados en `daily_logs` para la corrida actual
 * de un plan, garantizando que el detalle del plan refleje exactamente los capítulos registrados.
 */
export async function fetchCompletedPlanDayNumbers(
  userId: string,
  plan: ReadingPlanDetail,
  enrollment: UserReadingPlan
): Promise<{ data: number[]; error: string | null }> {
  const { data: logs, error } = await fetchAllSupabasePages<{
    plan_portion_id: string | null;
    chapter: number;
  }>((from, to) =>
    supabase
      .from('daily_logs')
      .select('plan_portion_id, chapter')
      .eq('user_id', userId)
      .eq('plan_id', plan.id)
      .eq('is_free_reading', false)
      .gte('log_date', enrollment.started_at)
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
      .returns<Array<{ plan_portion_id: string | null; chapter: number }>>()
  );

  if (error) {
    return { data: [], error: error.message };
  }

  const loggedKeys = new Set<string>();
  for (const row of logs) {
    if (row.plan_portion_id) {
      loggedKeys.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
    }
  }

  const completedDaysSet = new Set<number>();
  for (const day of plan.plan_days) {
    if (enrollment.completed_at) {
      completedDaysSet.add(day.day_number);
      continue;
    }

    if (day.day_number < enrollment.current_day) {
      completedDaysSet.add(day.day_number);
      continue;
    }

    const items = expandPlanPortionChapters(day.plan_portions ?? []);
    if (items.length > 0 && items.every((item) => loggedKeys.has(item.key))) {
      completedDaysSet.add(day.day_number);
    }
  }

  const completedDays = Array.from(completedDaysSet).sort((a, b) => a - b);
  return { data: completedDays, error: null };
}

/**
 * Reconcilia `user_reading_plans` cuando se elimina un registro de `daily_logs` de un plan,
 * devolviendo el objeto de error original de Supabase para que `syncEngine` distinga fallos de red.
 */
export async function reconcilePlanEnrollmentForDeletedLog(
  userId: string,
  params: {
    planId?: string | null;
    planPortionId?: string | null;
    logDate?: string;
    isFreeReading?: boolean;
  }
): Promise<{
  planId: string | null;
  planTitle: string | null;
  revertedToDay: number | null;
  error: SupabasePageError | null;
}> {
  if (params.isFreeReading || !params.planId || !params.planPortionId) {
    return { planId: null, planTitle: null, revertedToDay: null, error: null };
  }

  const [portionRes, enrollmentRes] = await Promise.all([
    supabase
      .from('plan_portions')
      .select('id, plan_days(day_number)')
      .eq('id', params.planPortionId)
      .maybeSingle<{
        id: string;
        plan_days: { day_number: number } | Array<{ day_number: number }> | null;
      }>(),
    supabase
      .from('user_reading_plans')
      .select('*, reading_plans(title)')
      .eq('user_id', userId)
      .eq('plan_id', params.planId)
      .maybeSingle<UserReadingPlan & { reading_plans: { title: string } | null }>(),
  ]);

  if (portionRes.error) {
    return {
      planId: params.planId,
      planTitle: null,
      revertedToDay: null,
      error: portionRes.error,
    };
  }

  if (enrollmentRes.error) {
    return {
      planId: params.planId,
      planTitle: null,
      revertedToDay: null,
      error: enrollmentRes.error,
    };
  }

  const enrollment = enrollmentRes.data;
  if (!enrollment) {
    return { planId: params.planId, planTitle: null, revertedToDay: null, error: null };
  }

  const planTitle = enrollment.reading_plans?.title ?? null;

  if (params.logDate && params.logDate < enrollment.started_at) {
    return { planId: params.planId, planTitle, revertedToDay: null, error: null };
  }

  const planDayRel = portionRes.data?.plan_days;
  const affectedDayNumber = Array.isArray(planDayRel)
    ? (planDayRel[0]?.day_number ?? null)
    : (planDayRel?.day_number ?? null);

  if (!affectedDayNumber) {
    return { planId: params.planId, planTitle, revertedToDay: null, error: null };
  }

  const wasCompleted = Boolean(enrollment.completed_at);
  const shouldRevert = wasCompleted || affectedDayNumber < enrollment.current_day;

  if (!shouldRevert) {
    return { planId: params.planId, planTitle, revertedToDay: null, error: null };
  }

  const targetDay = wasCompleted
    ? affectedDayNumber
    : Math.min(enrollment.current_day, affectedDayNumber);

  const { error: updateError } = await supabase
    .from('user_reading_plans')
    .update({
      current_day: targetDay,
      is_active: true,
      completed_at: null,
    })
    .eq('id', enrollment.id)
    .eq('user_id', userId);

  if (updateError) {
    return {
      planId: params.planId,
      planTitle,
      revertedToDay: null,
      error: updateError,
    };
  }

  return {
    planId: params.planId,
    planTitle,
    revertedToDay: targetDay,
    error: null,
  };
}

/**
 * Reconcilia `user_reading_plans` cuando se elimina un registro de `daily_logs` de un plan
 * (por ejemplo, al pulsar × en "Capítulos leídos hoy"). Si el capítulo pertenecía a un día
 * anterior a `current_day` o el plan estaba marcado como completado, retrocede `current_day`
 * a ese día para mantener sincronizados Hoy y Detalle del Plan.
 */
export async function reconcileEnrollmentAfterPlanLogRemoval(
  userId: string,
  removedLog: DailyLog
): Promise<ReconcilePlanLogRemovalResult> {
  try {
    const res = await reconcilePlanEnrollmentForDeletedLog(userId, {
      planId: removedLog.plan_id,
      planPortionId: removedLog.plan_portion_id,
      logDate: removedLog.log_date,
      isFreeReading: removedLog.is_free_reading,
    });
    return {
      planId: res.planId,
      planTitle: res.planTitle,
      revertedToDay: res.revertedToDay,
      error: res.error?.message ?? null,
    };
  } catch (err) {
    return {
      planId: removedLog.plan_id ?? null,
      planTitle: null,
      revertedToDay: null,
      error: err instanceof Error ? err.message : 'No se pudo reconciliar el progreso del plan.',
    };
  }
}

/**
 * Deshace un avance reciente de día eliminando el log recién creado
 * y restaurando `current_day` (y `is_active` si había sido el último día).
 */
export async function revertPlanDayAdvance(params: {
  userId: string;
  enrollmentId: string;
  previousDay: number;
  logIdToDelete: string;
}): Promise<{ error: string | null }> {
  try {
    const { error: deleteError } = await supabase
      .from('daily_logs')
      .delete()
      .eq('id', params.logIdToDelete)
      .eq('user_id', params.userId);

    if (deleteError) {
      return { error: deleteError.message };
    }

    await removeCachedDailyLogsByIds(params.userId, [params.logIdToDelete]);

    const { error: updateError } = await supabase
      .from('user_reading_plans')
      .update({
        current_day: params.previousDay,
        is_active: true,
        completed_at: null,
      })
      .eq('id', params.enrollmentId)
      .eq('user_id', params.userId);

    if (!updateError) await clearCachedActivePlans(params.userId);
    return { error: updateError?.message ?? null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'No se pudo revertir el avance del plan.',
    };
  }
}

/**
 * Reajusta `started_at` con Gracia para que `current_day` corresponda exactamente a hoy,
 * eliminando el atraso en el calendario sin borrar lecturas ni retroceder el progreso.
 */
export async function reschedulePlanWithGrace(params: {
  userId: string;
  enrollmentId: string;
  currentDay: number;
  todayIso?: string;
}): Promise<{ data: UserReadingPlan | null; error: string | null }> {
  try {
    const todayIso = params.todayIso ?? getLocalDateString();
    const safeDay = Math.max(1, params.currentDay);
    const adjustedStartedAt = addDaysToDateString(todayIso, -(safeDay - 1));

    const { data, error } = await supabase
      .from('user_reading_plans')
      .update({ started_at: adjustedStartedAt })
      .eq('id', params.enrollmentId)
      .eq('user_id', params.userId)
      .select('*')
      .single<UserReadingPlan>();

    if (!error) await clearCachedActivePlans(params.userId);
    return { data: data ?? null, error: error?.message ?? null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'No se pudo reajustar el calendario del plan.',
    };
  }
}

/**
 * Completa un capítulo atrasado desde el modal de Grace Catch-up, registrándolo en
 * `daily_logs` sobre la fecha programada (`scheduledDate`) del día atrasado para que
 * el calendario semanal y mensual lo muestren diferenciado como Grace Catch-up.
 */
export async function completeGraceCatchUpChapter(params: {
  userId: string;
  enrollment: UserReadingPlan;
  plan: ReadingPlan;
  dayData: PlanDayWithPortions;
  scheduledDate: string;
  portionId: string;
  bookCode: string;
  chapter: number;
  completedKeysBefore: string[];
}): Promise<CompletePlanChapterResult> {
  try {
    if (params.dayData.day_number === params.enrollment.current_day) {
      return completePlanChapter({
        userId: params.userId,
        enrollment: params.enrollment,
        plan: params.plan,
        currentDayPortions: params.dayData.plan_portions,
        portionId: params.portionId,
        bookCode: params.bookCode,
        chapter: params.chapter,
        completedKeysBefore: params.completedKeysBefore,
        logDate: params.scheduledDate,
      });
    }

    // Si el usuario marca un día atrasado posterior a `current_day`, se guarda el log
    // en su fecha programada sin mover aún `current_day` (avanzará automáticamente al completar el anterior).
    const { data: existingLogs, error: existingError } = await supabase
      .from('daily_logs')
      .select('*')
      .eq('user_id', params.userId)
      .eq('plan_id', params.plan.id)
      .eq('plan_portion_id', params.portionId)
      .eq('chapter', params.chapter)
      .eq('is_free_reading', false)
      .gte('log_date', params.enrollment.started_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .returns<DailyLog[]>();

    if (existingError) {
      return {
        log: null,
        updatedEnrollment: null,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: existingError.message,
      };
    }

    if (existingLogs && existingLogs.length > 0) {
      return {
        log: existingLogs[0],
        updatedEnrollment: params.enrollment,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: null,
      };
    }

    const { data: inserted, error: insertError } = await supabase
      .from('daily_logs')
      .insert({
        user_id: params.userId,
        plan_id: params.plan.id,
        plan_portion_id: params.portionId,
        book_code: params.bookCode,
        chapter: params.chapter,
        log_date: params.scheduledDate,
        is_free_reading: false,
      })
      .select('*')
      .single<DailyLog>();

    if (insertError || !inserted) {
      return {
        log: null,
        updatedEnrollment: null,
        advancedFromDay: null,
        advancedToDay: null,
        completedPlan: false,
        error: insertError?.message ?? 'No se pudo registrar el capítulo con Modo Gracia.',
      };
    }

    await mergeCachedDailyLogs(params.userId, [inserted]);

    return {
      log: inserted,
      updatedEnrollment: params.enrollment,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error: null,
    };
  } catch (err) {
    return {
      log: null,
      updatedEnrollment: null,
      advancedFromDay: null,
      advancedToDay: null,
      completedPlan: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el capítulo con Modo Gracia.',
    };
  }
}

/**
 * Marca en bloque todos los capítulos pendientes de un día atrasado con Grace Catch-up.
 */
export async function completeGraceCatchUpDay(params: {
  userId: string;
  enrollment: UserReadingPlan;
  plan: ReadingPlan;
  dayData: PlanDayWithPortions;
  scheduledDate: string;
  completedKeysBefore: string[];
}): Promise<{
  logsAdded: DailyLog[];
  lastResult: CompletePlanChapterResult | null;
  queuedOffline?: boolean;
  error: string | null;
}> {
  try {
    const allItems = expandPlanPortionChapters(params.dayData.plan_portions);
    const completedSet = new Set<string>(params.completedKeysBefore);

    // Consultar registros existentes para evitar duplicados por doble toque o estado desactualizado
    const portionIds = Array.from(new Set(allItems.map((item) => item.portionId)));
    if (portionIds.length > 0 && getGlobalOnlineState()) {
      const { data: existingDayLogs } = await supabase
        .from('daily_logs')
        .select('plan_portion_id, chapter')
        .eq('user_id', params.userId)
        .eq('plan_id', params.plan.id)
        .eq('is_free_reading', false)
        .in('plan_portion_id', portionIds)
        .gte('log_date', params.enrollment.started_at)
        .returns<Array<{ plan_portion_id: string | null; chapter: number }>>();
      for (const row of existingDayLogs ?? []) {
        if (row.plan_portion_id) {
          completedSet.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
        }
      }
    }

    const remaining = allItems.filter((item) => !completedSet.has(item.key));

    if (remaining.length === 0) {
      return { logsAdded: [], lastResult: null, error: null };
    }

    // Para días anteriores que no disparan avance de `current_day`, insertar en 1 solo lote
    if (params.dayData.day_number !== params.enrollment.current_day) {
      const rows = remaining.map((item) => ({
        user_id: params.userId,
        plan_id: params.plan.id,
        plan_portion_id: item.portionId,
        book_code: item.bookCode,
        chapter: item.chapter,
        log_date: params.scheduledDate,
        is_free_reading: false,
      }));

      const { data: insertedRows, error: batchError } = await supabase
        .from('daily_logs')
        .insert(rows)
        .select('*')
        .returns<DailyLog[]>();

      if (batchError) {
        return { logsAdded: [], lastResult: null, error: batchError.message };
      }

      const added = insertedRows ?? [];
      if (added.length > 0) {
        await mergeCachedDailyLogs(params.userId, added);
      }

      return {
        logsAdded: added,
        lastResult: {
          log: added[added.length - 1] ?? null,
          updatedEnrollment: params.enrollment,
          advancedFromDay: null,
          advancedToDay: null,
          completedPlan: false,
          error: null,
        },
        error: null,
      };
    }

    // Si es el día actual, insertar los primeros N-1 capítulos en bloque y delegar solo el último
    // a `completeGraceCatchUpChapter` para ejecutar el avance de `current_day` una sola vez.
    const logsAdded: DailyLog[] = [];
    if (remaining.length > 1) {
      const preRows = remaining.slice(0, -1).map((item) => ({
        user_id: params.userId,
        plan_id: params.plan.id,
        plan_portion_id: item.portionId,
        book_code: item.bookCode,
        chapter: item.chapter,
        log_date: params.scheduledDate,
        is_free_reading: false,
      }));

      const { data: preInserted, error: preError } = await supabase
        .from('daily_logs')
        .insert(preRows)
        .select('*')
        .returns<DailyLog[]>();

      if (preError) {
        return { logsAdded: [], lastResult: null, error: preError.message };
      }

      for (let i = 0; i < remaining.length - 1; i++) {
        completedSet.add(remaining[i].key);
      }
      if (preInserted && preInserted.length > 0) {
        logsAdded.push(...preInserted);
        await mergeCachedDailyLogs(params.userId, preInserted);
      }
    }

    const finalItem = remaining[remaining.length - 1];
    const lastResult = await completeGraceCatchUpChapter({
      userId: params.userId,
      enrollment: params.enrollment,
      plan: params.plan,
      dayData: params.dayData,
      scheduledDate: params.scheduledDate,
      portionId: finalItem.portionId,
      bookCode: finalItem.bookCode,
      chapter: finalItem.chapter,
      completedKeysBefore: Array.from(completedSet),
    });

    if (lastResult.log) {
      logsAdded.push(lastResult.log);
    }

    return {
      logsAdded,
      lastResult,
      queuedOffline: lastResult.queuedOffline,
      error: lastResult.error,
    };
  } catch (err) {
    return {
      logsAdded: [],
      lastResult: null,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo completar el día atrasado con Modo Gracia.',
    };
  }
}
