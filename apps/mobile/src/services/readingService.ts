import {
  BIBLE_BOOK_MAP,
  expandChapterRange,
  getLocalDateString,
  type DailyLog,
  type DevotionalNote,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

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
  logDate?: string;
  existingChapters?: number[];
}

export interface LogFreeReadingRangeResult {
  data: DailyLog[];
  skippedChapters: number[];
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
) {
  return supabase
    .from('daily_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('log_date', logDate)
    .order('created_at', { ascending: false })
    .returns<DailyLog[]>();
}

export async function logFreeReading(params: {
  userId: string;
  bookCode: string;
  chapter: number;
  logDate?: string;
}) {
  const logDate = params.logDate ?? getLocalDateString();

  return supabase
    .from('daily_logs')
    .insert({
      user_id: params.userId,
      book_code: params.bookCode,
      chapter: params.chapter,
      log_date: logDate,
      is_free_reading: true,
      plan_id: null,
      plan_portion_id: null,
    })
    .select('*')
    .single<DailyLog>();
}

/**
 * Registra uno o varios capítulos en modo Lectura Libre (`is_free_reading = true`),
 * omitiendo automáticamente capítulos ya registrados en la misma fecha para evitar duplicados.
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

  const logDate = params.logDate ?? getLocalDateString();

  // Verifica en BD capítulos ya registrados hoy para este libro y evitar duplicados
  const { data: existingRows, error: fetchError } = await supabase
    .from('daily_logs')
    .select('chapter')
    .eq('user_id', params.userId)
    .eq('book_code', params.bookCode)
    .eq('log_date', logDate)
    .returns<Array<{ chapter: number }>>();

  if (fetchError) {
    return { data: [], skippedChapters: [], error: fetchError.message };
  }

  const alreadyLogged = new Set<number>([
    ...(params.existingChapters ?? []),
    ...(existingRows ?? []).map((row) => row.chapter),
  ]);

  const chaptersToInsert: number[] = [];
  const skippedChapters: number[] = [];

  for (const chapter of requestedChapters) {
    if (alreadyLogged.has(chapter)) {
      skippedChapters.push(chapter);
    } else {
      chaptersToInsert.push(chapter);
    }
  }

  if (chaptersToInsert.length === 0) {
    return { data: [], skippedChapters, error: null };
  }

  const rows = chaptersToInsert.map((chapter) => ({
    user_id: params.userId,
    book_code: params.bookCode,
    chapter,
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
    return { data: [], skippedChapters, error: insertError.message };
  }

  return {
    data: inserted ?? [],
    skippedChapters,
    error: null,
  };
}

export async function deleteDailyLog(userId: string, logId: string) {
  return supabase.from('daily_logs').delete().eq('id', logId).eq('user_id', userId);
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

export async function fetchRecentDevotionalNotes(userId: string, limit = 15) {
  return supabase
    .from('devotional_notes')
    .select('*')
    .eq('user_id', userId)
    .order('note_date', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(limit)
    .returns<DevotionalNote[]>();
}

export async function saveDevotionalNote(note: SaveDevotionalNotePayload) {
  return supabase
    .from('devotional_notes')
    .insert({
      ...note,
      scripture: note.scripture.trim(),
      observation: note.observation.trim(),
      application: cleanOptionalText(note.application),
      prayer: cleanOptionalText(note.prayer),
    })
    .select('*')
    .single<DevotionalNote>();
}

export async function updateDevotionalNote(
  userId: string,
  noteId: string,
  updates: UpdateDevotionalNotePayload
) {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.note_date !== undefined) payload.note_date = updates.note_date;
  if (updates.book_code !== undefined) payload.book_code = updates.book_code;
  if (updates.chapter !== undefined) payload.chapter = updates.chapter;
  if (updates.scripture !== undefined) payload.scripture = updates.scripture.trim();
  if (updates.observation !== undefined) payload.observation = updates.observation.trim();
  if (updates.application !== undefined) payload.application = cleanOptionalText(updates.application);
  if (updates.prayer !== undefined) payload.prayer = cleanOptionalText(updates.prayer);
  if (updates.tags !== undefined) payload.tags = updates.tags;
  if (updates.is_favorite !== undefined) payload.is_favorite = updates.is_favorite;

  return supabase
    .from('devotional_notes')
    .update(payload)
    .eq('id', noteId)
    .eq('user_id', userId)
    .select('*')
    .single<DevotionalNote>();
}

export async function toggleDevotionalNoteFavorite(
  userId: string,
  noteId: string,
  isFavorite: boolean
) {
  return updateDevotionalNote(userId, noteId, { is_favorite: isFavorite });
}

export async function deleteDevotionalNote(userId: string, noteId: string) {
  return supabase.from('devotional_notes').delete().eq('id', noteId).eq('user_id', userId);
}
