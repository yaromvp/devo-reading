import { BIBLE_BOOK_MAP } from '../data/bibleCanon';
import { BIBLE_CHAPTER_VERSES } from '../data/bibleVerseCounts';
import type { DailyLog } from '../types/database';
import type { ChapterVerseCoverage } from '../types/views';

/** Máximo de versículos en un capítulo bíblico (Salmos 119). */
export const MAX_BIBLE_CHAPTER_VERSES = 176;

/**
 * Devuelve la cantidad exacta de versículos de un capítulo bíblico (p. ej. Salmos 23 -> 6),
 * o `null` si el libro o el capítulo no existen en el canon.
 */
export function getChapterVerseCount(bookCode: string, chapter: number): number | null {
  if (!Number.isInteger(chapter) || chapter < 1) return null;
  const counts = BIBLE_CHAPTER_VERSES[bookCode];
  if (!counts || chapter > counts.length) return null;
  return counts[chapter - 1] ?? null;
}

/**
 * Devuelve la fecha local en formato YYYY-MM-DD (sin desfase UTC),
 * permitiendo registrar lecturas en cualquier horario del día del usuario.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Normaliza texto eliminando diacríticos y pasando a minúsculas para búsquedas amigables.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Expande y valida un rango de capítulos dentro de [1, maxChapters].
 */
export function expandChapterRange(
  startChapter: number,
  endChapter: number,
  maxChapters: number
): number[] {
  if (
    !Number.isInteger(startChapter) ||
    !Number.isInteger(endChapter) ||
    !Number.isInteger(maxChapters) ||
    maxChapters < 1
  ) {
    return [];
  }

  const from = Math.max(1, Math.min(startChapter, endChapter));
  const to = Math.min(maxChapters, Math.max(startChapter, endChapter));

  if (from > to) return [];

  const chapters: number[] = [];
  for (let chapter = from; chapter <= to; chapter++) {
    chapters.push(chapter);
  }
  return chapters;
}

/**
 * Formatea un pasaje legible (p. ej. "Salmos 23" o "Salmos 1–3").
 */
export function formatPassageLabel(
  bookCode?: string | null,
  chapter?: number | null,
  endChapter?: number | null
): string | null {
  if (!bookCode) return null;
  const book = BIBLE_BOOK_MAP.get(bookCode);
  if (!book) return null;

  if (chapter != null && chapter > 0) {
    if (endChapter != null && endChapter > chapter) {
      return `${book.name} ${chapter}–${endChapter}`;
    }
    return `${book.name} ${chapter}`;
  }

  return book.name;
}

function formatSortedUniqueNumbersSummary(sortedUnique: number[]): string {
  if (sortedUnique.length === 0) return '';

  const parts: string[] = [];
  let rangeStart = sortedUnique[0];
  let rangeEnd = sortedUnique[0];

  for (let i = 1; i < sortedUnique.length; i++) {
    const current = sortedUnique[i];
    if (current === rangeEnd + 1) {
      rangeEnd = current;
    } else {
      parts.push(rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}–${rangeEnd}`);
      rangeStart = current;
      rangeEnd = current;
    }
  }

  parts.push(rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}–${rangeEnd}`);
  return parts.join(', ');
}

/**
 * Agrupa números de capítulo consecutivos en rangos compactos (p. ej. [1, 2, 3, 5] -> "1–3, 5").
 */
export function formatChapterNumbersSummary(chapters: number[]): string {
  const uniqueSorted = Array.from(new Set(chapters))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);

  return formatSortedUniqueNumbersSummary(uniqueSorted);
}

/**
 * Indica si un registro de `daily_logs` corresponde a un capítulo completo (`start_verse == null`).
 */
export function isFullChapterLog(log: Pick<DailyLog, 'start_verse'>): boolean {
  return log.start_verse == null;
}

/**
 * Valida y normaliza un rango opcional de versículos dentro de `[1, maxVerses]`.
 * - Si `startVerse == null` y `endVerse == null`, representa capítulo completo.
 * - Si `endVerse === startVerse`, normaliza `endVerse = null` (versículo único).
 * - Si `endVerse < startVerse`, ordena automáticamente `[min, max]`.
 */
