import { BIBLE_BOOKS, TOTAL_BIBLE_CHAPTERS } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';
import type { BookProgress } from '../types/views';

/**
 * Calcula el progreso por cada uno de los 66 libros de la Biblia
 * combinando lecturas de planes y lecturas libres sin duplicar capítulos.
 */
export function calculateCanonProgress(logs: DailyLog[]): {
  books: BookProgress[];
  totalChaptersCompleted: number;
  overallPercentage: number;
} {
  const readByBook = new Map<string, Set<number>>();

  for (const log of logs) {
    if (!readByBook.has(log.book_code)) {
      readByBook.set(log.book_code, new Set<number>());
    }
    readByBook.get(log.book_code)!.add(log.chapter);
  }

  let totalChaptersCompleted = 0;

  const books: BookProgress[] = BIBLE_BOOKS.map((book) => {
    const completedSet = readByBook.get(book.code);
    const completedChapters = completedSet ? Math.min(completedSet.size, book.chapters) : 0;
    totalChaptersCompleted += completedChapters;

    return {
      code: book.code,
      name: book.name,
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
 * (incluyendo tolerancia de 1 día de gracia si se desea).
 */
export function calculateReadingStreak(dates: string[], graceDays = 0): number {
  if (dates.length === 0) return 0;

  const uniqueSorted = Array.from(new Set(dates)).sort().reverse();
  let streak = 1;

  for (let i = 1; i < uniqueSorted.length; i++) {
    const prev = new Date(`${uniqueSorted[i - 1]}T00:00:00Z`).getTime();
    const curr = new Date(`${uniqueSorted[i]}T00:00:00Z`).getTime();
    const diffDays = Math.round((prev - curr) / (1000 * 60 * 60 * 24));

    if (diffDays <= 1 + graceDays) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}
