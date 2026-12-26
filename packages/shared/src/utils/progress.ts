import { BIBLE_BOOKS, BIBLE_BOOK_MAP, TOTAL_BIBLE_CHAPTERS } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';
import type { ActiveStreakStatus, BookProgress } from '../types/views';
import { evaluateChapterCompletionFast } from './bible';
import { diffCalendarDays, parseIsoDateParts } from './calendar';

function diffDaysDesc(newerIso: string, olderIso: string): number {
  if (!parseIsoDateParts(newerIso) || !parseIsoDateParts(olderIso)) {
    return Number.POSITIVE_INFINITY;
  }
  return diffCalendarDays(olderIso, newerIso);
}

/**
 * Agrupa logs válidos por `(book_code, chapter)` omitiendo códigos o capítulos fuera del canon.
 */
export function groupValidLogsByBookChapter(
  logs: DailyLog[],
  maxDateIso?: string
): Map<string, Map<number, DailyLog[]>> {
  const logsByBookChapter = new Map<string, Map<number, DailyLog[]>>();

  for (const log of logs) {
    const book = BIBLE_BOOK_MAP.get(log.book_code);
    if (!book) continue;
    if (!Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
      continue;
    }
    if (maxDateIso && (!parseIsoDateParts(log.log_date) || log.log_date > maxDateIso)) {
      continue;
    }

    let bookChaptersMap = logsByBookChapter.get(log.book_code);
    if (!bookChaptersMap) {
      bookChaptersMap = new Map<number, DailyLog[]>();
      logsByBookChapter.set(log.book_code, bookChaptersMap);
    }
    let chapterBucket = bookChaptersMap.get(log.chapter);
    if (!chapterBucket) {
      chapterBucket = [];
      bookChaptersMap.set(log.chapter, chapterBucket);
    }
    chapterBucket.push(log);
  }

  return logsByBookChapter;
}

/**
 * Calcula el progreso por cada uno de los 66 libros de la Biblia
 * combinando lecturas de planes y lecturas libres sin duplicar capítulos.
 * Un capítulo cuenta como completado si tiene al menos un registro de capítulo completo
 * o si la suma de sus lecturas parciales por versículos cubre el 100% del capítulo.
 */
export function calculateCanonProgress(
  logs: DailyLog[],
  todayIso?: string
): {
  books: BookProgress[];
  totalChaptersCompleted: number;
  overallPercentage: number;
} {
  const logsByBookChapter = groupValidLogsByBookChapter(logs, todayIso);

  let totalChaptersCompleted = 0;

  const books: BookProgress[] = BIBLE_BOOKS.map((book) => {
    const bookChaptersMap = logsByBookChapter.get(book.code);
    let completedChapters = 0;

    if (bookChaptersMap) {
      for (const [chapter, chapterLogs] of bookChaptersMap.entries()) {
        if (evaluateChapterCompletionFast(book.code, chapter, chapterLogs).isComplete) {
          completedChapters += 1;
        }
      }
    }

    totalChaptersCompleted += completedChapters;

    return {
      code: book.code,
      name: book.name,
      shortName: book.shortName,
      testament: book.testament,
      section: book.section,
      totalChapters: book.chapters,
      completedChapters,
      percentage: Math.round((completedChapters / book.chapters) * 100),
    };
  });

  const overallPercentage = Number(
    ((totalChaptersCompleted / TOTAL_BIBLE_CHAPTERS) * 100).toFixed(1)
  );

  return {
    books,
    totalChaptersCompleted,
    overallPercentage,
  };
}

/**
 * Devuelve el estado completo de la racha activa del usuario (racha vigente,
 * mejor racha histórica, si ya leyó hoy y fecha de última lectura).
 */
export function calculateActiveStreakStatus(
  dates: string[],
  todayIso: string,
  graceDays = 0
): ActiveStreakStatus {
  const uniqueAsc = Array.from(new Set(dates))
    .filter((dateIso) => parseIsoDateParts(dateIso) !== null && dateIso <= todayIso)
    .sort();

  if (uniqueAsc.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      hasReadToday: false,
      lastReadingDate: null,
    };
  }

  let bestStreak = 1;
  let runningStreak = 1;

  for (let i = 1; i < uniqueAsc.length; i++) {
    const diffDays = diffDaysDesc(uniqueAsc[i], uniqueAsc[i - 1]);
    if (diffDays <= 1 + graceDays) {
      runningStreak++;
      if (runningStreak > bestStreak) {
        bestStreak = runningStreak;
      }
    } else {
      runningStreak = 1;
    }
  }

  const lastReadingDate = uniqueAsc[uniqueAsc.length - 1];
  const hasReadToday = lastReadingDate === todayIso;
  const gapFromToday = diffDaysDesc(todayIso, lastReadingDate);
  const currentStreak = gapFromToday <= 1 + graceDays ? runningStreak : 0;

  return {
    currentStreak,
    bestStreak,
    hasReadToday,
    lastReadingDate,
  };
}