export function normalizeVerseRange(
  startVerse?: number | null,
  endVerse?: number | null,
  maxVerses: number = MAX_BIBLE_CHAPTER_VERSES
): {
  startVerse: number | null;
  endVerse: number | null;
  error: string | null;
} {
  const effectiveMax =
    Number.isInteger(maxVerses) && maxVerses >= 1 ? maxVerses : MAX_BIBLE_CHAPTER_VERSES;
  const hasStart = startVerse !== undefined && startVerse !== null;
  const hasEnd = endVerse !== undefined && endVerse !== null;

  if (!hasStart && !hasEnd) {
    return { startVerse: null, endVerse: null, error: null };
  }

  if (!hasStart && hasEnd) {
    return {
      startVerse: null,
      endVerse: null,
      error: 'Selecciona el versículo inicial antes del versículo final.',
    };
  }

  const start = startVerse as number;
  if (!Number.isInteger(start) || start < 1 || start > effectiveMax) {
    return {
      startVerse: null,
      endVerse: null,
      error: `Selecciona un versículo válido entre 1 y ${effectiveMax}.`,
    };
  }

  if (!hasEnd) {
    return { startVerse: start, endVerse: null, error: null };
  }

  const end = endVerse as number;
  if (!Number.isInteger(end) || end < 1 || end > effectiveMax) {
    return {
      startVerse: null,
      endVerse: null,
      error: `Selecciona un versículo final válido entre 1 y ${effectiveMax}.`,
    };
  }

  const from = Math.min(start, end);
  const to = Math.max(start, end);

  return {
    startVerse: from,
    endVerse: to === from ? null : to,
    error: null,
  };
}

/**
 * Devuelve el sufijo de versículos formateado (p. ej. "", ":16", ":1–16").
 */
export function formatVerseRangeSuffix(
  startVerse?: number | null,
  endVerse?: number | null
): string {
  if (startVerse == null || startVerse <= 0) return '';
  if (endVerse != null && endVerse > startVerse) {
    return `:${startVerse}–${endVerse}`;
  }
  return `:${startVerse}`;
}

/**
 * Formatea una etiqueta corta de capítulo y versículos (p. ej. "Cap. 3", "Cap. 3:16", "Cap. 119:1–16").
 */
export function formatChapterWithVersesLabel(
  chapter: number,
  startVerse?: number | null,
  endVerse?: number | null
): string {
  return `Cap. ${chapter}${formatVerseRangeSuffix(startVerse, endVerse)}`;
}

/**
 * Formatea un registro de lectura completo (p. ej. "Juan 3", "Juan 3:16", "Salmos 119:1–16").
 */
export function formatDailyLogLabel(
  log: Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>
): string {
  const bookName = BIBLE_BOOK_MAP.get(log.book_code)?.name ?? log.book_code;
  return `${bookName} ${log.chapter}${formatVerseRangeSuffix(log.start_verse, log.end_verse)}`;
}

/**
 * Genera una firma normalizada para detectar lecturas exactamente repetidas en una misma fecha.
 */
export function buildDailyLogSignature(
  bookCode: string,
  chapter: number,
  startVerse?: number | null,
  endVerse?: number | null
): string {
  const normalizedStart = startVerse != null && startVerse > 0 ? startVerse : null;
  const normalizedEnd =
    normalizedStart != null && endVerse != null && endVerse > normalizedStart ? endVerse : null;

  return `${bookCode}:${chapter}:${normalizedStart ?? 'all'}:${normalizedEnd ?? 'none'}`;
}

/**
 * Evalúa si un capítulo ha sido leído por completo — ya sea mediante un registro
 * de capítulo completo (`start_verse == null`) o combinando múltiples registros parciales
 * por versículos (aunque se hayan leído en diferentes momentos, en desorden o solapados).
 *
 * Ejemplo: Salmos 23 (6 versículos) con `23:1–3` y `23:4–6` -> `isComplete: true`, `completedViaParts: true`.
 */
