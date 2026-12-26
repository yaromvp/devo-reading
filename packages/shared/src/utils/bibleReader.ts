import { BIBLE_BOOK_MAP, BIBLE_BOOKS } from '../data/bibleCanon';
import { formatChapterNumbersSummary } from './bible';

export type BibleProviderId = 'bolls' | 'helloao';

export type ActiveBibleTranslationCode =
  | 'RVR1960'
  | 'NTV'
  | 'LBLA'
  | 'PDT'
  | 'NBV'
  | 'RV1909'
  | 'VBL';

export interface BibleTranslationOption {
  code: ActiveBibleTranslationCode;
  shortName: string;
  fullName: string;
  provider: BibleProviderId;
  remoteId: string;
  licenseLabel: string;
  isOpenLicense: boolean;
}

export interface BibleVerse {
  number: number;
  text: string;
  heading?: string | null;
}

export interface BibleChapterContent {
  translationCode: ActiveBibleTranslationCode;
  translationShortName: string;
  translationFullName: string;
  provider: BibleProviderId;
  licenseLabel: string;
  bookCode: string;
  bookName: string;
  chapter: number;
  verses: BibleVerse[];
  fetchedAt: string;
}

export interface ResolvedBibleTranslation {
  translation: BibleTranslationOption;
  fallbackNotice: string | null;
}

export interface AdjacentChapterRef {
  bookCode: string;
  bookName: string;
  chapter: number;
}

/**
 * Catálogo activo de traducciones bíblicas en español (arquitectura híbrida):
 * - Bolls.life: RVR1960, NTV, LBLA, PDT
 * - Free Use Bible API (bible.helloao.org, licencia abierta): NBV, RV1909, VBL
 */
export const ACTIVE_BIBLE_TRANSLATIONS: readonly BibleTranslationOption[] = [
  {
    code: 'RVR1960',
    shortName: 'RVR1960',
    fullName: 'Reina-Valera 1960',
    provider: 'bolls',
    remoteId: 'RV1960',
    licenseLabel: 'Reina-Valera 1960 · vía Bolls.life',
    isOpenLicense: false,
  },
  {
    code: 'NTV',
    shortName: 'NTV',
    fullName: 'Nueva Traducción Viviente',
    provider: 'bolls',
    remoteId: 'NTV',
    licenseLabel: 'Nueva Traducción Viviente · vía Bolls.life',
    isOpenLicense: false,
  },
  {
    code: 'LBLA',
    shortName: 'LBLA',
    fullName: 'La Biblia de las Américas',
    provider: 'bolls',
    remoteId: 'LBLA',
    licenseLabel: 'La Biblia de las Américas · vía Bolls.life',
    isOpenLicense: false,
  },
  {
    code: 'PDT',
    shortName: 'PDT',
    fullName: 'Palabra de Dios para Todos',
    provider: 'bolls',
    remoteId: 'PDT',
    licenseLabel: 'Palabra de Dios para Todos · vía Bolls.life',
    isOpenLicense: false,
  },
  {
    code: 'NBV',
    shortName: 'NBV',
    fullName: 'Biblica® Open Nueva Biblia Viva',
    provider: 'helloao',
    remoteId: 'spa_onbv',
    licenseLabel: 'CC BY-SA 4.0 · Biblica® Open (Free Use Bible API)',
    isOpenLicense: true,
  },
  {
    code: 'RV1909',
    shortName: 'RV1909',
    fullName: 'Reina-Valera 1909',
    provider: 'helloao',
    remoteId: 'spa_r09',
    licenseLabel: 'Dominio Público · Free Use Bible API',
    isOpenLicense: true,
  },
  {
    code: 'VBL',
    shortName: 'VBL',
    fullName: 'Versión Biblia Libre',
    provider: 'helloao',
    remoteId: 'spa_vbl',
    licenseLabel: 'CC BY-SA 4.0 · Versión Biblia Libre (Free Use Bible API)',
    isOpenLicense: true,
  },
] as const;

export const ACTIVE_BIBLE_TRANSLATION_CODES: readonly ActiveBibleTranslationCode[] =
  ACTIVE_BIBLE_TRANSLATIONS.map((item) => item.code);

export const DEFAULT_BIBLE_TRANSLATION_CODE: ActiveBibleTranslationCode = 'RVR1960';

