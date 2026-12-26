import {
  buildPlanChapterKey,
  expandPlanPortionChapters,
  type DailyLog,
  type DevotionalNote,
  type OfflineDailyLogCreatePlanPayload,
  type OfflineDailyLogDeletePayload,
  type OfflineQueueItem,
  type PrayerRequest,
  type UserProfile,
  type UserReadingPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchAllSupabasePages, type SupabasePageError } from '../lib/supabasePagination';
import {
  advancePlanEnrollmentFromCompletedDay,
  reconcilePlanEnrollmentForDeletedLog,
} from '../services/planService';
import { buildProfileUpdatePayload } from '../services/profileService';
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
import {
  readOfflineQueue,
  removeQueueItem,
  setInFlightCreateEntity,
  updateQueueItem,
} from './offlineQueue';

const MAX_NON_NETWORK_RETRIES = 3;

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
  abortedOffline: boolean;
  lastError: string | null;
}

const activeSyncByUser = new Map<string, Promise<SyncRunResult>>();

/**
 * Si existe una sincronización en curso para `userId`, espera a que finalice antes de
 * ejecutar lecturas remotas que reemplacen rangos en caché.
 */
export async function waitForActiveUserSync(userId: string): Promise<void> {
  const active = activeSyncByUser.get(userId);
  if (!active) return;
  try {
    await active;
  } catch {
    // No bloquear lecturas si la sincronización previa falló
  }
}

function isDuplicateKeyError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '23505' || (error.message?.toLowerCase().includes('duplicate key') ?? false);
}

function isCreateMutation(type: OfflineQueueItem['type']): boolean {
  return (
    type === 'DAILY_LOG_CREATE_FREE' ||
    type === 'DAILY_LOG_CREATE_PLAN' ||
    type === 'SOAP_NOTE_CREATE' ||
    type === 'PRAYER_CREATE'
  );
}

/**
 * Evita escribir en caché si la sincronización fue cancelada (logout) o si la mutación
 * fue reemplazada en cola mientras estaba en vuelo (edición o borrado concurrente).
 */
async function canWriteCacheForItem(
  item: OfflineQueueItem,
  isCancelled: () => boolean
): Promise<boolean> {
  if (isCancelled()) return false;
  const liveQueue = await readOfflineQueue(item.userId);
  if (isCancelled()) return false;
  return liveQueue.some((candidate) => candidate.queueId === item.queueId);
}

async function advancePlanEnrollmentIfDayCompleted(
  userId: string,
  payload: OfflineDailyLogCreatePlanPayload
): Promise<SupabasePageError | null> {
  const { log, enrollmentId, planTotalDays, enrollmentCurrentDay, enrollmentStartedAt, currentDayPortions } =
    payload;

  if (!log.plan_id || currentDayPortions.length === 0) return null;

  const { data: enrollment, error: enrollErr } = await supabase
    .from('user_reading_plans')
    .select('*')
    .eq('id', enrollmentId)
    .eq('user_id', userId)
    .maybeSingle<UserReadingPlan>();

  if (enrollErr) return enrollErr;
  if (!enrollment || enrollment.completed_at) return null;

  const targetDay = enrollment.current_day;
  // Solo avanzamos si el enrollment sigue en el mismo día (o si ya completó las porciones del día actual)
  if (targetDay !== enrollmentCurrentDay) return null;

  const allDayItems = expandPlanPortionChapters(currentDayPortions);
  if (allDayItems.length === 0) return null;

  const portionIds = Array.from(new Set(currentDayPortions.map((p) => p.id)));
  const logsRes = await fetchAllSupabasePages<{
    plan_portion_id: string | null;
    chapter: number;
  }>((from, to) =>
    supabase
      .from('daily_logs')
      .select('plan_portion_id, chapter')
      .eq('user_id', userId)
      .eq('plan_id', log.plan_id!)
      .eq('is_free_reading', false)
      .in('plan_portion_id', portionIds)
      .gte('log_date', enrollmentStartedAt)
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
      .returns<Array<{ plan_portion_id: string | null; chapter: number }>>()
  );

  if (logsRes.error) return logsRes.error;

  const completedSet = new Set<string>();
  for (const row of logsRes.data) {
    if (row.plan_portion_id) {
      completedSet.add(buildPlanChapterKey(row.plan_portion_id, row.chapter));
    }
  }

  const isDayComplete = allDayItems.every((item) => completedSet.has(item.key));
  if (!isDayComplete) return null;

  const advanceRes = await advancePlanEnrollmentFromCompletedDay({
    userId,
    enrollment,
    planId: log.plan_id,
    planTotalDays,
  });

  return advanceRes.error;
}

