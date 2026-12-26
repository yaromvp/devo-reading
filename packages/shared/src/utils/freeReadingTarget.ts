import { BIBLE_BOOK_MAP, BIBLE_BOOKS, type BibleBook } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';

const DEFAULT_FREE_BOOK: BibleBook = BIBLE_BOOK_MAP.get('PSA') ?? BIBLE_BOOKS[0];
const DEFAULT_FREE_CHAPTER = 23;

/**
 * Calcula el siguiente capítulo sugerido para Lectura Libre a partir de la última lectura libre.
 * - Si no hay historial previo: Salmos 23.
 * - Si quedan capítulos en el mismo libro: capítulo + 1.
 * - Si terminó el libro: capítulo 1 del siguiente libro del canon (o el último capítulo de Apocalipsis).
 */
export function computeNextFreeReadingTarget(
  lastLog: Pick<DailyLog, 'book_code' | 'chapter'> | null | undefined
): { book: BibleBook; chapter: number } {
  if (!lastLog) {
    return { book: DEFAULT_FREE_BOOK, chapter: DEFAULT_FREE_CHAPTER };
  }

  const book = BIBLE_BOOK_MAP.get(lastLog.book_code);
  if (!book) {
    return { book: DEFAULT_FREE_BOOK, chapter: DEFAULT_FREE_CHAPTER };
  }

  if (!Number.isFinite(lastLog.chapter)) {
    return { book: DEFAULT_FREE_BOOK, chapter: DEFAULT_FREE_CHAPTER };
  }

  const currentChapter = Math.max(1, Math.min(book.chapters, Math.floor(lastLog.chapter)));

  if (currentChapter < book.chapters) {
    return { book, chapter: currentChapter + 1 };
  }

  const nextBook = BIBLE_BOOKS[book.order];
  if (nextBook) {
    return { book: nextBook, chapter: 1 };
  }

  return { book, chapter: book.chapters };
}
