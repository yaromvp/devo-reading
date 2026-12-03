import { BIBLE_BOOK_MAP, type BibleBook } from '../data/bibleCanon';
import type { PrayerRequest } from '../types/database';
import { getChapterVerseCount, normalizeSearchText } from './bible';
import { resolveBibleBookCode } from './planCms';

export interface ParsedBiblePassage {
  book: BibleBook;
  chapter: number;
  startVerse: number | null;
  endVerse: number | null;
}

const PASSAGE_WITH_CHAPTER_REGEX =
  /^((?:[1-3]\s*)?[a-zA-ZÀ-ÿ.\s]+?)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?(?:\s*[-–]\s*\d+)?(?:[\s,.;:—–-].*)?$/;

function compareIsoTimestampsDesc(a: string, b: string): number {
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
    return msB - msA;
  }
  return b.localeCompare(a);
}

/**
 * Parsea una cadena de pasaje bíblico formateada (p. ej. "Filipenses 4:6–7", "Salmo 23",
 * "1 Corintios 13:4-8", "Mateo 5–7", "Judas 1") a un libro/capítulo/versículos válidos del canon.
 */
export function parseBiblePassageString(raw?: string | null): ParsedBiblePassage | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1) Coincidencia exacta solo por libro (sin capítulo explícito -> cap. 1)
  const exactBookCode = resolveBibleBookCode(trimmed);
  if (exactBookCode) {
    const book = BIBLE_BOOK_MAP.get(exactBookCode);
    if (book) {
      return { book, chapter: 1, startVerse: null, endVerse: null };
    }
  }

  // 2) Libro + capítulo (+ versículos opcionales o rango de capítulos)
  const match = PASSAGE_WITH_CHAPTER_REGEX.exec(trimmed);
  if (!match) return null;

  const bookCode = resolveBibleBookCode(match[1]);
  if (!bookCode) return null;

  const book = BIBLE_BOOK_MAP.get(bookCode);
  if (!book) return null;

  const rawChapter = Number.parseInt(match[2], 10);
  const chapter = Math.min(book.chapters, Math.max(1, rawChapter || 1));
  const maxVerses = getChapterVerseCount(book.code, chapter) ?? 1;

  let startVerse: number | null = null;
  let endVerse: number | null = null;

  if (match[3]) {
    const parsedStart = Number.parseInt(match[3], 10);
    if (Number.isFinite(parsedStart) && parsedStart >= 1) {
      startVerse = Math.min(maxVerses, parsedStart);
    }
  }
  if (match[4] && startVerse !== null) {
    const parsedEnd = Number.parseInt(match[4], 10);
    if (Number.isFinite(parsedEnd)) {
      const clampedEnd = Math.min(maxVerses, parsedEnd);
      if (clampedEnd > startVerse) {
        endVerse = clampedEnd;
      }
    }
  }

  return { book, chapter, startVerse, endVerse };
}

export type PrayerFilterStatus = 'all' | 'active' | 'answered';

export interface PrayerStats {
  total: number;
  active: number;
  answered: number;
}

export interface ParsedReminderTime {
  hour: number;
  minute: number;
}

export const REMINDER_PRESET_TIMES = ['06:30', '07:00', '08:00', '12:30', '21:00'] as const;

export function calculatePrayerStats(prayers: PrayerRequest[]): PrayerStats {
  let active = 0;
  let answered = 0;

  for (const item of prayers) {
    if (item.is_answered) {
      answered += 1;
    } else {
      active += 1;
    }
  }

  return {
    total: prayers.length,
    active,
    answered,
  };
}

/**
 * Filtra y ordena peticiones de oración del usuario:
 * - Búsqueda insensible a acentos sobre título, detalles, pasaje vinculado y testimonio.
 * - En vista "all": primero activas (más recientes primero), luego contestadas (más recientes primero).
 */
export function filterAndSortPrayers(
  prayers: PrayerRequest[],
  filter: PrayerFilterStatus = 'all',
  searchQuery = ''
): PrayerRequest[] {
  const normalizedQuery = normalizeSearchText(searchQuery);

  const filtered = prayers.filter((item) => {
    if (filter === 'active' && item.is_answered) return false;
    if (filter === 'answered' && !item.is_answered) return false;

    if (!normalizedQuery) return true;

    const haystack = [
      item.title,
      item.details ?? '',
      item.linked_passage ?? '',
      item.testimony ?? '',
    ]
      .map((part) => normalizeSearchText(part))
      .join(' ');

    return haystack.includes(normalizedQuery);
  });

  return [...filtered].sort((a, b) => {
    if (filter === 'all' && a.is_answered !== b.is_answered) {
      return a.is_answered ? 1 : -1;
    }

    if (a.is_answered && b.is_answered) {
      const aDate = a.answered_at ?? a.created_at;
      const bDate = b.answered_at ?? b.created_at;
      const cmp = compareIsoTimestampsDesc(aDate, bDate);
      if (cmp !== 0) return cmp;
    }

    return compareIsoTimestampsDesc(a.created_at, b.created_at);
  });
}

/**
 * Parsea una hora en formato "HH:MM" o "HH:MM:SS" (PostgreSQL `time`) a `{ hour, minute }`.
 */
export function parseReminderTime(value?: string | null): ParsedReminderTime | null {
  if (!value) return null;
  const match = value.trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return null;

  return {
    hour: Number.parseInt(match[1], 10),
    minute: Number.parseInt(match[2], 10),
  };
}

/**
 * Formatea `{ hour, minute }` en formato 24h "HH:MM".
 */
export function formatReminderTime(hour: number, minute: number): string {
  const normalizedMinutes = ((hour * 60 + minute) % 1440 + 1440) % 1440;
  const h = Math.floor(normalizedMinutes / 60);
  const m = normalizedMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Desplaza una hora "HH:MM" en `deltaMinutes` (p. ej. +15 o -15) haciendo wrap de 24h.
 */
export function shiftReminderTime(value: string, deltaMinutes: number): string {
  const parsed = parseReminderTime(value) ?? { hour: 7, minute: 0 };
  return formatReminderTime(parsed.hour, parsed.minute + deltaMinutes);
}

/**
 * Devuelve una representación legible (p. ej. "7:00 a. m." o "9:30 p. m.").
 */
export function formatReminderTimeDisplay(value?: string | null): string {
  const parsed = parseReminderTime(value);
  if (!parsed) return 'Sin horario';

  const period = parsed.hour >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  const minuteStr = String(parsed.minute).padStart(2, '0');
  return `${hour12}:${minuteStr} ${period}`;
}
