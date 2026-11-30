import { BIBLE_BOOKS, BIBLE_BOOK_MAP, TOTAL_BIBLE_CHAPTERS } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';
import type {
  BookChapterStatus,
  BookProgress,
  CanonChapterSource,
  CanonOverviewStats,
  CanonPaceProjection,
  CanonScope,
  CanonSectionProgress,
  CanonTestamentSummary,
} from '../types/views';
import { addDaysToDateString, diffCalendarDays, parseIsoDateParts } from './calendar';
import { calculateCanonProgress } from './progress';

const PACE_WINDOW_DAYS = 30;
const MAX_PROJECTION_DAYS = 3650; // 10 años

const MONTHS_SHORT_CAP_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/**
 * Filtra los registros de lectura según el alcance de la Vista Anual:
 * - `'all'`: todo el historial acumulado del usuario.
 * - `'current_year'`: únicamente lecturas dentro del año calendario indicado.
 */
export function filterLogsByCanonScope(
  logs: DailyLog[],
  scope: CanonScope,
  year: number
): DailyLog[] {
  if (scope === 'all') return logs;
  const prefix = `${String(year).padStart(4, '0')}-`;
  return logs.filter((log) => log.log_date.startsWith(prefix));
}

/**
 * Agrupa la lista de progreso de libros respetando el orden canónico
 * por Testamento (AT / NT) y sección literaria.
 */
export function groupBooksByTestamentAndSection(books: BookProgress[]): CanonSectionProgress[] {
  const map = new Map<string, CanonSectionProgress>();

  for (const book of books) {
    const key = `${book.testament}:${book.section}`;
    let group = map.get(key);

    if (!group) {
      group = {
        key,
        testament: book.testament,
        section: book.section,
        books: [],
        totalBooks: 0,
        completedBooks: 0,
        totalChapters: 0,
        completedChapters: 0,
        percentage: 0,
      };
      map.set(key, group);
    }

    group.books.push(book);
    group.totalBooks += 1;
    if (book.completedChapters >= book.totalChapters && book.totalChapters > 0) {
      group.completedBooks += 1;
    }
    group.totalChapters += book.totalChapters;
    group.completedChapters += book.completedChapters;
  }

  for (const group of map.values()) {
    group.percentage =
      group.totalChapters > 0
        ? Math.round((group.completedChapters / group.totalChapters) * 100)
        : 0;
  }

  return Array.from(map.values());
}

function buildTestamentSummary(
  books: BookProgress[],
  testament: 'AT' | 'NT'
): CanonTestamentSummary {
  const filtered = books.filter((b) => b.testament === testament);
  let completedBooks = 0;
  let inProgressBooks = 0;
  let totalChapters = 0;
  let completedChapters = 0;

  for (const book of filtered) {
    totalChapters += book.totalChapters;
    completedChapters += book.completedChapters;
    if (book.completedChapters >= book.totalChapters && book.totalChapters > 0) {
      completedBooks += 1;
    } else if (book.completedChapters > 0) {
      inProgressBooks += 1;
    }
  }

  const percentage =
    totalChapters > 0 ? Number(((completedChapters / totalChapters) * 100).toFixed(1)) : 0;

  return {
    testament,
    totalBooks: filtered.length,
    completedBooks,
    inProgressBooks,
    totalChapters,
    completedChapters,
    percentage,
  };
}

/**
 * Calcula el ritmo reciente (ventana móvil de hasta 30 días) y la proyección estimada
 * de finalización del canon completo (1,189 capítulos).
 */
