import { BIBLE_BOOK_MAP } from '../data/bibleCanon';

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

/**
 * Agrupa números de capítulo consecutivos en rangos compactos (p. ej. [1, 2, 3, 5] -> "1–3, 5").
 */
export function formatChapterNumbersSummary(chapters: number[]): string {
  const uniqueSorted = Array.from(new Set(chapters))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return '';

  const parts: string[] = [];
  let rangeStart = uniqueSorted[0];
  let rangeEnd = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i++) {
    const current = uniqueSorted[i];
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
