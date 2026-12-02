import {
  BIBLE_BOOK_MAP,
  applyPendingDailyLogMutations,
  applyPendingSoapNoteMutations,
  buildDailyLogSignature,
  evaluateChapterVerseCoverage,
  expandChapterRange,
  getChapterVerseCount,
  getLocalDateString,
  normalizeVerseRange,
  type ChapterVerseCoverage,
  type DailyLog,
  type DevotionalNote,
  type VerseRange,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  mergeCachedDailyLogs,
  mergeCachedDevotionalNotes,
  readCachedDailyLogs,
  readCachedDevotionalNotes,
  removeCachedDailyLogsByIds,
  removeCachedDevotionalNote,
} from '../offline/offlineCache';
import { enqueueOfflineMutation, readOfflineQueue } from '../offline/offlineQueue';
import { generateUuidV4 } from '../offline/uuid';

export const SUGGESTED_SOAP_TAGS = [
  'Fe',
  'Gracia',
  'Oración',
  'Sabiduría',
  'Gratitud',
  'Paz',
  'Obediencia',
  'Promesa',
  'Familia',
  'Servicio',
] as const;

export interface LogFreeReadingRangeParams {
  userId: string;
  bookCode: string;
  startChapter: number;
  endChapter: number;
  startVerse?: number | null;
  endVerse?: number | null;
  logDate?: string;
  existingSignatures?: string[];
}

export interface LogFreeReadingRangeResult {
  data: DailyLog[];
  skippedChapters: number[];
  queuedOffline?: boolean;
  error: string | null;
}

export interface LogFreeReadingVerseRangesParams {
  userId: string;
  bookCode: string;
  chapter: number;
  ranges: VerseRange[];
  logDate?: string;
  existingSignatures?: string[];
}

export interface LogFreeReadingVerseRangesResult {
  data: DailyLog[];
  skippedRanges: VerseRange[];
  alreadyCoveredByFullChapter: boolean;
  queuedOffline?: boolean;
  error: string | null;
}

export interface SaveDevotionalNotePayload {
  user_id: string;
  note_date: string;
  book_code: string | null;
  chapter: number | null;
  scripture: string;
  observation: string;
  application: string | null;
  prayer: string | null;
  tags: string[];
  is_favorite: boolean;
}

export interface UpdateDevotionalNotePayload {
  note_date?: string;
  book_code?: string | null;
  chapter?: number | null;
  scripture?: string;
  observation?: string;
  application?: string | null;
  prayer?: string | null;
  tags?: string[];
  is_favorite?: boolean;
}

export function cleanOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

export async function fetchDailyLogsByDate(
  userId: string,
  logDate: string = getLocalDateString()
): Promise<{ data: DailyLog[]; error: { message: string } | null; fromCache?: boolean }> {
  const queue = await readOfflineQueue(userId);

  const readFromCache = async () => {
    const cached = await readCachedDailyLogs(userId);
    const overlaid = applyPendingDailyLogMutations(cached, queue);
    return {
      data: overlaid.filter((item) => item.log_date === logDate),
      error: null,
      fromCache: true,
    };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    const { data, error } = await supabase
      .from('daily_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('log_date', logDate)
      .order('created_at', { ascending: false })
      .returns<DailyLog[]>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readFromCache();
      }
      return { data: [], error };
    }

    const remoteLogs = data ?? [];
    await mergeCachedDailyLogs(userId, remoteLogs, { startDate: logDate, endDate: logDate });
    const overlaid = applyPendingDailyLogMutations(remoteLogs, queue).filter(
      (item) => item.log_date === logDate
    );
    return { data: overlaid, error: null, fromCache: false };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      data: [],
      error: { message: err instanceof Error ? err.message : 'Error al cargar lecturas.' },
    };
  }
}

