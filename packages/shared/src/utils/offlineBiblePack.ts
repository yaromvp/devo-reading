import { BIBLE_BOOK_MAP, BIBLE_BOOKS } from '../data/bibleCanon';
import {
  isBollsCopyrightBlockMessage,
  parseHelloAoChapterResponse,
  sanitizeBollsVerseHtml,
  type ActiveBibleTranslationCode,
  type BibleChapterContent,
  type BibleTranslationOption,
  type BibleVerse,
  type HelloAoChapterPayload,
} from './bibleReader';

/**
 * Representación compacta de un versículo dentro de un paquete offline:
 * `[numero, texto]` o `[numero, texto, subtitulo]`.
 */
export type CompactOfflineVerse = [number, string] | [number, string, string];

export interface OfflineBiblePack {
  version: 1;
  code: ActiveBibleTranslationCode;
  books: Record<string, Record<string, CompactOfflineVerse[]>>;
}

export interface BollsBulkVerseRow {
  book: number;
  chapter: number;
  verse: number;
  text: string;
}

export interface HelloAoCompletePayload {
  books?: Array<{
    id?: string;
    order?: number;
    chapters?: HelloAoChapterPayload[];
  }>;
}

const BOOK_BY_ORDER = new Map(BIBLE_BOOKS.map((book) => [book.order, book]));

/**
 * URL de descarga completa en un solo archivo para cualquier traducción activa.
 */
export function getBulkDownloadUrlForTranslation(translation: BibleTranslationOption): string {
  if (translation.provider === 'bolls') {
    return `https://bolls.life/static/translations/${encodeURIComponent(translation.remoteId)}.json`;
  }
  return `https://bible.helloao.org/api/${encodeURIComponent(translation.remoteId)}/complete.json`;
}

/**
 * Convierte el arreglo bulk de Bolls.life (`static/translations/{id}.json`)
 * al formato compacto `OfflineBiblePack`.
 */
export function buildOfflinePackFromBollsBulk(
  rawVerses: BollsBulkVerseRow[],
  translation: BibleTranslationOption
): { pack: OfflineBiblePack | null; error: string | null } {
  if (!Array.isArray(rawVerses) || rawVerses.length === 0) {
    return {
      pack: null,
      error: `La descarga de ${translation.shortName} llegó vacía.`,
    };
  }

  const books: Record<string, Record<string, CompactOfflineVerse[]>> = {};
  let validVerseCount = 0;

  for (const row of rawVerses) {
    if (!row || !Number.isInteger(row.book) || !Number.isInteger(row.chapter) || !Number.isInteger(row.verse)) {
      continue;
    }
    if (row.chapter < 1 || row.verse < 1) continue;

    const bookMeta = BOOK_BY_ORDER.get(row.book);
    if (!bookMeta || row.chapter > bookMeta.chapters) continue;

    const rawText = String(row.text ?? '');
    if (isBollsCopyrightBlockMessage(rawText)) {
      return {
        pack: null,
        error: `La traducción ${translation.shortName} no está disponible para descarga en este momento.`,
      };
    }

    const cleaned = sanitizeBollsVerseHtml(rawText);
    if (!cleaned.text) continue;

    let bookChapters = books[bookMeta.code];
    if (!bookChapters) {
      bookChapters = {};
      books[bookMeta.code] = bookChapters;
    }

    const chapterKey = String(row.chapter);
    let chapterVerses = bookChapters[chapterKey];
    if (!chapterVerses) {
      chapterVerses = [];
      bookChapters[chapterKey] = chapterVerses;
    }

    chapterVerses.push(
      cleaned.heading ? [row.verse, cleaned.text, cleaned.heading] : [row.verse, cleaned.text]
    );
    validVerseCount += 1;
  }

  if (validVerseCount === 0) {
    return {
      pack: null,
      error: `No se pudieron procesar versículos válidos para ${translation.shortName}.`,
    };
  }

  // Asegurar orden ascendente por número de versículo en cada capítulo
  for (const bookChapters of Object.values(books)) {
    for (const chapterVerses of Object.values(bookChapters)) {
      chapterVerses.sort((a, b) => a[0] - b[0]);
    }
  }

  return {
    pack: {
      version: 1,
      code: translation.code,
      books,
    },
    error: null,
  };
}

/**
 * Convierte el payload `complete.json` de Free Use Bible API (`bible.helloao.org`)
 * al formato compacto `OfflineBiblePack`.
 */
export function buildOfflinePackFromHelloAoComplete(
  payload: HelloAoCompletePayload,
  translation: BibleTranslationOption
): { pack: OfflineBiblePack | null; error: string | null } {
  const rawBooks = payload?.books;
  if (!Array.isArray(rawBooks) || rawBooks.length === 0) {
    return {
      pack: null,
      error: `La descarga de ${translation.shortName} llegó vacía.`,
    };
  }

  const books: Record<string, Record<string, CompactOfflineVerse[]>> = {};
  let validChapterCount = 0;

  for (const rawBook of rawBooks) {
    const bookMeta =
      (rawBook.id ? BIBLE_BOOK_MAP.get(rawBook.id.toUpperCase()) : undefined) ??
      (typeof rawBook.order === 'number' ? BOOK_BY_ORDER.get(rawBook.order) : undefined);

    if (!bookMeta || !Array.isArray(rawBook.chapters)) continue;

    const bookChapters: Record<string, CompactOfflineVerse[]> = {};

    for (const chPayload of rawBook.chapters) {
      const chNum = chPayload?.chapter?.number;
      if (!Number.isInteger(chNum) || !chNum || chNum < 1 || chNum > bookMeta.chapters) {
        continue;
      }

      const parsed = parseHelloAoChapterResponse(chPayload, {
        translation,
        bookCode: bookMeta.code,
        chapter: chNum,
      });

      if (!parsed.content || parsed.content.verses.length === 0) continue;

      bookChapters[String(chNum)] = parsed.content.verses.map((v) =>
        v.heading ? [v.number, v.text, v.heading] : [v.number, v.text]
      );
      validChapterCount += 1;
    }

    if (Object.keys(bookChapters).length > 0) {
      books[bookMeta.code] = bookChapters;
    }
  }

  if (validChapterCount === 0) {
    return {
      pack: null,
      error: `No se pudieron procesar capítulos válidos para ${translation.shortName}.`,
    };
  }

  return {
    pack: {
      version: 1,
      code: translation.code,
      books,
    },
    error: null,
  };
}

/**
 * Extrae en O(1) un capítulo completo desde un `OfflineBiblePack` en memoria.
 */
export function extractChapterFromOfflinePack(
  pack: OfflineBiblePack | null | undefined,
  translation: BibleTranslationOption,
  bookCode: string,
  chapter: number
): BibleChapterContent | null {
  if (!pack || pack.version !== 1 || pack.code !== translation.code || !pack.books) return null;
  const book = BIBLE_BOOK_MAP.get(bookCode);
  if (!book) return null;

  const compactVerses = pack.books[book.code]?.[String(chapter)];
  if (!Array.isArray(compactVerses) || compactVerses.length === 0) {
    return null;
  }

  const verses: BibleVerse[] = compactVerses.map((entry) => ({
    number: entry[0],
    text: entry[1],
    heading: entry[2] ?? null,
  }));

  return {
    translationCode: translation.code,
    translationShortName: translation.shortName,
    translationFullName: translation.fullName,
    provider: translation.provider,
    licenseLabel: translation.licenseLabel,
    bookCode: book.code,
    bookName: book.name,
    chapter,
    verses,
    fetchedAt: 'offline-pack',
  };
}