export function evaluateChapterVerseCoverage(
  bookCode: string,
  chapter: number,
  logs: Array<Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>>
): ChapterVerseCoverage | null {
  const totalVerses = getChapterVerseCount(bookCode, chapter);
  if (!totalVerses) return null;

  const matchingLogs = logs.filter(
    (log) => log.book_code === bookCode && log.chapter === chapter
  );

  const hasFullChapterLog = matchingLogs.some((log) => isFullChapterLog(log));
  if (hasFullChapterLog) {
    return {
      bookCode,
      chapter,
      totalVerses,
      coveredVersesCount: totalVerses,
      missingVersesCount: 0,
      isComplete: true,
      completedViaFullLog: true,
      completedViaParts: false,
      coveredRangesSummary: totalVerses === 1 ? '1' : `1–${totalVerses}`,
      missingRangesSummary: '',
    };
  }

  const covered = new Uint8Array(totalVerses + 1);
  for (const log of matchingLogs) {
    if (log.start_verse == null || !Number.isInteger(log.start_verse)) continue;
    const rawEnd = log.end_verse ?? log.start_verse;
    if (!Number.isInteger(rawEnd)) continue;

    const from = Math.max(1, Math.min(log.start_verse, rawEnd));
    const to = Math.min(totalVerses, Math.max(log.start_verse, rawEnd));
    for (let verse = from; verse <= to; verse++) {
      covered[verse] = 1;
    }
  }

  const coveredVerses: number[] = [];
  const missingVerses: number[] = [];

  for (let verse = 1; verse <= totalVerses; verse++) {
    if (covered[verse] === 1) {
      coveredVerses.push(verse);
    } else {
      missingVerses.push(verse);
    }
  }

  const isComplete = coveredVerses.length === totalVerses;

  return {
    bookCode,
    chapter,
    totalVerses,
    coveredVersesCount: coveredVerses.length,
    missingVersesCount: missingVerses.length,
    isComplete,
    completedViaFullLog: false,
    completedViaParts: isComplete,
    coveredRangesSummary: formatSortedUniqueNumbersSummary(coveredVerses),
    missingRangesSummary: formatSortedUniqueNumbersSummary(missingVerses),
  };
}

/**
 * Evaluación rápida O(K + V) sin formateo de strings para cálculos masivos del canon (1,189 capítulos).
 * Asume que `chapterLogs` ya pertenecen a `(bookCode, chapter)` o filtra si es necesario.
 */
export function evaluateChapterCompletionFast(
  bookCode: string,
  chapter: number,
  chapterLogs: Array<Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>>
): { isComplete: boolean; completedViaFullLog: boolean } {
  const totalVerses = getChapterVerseCount(bookCode, chapter);
  if (!totalVerses || chapterLogs.length === 0) {
    return { isComplete: false, completedViaFullLog: false };
  }

  for (const log of chapterLogs) {
    if (log.book_code === bookCode && log.chapter === chapter && isFullChapterLog(log)) {
      return { isComplete: true, completedViaFullLog: true };
    }
  }

  const covered = new Uint8Array(totalVerses + 1);
  let coveredCount = 0;

  for (const log of chapterLogs) {
    if (log.book_code !== bookCode || log.chapter !== chapter) continue;
    if (log.start_verse == null || !Number.isInteger(log.start_verse)) continue;
    const rawEnd = log.end_verse ?? log.start_verse;
    if (!Number.isInteger(rawEnd)) continue;

    const from = Math.max(1, Math.min(log.start_verse, rawEnd));
    const to = Math.min(totalVerses, Math.max(log.start_verse, rawEnd));
    for (let verse = from; verse <= to; verse++) {
      if (covered[verse] === 0) {
        covered[verse] = 1;
        coveredCount += 1;
        if (coveredCount === totalVerses) {
          return { isComplete: true, completedViaFullLog: false };
        }
      }
    }
  }

  return { isComplete: false, completedViaFullLog: false };
}