export async function logFreeReading(params: {
  userId: string;
  bookCode: string;
  chapter: number;
  startVerse?: number | null;
  endVerse?: number | null;
  logDate?: string;
}) {
  const logDate = params.logDate ?? getLocalDateString();
  const maxVerses = getChapterVerseCount(params.bookCode, params.chapter);
  if (!maxVerses) {
    return {
      data: null,
      queuedOffline: false,
      error: { message: 'El libro o capítulo seleccionado no existe.' },
    };
  }

  const normalizedVerses = normalizeVerseRange(params.startVerse, params.endVerse, maxVerses);
  if (normalizedVerses.error) {
    return {
      data: null,
      queuedOffline: false,
      error: { message: normalizedVerses.error },
    };
  }

  const optimistic: DailyLog = {
    id: generateUuidV4(),
    user_id: params.userId,
    plan_id: null,
    plan_portion_id: null,
    book_code: params.bookCode,
    chapter: params.chapter,
    start_verse: normalizedVerses.startVerse,
    end_verse: normalizedVerses.endVerse,
    log_date: logDate,
    is_free_reading: true,
    created_at: new Date().toISOString(),
  };

  const saveOffline = async () => {
    await mergeCachedDailyLogs(params.userId, [optimistic]);
    await enqueueOfflineMutation(params.userId, optimistic.id, {
      type: 'DAILY_LOG_CREATE_FREE',
      payload: { log: optimistic },
    });
    return { data: optimistic, queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return saveOffline();
  }

  try {
    const { data, error } = await supabase
      .from('daily_logs')
      .insert({
        id: optimistic.id,
        user_id: optimistic.user_id,
        book_code: optimistic.book_code,
        chapter: optimistic.chapter,
        start_verse: optimistic.start_verse,
        end_verse: optimistic.end_verse,
        log_date: optimistic.log_date,
        is_free_reading: true,
        plan_id: null,
        plan_portion_id: null,
      })
      .select('*')
      .single<DailyLog>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return saveOffline();
      }
      return { data: null, queuedOffline: false, error };
    }

    await mergeCachedDailyLogs(params.userId, [data]);
    return { data, queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return saveOffline();
    }
    return {
      data: null,
      queuedOffline: false,
      error: { message: err instanceof Error ? err.message : 'Error al registrar lectura.' },
    };
  }
}

/**
 * Registra uno o varios capítulos en modo Lectura Libre (`is_free_reading = true`),
 * soportando opcionalmente versículo único o rango de versículos cuando es un solo capítulo.
 * Omite duplicados exactos en la misma fecha y soporta registro completo en modo offline.
 */
