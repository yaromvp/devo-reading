import {
  BIBLE_BOOK_MAP,
  applyPendingDailyLogMutations,
  getLocalDateString,
  type DailyLog,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchAllSupabasePages } from '../lib/supabasePagination';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  mergeCachedDailyLogs,
  readCachedDailyLogs,
  removeCachedDailyLogsByIds,
  writeCachedDailyLogs,
} from '../offline/offlineCache';
import { enqueueOfflineMutation, readOfflineQueue } from '../offline/offlineQueue';
import { generateUuidV4 } from '../offline/uuid';
import { reconcileEnrollmentAfterPlanLogRemoval } from './planService';

export interface FetchCanonLogsResult {
  logs: DailyLog[];
  fromCache?: boolean;
  error: string | null;
}

export interface MarkCanonChaptersResult {
  data: DailyLog[];
  queuedOffline?: boolean;
  error: string | null;
}

/**
 * Carga el historial completo de `daily_logs` del usuario paginando en bloques de 1,000 filas.
 * Online: actualiza la caché local y superpone mutaciones pendientes.
 * Offline: devuelve la caché local con todas las lecturas registradas sin conexión.
 */
export async function fetchAllUserCanonLogs(userId: string): Promise<FetchCanonLogsResult> {
  const readFromCache = async (): Promise<FetchCanonLogsResult> => {
    const [cached, queue] = await Promise.all([
      readCachedDailyLogs(userId),
      readOfflineQueue(userId),
    ]);
    return {
      logs: applyPendingDailyLogMutations(cached, queue, userId),
      fromCache: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    const { data, error } = await fetchAllSupabasePages<DailyLog>((from, to) =>
      supabase
        .from('daily_logs')
        .select('*')
        .eq('user_id', userId)
        .order('log_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
        .returns<DailyLog[]>()
    );

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readFromCache();
      }
      return { logs: [], error: error.message };
    }

    const collected: DailyLog[] = [];
    const seenIds = new Set<string>();
    for (const row of data) {
      if (!seenIds.has(row.id)) {
        seenIds.add(row.id);
        collected.push(row);
      }
    }

    // Releer la cola después del fetch remoto para no pisar mutaciones concurrentes
    const latestQueue = await readOfflineQueue(userId);
    const overlaid = applyPendingDailyLogMutations(collected, latestQueue, userId);
    await writeCachedDailyLogs(userId, overlaid);
    return { logs: overlaid, fromCache: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      logs: [],
      error: err instanceof Error ? err.message : 'No se pudo cargar tu progreso bíblico.',
    };
  }
}

/**
 * Marca uno o varios capítulos de un libro desde la Matriz Canónica como Lectura Libre
 * (`is_free_reading = true`), omitiendo duplicados en la misma fecha y soportando modo offline.
 */