async function reconcileDeletedPlanLog(
  userId: string,
  payload: OfflineDailyLogDeletePayload
): Promise<SupabasePageError | null> {
  const res = await reconcilePlanEnrollmentForDeletedLog(userId, payload);
  return res.error;
}

async function processSingleQueueItem(
  item: OfflineQueueItem,
  isCancelled: () => boolean
): Promise<{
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
          if (await canWriteCacheForItem(item, isCancelled)) {
            if (existing[0].id !== log.id) {
              await removeCachedDailyLogsByIds(item.userId, [log.id]);
            }
            if (!isCancelled()) {
              await mergeCachedDailyLogs(item.userId, [existing[0]]);
            }
          }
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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
            if (await canWriteCacheForItem(item, isCancelled)) {
              if (existing[0].id !== log.id) {
                await removeCachedDailyLogsByIds(item.userId, [log.id]);
              }
              if (!isCancelled()) {
                await mergeCachedDailyLogs(item.userId, [existing[0]]);
              }
            }
            if (isCancelled()) {
              return { ok: true, networkFailure: false, errorMessage: null };
            }
            const advanceErr = await advancePlanEnrollmentIfDayCompleted(item.userId, item.payload);
            if (advanceErr) {
              return {
                ok: false,
                networkFailure: isLikelyNetworkError(advanceErr),
                errorMessage: advanceErr.message,
              };
            }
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
          await mergeCachedDailyLogs(item.userId, [data]);
        }
        if (isCancelled()) {
          return { ok: true, networkFailure: false, errorMessage: null };
        }
        const advanceErr = await advancePlanEnrollmentIfDayCompleted(item.userId, item.payload);
        if (advanceErr) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(advanceErr),
            errorMessage: advanceErr.message,
          };
        }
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

        if (await canWriteCacheForItem(item, isCancelled)) {
          await removeCachedDailyLogsByIds(item.userId, [item.payload.logId]);
        }
        if (isCancelled()) {
          return { ok: true, networkFailure: false, errorMessage: null };
        }
        const reconcileErr = await reconcileDeletedPlanLog(item.userId, item.payload);
        if (reconcileErr) {
          return {
            ok: false,
            networkFailure: isLikelyNetworkError(reconcileErr),
            errorMessage: reconcileErr.message,
          };
        }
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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

        if (await canWriteCacheForItem(item, isCancelled)) {
          await removeCachedDevotionalNote(item.userId, item.payload.noteId);
        }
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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

        if (await canWriteCacheForItem(item, isCancelled)) {
          await removeCachedPrayerRequest(item.userId, item.payload.prayerId);
        }
        return { ok: true, networkFailure: false, errorMessage: null };
      }

      case 'PROFILE_UPDATE': {
        const payload = buildProfileUpdatePayload(item.payload);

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

        if (data && (await canWriteCacheForItem(item, isCancelled))) {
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

      const trackCreate = isCreateMutation(item.type);
      if (trackCreate) {
        setInFlightCreateEntity(userId, item.entityId, true);
      }
      let result: Awaited<ReturnType<typeof processSingleQueueItem>>;
      try {
        result = await processSingleQueueItem(item, isCancelled);
      } finally {
        if (trackCreate) {
          setInFlightCreateEntity(userId, item.entityId, false);
        }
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
  const cleanupActiveSync = () => {
    if (activeSyncByUser.get(userId) === runner) {
      activeSyncByUser.delete(userId);
    }
  };
  void runner.then(cleanupActiveSync, cleanupActiveSync);

  return runner;
}