export async function logFreeReadingRange(
  params: LogFreeReadingRangeParams
): Promise<LogFreeReadingRangeResult> {
  const book = BIBLE_BOOK_MAP.get(params.bookCode);
  if (!book) {
    return { data: [], skippedChapters: [], error: 'El libro seleccionado no es válido.' };
  }

  const requestedChapters = expandChapterRange(
    params.startChapter,
    params.endChapter,
    book.chapters
  );
  if (requestedChapters.length === 0) {
    return {
      data: [],
      skippedChapters: [],
      error: `Ingresa un capítulo válido entre 1 y ${book.chapters}.`,
    };
  }

  let normalizedStartVerse: number | null = null;
  let normalizedEndVerse: number | null = null;

  if (requestedChapters.length === 1) {
    const chapterNumber = requestedChapters[0];
    const maxVerses = getChapterVerseCount(params.bookCode, chapterNumber);
    if (!maxVerses) {
      return {
        data: [],
        skippedChapters: [],
        error: `El capítulo ${chapterNumber} no existe en ${book.name}.`,
      };
    }

    const verseCheck = normalizeVerseRange(params.startVerse, params.endVerse, maxVerses);
    if (verseCheck.error) {
      return {
        data: [],
        skippedChapters: [],
        error: `${book.name} ${chapterNumber} tiene ${maxVerses} ${maxVerses === 1 ? 'versículo' : 'versículos'}. ${verseCheck.error}`,
      };
    }
    normalizedStartVerse = verseCheck.startVerse;
    normalizedEndVerse = verseCheck.endVerse;
  }

  const logDate = params.logDate ?? getLocalDateString();

  const enqueueOfflineRange = async (): Promise<LogFreeReadingRangeResult> => {
    const [cachedLogs, queue] = await Promise.all([
      readCachedDailyLogs(params.userId),
      readOfflineQueue(params.userId),
    ]);
    const localTodayLogs = applyPendingDailyLogMutations(cachedLogs, queue).filter(
      (row) => row.book_code === params.bookCode && row.log_date === logDate
    );

    const alreadyLoggedSignatures = new Set<string>([
      ...(params.existingSignatures ?? []),
      ...localTodayLogs.map((row) =>
        buildDailyLogSignature(params.bookCode, row.chapter, row.start_verse, row.end_verse)
      ),
    ]);

    const chaptersToInsert: number[] = [];
    const skippedChapters: number[] = [];

    for (const chapter of requestedChapters) {
      const signature = buildDailyLogSignature(
        params.bookCode,
        chapter,
        normalizedStartVerse,
        normalizedEndVerse
      );
      if (alreadyLoggedSignatures.has(signature)) {
        skippedChapters.push(chapter);
      } else {
        chaptersToInsert.push(chapter);
      }
    }

    if (chaptersToInsert.length === 0) {
      return { data: [], skippedChapters, queuedOffline: true, error: null };
    }

    const nowIso = new Date().toISOString();
    const createdLogs: DailyLog[] = chaptersToInsert.map((chapter) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      plan_id: null,
      plan_portion_id: null,
      book_code: params.bookCode,
      chapter,
      start_verse: normalizedStartVerse,
      end_verse: normalizedEndVerse,
      log_date: logDate,
      is_free_reading: true,
      created_at: nowIso,
    }));

    await mergeCachedDailyLogs(params.userId, createdLogs);
    for (const log of createdLogs) {
      await enqueueOfflineMutation(params.userId, log.id, {
        type: 'DAILY_LOG_CREATE_FREE',
        payload: { log },
      });
    }

    return {
      data: createdLogs,
      skippedChapters,
      queuedOffline: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return enqueueOfflineRange();
  }

  try {
    // Verifica en BD registros de hoy para este libro y evita duplicados exactos
    const { data: existingRows, error: fetchError } = await supabase
      .from('daily_logs')
      .select('chapter, start_verse, end_verse')
      .eq('user_id', params.userId)
      .eq('book_code', params.bookCode)
      .eq('log_date', logDate)
      .returns<
        Array<{ chapter: number; start_verse?: number | null; end_verse?: number | null }>
      >();

    if (fetchError) {
      if (isLikelyNetworkError(fetchError)) {
        return enqueueOfflineRange();
      }
      return { data: [], skippedChapters: [], error: fetchError.message };
    }

    const alreadyLoggedSignatures = new Set<string>([
      ...(params.existingSignatures ?? []),
      ...(existingRows ?? []).map((row) =>
        buildDailyLogSignature(params.bookCode, row.chapter, row.start_verse, row.end_verse)
      ),
    ]);

    const chaptersToInsert: number[] = [];
    const skippedChapters: number[] = [];

    for (const chapter of requestedChapters) {
      const signature = buildDailyLogSignature(
        params.bookCode,
        chapter,
        normalizedStartVerse,
        normalizedEndVerse
      );
      if (alreadyLoggedSignatures.has(signature)) {
        skippedChapters.push(chapter);
      } else {
        chaptersToInsert.push(chapter);
      }
    }

    if (chaptersToInsert.length === 0) {
      return { data: [], skippedChapters, queuedOffline: false, error: null };
    }

    const rows = chaptersToInsert.map((chapter) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      book_code: params.bookCode,
      chapter,
      start_verse: normalizedStartVerse,
      end_verse: normalizedEndVerse,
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
        return enqueueOfflineRange();
      }
      return { data: [], skippedChapters, error: insertError.message };
    }

    const saved = inserted ?? [];
    await mergeCachedDailyLogs(params.userId, saved);

    return {
      data: saved,
      skippedChapters,
      queuedOffline: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return enqueueOfflineRange();
    }
    return {
      data: [],
      skippedChapters: [],
      error: err instanceof Error ? err.message : 'No se pudo registrar la lectura.',
    };
  }
}

/**
 * Registra uno o varios rangos contiguos de versículos de un mismo capítulo en Lectura Libre
 * (`daily_logs`, `is_free_reading = true`) en un solo lote (online u offline).
 * Evita duplicados exactos y avisa si el capítulo completo ya fue marcado hoy.
 */
