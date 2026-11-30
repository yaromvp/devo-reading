import { BIBLE_BOOKS, BIBLE_BOOK_MAP, TOTAL_BIBLE_CHAPTERS } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';
import type { ActiveStreakStatus, BookProgress } from '../types/views';
import { evaluateChapterVerseCoverage } from './bible';

function toUtcMidnightMs(dateIso: string): number | null {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return null;
  const year = Number.parseInt(parts[0], 10);
  const month = Number.parseInt(parts[1], 10);
  const day = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return Date.UTC(year, month - 1, day);
}

function diffDaysDesc(newerIso: string, olderIso: string): number {
  const newerMs = toUtcMidnightMs(newerIso);
  const olderMs = toUtcMidnightMs(olderIso);
  if (newerMs === null || olderMs === null) return Number.POSITIVE_INFINITY;
  return Math.round((newerMs - olderMs) / (1000 * 60 * 60 * 24));
}

/**
 * Calcula el progreso por cada uno de los 66 libros de la Biblia
 * combinando lecturas de planes y lecturas libres sin duplicar capítulos.
 * Un capítulo cuenta como completado si tiene al menos un registro de capítulo completo
 * o si la suma de sus lecturas parciales por versículos cubre el 100% del capítulo.
 */
export function calculateCanonProgress(logs: DailyLog[]): {
  books: BookProgress[];
  totalChaptersCompleted: number;
  overallPercentage: number;
} {
  const logsByBookChapter = new Map<string, Map<number, DailyLog[]>>();

  for (const log of logs) {
    const book = BIBLE_BOOK_MAP.get(log.book_code);
    if (!book) continue;
    if (!Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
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

  let totalChaptersCompleted = 0;

  const books: BookProgress[] = BIBLE_BOOKS.map((book) => {
    const bookChaptersMap = logsByBookChapter.get(book.code);
    let completedChapters = 0;

    if (bookChaptersMap) {
      for (const [chapter, chapterLogs] of bookChaptersMap.entries()) {
        const coverage = evaluateChapterVerseCoverage(book.code, chapter, chapterLogs);
        if (coverage?.isComplete) {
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
 * Calcula la racha actual de días con al menos una lectura registrada
 * (incluyendo tolerancia de `graceDays` si se desea).
 * Si se proporciona `referenceDate` (YYYY-MM-DD local de hoy), solo considera la racha
 * activa si la última lectura ocurrió hoy o dentro de `1 + graceDays` días.
 */
export function calculateReadingStreak(
  dates: string[],
  graceDays = 0,
  referenceDate?: string
): number {
  if (dates.length === 0) return 0;

  const uniqueSorted = Array.from(new Set(dates))
    .filter((dateIso) => toUtcMidnightMs(dateIso) !== null)
    .filter((dateIso) => (referenceDate ? dateIso <= referenceDate : true))
    .sort()
    .reverse();

  if (uniqueSorted.length === 0) return 0;

  if (referenceDate) {
    const gapFromToday = diffDaysDesc(referenceDate, uniqueSorted[0]);
    if (gapFromToday > 1 + graceDays) {
      return 0;
    }
  }

  let streak = 1;

  for (let i = 1; i < uniqueSorted.length; i++) {
    const diffDays = diffDaysDesc(uniqueSorted[i - 1], uniqueSorted[i]);

    if (diffDays <= 1 + graceDays) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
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
    .filter((dateIso) => toUtcMidnightMs(dateIso) !== null && dateIso <= todayIso)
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
  const currentStreak = calculateReadingStreak(uniqueAsc, graceDays, todayIso);

  return {
    currentStreak,
    bestStreak,
    hasReadToday,
    lastReadingDate,
  };
}