/**
 * Atajo booleano: devuelve `true` si todos los versículos de `(bookCode, chapter)`
 * ya fueron cubiertos (ya sea por capítulo completo o sumando lecturas parciales).
 */
export function isChapterCompletedByLogs(
  bookCode: string,
  chapter: number,
  logs: Array<Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>>
): boolean {
  return evaluateChapterCompletionFast(bookCode, chapter, logs).isComplete;
}

export interface VerseRange {
  startVerse: number;
  endVerse: number | null;
}

export interface ChapterReadVersesState {
  totalVerses: number;
  isFullChapterLogged: boolean;
  isCompleteByCoverage: boolean;
  coveredVerses: Set<number>;
}

/**
 * Agrupa números de versículos (aunque vengan desordenados o duplicados) en el mínimo
 * número de rangos contiguos válidos para registrar en `daily_logs`.
 *
 * Ejemplos:
 * - `[16]` -> `[{ startVerse: 16, endVerse: null }]`
 * - `[16, 17, 18]` -> `[{ startVerse: 16, endVerse: 18 }]`
 * - `[1, 2, 5, 6, 10]` -> `[{ startVerse: 1, endVerse: 2 }, { startVerse: 5, endVerse: 6 }, { startVerse: 10, endVerse: null }]`
 */
export function groupConsecutiveVerseRanges(verses: number[]): VerseRange[] {
  const uniqueSorted = Array.from(new Set(verses))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return [];

  const ranges: VerseRange[] = [];
  let rangeStart = uniqueSorted[0];
  let rangeEnd = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i++) {
    const current = uniqueSorted[i];
    if (current === rangeEnd + 1) {
      rangeEnd = current;
    } else {
      ranges.push({
        startVerse: rangeStart,
        endVerse: rangeEnd > rangeStart ? rangeEnd : null,
      });
      rangeStart = current;
      rangeEnd = current;
    }
  }

  ranges.push({
    startVerse: rangeStart,
    endVerse: rangeEnd > rangeStart ? rangeEnd : null,
  });

  return ranges;
}

/**
 * Recopila el conjunto exacto de versículos leídos de un capítulo a partir de `daily_logs`
 * (normalmente filtrados a hoy) para resaltar versículos leídos en el Lector Bíblico
 * y determinar si el capítulo completo ya está cubierto.
 */
export function collectChapterReadVerses(
  bookCode: string,
  chapter: number,
  logs: Array<Pick<DailyLog, 'book_code' | 'chapter' | 'start_verse' | 'end_verse'>>
): ChapterReadVersesState {
  const totalVerses = getChapterVerseCount(bookCode, chapter) ?? 0;
  const coveredVerses = new Set<number>();

  if (totalVerses === 0) {
    return {
      totalVerses: 0,
      isFullChapterLogged: false,
      isCompleteByCoverage: false,
      coveredVerses,
    };
  }

  let isFullChapterLogged = false;
  for (const log of logs) {
    if (log.book_code !== bookCode || log.chapter !== chapter) continue;
    if (isFullChapterLog(log)) {
      isFullChapterLogged = true;
      break;
    }
  }

  if (isFullChapterLogged) {
    for (let v = 1; v <= totalVerses; v++) {
      coveredVerses.add(v);
    }
    return {
      totalVerses,
      isFullChapterLogged: true,
      isCompleteByCoverage: true,
      coveredVerses,
    };
  }

  for (const log of logs) {
    if (log.book_code !== bookCode || log.chapter !== chapter) continue;
    if (log.start_verse == null || !Number.isInteger(log.start_verse)) continue;
    const rawEnd = log.end_verse ?? log.start_verse;
    if (!Number.isInteger(rawEnd)) continue;

    const from = Math.max(1, Math.min(log.start_verse, rawEnd));
    const to = Math.min(totalVerses, Math.max(log.start_verse, rawEnd));
    for (let v = from; v <= to; v++) {
      coveredVerses.add(v);
    }
  }

  return {
    totalVerses,
    isFullChapterLogged: false,
    isCompleteByCoverage: coveredVerses.size >= totalVerses,
    coveredVerses,
  };
}