export async function logFreeReadingVerseRanges(
  params: LogFreeReadingVerseRangesParams
): Promise<LogFreeReadingVerseRangesResult> {
  const book = BIBLE_BOOK_MAP.get(params.bookCode);
  if (!book) {
    return {
      data: [],
      skippedRanges: [],
      alreadyCoveredByFullChapter: false,
      error: 'El libro seleccionado no es válido.',
    };
  }

  const maxVerses = getChapterVerseCount(params.bookCode, params.chapter);
  if (!maxVerses) {
    return {
      data: [],
      skippedRanges: [],
      alreadyCoveredByFullChapter: false,
      error: `El capítulo ${params.chapter} no existe en ${book.name}.`,
    };
  }

  const normalizedRanges: VerseRange[] = [];
  const seenInputSignatures = new Set<string>();

  for (const rawRange of params.ranges) {
    const checked = normalizeVerseRange(rawRange.startVerse, rawRange.endVerse, maxVerses);
    if (checked.error || checked.startVerse == null) {
      return {
        data: [],
        skippedRanges: [],
        alreadyCoveredByFullChapter: false,
        error: checked.error ?? 'Rango de versículos inválido.',
      };
    }

    const sig = buildDailyLogSignature(
      params.bookCode,
      params.chapter,
      checked.startVerse,
      checked.endVerse
    );
    if (!seenInputSignatures.has(sig)) {
      seenInputSignatures.add(sig);
      normalizedRanges.push({
        startVerse: checked.startVerse,
        endVerse: checked.endVerse,
      });
    }
  }

  if (normalizedRanges.length === 0) {
    return {
      data: [],
      skippedRanges: [],
      alreadyCoveredByFullChapter: false,
      error: null,
    };
  }

  const logDate = params.logDate ?? getLocalDateString();
  const fullChapterSignature = buildDailyLogSignature(params.bookCode, params.chapter, null, null);

  const enqueueOfflineRanges = async (): Promise<LogFreeReadingVerseRangesResult> => {
    const [cachedLogs, queue] = await Promise.all([
      readCachedDailyLogs(params.userId),
      readOfflineQueue(params.userId),
    ]);
    const localChapterLogs = applyPendingDailyLogMutations(cachedLogs, queue).filter(
      (row) =>
        row.book_code === params.bookCode &&
        row.chapter === params.chapter &&
        row.log_date === logDate
    );

    const alreadyLoggedSignatures = new Set<string>([
      ...(params.existingSignatures ?? []),
      ...localChapterLogs.map((row) =>
        buildDailyLogSignature(params.bookCode, row.chapter, row.start_verse, row.end_verse)
      ),
    ]);

    if (alreadyLoggedSignatures.has(fullChapterSignature)) {
      return {
        data: [],
        skippedRanges: normalizedRanges,
        alreadyCoveredByFullChapter: true,
        queuedOffline: true,
        error: null,
      };
    }

    const rangesToInsert: VerseRange[] = [];
    const skippedRanges: VerseRange[] = [];
    for (const range of normalizedRanges) {
      const sig = buildDailyLogSignature(
        params.bookCode,
        params.chapter,
        range.startVerse,
        range.endVerse
      );
      if (alreadyLoggedSignatures.has(sig)) {
        skippedRanges.push(range);
      } else {
        rangesToInsert.push(range);
      }
    }

    if (rangesToInsert.length === 0) {
      return {
        data: [],
        skippedRanges,
        alreadyCoveredByFullChapter: false,
        queuedOffline: true,
        error: null,
      };
    }

    const nowIso = new Date().toISOString();
    const createdLogs: DailyLog[] = rangesToInsert.map((range) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      plan_id: null,
      plan_portion_id: null,
      book_code: params.bookCode,
      chapter: params.chapter,
      start_verse: range.startVerse,
      end_verse: range.endVerse,
      log_date: logDate,
      is_free_reading: true,
      created_at: nowIso,
    }));

    await mergeCachedDailyLogs(params.userId, createdLogs);
    for (const log of createdLogs) {
      await enqueueOfflineMutation(params.userId, log.id, {
        type: 'DAILY_LOG_CREATE_FREE',
        payload: { log },
      });
    }

    return {
      data: createdLogs,
      skippedRanges,
      alreadyCoveredByFullChapter: false,
      queuedOffline: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return enqueueOfflineRanges();
  }

  try {
    const { data: existingRows, error: fetchError } = await supabase
      .from('daily_logs')
      .select('chapter, start_verse, end_verse')
      .eq('user_id', params.userId)
      .eq('book_code', params.bookCode)
      .eq('chapter', params.chapter)
      .eq('log_date', logDate)
      .returns<
        Array<{ chapter: number; start_verse?: number | null; end_verse?: number | null }>
      >();

    if (fetchError) {
      if (isLikelyNetworkError(fetchError)) {
        return enqueueOfflineRanges();
      }
      return {
        data: [],
        skippedRanges: [],
        alreadyCoveredByFullChapter: false,
        error: fetchError.message,
      };
    }

    const alreadyLoggedSignatures = new Set<string>([
      ...(params.existingSignatures ?? []),
      ...(existingRows ?? []).map((row) =>
        buildDailyLogSignature(params.bookCode, row.chapter, row.start_verse, row.end_verse)
      ),
    ]);

    if (alreadyLoggedSignatures.has(fullChapterSignature)) {
      return {
        data: [],
        skippedRanges: normalizedRanges,
        alreadyCoveredByFullChapter: true,
        queuedOffline: false,
        error: null,
      };
    }

    const rangesToInsert: VerseRange[] = [];
    const skippedRanges: VerseRange[] = [];

    for (const range of normalizedRanges) {
      const sig = buildDailyLogSignature(
        params.bookCode,
        params.chapter,
        range.startVerse,
        range.endVerse
      );
      if (alreadyLoggedSignatures.has(sig)) {
        skippedRanges.push(range);
      } else {
        rangesToInsert.push(range);
      }
    }

    if (rangesToInsert.length === 0) {
      return {
        data: [],
        skippedRanges,
        alreadyCoveredByFullChapter: false,
        queuedOffline: false,
        error: null,
      };
    }

    const rows = rangesToInsert.map((range) => ({
      id: generateUuidV4(),
      user_id: params.userId,
      book_code: params.bookCode,
      chapter: params.chapter,
      start_verse: range.startVerse,
      end_verse: range.endVerse,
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
        return enqueueOfflineRanges();
      }
      return {
        data: [],
        skippedRanges,
        alreadyCoveredByFullChapter: false,
        error: insertError.message,
      };
    }

    const saved = inserted ?? [];
    await mergeCachedDailyLogs(params.userId, saved);

    return {
      data: saved,
      skippedRanges,
      alreadyCoveredByFullChapter: false,
      queuedOffline: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return enqueueOfflineRanges();
    }
    return {
      data: [],
      skippedRanges: [],
      alreadyCoveredByFullChapter: false,
      error: err instanceof Error ? err.message : 'No se pudieron registrar los versículos.',
    };
  }
}