const TRANSLATION_BY_CODE = new Map<string, BibleTranslationOption>(
  ACTIVE_BIBLE_TRANSLATIONS.map((item) => [item.code.toUpperCase(), item])
);

const TRANSLATION_ALIASES: Record<string, ActiveBibleTranslationCode> = {
  RV1960: 'RVR1960',
  RVR60: 'RVR1960',
  SPA_R09: 'RV1909',
  R09: 'RV1909',
  SPA_ONBV: 'NBV',
  ONBV: 'NBV',
  SPA_VBL: 'VBL',
};

export function getBibleTranslationOption(
  code?: string | null
): BibleTranslationOption | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  const aliased = TRANSLATION_ALIASES[upper] ?? upper;
  return TRANSLATION_BY_CODE.get(aliased) ?? null;
}

/**
 * Resuelve la traducción preferida del usuario a una traducción activa del lector.
 * Si un perfil existente tenía guardada `NVI` o `DHH` (u otro código heredado),
 * hace fallback elegante a `RVR1960` devolviendo un aviso claro para la UI.
 */
export function resolveReadableTranslation(
  preferredCode?: string | null
): ResolvedBibleTranslation {
  const defaultOption = TRANSLATION_BY_CODE.get(DEFAULT_BIBLE_TRANSLATION_CODE)!;
  if (!preferredCode || !preferredCode.trim()) {
    return { translation: defaultOption, fallbackNotice: null };
  }

  const normalized = preferredCode.trim().toUpperCase();
  const matched = getBibleTranslationOption(normalized);
  if (matched) {
    return { translation: matched, fallbackNotice: null };
  }

  if (normalized === 'NVI') {
    return {
      translation: defaultOption,
      fallbackNotice:
        'La traducción NVI no está disponible por restricciones editoriales. Mostrando RVR1960 (puedes cambiar a NTV, LBLA o NBV desde la barra superior).',
    };
  }

  if (normalized === 'DHH') {
    return {
      translation: defaultOption,
      fallbackNotice:
        'La traducción DHH no está disponible en el lector integrado. Mostrando RVR1960.',
    };
  }

  return {
    translation: defaultOption,
    fallbackNotice: `La traducción "${preferredCode.trim()}" no está disponible en el lector. Mostrando RVR1960.`,
  };
}

const SPANISH_HTML_ENTITIES: Record<string, string> = {
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  Uuml: 'Ü',
  iquest: '¿',
  iexcl: '¡',
};

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (full, hex, dec, name) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16);
      return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10);
      return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (name) {
      if (Object.prototype.hasOwnProperty.call(SPANISH_HTML_ENTITIES, name)) {
        return SPANISH_HTML_ENTITIES[name];
      }
      const lower = name.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lower)) {
        return NAMED_HTML_ENTITIES[lower];
      }
      return full;
    }
    return full;
  });
}

/**
 * Detecta si Bolls.life devolvió un mensaje de bloqueo por derechos de autor en vez del texto bíblico.
 */
export function isBollsCopyrightBlockMessage(rawText: string): boolean {
  return (
    /Biblica,\s*Inc\./i.test(rawText) ||
    /bolls\.life\s+se\s+desarrolla/i.test(rawText) ||
    /prohibited\s+me\s+from\s+using/i.test(rawText)
  );
}

/**
 * Limpia el HTML ligero de Bolls.life (`<br>`, `<i>`, `<p>`, `<S>...</S>`) y extrae
 * subtítulos centrados opcionales (comunes en traducciones como PDT).
 */