export async function markCanonChaptersRead(params: {
  userId: string;
  bookCode: string;
  chapters: number[];
  logDate?: string;
}): Promise<MarkCanonChaptersResult> {
  const book = BIBLE_BOOK_MAP.get(params.bookCode);
  if (!book) {
    return { data: [], error: 'El libro seleccionado no es válido.' };
  }

  const validChapters = Array.from(new Set(params.chapters))
    .filter((ch) => Number.isInteger(ch) && ch >= 1 && ch <= book.chapters)
    .sort((a, b) => a - b);

  if (validChapters.length === 0) {
    return { data: [], error: null };
  }

  const logDate = params.logDate ?? getLocalDateString();

  const saveOffline = async (): Promise<MarkCanonChaptersResult> => {
    const [cached, queue] = await Promise.all([
      readCachedDailyLogs(params.userId),
      readOfflineQueue(params.userId),
    ]);
    const localLogs = applyPendingDailyLogMutations(cached, queue, params.userId);
    const alreadyLoggedToday = new Set(
      localLogs
        .filter(
          (row) =>
            row.book_code === params.bookCode &&
            row.log_date === logDate &&
            row.start_verse == null
        )
        .map((row) => row.chapter)
    );

    const chaptersToInsert = validChapters.filter((ch) => !alreadyLoggedToday.has(ch));
    if (chaptersToInsert.length === 0) {
      return { data: [], queuedOffline: true, error: null };
    }

    const nowIso = new Date().toISOString();
    const created: DailyLog[] = chaptersToInsert.map((chapter) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      book_code: params.bookCode,
      chapter,
      start_verse: null,
      end_verse: null,
      log_date: logDate,
      is_free_reading: true,
      plan_id: null,
      plan_portion_id: null,
      created_at: nowIso,
    }));

    try {
      for (const log of created) {
        await enqueueOfflineMutation(params.userId, log.id, {
          type: 'DAILY_LOG_CREATE_FREE',
          payload: { log },
        });
      }
      await mergeCachedDailyLogs(params.userId, created);
    } catch (err) {
      return {
        data: [],
        queuedOffline: false,
        error:
          err instanceof Error
            ? `No se pudieron guardar localmente los capítulos: ${err.message}`
            : 'No se pudieron guardar localmente los capítulos (almacenamiento lleno).',
      };
    }

    return { data: created, queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return saveOffline();
  }

  try {
    const { data: existingToday, error: existingError } = await supabase
      .from('daily_logs')
      .select('chapter')
      .eq('user_id', params.userId)
      .eq('book_code', params.bookCode)
      .eq('log_date', logDate)
      .is('start_verse', null)
      .returns<Array<{ chapter: number }>>();

    if (existingError) {
      if (isLikelyNetworkError(existingError)) {
        return saveOffline();
      }
      return { data: [], error: existingError.message };
    }

    const alreadyLoggedToday = new Set((existingToday ?? []).map((row) => row.chapter));
    const chaptersToInsert = validChapters.filter((ch) => !alreadyLoggedToday.has(ch));

    if (chaptersToInsert.length === 0) {
      return { data: [], queuedOffline: false, error: null };
    }

    const rows = chaptersToInsert.map((chapter) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      book_code: params.bookCode,
      chapter,
      start_verse: null,
      end_verse: null,
      log_date: logDate,
      is_free_reading: true,
      plan_id: null,
      plan_portion_id: null,
    }));

    const { data: inserted, error: insertError } = await supabase
      .from('daily_logs')
      .insert(rows)
      .select('*')
      .returns<DailyLog[]>();

    if (insertError) {
      if (isLikelyNetworkError(insertError)) {
        return saveOffline();
      }
      return { data: [], error: insertError.message };
    }

    const saved = inserted ?? [];
    await mergeCachedDailyLogs(params.userId, saved);

    return {
      data: saved,
      queuedOffline: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return saveOffline();
    }
    return {
      data: [],
      error: err instanceof Error ? err.message : 'No se pudieron registrar los capítulos.',
    };
  }
}

/**
 * Elimina los registros (`daily_logs`) seleccionados para desmarcar un capítulo del canon
 * (con soporte offline completo).
 */
export async function unmarkCanonChapterLogs(
  userId: string,
  logIds: string[]
): Promise<{ queuedOffline?: boolean; error: string | null }> {
  const uniqueIds = Array.from(new Set(logIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    return { error: null };
  }

  const removeOffline = async () => {
    const cached = await readCachedDailyLogs(userId);
    const byId = new Map(cached.map((log) => [log.id, log]));

    try {
      for (const id of uniqueIds) {
        const log = byId.get(id);
        await enqueueOfflineMutation(userId, id, {
          type: 'DAILY_LOG_DELETE',
          payload: {
            logId: id,
            planId: log?.plan_id ?? null,
            planPortionId: log?.plan_portion_id ?? null,
            bookCode: log?.book_code,
            chapter: log?.chapter,
            logDate: log?.log_date,
            isFreeReading: log?.is_free_reading,
          },
        });
      }
      await removeCachedDailyLogsByIds(userId, uniqueIds);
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
    const { data: deletedRows, error } = await supabase
      .from('daily_logs')
      .delete()
      .eq('user_id', userId)
      .in('id', uniqueIds)
      .select('*')
      .returns<DailyLog[]>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return removeOffline();
      }
      return { queuedOffline: false, error: error.message };
    }

    await removeCachedDailyLogsByIds(userId, uniqueIds);

    // Reconciliar inscripciones de plan si alguno de los registros eliminados pertenecía a un plan
    for (const removedLog of deletedRows ?? []) {
      if (!removedLog.is_free_reading && removedLog.plan_id && removedLog.plan_portion_id) {
        await reconcileEnrollmentAfterPlanLogRemoval(userId, removedLog);
      }
    }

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