export async function deleteDailyLog(
  userId: string,
  logId: string,
  meta?: Pick<DailyLog, 'plan_id' | 'plan_portion_id' | 'book_code' | 'chapter' | 'log_date' | 'is_free_reading'>
): Promise<{ queuedOffline?: boolean; error: { message: string } | null }> {
  const deleteOffline = async () => {
    await removeCachedDailyLogsByIds(userId, [logId]);
    await enqueueOfflineMutation(userId, logId, {
      type: 'DAILY_LOG_DELETE',
      payload: {
        logId,
        planId: meta?.plan_id ?? null,
        planPortionId: meta?.plan_portion_id ?? null,
        bookCode: meta?.book_code,
        chapter: meta?.chapter,
        logDate: meta?.log_date,
        isFreeReading: meta?.is_free_reading,
      },
    });
    return { queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return deleteOffline();
  }

  try {
    const { error } = await supabase
      .from('daily_logs')
      .delete()
      .eq('id', logId)
      .eq('user_id', userId);

    if (error) {
      if (isLikelyNetworkError(error)) {
        return deleteOffline();
      }
      return { queuedOffline: false, error };
    }

    await removeCachedDailyLogsByIds(userId, [logId]);
    return { queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return deleteOffline();
    }
    return {
      queuedOffline: false,
      error: { message: err instanceof Error ? err.message : 'No se pudo eliminar el registro.' },
    };
  }
}

/**
 * Consulta todos los registros del usuario para `(bookCode, chapter)` (o caché local si está offline)
 * y evalúa si el capítulo ya fue leído por completo.
 */
export async function fetchChapterVerseCoverage(
  userId: string,
  bookCode: string,
  chapter: number
): Promise<{ coverage: ChapterVerseCoverage | null; error: string | null }> {
  const evaluateFromCache = async () => {
    const [cached, queue] = await Promise.all([
      readCachedDailyLogs(userId),
      readOfflineQueue(userId),
    ]);
    const localLogs = applyPendingDailyLogMutations(cached, queue).filter(
      (row) => row.book_code === bookCode && row.chapter === chapter
    );
    return {
      coverage: evaluateChapterVerseCoverage(bookCode, chapter, localLogs),
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return evaluateFromCache();
  }

  try {
    const { data, error } = await supabase
      .from('daily_logs')
      .select('book_code, chapter, start_verse, end_verse')
      .eq('user_id', userId)
      .eq('book_code', bookCode)
      .eq('chapter', chapter)
      .returns<
        Array<Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>>
      >();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return evaluateFromCache();
      }
      return { coverage: null, error: error.message };
    }

    return {
      coverage: evaluateChapterVerseCoverage(bookCode, chapter, data ?? []),
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return evaluateFromCache();
    }
    return {
      coverage: null,
      error: err instanceof Error ? err.message : 'Error consultando cobertura de versículos.',
    };
  }
}

