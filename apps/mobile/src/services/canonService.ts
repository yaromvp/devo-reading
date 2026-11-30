import {
  BIBLE_BOOK_MAP,
  getLocalDateString,
  type DailyLog,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

const LOGS_PAGE_SIZE = 1000;
const MAX_PAGINATION_PAGES = 25; // hasta 25,000 registros de lectura

export interface FetchCanonLogsResult {
  logs: DailyLog[];
  error: string | null;
}

export interface MarkCanonChaptersResult {
  data: DailyLog[];
  error: string | null;
}

/**
 * Carga el historial completo de `daily_logs` del usuario paginando en bloques de 1,000 filas
 * para evitar el límite por defecto de PostgREST (la Biblia completa tiene 1,189 capítulos).
 * Integra lecturas de planes y lecturas libres; nunca consulta notas privadas.
 */
export async function fetchAllUserCanonLogs(userId: string): Promise<FetchCanonLogsResult> {
  const collected: DailyLog[] = [];
  const seenIds = new Set<string>();

  for (let page = 0; page < MAX_PAGINATION_PAGES; page++) {
    const from = page * LOGS_PAGE_SIZE;
    const to = from + LOGS_PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('daily_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
      .returns<DailyLog[]>();

    if (error) {
      return { logs: [], error: error.message };
    }

    const batch = data ?? [];
    for (const row of batch) {
      if (!seenIds.has(row.id)) {
        seenIds.add(row.id);
        collected.push(row);
      }
    }

    if (batch.length < LOGS_PAGE_SIZE) {
      break;
    }
  }

  return { logs: collected, error: null };
}

/**
 * Marca uno o varios capítulos de un libro desde la Matriz Canónica como Lectura Libre
 * (`is_free_reading = true`), omitiendo duplicados en la misma fecha.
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

  // Evita duplicar capítulos completos ya registrados en la misma fecha
  // (las lecturas parciales por versículos no impiden marcar el capítulo completo)
  const { data: existingToday, error: existingError } = await supabase
    .from('daily_logs')
    .select('chapter')
    .eq('user_id', params.userId)
    .eq('book_code', params.bookCode)
    .eq('log_date', logDate)
    .is('start_verse', null)
    .returns<Array<{ chapter: number }>>();

  if (existingError) {
    return { data: [], error: existingError.message };
  }

  const alreadyLoggedToday = new Set((existingToday ?? []).map((row) => row.chapter));
  const chaptersToInsert = validChapters.filter((ch) => !alreadyLoggedToday.has(ch));

  if (chaptersToInsert.length === 0) {
    return { data: [], error: null };
  }

  const rows = chaptersToInsert.map((chapter) => ({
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
    return { data: [], error: insertError.message };
  }

  return {
    data: inserted ?? [],
    error: null,
  };
}

/**
 * Elimina los registros (`daily_logs`) seleccionados para desmarcar un capítulo del canon.
 */
export async function unmarkCanonChapterLogs(
  userId: string,
  logIds: string[]
): Promise<{ error: string | null }> {
  const uniqueIds = Array.from(new Set(logIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    return { error: null };
  }

  const { error } = await supabase
    .from('daily_logs')
    .delete()
    .eq('user_id', userId)
    .in('id', uniqueIds);

  return { error: error ? error.message : null };
}