export function calculateCanonPaceProjection(
  logs: DailyLog[],
  totalChaptersCompleted: number,
  todayIso: string
): CanonPaceProjection {
  const remainingChapters = Math.max(0, TOTAL_BIBLE_CHAPTERS - totalChaptersCompleted);

  if (remainingChapters === 0) {
    return {
      status: 'completed',
      windowDays: 0,
      chaptersInWindow: 0,
      chaptersPerDay: 0,
      chaptersPerWeek: 0,
      remainingChapters: 0,
      estimatedDaysRemaining: 0,
      estimatedCompletionDate: todayIso,
    };
  }

  // Filtrar logs válidos hasta hoy (ignorar fechas futuras o capítulos fuera de rango)
  const validLogs = logs.filter((log) => {
    const book = BIBLE_BOOK_MAP.get(log.book_code);
    if (!book) return false;
    if (!Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
      return false;
    }
    if (!parseIsoDateParts(log.log_date)) return false;
    return log.log_date <= todayIso;
  });

  if (validLogs.length === 0) {
    return {
      status: 'no_data',
      windowDays: 0,
      chaptersInWindow: 0,
      chaptersPerDay: 0,
      chaptersPerWeek: 0,
      remainingChapters,
      estimatedDaysRemaining: null,
      estimatedCompletionDate: null,
    };
  }

  let earliestLogDate = validLogs[0].log_date;
  for (const log of validLogs) {
    if (log.log_date < earliestLogDate) {
      earliestLogDate = log.log_date;
    }
  }

  const daysSinceFirst = Math.max(1, diffCalendarDays(earliestLogDate, todayIso) + 1);
  const windowDays = Math.min(PACE_WINDOW_DAYS, daysSinceFirst);
  const windowStartIso = addDaysToDateString(todayIso, -(windowDays - 1));

  // Deduplicar lecturas por (fecha, libro, capítulo) dentro de la ventana para no inflar el ritmo
  const uniqueReadsInWindow = new Set<string>();
  for (const log of validLogs) {
    if (log.log_date >= windowStartIso && log.log_date <= todayIso) {
      uniqueReadsInWindow.add(`${log.log_date}:${log.book_code}:${log.chapter}`);
    }
  }

  const chaptersInWindow = uniqueReadsInWindow.size;

  if (chaptersInWindow === 0) {
    return {
      status: 'paused',
      windowDays: PACE_WINDOW_DAYS,
      chaptersInWindow: 0,
      chaptersPerDay: 0,
      chaptersPerWeek: 0,
      remainingChapters,
      estimatedDaysRemaining: null,
      estimatedCompletionDate: null,
    };
  }

  const rawPerDay = chaptersInWindow / windowDays;
  const chaptersPerDay = Number(rawPerDay.toFixed(1));
  const chaptersPerWeek = Number((rawPerDay * 7).toFixed(1));
  const estimatedDaysRemaining = Math.ceil(remainingChapters / rawPerDay);
  const estimatedCompletionDate =
    estimatedDaysRemaining <= MAX_PROJECTION_DAYS
      ? addDaysToDateString(todayIso, estimatedDaysRemaining)
      : null;

  return {
    status: 'active',
    windowDays,
    chaptersInWindow,
    chaptersPerDay,
    chaptersPerWeek,
    remainingChapters,
    estimatedDaysRemaining,
    estimatedCompletionDate,
  };
}

/**
 * Calcula las estadísticas completas de la Vista Anual (Matriz Canónica de los 66 libros):
 * - Avance global sin duplicados (`calculateCanonProgress`).
 * - Conteo de libros completados, en progreso y sin iniciar.
 * - Subtotales AT / NT y agrupación por las 10 secciones literarias.
 * - Desglose de capítulos únicos por plan vs. lectura libre.
 * - Proyección estimada de finalización según ritmo actual.
 */
