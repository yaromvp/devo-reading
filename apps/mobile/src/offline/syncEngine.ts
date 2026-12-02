import {
  buildPlanChapterKey,
  expandPlanPortionChapters,
  type DailyLog,
  type DevotionalNote,
  type OfflineDailyLogCreatePlanPayload,
  type OfflineDailyLogDeletePayload,
  type OfflineQueueItem,
  type PlanPortion,
  type PrayerRequest,
  type UserProfile,
  type UserReadingPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { getGlobalOnlineState, isLikelyNetworkError } from './networkErrors';
import {
  mergeCachedDailyLogs,
  mergeCachedDevotionalNotes,
  removeCachedDailyLogsByIds,
  removeCachedDevotionalNote,
  removeCachedPrayerRequest,
  upsertCachedPrayerRequest,
  writeCachedProfile,
  writeLastSyncedAt,
} from './offlineCache';
import { readOfflineQueue, removeQueueItem, updateQueueItem } from './offlineQueue';

const MAX_NON_NETWORK_RETRIES = 3;

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
  abortedOffline: boolean;
  lastError: string | null;
}

const activeSyncByUser = new Map<string, Promise<SyncRunResult>>();

function isDuplicateKeyError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '23505' || (error.message?.toLowerCase().includes('duplicate key') ?? false);
}

async function advancePlanEnrollmentIfDayCompleted(
  userId: string,
  payload: OfflineDailyLogCreatePlanPayload
): Promise<void> {
  const { log, enrollmentId, planTotalDays, enrollmentCurrentDay, enrollmentStartedAt, currentDayPortions } =
    payload;

  if (!log.plan_id || currentDayPortions.length === 0) return;

  const { data: enrollment, error: enrollErr } = await supabase
    .from('user_reading_plans')
    .select('*')
    .eq('id', enrollmentId)
    .eq('user_id', userId)
    .maybeSingle<UserReadingPlan>();

  if (enrollErr || !enrollment || enrollment.completed_at) return;

  const targetDay = enrollment.current_day;
  // Solo avanzamos si el enrollment sigue en el mismo día (o si ya completó las porciones del día actual)
  if (targetDay !== enrollmentCurrentDay) return;

  const allDayItems = expandPlanPortionChapters(currentDayPortions);
  if (allDayItems.length === 0) return;

  const portionIds = Array.from(new Set(currentDayPortions.map((p) => p.id)));
  const { data: dayLogs, error: logsErr } = await supabase
    .from('daily_logs')
    .select('plan_portion_id, chapter')
    .eq('user_id', userId)
    .eq('plan_id', log.plan_id)
    .eq('is_free_reading', false)
    .in('plan_portion_id', portionIds)
    .gte('log_date', enrollmentStartedAt)
    .returns<Array<{ plan_portion_id: string | null; chapter: number }>>();

  if (logsErr) return;

  const completedSet = new Set<string>();
  for (const row of dayLogs ?? []) {
    if (row.plan_portion_id) {
      completedSet.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
    }
  }

  const isDayComplete = allDayItems.every((item) => completedSet.has(item.key));
  if (!isDayComplete) return;

  if (targetDay < planTotalDays) {
    const [remainingDaysRes, allPlanLogsRes] = await Promise.all([
      supabase
        .from('plan_days')
        .select('day_number, plan_portions(*)')
        .eq('plan_id', log.plan_id)
        .gt('day_number', targetDay)
        .order('day_number', { ascending: true })
        .returns<Array<{ day_number: number; plan_portions: PlanPortion[] }>>(),
      supabase
        .from('daily_logs')
        .select('plan_portion_id, chapter')
        .eq('user_id', userId)
        .eq('plan_id', log.plan_id)
        .eq('is_free_reading', false)
        .gte('log_date', enrollment.started_at)
        .returns<Array<{ plan_portion_id: string | null; chapter: number }>>(),
    ]);

    let nextDay: number | null = targetDay + 1;

    if (!remainingDaysRes.error && !allPlanLogsRes.error && remainingDaysRes.data) {
      const loggedKeys = new Set<string>();
      for (const row of allPlanLogsRes.data ?? []) {
        if (row.plan_portion_id) {
          loggedKeys.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
        }
      }

      const firstIncomplete = remainingDaysRes.data.find((day) => {
        const items = expandPlanPortionChapters(day.plan_portions ?? []);
        return items.length === 0 || items.some((item) => !loggedKeys.has(item.key));
      });
      nextDay = firstIncomplete ? firstIncomplete.day_number : null;
    }

    if (nextDay !== null && nextDay <= planTotalDays) {
      await supabase
        .from('user_reading_plans')
        .update({ current_day: nextDay })
        .eq('id', enrollment.id)
        .eq('user_id', userId);
      return;
    }
  }

  await supabase
    .from('user_reading_plans')
    .update({
      completed_at: new Date().toISOString(),
      is_active: false,
    })
    .eq('id', enrollment.id)
    .eq('user_id', userId);
}