export async function logPlanReading(params: {
  userId: string;
  planId: string;
  planPortionId: string;
  bookCode: string;
  chapter: number;
  logDate?: string;
}) {
  const logDate = params.logDate ?? getLocalDateString();

  return supabase
    .from('daily_logs')
    .insert({
      id: generateUuidV4(),
      user_id: params.userId,
      plan_id: params.planId,
      plan_portion_id: params.planPortionId,
      book_code: params.bookCode,
      chapter: params.chapter,
      log_date: logDate,
      is_free_reading: false,
    })
    .select('*')
    .single<DailyLog>();
}

export async function fetchUserReadingLogs(userId: string) {
  return supabase
    .from('daily_logs')
    .select('*')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .returns<DailyLog[]>();
}

export async function fetchRecentDevotionalNotes(
  userId: string,
  limit = 15
): Promise<{ data: DevotionalNote[]; error: { message: string } | null; fromCache?: boolean }> {
  const queue = await readOfflineQueue(userId);

  const readFromCache = async () => {
    const cached = await readCachedDevotionalNotes(userId);
    const overlaid = applyPendingSoapNoteMutations(cached, queue).slice(0, limit);
    return { data: overlaid, error: null, fromCache: true };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    const { data, error } = await supabase
      .from('devotional_notes')
      .select('*')
      .eq('user_id', userId)
      .order('note_date', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(limit)
      .returns<DevotionalNote[]>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readFromCache();
      }
      return { data: [], error };
    }

    const remoteNotes = data ?? [];
    await mergeCachedDevotionalNotes(userId, remoteNotes);
    const overlaid = applyPendingSoapNoteMutations(remoteNotes, queue).slice(0, limit);
    return { data: overlaid, error: null, fromCache: false };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      data: [],
      error: { message: err instanceof Error ? err.message : 'Error al cargar notas SOAP.' },
    };
  }
}

export async function saveDevotionalNote(
  note: SaveDevotionalNotePayload
): Promise<{ data: DevotionalNote | null; queuedOffline?: boolean; error: { message: string } | null }> {
  const nowIso = new Date().toISOString();
  const optimistic: DevotionalNote = {
    id: generateUuidV4(),
    user_id: note.user_id,
    note_date: note.note_date,
    book_code: note.book_code,
    chapter: note.chapter,
    scripture: note.scripture.trim(),
    observation: note.observation.trim(),
    application: cleanOptionalText(note.application),
    prayer: cleanOptionalText(note.prayer),
    tags: note.tags,
    is_favorite: note.is_favorite,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const saveOffline = async () => {
    await mergeCachedDevotionalNotes(note.user_id, [optimistic]);
    await enqueueOfflineMutation(note.user_id, optimistic.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note: optimistic },
    });
    return { data: optimistic, queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return saveOffline();
  }

  try {
    const { data, error } = await supabase
      .from('devotional_notes')
      .insert({
        id: optimistic.id,
        user_id: optimistic.user_id,
        note_date: optimistic.note_date,
        book_code: optimistic.book_code,
        chapter: optimistic.chapter,
        scripture: optimistic.scripture,
        observation: optimistic.observation,
        application: optimistic.application,
        prayer: optimistic.prayer,
        tags: optimistic.tags,
        is_favorite: optimistic.is_favorite,
      })
      .select('*')
      .single<DevotionalNote>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return saveOffline();
      }
      return { data: null, queuedOffline: false, error };
    }

    await mergeCachedDevotionalNotes(note.user_id, [data]);
    return { data, queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return saveOffline();
    }
    return {
      data: null,
      queuedOffline: false,
      error: { message: err instanceof Error ? err.message : 'No se pudo guardar la nota.' },
    };
  }
}