export function calculateCanonOverview(
  logs: DailyLog[],
  todayIso: string
): CanonOverviewStats {
  const { books, totalChaptersCompleted, overallPercentage } = calculateCanonProgress(logs);

  let completedBooksCount = 0;
  let inProgressBooksCount = 0;
  let notStartedBooksCount = 0;

  for (const book of books) {
    if (book.completedChapters >= book.totalChapters && book.totalChapters > 0) {
      completedBooksCount += 1;
    } else if (book.completedChapters > 0) {
      inProgressBooksCount += 1;
    } else {
      notStartedBooksCount += 1;
    }
  }

  // Contar capítulos únicos que tienen al menos un log de plan vs. únicamente lectura libre
  const chapterSourceMap = new Map<string, { hasPlan: boolean; hasFree: boolean }>();
  for (const log of logs) {
    const book = BIBLE_BOOK_MAP.get(log.book_code);
    if (!book) continue;
    if (!Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
      continue;
    }

    const key = `${log.book_code}:${log.chapter}`;
    let entry = chapterSourceMap.get(key);
    if (!entry) {
      entry = { hasPlan: false, hasFree: false };
      chapterSourceMap.set(key, entry);
    }
    if (log.is_free_reading) {
      entry.hasFree = true;
    } else {
      entry.hasPlan = true;
    }
  }

  let uniquePlanChapters = 0;
  let uniqueFreeOnlyChapters = 0;
  for (const entry of chapterSourceMap.values()) {
    if (entry.hasPlan) {
      uniquePlanChapters += 1;
    } else if (entry.hasFree) {
      uniqueFreeOnlyChapters += 1;
    }
  }

  const oldTestament = buildTestamentSummary(books, 'AT');
  const newTestament = buildTestamentSummary(books, 'NT');
  const sections = groupBooksByTestamentAndSection(books);
  const projection = calculateCanonPaceProjection(logs, totalChaptersCompleted, todayIso);

  return {
    books,
    totalBooks: BIBLE_BOOKS.length,
    completedBooksCount,
    inProgressBooksCount,
    notStartedBooksCount,
    totalChapters: TOTAL_BIBLE_CHAPTERS,
    totalChaptersCompleted,
    remainingChapters: Math.max(0, TOTAL_BIBLE_CHAPTERS - totalChaptersCompleted),
    overallPercentage,
    uniquePlanChapters,
    uniqueFreeOnlyChapters,
    oldTestament,
    newTestament,
    sections,
    projection,
  };
}

/**
 * Construye el estado capítulo a capítulo (`1..book.chapters`) para inspeccionar
 * y marcar/desmarcar directamente desde el modal de un libro.
 */
export function buildBookChaptersGrid(
  bookCode: string,
  logs: DailyLog[]
): BookChapterStatus[] {
  const book = BIBLE_BOOK_MAP.get(bookCode);
  if (!book) return [];

  const logsByChapter = new Map<number, DailyLog[]>();

  for (const log of logs) {
    if (log.book_code !== bookCode) continue;
    if (!Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
      continue;
    }

    let bucket = logsByChapter.get(log.chapter);
    if (!bucket) {
      bucket = [];
      logsByChapter.set(log.chapter, bucket);
    }
    bucket.push(log);
  }

  const grid: BookChapterStatus[] = [];

  for (let chapter = 1; chapter <= book.chapters; chapter++) {
    const chapterLogs = logsByChapter.get(chapter) ?? [];

    if (chapterLogs.length === 0) {
      grid.push({
        chapter,
        isRead: false,
        source: 'none',
        logs: [],
        lastReadDate: null,
      });
      continue;
    }

    let hasPlan = false;
    let hasFree = false;
    let lastReadDate = chapterLogs[0].log_date;

    for (const log of chapterLogs) {
      if (log.is_free_reading) {
        hasFree = true;
      } else {
        hasPlan = true;
      }
      if (log.log_date > lastReadDate) {
        lastReadDate = log.log_date;
      }
    }

    let source: CanonChapterSource = 'free';
    if (hasPlan && hasFree) {
      source = 'both';
    } else if (hasPlan) {
      source = 'plan';
    }

    grid.push({
      chapter,
      isRead: true,
      source,
      logs: chapterLogs,
      lastReadDate,
    });
  }

  return grid;
}

/**
 * Formatea una fecha estimada de finalización en español compacto (p. ej. "oct 2027").
 */
export function formatEstimatedCompletionDate(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const month = MONTHS_SHORT_CAP_ES[parts.month - 1] ?? '';
  return `${month} ${parts.year}`;
}

/**
 * Formatea una duración en días restantes en texto legible (días, semanas o meses).
 */
export function formatRemainingDurationLabel(days: number): string {
  if (days <= 1) return '~1 día';
  if (days < 45) return `~${days} días`;
  const months = Math.round(days / 30.4);
  if (months < 24) {
    return months === 1 ? '~1 mes' : `~${months} meses`;
  }
  const years = Number((days / 365.25).toFixed(1));
  return `~${years} años`;
}