export function sanitizeBollsVerseHtml(rawHtml: string): {
  text: string;
  heading: string | null;
} {
  let working = rawHtml.trim();
  // Eliminar comillas simples envolventes anómalas que aparecen en algunos versículos de PDT
  if (working.startsWith("'") && working.includes('<p')) {
    working = working.slice(1).trim();
  }

  let heading: string | null = null;

  // Extraer encabezado centrado inicial tipo `<p align='center'><b><i>...</i></b></p>`
  const headingMatch = working.match(
    /^<p[^>]*align=['"]?center['"]?[^>]*>([\s\S]*?)<\/p>/i
  );
  if (headingMatch) {
    const rawHeading = decodeHtmlEntities(headingMatch[1].replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (rawHeading) {
      heading = rawHeading;
    }
    working = working.slice(headingMatch[0].length).trim();
  }

  // Eliminar etiquetas de concordancia Strong `<S>1234</S>`
  working = working.replace(/<S>[\s\S]*?<\/S>/gi, '');

  // Convertir saltos de línea HTML en saltos reales
  working = working
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n');

  // Quitar resto de etiquetas HTML
  working = working.replace(/<[^>]+>/g, '');

  // Decodificar entidades HTML y limpiar marcadores tipográficos sueltos (p. ej. `•` en LBLA)
  working = decodeHtmlEntities(working)
    .replace(/\s*•\s*/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return { text: working, heading };
}

export interface BollsRawVerse {
  pk?: number;
  verse: number;
  text: string;
}

export function parseBollsChapterResponse(
  rawVerses: BollsRawVerse[],
  meta: {
    translation: BibleTranslationOption;
    bookCode: string;
    chapter: number;
    fetchedAt?: string;
  }
): { content: BibleChapterContent | null; error: string | null } {
  const book = BIBLE_BOOK_MAP.get(meta.bookCode);
  if (!book) {
    return { content: null, error: 'Libro bíblico no reconocido.' };
  }

  if (!Array.isArray(rawVerses) || rawVerses.length === 0) {
    return {
      content: null,
      error: `No se encontró texto para ${book.name} ${meta.chapter} en ${meta.translation.shortName}.`,
    };
  }

  if (rawVerses.some((item) => typeof item.text === 'string' && isBollsCopyrightBlockMessage(item.text))) {
    return {
      content: null,
      error: `La traducción ${meta.translation.shortName} no está disponible temporalmente por derechos editoriales. Prueba otra traducción.`,
    };
  }

  const verses: BibleVerse[] = [];
  for (const item of rawVerses) {
    if (!Number.isInteger(item.verse) || item.verse < 1) continue;
    const cleaned = sanitizeBollsVerseHtml(String(item.text ?? ''));
    if (!cleaned.text) continue;
    verses.push({
      number: item.verse,
      text: cleaned.text,
      heading: cleaned.heading,
    });
  }

  verses.sort((a, b) => a.number - b.number);

  if (verses.length === 0) {
    return {
      content: null,
      error: `No se pudieron interpretar los versículos de ${book.name} ${meta.chapter}.`,
    };
  }

  return {
    content: {
      translationCode: meta.translation.code,
      translationShortName: meta.translation.shortName,
      translationFullName: meta.translation.fullName,
      provider: meta.translation.provider,
      licenseLabel: meta.translation.licenseLabel,
      bookCode: book.code,
      bookName: book.name,
      chapter: meta.chapter,
      verses,
      fetchedAt: meta.fetchedAt ?? new Date().toISOString(),
    },
    error: null,
  };
}

interface HelloAoContentNode {
  type?: string;
  number?: number;
  content?: Array<
    | string
    | {
        text?: string;
        lineBreak?: boolean;
        noteId?: number;
        heading?: string;
      }
  >;
}

export interface HelloAoChapterPayload {
  chapter?: {
    number?: number;
    content?: HelloAoContentNode[];
  };
}

function extractHelloAoTextParts(
  parts: HelloAoContentNode['content']
): string {
  if (!Array.isArray(parts)) return '';

  const chunks: string[] = [];
  for (const part of parts) {
    if (typeof part === 'string') {
      chunks.push(part);
    } else if (part && typeof part === 'object') {
      if (part.lineBreak) {
        chunks.push('\n');
      } else if (typeof part.text === 'string') {
        chunks.push(part.text);
      }
    }
  }

  return chunks
    .join(' ')
    .replace(/[ \t]+([,.;:!?»”’)])/g, '$1')
    .replace(/([«“‘¡¿(])[ \t]+/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function parseHelloAoChapterResponse(
  payload: HelloAoChapterPayload,
  meta: {
    translation: BibleTranslationOption;
    bookCode: string;
    chapter: number;
    fetchedAt?: string;
  }
): { content: BibleChapterContent | null; error: string | null } {
  const book = BIBLE_BOOK_MAP.get(meta.bookCode);
  if (!book) {
    return { content: null, error: 'Libro bíblico no reconocido.' };
  }

  const nodes = payload?.chapter?.content;
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return {
      content: null,
      error: `No se encontró texto para ${book.name} ${meta.chapter} en ${meta.translation.shortName}.`,
    };
  }

  const verses: BibleVerse[] = [];
  let pendingHeading: string | null = null;

  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;

    if (node.type === 'heading' || node.type === 'hebrew_subtitle') {
      const headingText = extractHelloAoTextParts(node.content);
      if (headingText) {
        pendingHeading = pendingHeading ? `${pendingHeading} — ${headingText}` : headingText;
      }
      continue;
    }

    if (node.type === 'verse' && typeof node.number === 'number' && node.number >= 1) {
      const text = extractHelloAoTextParts(node.content);
      if (!text) continue;
      verses.push({
        number: node.number,
        text,
        heading: pendingHeading,
      });
      pendingHeading = null;
    }
  }

  verses.sort((a, b) => a.number - b.number);

  if (verses.length === 0) {
    return {
      content: null,
      error: `No se pudieron leer los versículos de ${book.name} ${meta.chapter}.`,
    };
  }

  return {
    content: {
      translationCode: meta.translation.code,
      translationShortName: meta.translation.shortName,
      translationFullName: meta.translation.fullName,
      provider: meta.translation.provider,
      licenseLabel: meta.translation.licenseLabel,
      bookCode: book.code,
      bookName: book.name,
      chapter: meta.chapter,
      verses,
      fetchedAt: meta.fetchedAt ?? new Date().toISOString(),
    },
    error: null,
  };
}

/**
 * Calcula el capítulo anterior o siguiente navegando de forma continua a través de los 66 libros.
 */
export function getAdjacentChapter(
  bookCode: string,
  chapter: number,
  direction: 'prev' | 'next'
): AdjacentChapterRef | null {
  const currentBook = BIBLE_BOOK_MAP.get(bookCode);
  if (!currentBook) return null;
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > currentBook.chapters) return null;

  const bookIndex = currentBook.order - 1;
  if (BIBLE_BOOKS[bookIndex]?.code !== currentBook.code) return null;

  if (direction === 'prev') {
    if (chapter > 1) {
      return {
        bookCode: currentBook.code,
        bookName: currentBook.name,
        chapter: chapter - 1,
      };
    }
    const prevBook = BIBLE_BOOKS[bookIndex - 1];
    if (!prevBook) return null;
    return {
      bookCode: prevBook.code,
      bookName: prevBook.name,
      chapter: prevBook.chapters,
    };
  }

  if (chapter < currentBook.chapters) {
    return {
      bookCode: currentBook.code,
      bookName: currentBook.name,
      chapter: chapter + 1,
    };
  }

  const nextBook = BIBLE_BOOKS[bookIndex + 1];
  if (!nextBook) return null;
  return {
    bookCode: nextBook.code,
    bookName: nextBook.name,
    chapter: 1,
  };
}

/**
 * Formatea una referencia compacta para los versículos seleccionados (p. ej. "Salmos 23:1–3").
 */
export function formatSelectedVersesReference(
  bookName: string,
  chapter: number,
  verseNumbers: number[]
): string {
  const summary = formatChapterNumbersSummary(verseNumbers);
  if (!summary) return `${bookName} ${chapter}`;
  return `${bookName} ${chapter}:${summary}`;
}

/**
 * Formatea uno o varios versículos seleccionados como cita lista para copiar o pegar en Diario SOAP.
 */
export function formatVerseSelectionQuote(
  bookName: string,
  chapter: number,
  selectedVerses: BibleVerse[],
  translationShortName?: string
): string {
  if (selectedVerses.length === 0) return '';

  const sorted = [...selectedVerses].sort((a, b) => a.number - b.number);
  const ref = formatSelectedVersesReference(
    bookName,
    chapter,
    sorted.map((v) => v.number)
  );
  const versionSuffix = translationShortName ? ` (${translationShortName})` : '';

  if (sorted.length === 1) {
    const cleanText = sorted[0].text.replace(/\s*\n\s*/g, ' ').trim();
    return `“${cleanText}” — ${ref}${versionSuffix}`;
  }

  const joined = sorted
    .map((v) => `${v.number} ${v.text.replace(/\s*\n\s*/g, ' ').trim()}`)
    .join(' ');
  return `“${joined}” — ${ref}${versionSuffix}`;
}