async function reconcileDeletedPlanLog(
  userId: string,
  payload: OfflineDailyLogDeletePayload
): Promise<void> {
  if (payload.isFreeReading || !payload.planId || !payload.planPortionId) return;

  const [portionRes, enrollmentRes] = await Promise.all([
    supabase
      .from('plan_portions')
      .select('id, plan_days(day_number)')
      .eq('id', payload.planPortionId)
      .maybeSingle<{
        id: string;
        plan_days: { day_number: number } | Array<{ day_number: number }> | null;
      }>(),
    supabase
      .from('user_reading_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('plan_id', payload.planId)
      .maybeSingle<UserReadingPlan>(),
  ]);

  if (portionRes.error || enrollmentRes.error || !enrollmentRes.data) return;

  const enrollment = enrollmentRes.data;
  if (payload.logDate && payload.logDate < enrollment.started_at) return;

  const planDayRel = portionRes.data?.plan_days;
  const affectedDayNumber = Array.isArray(planDayRel)
    ? (planDayRel[0]?.day_number ?? null)
    : (planDayRel?.day_number ?? null);

  if (!affectedDayNumber) return;

  const wasCompleted = Boolean(enrollment.completed_at);
  if (!wasCompleted && affectedDayNumber >= enrollment.current_day) return;

  const targetDay = wasCompleted
    ? affectedDayNumber
    : Math.min(enrollment.current_day, affectedDayNumber);

  await supabase
    .from('user_reading_plans')
    .update({
      current_day: targetDay,
      is_active: true,
      completed_at: null,
    })
    .eq('id', enrollment.id)
    .eq('user_id', userId);
}

async function processSingleQueueItem(item: OfflineQueueItem): Promise<{
  ok: boolean;
  networkFailure: boolean;
  errorMessage: string | null;
}> {
  try {
    switch (item.type) {
      case 'DAILY_LOG_CREATE_FREE': {
        const { log } = item.payload;

        // Evitar duplicado exacto en servidor si el mismo capítulo/rango ya fue registrado en otro dispositivo
        let dupQuery = supabase
          .from('daily_logs')
          .select('*')
          .eq('user_id', item.userId)
          .eq('book_code', log.book_code)
          .eq('chapter', log.chapter)
          .eq('log_date', log.log_date);

        if (log.start_verse == null) {
          dupQuery = dupQuery.is('start_verse', null);
        } else {
          dupQuery = dupQuery.eq('start_verse', log.start_verse);
        }

        if (log.end_verse == null) {
          dupQuery = dupQuery.is('end_verse', null);
        } else {
          dupQuery = dupQuery.eq('end_verse', log.end_verse);
        }

        const { data: existing, error: dupError } = await dupQuery.limit(1).returns<DailyLog[]>();
        if (dupError) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(dupError),
            errorMessage: dupError.message,
          };
        }

        if (existing && existing.length > 0) {
          if (existing[0].id !== log.id) {
            await removeCachedDailyLogsByIds(item.userId, [log.id]);
          }
          await mergeCachedDailyLogs(item.userId, [existing[0]]);
          return { ok: true, networkFailure: false, errorMessage: null };
        }

        const { data, error } = await supabase
          .from('daily_logs')
          .upsert(
            {
              id: log.id,
              user_id: item.userId,
              plan_id: null,
              plan_portion_id: null,
              book_code: log.book_code,
              chapter: log.chapter,
              start_verse: log.start_verse ?? null,
              end_verse: log.end_verse ?? null,
              log_date: log.log_date,
              is_free_reading: true,
              created_at: log.created_at,
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single<DailyLog>();

        if (error && !isDuplicateKeyError(error)) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await mergeCachedDailyLogs(item.userId, [data]);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'DAILY_LOG_CREATE_PLAN': {
        const { log, enrollmentStartedAt } = item.payload;

        if (log.plan_id && log.plan_portion_id) {
          const { data: existing, error: existErr } = await supabase
            .from('daily_logs')
            .select('*')
            .eq('user_id', item.userId)
            .eq('plan_id', log.plan_id)
            .eq('plan_portion_id', log.plan_portion_id)
            .eq('chapter', log.chapter)
            .eq('is_free_reading', false)
            .gte('log_date', enrollmentStartedAt)
            .limit(1)
            .returns<DailyLog[]>();

          if (existErr) {
            return {
              ok: false,
              networkFailure: isLikelyNetworkError(existErr),
              errorMessage: existErr.message,
            };
          }

          if (existing && existing.length > 0) {
            if (existing[0].id !== log.id) {
              await removeCachedDailyLogsByIds(item.userId, [log.id]);
            }
            await mergeCachedDailyLogs(item.userId, [existing[0]]);
            await advancePlanEnrollmentIfDayCompleted(item.userId, item.payload);
            return { ok: true, networkFailure: false, errorMessage: null };
          }
        }

        const { data, error } = await supabase
          .from('daily_logs')
          .upsert(
            {
              id: log.id,
              user_id: item.userId,
              plan_id: log.plan_id ?? null,
              plan_portion_id: log.plan_portion_id ?? null,
              book_code: log.book_code,
              chapter: log.chapter,
              log_date: log.log_date,
              is_free_reading: false,
              created_at: log.created_at,
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single<DailyLog>();

        if (error && !isDuplicateKeyError(error)) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await mergeCachedDailyLogs(item.userId, [data]);
        }
        await advancePlanEnrollmentIfDayCompleted(item.userId, item.payload);
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'DAILY_LOG_DELETE': {
        const { error } = await supabase
          .from('daily_logs')
          .delete()
          .eq('id', item.payload.logId)
          .eq('user_id', item.userId);

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        await removeCachedDailyLogsByIds(item.userId, [item.payload.logId]);
        await reconcileDeletedPlanLog(item.userId, item.payload);
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'SOAP_NOTE_CREATE': {
        const { note } = item.payload;
        const { data, error } = await supabase
          .from('devotional_notes')
          .upsert(
            {
              id: note.id,
              user_id: item.userId,
              note_date: note.note_date,
              book_code: note.book_code ?? null,
              chapter: note.chapter ?? null,
              scripture: note.scripture ?? '',
              observation: note.observation ?? '',
              application: note.application ?? null,
              prayer: note.prayer ?? null,
              tags: note.tags ?? [],
              is_favorite: Boolean(note.is_favorite),
              created_at: note.created_at,
              updated_at: note.updated_at,
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single<DevotionalNote>();

        if (error && !isDuplicateKeyError(error)) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await mergeCachedDevotionalNotes(item.userId, [data]);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'SOAP_NOTE_UPDATE': {
        const { noteId, updates } = item.payload;
        const { data, error } = await supabase
          .from('devotional_notes')
          .update(updates)
          .eq('id', noteId)
          .eq('user_id', item.userId)
          .select('*')
          .maybeSingle<DevotionalNote>();

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await mergeCachedDevotionalNotes(item.userId, [data]);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'SOAP_NOTE_DELETE': {
        const { error } = await supabase
          .from('devotional_notes')
          .delete()
          .eq('id', item.payload.noteId)
          .eq('user_id', item.userId);

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        await removeCachedDevotionalNote(item.userId, item.payload.noteId);
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'PRAYER_CREATE': {
        const { prayer } = item.payload;
        const { data, error } = await supabase
          .from('prayer_requests')
          .upsert(
            {
              id: prayer.id,
              user_id: item.userId,
              title: prayer.title,
              details: prayer.details ?? null,
              linked_passage: prayer.linked_passage ?? null,
              is_answered: Boolean(prayer.is_answered),
              answered_at: prayer.answered_at ?? null,
              testimony: prayer.testimony ?? null,
              created_at: prayer.created_at,
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single<PrayerRequest>();

        if (error && !isDuplicateKeyError(error)) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await upsertCachedPrayerRequest(item.userId, data);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'PRAYER_UPDATE': {
        const { prayerId, updates } = item.payload;
        const { data, error } = await supabase
          .from('prayer_requests')
          .update(updates)
          .eq('id', prayerId)
          .eq('user_id', item.userId)
          .select('*')
          .maybeSingle<PrayerRequest>();

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await upsertCachedPrayerRequest(item.userId, data);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'PRAYER_DELETE': {
        const { error } = await supabase
          .from('prayer_requests')
          .delete()
          .eq('id', item.payload.prayerId)
          .eq('user_id', item.userId);

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        await removeCachedPrayerRequest(item.userId, item.payload.prayerId);
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'PROFILE_UPDATE': {
        const payload: Record<string, string | null> = {
          updated_at: new Date().toISOString(),
        };
        if (item.payload.full_name !== undefined) {
          payload.full_name = item.payload.full_name.trim();
        }
        if (item.payload.preferred_translation !== undefined) {
          payload.preferred_translation = item.payload.preferred_translation.trim();
        }
        if (item.payload.daily_reminder_time !== undefined) {
          payload.daily_reminder_time =
            item.payload.daily_reminder_time && item.payload.daily_reminder_time.trim() !== ''
              ? item.payload.daily_reminder_time.trim()
              : null;
        }

        const { data, error } = await supabase
          .from('profiles')
          .update(payload)
          .eq('id', item.userId)
          .select('*')
          .single<UserProfile>();

        if (error) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(error),
            errorMessage: error.message,
          };
        }

        if (data) {
          await writeCachedProfile(item.userId, data);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }
    }
  } catch (err) {
    return {
      ok: false,
      networkFailure: isLikelyNetworkError(err),
      errorMessage: err instanceof Error ? err.message : 'Error de sincronización inesperado.',
    };
  }
}

const syncGenerationByUser = new Map<string, number>();

function getUserSyncGeneration(userId: string): number {
  return syncGenerationByUser.get(userId) ?? 0;
}

/**
 * Cancela cualquier sincronización en vuelo para `userId` (p. ej. al cerrar sesión),
 * evitando que una respuesta tardía vuelva a escribir datos privados en AsyncStorage.
 */
export function cancelUserSync(userId: string): void {
  syncGenerationByUser.set(userId, getUserSyncGeneration(userId) + 1);
  activeSyncByUser.delete(userId);
}

/**
 * Ejecuta la sincronización FIFO de todas las mutaciones pendientes de un usuario
 * con bloqueo *single-flight*, relectura en vivo de la cola (sin snapshots obsoletos)
 * y aborto inmediato si el usuario cierra sesión en medio del proceso.
 */
export function syncUserQueue(userId: string): Promise<SyncRunResult> {
  const existing = activeSyncByUser.get(userId);
  if (existing) return existing;

  const generation = getUserSyncGeneration(userId);
  const isCancelled = () => getUserSyncGeneration(userId) !== generation;

  const runner = (async (): Promise<SyncRunResult> => {
    const initialQueue = await readOfflineQueue(userId);
    if (isCancelled()) {
      return {
        syncedCount: 0,
        failedCount: 0,
        remainingCount: 0,
        abortedOffline: false,
        lastError: null,
      };
    }

    if (!initialQueue.some((item) => item.status === 'pending')) {
      return {
        syncedCount: 0,
        failedCount: initialQueue.filter((i) => i.status === 'failed').length,
        remainingCount: initialQueue.length,
        abortedOffline: false,
        lastError: null,
      };
    }

    if (!getGlobalOnlineState()) {
      return {
        syncedCount: 0,
        failedCount: initialQueue.filter((i) => i.status === 'failed').length,
        remainingCount: initialQueue.length,
        abortedOffline: true,
        lastError: null,
      };
    }

    let syncedCount = 0;
    let abortedOffline = false;
    let lastError: string | null = null;
    const deferredInPass = new Set<string>();

    while (true) {
      if (isCancelled()) {
        return {
          syncedCount,
          failedCount: 0,
          remainingCount: 0,
          abortedOffline: false,
          lastError: null,
        };
      }

      if (!getGlobalOnlineState()) {
        abortedOffline = true;
        break;
      }

      // Releer la cola viva en cada paso para respetar ediciones/borrados o nuevos ítems encolados
      const liveQueue = await readOfflineQueue(userId);
      if (isCancelled()) {
        return {
          syncedCount,
          failedCount: 0,
          remainingCount: 0,
          abortedOffline: false,
          lastError: null,
        };
      }

      const item = liveQueue.find(
        (candidate) => candidate.status === 'pending' && !deferredInPass.has(candidate.queueId)
      );
      if (!item) break;

      const result = await processSingleQueueItem(item);

      if (isCancelled()) {
        return {
          syncedCount,
          failedCount: 0,
          remainingCount: 0,
          abortedOffline: false,
          lastError: null,
        };
      }

      if (result.ok) {
        await removeQueueItem(userId, item.queueId);
        syncedCount += 1;
        continue;
      }

      if (result.networkFailure) {
        abortedOffline = true;
        lastError = result.errorMessage;
        break;
      }

      deferredInPass.add(item.queueId);
      const nextAttempts = item.attempts + 1;
      const reachedLimit = nextAttempts >= MAX_NON_NETWORK_RETRIES;
      await updateQueueItem(userId, item.queueId, {
        attempts: nextAttempts,
        status: reachedLimit ? 'failed' : 'pending',
        lastError: result.errorMessage ?? 'Error al sincronizar',
      });
      lastError = result.errorMessage;
    }

    if (isCancelled()) {
      return {
        syncedCount,
        failedCount: 0,
        remainingCount: 0,
        abortedOffline: false,
        lastError: null,
      };
    }

    if (syncedCount > 0) {
      await writeLastSyncedAt(userId, new Date().toISOString());
    }

    const finalQueue = await readOfflineQueue(userId);
    return {
      syncedCount,
      failedCount: finalQueue.filter((i) => i.status === 'failed').length,
      remainingCount: finalQueue.length,
      abortedOffline,
      lastError,
    };
  })();

  activeSyncByUser.set(userId, runner);
  runner.finally(() => {
    if (activeSyncByUser.get(userId) === runner) {
      activeSyncByUser.delete(userId);
    }
  });

  return runner;
}