export async function updateDevotionalNote(
  userId: string,
  noteId: string,
  updates: UpdateDevotionalNotePayload
): Promise<{ data: DevotionalNote | null; queuedOffline?: boolean; error: { message: string } | null }> {
  const nowIso = new Date().toISOString();
  const normalizedUpdates: {
    note_date?: string;
    book_code?: string | null;
    chapter?: number | null;
    scripture?: string;
    observation?: string;
    application?: string | null;
    prayer?: string | null;
    tags?: string[];
    is_favorite?: boolean;
    updated_at: string;
  } = {
    updated_at: nowIso,
  };

  if (updates.note_date !== undefined) normalizedUpdates.note_date = updates.note_date;
  if (updates.book_code !== undefined) normalizedUpdates.book_code = updates.book_code;
  if (updates.chapter !== undefined) normalizedUpdates.chapter = updates.chapter;
  if (updates.scripture !== undefined) normalizedUpdates.scripture = updates.scripture.trim();
  if (updates.observation !== undefined) normalizedUpdates.observation = updates.observation.trim();
  if (updates.application !== undefined) {
    normalizedUpdates.application = cleanOptionalText(updates.application);
  }
  if (updates.prayer !== undefined) normalizedUpdates.prayer = cleanOptionalText(updates.prayer);
  if (updates.tags !== undefined) normalizedUpdates.tags = updates.tags;
  if (updates.is_favorite !== undefined) normalizedUpdates.is_favorite = updates.is_favorite;

  const updateOffline = async () => {
    const cached = await readCachedDevotionalNotes(userId);
    const existing = cached.find((item) => item.id === noteId);
    const optimistic: DevotionalNote = existing
      ? { ...existing, ...normalizedUpdates }
      : {
          id: noteId,
          user_id: userId,
          note_date: normalizedUpdates.note_date ?? getLocalDateString(),
          book_code: normalizedUpdates.book_code ?? null,
          chapter: normalizedUpdates.chapter ?? null,
          scripture: normalizedUpdates.scripture ?? '',
          observation: normalizedUpdates.observation ?? '',
          application: normalizedUpdates.application ?? null,
          prayer: normalizedUpdates.prayer ?? null,
          tags: normalizedUpdates.tags ?? [],
          is_favorite: Boolean(normalizedUpdates.is_favorite),
          created_at: nowIso,
          updated_at: nowIso,
        };

    await mergeCachedDevotionalNotes(userId, [optimistic]);
    await enqueueOfflineMutation(userId, noteId, {
      type: 'SOAP_NOTE_UPDATE',
      payload: {
        noteId,
        updates: normalizedUpdates,
      },
    });
    return { data: optimistic, queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return updateOffline();
  }

  try {
    const { data, error } = await supabase
      .from('devotional_notes')
      .update(normalizedUpdates)
      .eq('id', noteId)
      .eq('user_id', userId)
      .select('*')
      .single<DevotionalNote>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return updateOffline();
      }
      return { data: null, queuedOffline: false, error };
    }

    await mergeCachedDevotionalNotes(userId, [data]);
    return { data, queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return updateOffline();
    }
    return {
      data: null,
      queuedOffline: false,
      error: { message: err instanceof Error ? err.message : 'No se pudo actualizar la nota.' },
    };
  }
}

export async function toggleDevotionalNoteFavorite(
  userId: string,
  noteId: string,
  isFavorite: boolean
) {
  return updateDevotionalNote(userId, noteId, { is_favorite: isFavorite });
}

export async function deleteDevotionalNote(
  userId: string,
  noteId: string
): Promise<{ queuedOffline?: boolean; error: { message: string } | null }> {
  const deleteOffline = async () => {
    await removeCachedDevotionalNote(userId, noteId);
    await enqueueOfflineMutation(userId, noteId, {
      type: 'SOAP_NOTE_DELETE',
      payload: { noteId },
    });
    return { queuedOffline: true, error: null };
  };

  if (!getGlobalOnlineState()) {
    return deleteOffline();
  }

  try {
    const { error } = await supabase
      .from('devotional_notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', userId);

    if (error) {
      if (isLikelyNetworkError(error)) {
        return deleteOffline();
      }
      return { queuedOffline: false, error };
    }

    await removeCachedDevotionalNote(userId, noteId);
    return { queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return deleteOffline();
    }
    return {
      queuedOffline: false,
      error: { message: err instanceof Error ? err.message : 'No se pudo eliminar la nota.' },
    };
  }
}
