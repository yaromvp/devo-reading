import { BIBLE_BOOKS, BIBLE_BOOK_MAP } from '../data/bibleCanon';
import type { PlanCategory } from '../types/database';
import type {
  PlanDayDraft,
  PlanDraftStats,
  PlanGeneratorApplyMode,
  PlanGeneratorDistributionMode,
  PlanGeneratorPresetId,
  PlanGeneratorScope,
  PlanImportMeta,
  PlanImportParseResult,
  PlanMetadataDraft,
  PlanPortionDraft,
  PlanValidationIssue,
} from '../types/views';
import {
  getChapterVerseCount,
  MAX_BIBLE_CHAPTER_VERSES,
  normalizeSearchText,
} from './bible';
import { formatPlanPortionLabel } from './plans';

const VALID_PLAN_CATEGORIES: ReadonlySet<PlanCategory> = new Set([
  'yearly',
  'chronological',
  'thematic',
  'book_study',
  'seasonal',
  'church',
]);

let tempIdCounter = 0;

export function createPlanTempId(prefix = 'tmp'): string {
  tempIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${tempIdCounter.toString(36)}`;
}

export interface PlanGeneratorPresetOption {
  id: PlanGeneratorPresetId;
  label: string;
  description: string;
  startBookCode: string;
  endBookCode: string;
  suggestedDays: number;
}

export const PLAN_GENERATOR_PRESETS: readonly PlanGeneratorPresetOption[] = [
  {
    id: 'whole_bible',
    label: 'Toda la Biblia (66 libros)',
    description: 'Génesis a Apocalipsis — 1,189 capítulos',
    startBookCode: 'GEN',
    endBookCode: 'REV',
    suggestedDays: 365,
  },
  {
    id: 'old_testament',
    label: 'Antiguo Testamento (39 libros)',
    description: 'Génesis a Malaquías — 929 capítulos',
    startBookCode: 'GEN',
    endBookCode: 'MAL',
    suggestedDays: 270,
  },
  {
    id: 'new_testament',
    label: 'Nuevo Testamento (27 libros)',
    description: 'Mateo a Apocalipsis — 260 capítulos',
    startBookCode: 'MAT',
    endBookCode: 'REV',
    suggestedDays: 90,
  },
  {
    id: 'gospels',
    label: 'Los Cuatro Evangelios',
    description: 'Mateo, Marcos, Lucas y Juan — 89 capítulos',
    startBookCode: 'MAT',
    endBookCode: 'JHN',
    suggestedDays: 30,
  },
  {
    id: 'psalms',
    label: 'Salmos completos',
    description: 'Salmos 1–150 — 150 capítulos',
    startBookCode: 'PSA',
    endBookCode: 'PSA',
    suggestedDays: 30,
  },
  {
    id: 'proverbs',
    label: 'Proverbios en un mes',
    description: 'Proverbios 1–31 — 31 capítulos',
    startBookCode: 'PRO',
    endBookCode: 'PRO',
    suggestedDays: 31,
  },
  {
    id: 'pauline_epistles',
    label: 'Epístolas Paulinas',
    description: 'Romanos a Filemón — 87 capítulos',
    startBookCode: 'ROM',
    endBookCode: 'PHM',
    suggestedDays: 30,
  },
];

const EXTRA_BOOK_ALIASES: Record<string, string> = {
  // Español común / variantes
  genesis: 'GEN',
  exodo: 'EXO',
  levitico: 'LEV',
  numeros: 'NUM',
  deuteronomio: 'DEU',
  josue: 'JOS',
  jueces: 'JDG',
  rut: 'RUT',
  '1samuel': '1SA',
  '2samuel': '2SA',
  '1reyes': '1KI',
  '2reyes': '2KI',
  '1cronicas': '1CH',
  '2cronicas': '2CH',
  esdras: 'EZR',
  nehemias: 'NEH',
  ester: 'EST',
  job: 'JOB',
  salmo: 'PSA',
  salmos: 'PSA',
  proverbio: 'PRO',
  proverbios: 'PRO',
  eclesiastes: 'ECC',
  cantares: 'SNG',
  'cantar de los cantares': 'SNG',
  cantar: 'SNG',
  isaias: 'ISA',
  jeremias: 'JER',
  lamentaciones: 'LAM',
  ezequiel: 'EZK',
  daniel: 'DAN',
  oseas: 'HOS',
  joel: 'JOL',
  amos: 'AMO',
  abdias: 'OBA',
  jonas: 'JON',
  miqueas: 'MIC',
  nahum: 'NAM',
  habacuc: 'HAB',
  sofonias: 'ZEP',
  hageo: 'HAG',
  zacarias: 'ZEC',
  malaquias: 'MAL',
  mateo: 'MAT',
  marcos: 'MRK',
  lucas: 'LUK',
  juan: 'JHN',
  hechos: 'ACT',
  'hechos de los apostoles': 'ACT',
  romanos: 'ROM',
  '1corintios': '1CO',
  '2corintios': '2CO',
  galatas: 'GAL',
  efesios: 'EPH',
  filipenses: 'PHP',
  colosenses: 'COL',
  '1tesalonicenses': '1TH',
  '2tesalonicenses': '2TH',
  '1timoteo': '1TI',
  '2timoteo': '2TI',
  tito: 'TIT',
  filemon: 'PHM',
  hebreos: 'HEB',
  santiago: 'JAS',
  '1pedro': '1PE',
  '2pedro': '2PE',
  '1juan': '1JN',
  '2juan': '2JN',
  '3juan': '3JN',
  judas: 'JUD',
  apocalipsis: 'REV',
  // Inglés común
  exodus: 'EXO',
  leviticus: 'LEV',
  numbers: 'NUM',
  deuteronomy: 'DEU',
  joshua: 'JOS',
  judges: 'JDG',
  ruth: 'RUT',
  '1 kings': '1KI',
  '2 kings': '2KI',
  '1 chronicles': '1CH',
  '2 chronicles': '2CH',
  ezra: 'EZR',
  nehemiah: 'NEH',
  esther: 'EST',
  psalm: 'PSA',
  psalms: 'PSA',
  proverbs: 'PRO',
  ecclesiastes: 'ECC',
  'song of solomon': 'SNG',
  'song of songs': 'SNG',
  isaiah: 'ISA',
  jeremiah: 'JER',
  lamentations: 'LAM',
  ezekiel: 'EZK',
  hosea: 'HOS',
  obadiah: 'OBA',
  jonah: 'JON',
  micah: 'MIC',
  habakkuk: 'HAB',
  zephaniah: 'ZEP',
  haggai: 'HAG',
  zechariah: 'ZEC',
  malachi: 'MAL',
  matthew: 'MAT',
  mark: 'MRK',
  luke: 'LUK',
  john: 'JHN',
  acts: 'ACT',
  romans: 'ROM',
  '1 corinthians': '1CO',
  '2 corinthians': '2CO',
  galatians: 'GAL',
  ephesians: 'EPH',
  philippians: 'PHP',
  colossians: 'COL',
  '1 thessalonians': '1TH',
  '2 thessalonians': '2TH',
  '1 timothy': '1TI',
  '2 timothy': '2TI',
  titus: 'TIT',
  philemon: 'PHM',
  hebrews: 'HEB',
  james: 'JAS',
  '1 peter': '1PE',
  '2 peter': '2PE',
  '1 john': '1JN',
  '2 john': '2JN',
  '3 john': '3JN',
  jude: 'JUD',
  revelation: 'REV',
};

const NORMALIZED_BOOK_LOOKUP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const book of BIBLE_BOOKS) {
    const codeKey = normalizeSearchText(book.code);
    const nameKey = normalizeSearchText(book.name);
    const shortKey = normalizeSearchText(book.shortName);
    map.set(codeKey, book.code);
    map.set(nameKey, book.code);
    map.set(nameKey.replace(/\s+/g, ''), book.code);
    map.set(shortKey, book.code);
    map.set(shortKey.replace(/\s+/g, ''), book.code);
  }
  for (const [alias, code] of Object.entries(EXTRA_BOOK_ALIASES)) {
    const norm = normalizeSearchText(alias);
    map.set(norm, code);
    map.set(norm.replace(/\s+/g, ''), code);
  }
  return map;
})();

/**
 * Resuelve un código o nombre de libro bíblico (código canónico, nombre en español con/sin tildes,
 * abreviatura o nombre en inglés) al código oficial de 3 caracteres (`GEN`, `PRO`, `1CO`, etc.).
 */
export function resolveBibleBookCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (BIBLE_BOOK_MAP.has(upper)) {
    return upper;
  }

  const normalized = normalizeSearchText(trimmed).replace(/\./g, '');
  const exact = NORMALIZED_BOOK_LOOKUP.get(normalized);
  if (exact) return exact;

  const compact = normalized.replace(/\s+/g, '');
  return NORMALIZED_BOOK_LOOKUP.get(compact) ?? null;
}

export interface ChapterRef {
  book_code: string;
  chapter: number;
}

/**
 * Construye la secuencia ordenada de capítulos a partir de un preajuste, un libro/rango o un rango canónico de libros.
 */
export function buildChapterSequenceFromSelection(scope: PlanGeneratorScope): ChapterRef[] {
  if (scope.kind === 'single_book') {
    const book = BIBLE_BOOK_MAP.get(scope.bookCode);
    if (!book) return [];
    const rawStart = Math.floor(scope.startChapter);
    const rawEnd = Math.floor(scope.endChapter);
    const from = Math.max(1, Math.min(book.chapters, Math.min(rawStart, rawEnd)));
    const to = Math.max(from, Math.min(book.chapters, Math.max(rawStart, rawEnd)));
    const result: ChapterRef[] = [];
    for (let ch = from; ch <= to; ch++) {
      result.push({ book_code: book.code, chapter: ch });
    }
    return result;
  }

  let startBookCode: string;
  let endBookCode: string;

  if (scope.kind === 'preset') {
    const preset = PLAN_GENERATOR_PRESETS.find((item) => item.id === scope.presetId);
    if (!preset) return [];
    startBookCode = preset.startBookCode;
    endBookCode = preset.endBookCode;
  } else {
    startBookCode = scope.startBookCode;
    endBookCode = scope.endBookCode;
  }

  const startBook = BIBLE_BOOK_MAP.get(startBookCode);
  const endBook = BIBLE_BOOK_MAP.get(endBookCode);
  if (!startBook || !endBook) return [];

  const fromIdx = Math.min(startBook.order - 1, endBook.order - 1);
  const toIdx = Math.max(startBook.order - 1, endBook.order - 1);
  const chapters: ChapterRef[] = [];

  for (let i = fromIdx; i <= toIdx; i++) {
    const book = BIBLE_BOOKS[i];
    for (let ch = 1; ch <= book.chapters; ch++) {
      chapters.push({ book_code: book.code, chapter: ch });
    }
  }

  return chapters;
}

/**
 * Compacta una lista ordenada de `{ book_code, chapter }` en porciones contiguas por libro.
 */
function compactChapterRefsToPortions(refs: ChapterRef[]): PlanPortionDraft[] {
  if (refs.length === 0) return [];

  const portions: PlanPortionDraft[] = [];
  let currentBook = refs[0].book_code;
  let rangeStart = refs[0].chapter;
  let rangeEnd = refs[0].chapter;

  for (let i = 1; i < refs.length; i++) {
    const item = refs[i];
    if (item.book_code === currentBook && item.chapter === rangeEnd + 1) {
      rangeEnd = item.chapter;
    } else {
      portions.push({
        tempId: createPlanTempId('por'),
        book_code: currentBook,
        start_chapter: rangeStart,
        end_chapter: rangeEnd,
        start_verse: null,
        end_verse: null,
      });
      currentBook = item.book_code;
      rangeStart = item.chapter;
      rangeEnd = item.chapter;
    }
  }

  portions.push({
    tempId: createPlanTempId('por'),
    book_code: currentBook,
    start_chapter: rangeStart,
    end_chapter: rangeEnd,
    start_verse: null,
    end_verse: null,
  });

  return portions;
}

export interface GeneratePlanDaysOptions {
  scope: PlanGeneratorScope;
  distributionMode: PlanGeneratorDistributionMode;
  /** Cantidad de días objetivo cuando `distributionMode === 'by_days'`. */
  targetDays: number;
  /** Capítulos por día cuando `distributionMode === 'by_chapters_per_day'`. */
  chaptersPerDay: number;
  /** Plantilla opcional de título devocional; soporta `{day}` y `{portions}`. */
  devotionalTitleTemplate?: string;
}

/**
 * Genera días y porciones balanceadas para un plan de lectura.
 * - `by_days`: reparte los capítulos sin huecos ni duplicados en `min(targetDays, totalChapters)` días.
 * - `by_chapters_per_day`: agrupa en bloques de `chaptersPerDay` capítulos por día.
 */
export function generatePlanDaysFromSelection(options: GeneratePlanDaysOptions): PlanDayDraft[] {
  const sequence = buildChapterSequenceFromSelection(options.scope);
  if (sequence.length === 0) return [];

  const chunks: ChapterRef[][] = [];

  if (options.distributionMode === 'by_days') {
    const safeDays = Math.max(1, Math.min(sequence.length, Math.floor(options.targetDays || 1)));
    const baseSize = Math.floor(sequence.length / safeDays);
    const remainder = sequence.length % safeDays;

    let cursor = 0;
    for (let dayIdx = 0; dayIdx < safeDays; dayIdx++) {
      // Distribución uniforme tipo Bresenham para repartir los capítulos extra de forma equilibrada
      const prevExtra = Math.floor((dayIdx * remainder) / safeDays);
      const nextExtra = Math.floor(((dayIdx + 1) * remainder) / safeDays);
      const count = baseSize + (nextExtra > prevExtra ? 1 : 0);
      chunks.push(sequence.slice(cursor, cursor + count));
      cursor += count;
    }
  } else {
    const step = Math.max(1, Math.floor(options.chaptersPerDay || 1));
    for (let cursor = 0; cursor < sequence.length; cursor += step) {
      chunks.push(sequence.slice(cursor, cursor + step));
    }
  }

  const template = options.devotionalTitleTemplate?.trim() ?? '';

  return chunks.map((chunk, idx) => {
    const dayNumber = idx + 1;
    const portions = compactChapterRefsToPortions(chunk);
    const portionsLabel = portions.map((p) => formatPlanPortionLabel(p)).join(' • ');
    const devotionalTitle = template
      ? template.replace(/\{day\}/g, String(dayNumber)).replace(/\{portions\}/g, portionsLabel)
      : '';

    return {
      tempId: createPlanTempId('day'),
      day_number: dayNumber,
      devotional_title: devotionalTitle,
      devotional_text: '',
      memory_verse: '',
      portions,
    };
  });
}

/**
 * Renumera todos los días consecutivamente de 1 a N conservando sus IDs y contenido.
 */
export function renumberPlanDays(days: PlanDayDraft[]): PlanDayDraft[] {
  return days.map((day, idx) => ({
    ...day,
    day_number: idx + 1,
  }));
}

/**
 * Combina días generados o importados con los días actuales del editor.
 */
export function mergeGeneratedDays(
  existingDays: PlanDayDraft[],
  generatedDays: PlanDayDraft[],
  applyMode: PlanGeneratorApplyMode
): PlanDayDraft[] {
  if (applyMode === 'replace' || existingDays.length === 0) {
    return renumberPlanDays(generatedDays);
  }

  if (applyMode === 'append') {
    return renumberPlanDays([...existingDays, ...generatedDays]);
  }

  // combine_parallel: agrega las porciones generadas al día correspondiente (1..maxLen)
  const maxLength = Math.max(existingDays.length, generatedDays.length);
  const merged: PlanDayDraft[] = [];

  for (let i = 0; i < maxLength; i++) {
    const existing = existingDays[i];
    const incoming = generatedDays[i];

    if (existing && incoming) {
      merged.push({
        ...existing,
        day_number: i + 1,
        devotional_title: existing.devotional_title || incoming.devotional_title,
        devotional_text: existing.devotional_text || incoming.devotional_text,
        memory_verse: existing.memory_verse || incoming.memory_verse,
        portions: [...existing.portions, ...incoming.portions],
      });
    } else if (existing) {
      merged.push({ ...existing, day_number: i + 1 });
    } else if (incoming) {
      merged.push({ ...incoming, day_number: i + 1 });
    }
  }

  return merged;
}

/**
 * Calcula estadísticas de resumen de un borrador de plan.
 */
export function summarizePlanDraft(days: PlanDayDraft[]): PlanDraftStats {
  let totalPortions = 0;
  let totalChapters = 0;
  let daysWithoutPortions = 0;
  const books = new Set<string>();

  for (const day of days) {
    if (day.portions.length === 0) {
      daysWithoutPortions += 1;
      continue;
    }

    for (const portion of day.portions) {
      totalPortions += 1;
      books.add(portion.book_code);
      const book = BIBLE_BOOK_MAP.get(portion.book_code);
      const maxCh = book?.chapters ?? portion.end_chapter;
      const from = Math.max(1, Math.min(maxCh, portion.start_chapter));
      const to = Math.max(from, Math.min(maxCh, portion.end_chapter));
      totalChapters += to - from + 1;
    }
  }

  const totalDays = days.length;
  const averageChaptersPerDay =
    totalDays > 0 ? Math.round((totalChapters / totalDays) * 10) / 10 : 0;

  return {
    totalDays,
    totalPortions,
    totalChapters,
    uniqueBooksCount: books.size,
    averageChaptersPerDay,
    daysWithoutPortions,
  };
}

/**
 * Valida metadatos, días y porciones de un plan antes de guardar o publicar.
 */
export function validatePlanDraft(
  meta: PlanMetadataDraft,
  days: PlanDayDraft[],
  options?: { forPublish?: boolean }
): PlanValidationIssue[] {
  const issues: PlanValidationIssue[] = [];
  const forPublish = options?.forPublish ?? meta.is_published;

  if (meta.title.trim().length < 3) {
    issues.push({
      level: 'error',
      message: 'El título del plan debe tener al menos 3 caracteres.',
    });
  }

  if (!VALID_PLAN_CATEGORIES.has(meta.category)) {
    issues.push({
      level: 'error',
      message: 'Selecciona una categoría válida para el plan.',
    });
  }

  if (meta.cover_image_url.trim().length > 0) {
    const rawUrl = meta.cover_image_url.trim();
    let isValidHttpUrl = false;
    try {
      const parsed = new URL(rawUrl);
      isValidHttpUrl =
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        Boolean(parsed.hostname);
    } catch {
      isValidHttpUrl = false;
    }
    if (!isValidHttpUrl) {
      issues.push({
        level: 'error',
        message: 'La URL de portada debe ser una dirección válida con http:// o https://.',
      });
    }
  }

  if (days.length === 0) {
    issues.push({
      level: forPublish ? 'error' : 'warning',
      message: forPublish
        ? 'No puedes publicar un plan sin días configurados. Agrega días o usa el generador asistido.'
        : 'Este borrador aún no tiene días configurados. Podrás guardarlo como borrador, pero necesitará al menos 1 día para publicarse.',
    });
    return issues;
  }

  const seenDayNumbers = new Set<number>();

  for (const day of days) {
    if (!Number.isInteger(day.day_number) || day.day_number < 1) {
      issues.push({
        level: 'error',
        dayNumber: day.day_number,
        message: `Número de día inválido (${day.day_number}).`,
      });
    } else if (seenDayNumbers.has(day.day_number)) {
      issues.push({
        level: 'error',
        dayNumber: day.day_number,
        message: `El Día ${day.day_number} está duplicado.`,
      });
    } else {
      seenDayNumbers.add(day.day_number);
    }

    if (day.portions.length === 0) {
      issues.push({
        level: forPublish ? 'error' : 'warning',
        dayNumber: day.day_number,
        message: `El Día ${day.day_number} no tiene porciones bíblicas asignadas.`,
      });
      continue;
    }

    for (let idx = 0; idx < day.portions.length; idx++) {
      const portion = day.portions[idx];
      const book = BIBLE_BOOK_MAP.get(portion.book_code);

      if (!book) {
        issues.push({
          level: 'error',
          dayNumber: day.day_number,
          message: `Día ${day.day_number}, porción #${idx + 1}: código de libro inválido ("${portion.book_code}").`,
        });
        continue;
      }

      if (
        !Number.isInteger(portion.start_chapter) ||
        portion.start_chapter < 1 ||
        portion.start_chapter > book.chapters
      ) {
        issues.push({
          level: 'error',
          dayNumber: day.day_number,
          message: `Día ${day.day_number}: capítulo inicial inválido para ${book.name} (1–${book.chapters}).`,
        });
        continue;
      }

      if (
        !Number.isInteger(portion.end_chapter) ||
        portion.end_chapter < portion.start_chapter ||
        portion.end_chapter > book.chapters
      ) {
        issues.push({
          level: 'error',
          dayNumber: day.day_number,
          message: `Día ${day.day_number}: capítulo final inválido para ${book.name} (${portion.start_chapter}–${book.chapters}).`,
        });
        continue;
      }

      const hasStartVerse = portion.start_verse !== null && portion.start_verse !== undefined;
      const hasEndVerse = portion.end_verse !== null && portion.end_verse !== undefined;

      if (hasStartVerse || hasEndVerse) {
        if (portion.start_chapter !== portion.end_chapter) {
          issues.push({
            level: 'error',
            dayNumber: day.day_number,
            message: `Día ${day.day_number} (${book.name}): el rango de versículos solo aplica cuando el capítulo inicial y final son iguales.`,
          });
          continue;
        }

        if (!hasStartVerse && hasEndVerse) {
          issues.push({
            level: 'error',
            dayNumber: day.day_number,
            message: `Día ${day.day_number} (${book.name} ${portion.start_chapter}): indica el versículo inicial antes del final.`,
          });
          continue;
        }

        const maxVerses =
          getChapterVerseCount(book.code, portion.start_chapter) ?? MAX_BIBLE_CHAPTER_VERSES;
        const startV = portion.start_verse as number;
        if (!Number.isInteger(startV) || startV < 1 || startV > maxVerses) {
          issues.push({
            level: 'error',
            dayNumber: day.day_number,
            message: `Día ${day.day_number} (${book.name} ${portion.start_chapter}): versículo inicial fuera de rango (1–${maxVerses}).`,
          });
          continue;
        }

        if (hasEndVerse) {
          const endV = portion.end_verse as number;
          if (!Number.isInteger(endV) || endV < startV || endV > maxVerses) {
            issues.push({
              level: 'error',
              dayNumber: day.day_number,
              message: `Día ${day.day_number} (${book.name} ${portion.start_chapter}): versículo final inválido (${startV}–${maxVerses}).`,
            });
          }
        }
      }
    }
  }

  return issues;
}

// ============================================================================
// Importación / Exportación CSV y JSON
// ============================================================================

function parseCsvRows(
  rawText: string,
  delimiter: string
): { rows: string[][]; hasUnclosedQuote: boolean } {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = rawText.replace(/^\uFEFF/, ''); // Quitar BOM UTF-8

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && currentField.trim().length === 0) {
      currentField = '';
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return { rows, hasUnclosedQuote: inQuotes };
}

function detectCsvDelimiter(firstLine: string): ',' | ';' | '\t' {
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const tabs = (firstLine.match(/\t/g) ?? []).length;

  if (tabs > commas && tabs > semicolons) return '\t';
  if (semicolons > commas) return ';';
  return ',';
}

function parseOptionalPositiveInt(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (!/^\d+$/.test(str)) return Number.NaN;
  const parsed = Number.parseInt(str, 10);
  return parsed > 0 ? parsed : Number.NaN;
}

const CSV_HEADER_MAP: Record<
  string,
  | 'day_number'
  | 'book_code'
  | 'start_chapter'
  | 'end_chapter'
  | 'start_verse'
  | 'end_verse'
  | 'devotional_title'
  | 'devotional_text'
  | 'memory_verse'
> = {
  day: 'day_number',
  dia: 'day_number',
  day_number: 'day_number',
  numero_dia: 'day_number',
  book: 'book_code',
  book_code: 'book_code',
  libro: 'book_code',
  codigo_libro: 'book_code',
  chapter: 'start_chapter',
  capitulo: 'start_chapter',
  start_chapter: 'start_chapter',
  capitulo_inicio: 'start_chapter',
  cap_inicio: 'start_chapter',
  end_chapter: 'end_chapter',
  capitulo_fin: 'end_chapter',
  cap_fin: 'end_chapter',
  start_verse: 'start_verse',
  versiculo_inicio: 'start_verse',
  v_inicio: 'start_verse',
  end_verse: 'end_verse',
  versiculo_fin: 'end_verse',
  v_fin: 'end_verse',
  devotional_title: 'devotional_title',
  titulo_devocional: 'devotional_title',
  titulo: 'devotional_title',
  devotional_text: 'devotional_text',
  texto_devocional: 'devotional_text',
  devocional: 'devotional_text',
  reflexion: 'devotional_text',
  memory_verse: 'memory_verse',
  versiculo_clave: 'memory_verse',
  versiculo_memoria: 'memory_verse',
};

/**
 * Parsea un CSV con programación de plan (una porción por fila; múltiples filas con el mismo `day_number`
 * se agrupan en el mismo día). Compatible con delimitadores `,`, `;` y tabulación.
 */
export function parsePlanImportCsv(csvText: string): PlanImportParseResult {
  const emptyStats = { totalDays: 0, totalPortions: 0, totalChapters: 0 };
  const trimmed = csvText.trim();
  if (!trimmed) {
    return {
      days: [],
      errors: ['Pega contenido CSV o selecciona un archivo .csv para importar.'],
      warnings: [],
      stats: emptyStats,
    };
  }

  const firstLine = trimmed.split(/\r?\n/)[0] ?? '';
  const delimiter = detectCsvDelimiter(firstLine);
  const { rows, hasUnclosedQuote } = parseCsvRows(trimmed, delimiter);

  if (hasUnclosedQuote) {
    return {
      days: [],
      errors: ['El archivo CSV contiene una comilla doble sin cerrar.'],
      warnings: [],
      stats: emptyStats,
    };
  }

  if (rows.length < 2) {
    return {
      days: [],
      errors: ['El archivo CSV debe contener una fila de encabezados y al menos una fila de datos.'],
      warnings: [],
      stats: emptyStats,
    };
  }

  const headers = rows[0].map((col) => normalizeSearchText(col).replace(/\s+/g, '_'));
  const colIndex: Partial<Record<keyof typeof CSV_HEADER_MAP | string, number>> = {};

  headers.forEach((header, idx) => {
    const mapped = Object.prototype.hasOwnProperty.call(CSV_HEADER_MAP, header)
      ? CSV_HEADER_MAP[header]
      : undefined;
    if (mapped && colIndex[mapped] === undefined) {
      colIndex[mapped] = idx;
    }
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  if (colIndex.day_number === undefined) {
    errors.push('Falta la columna obligatoria "day_number" (o "dia").');
  }
  if (colIndex.book_code === undefined) {
    errors.push('Falta la columna obligatoria "book_code" (o "libro").');
  }
  if (colIndex.start_chapter === undefined) {
    errors.push('Falta la columna obligatoria "start_chapter" (o "capitulo_inicio" / "capitulo").');
  }

  if (errors.length > 0) {
    return { days: [], errors, warnings, stats: emptyStats };
  }

  const daysByNumber = new Map<number, PlanDayDraft>();

  for (let rowIdx = 1; rowIdx < rows.length; rowIdx++) {
    const row = rows[rowIdx];
    const lineNum = rowIdx + 1;

    const getCell = (key: string): string => {
      const idx = colIndex[key];
      return idx !== undefined ? (row[idx] ?? '').trim() : '';
    };

    const dayNum = parseOptionalPositiveInt(getCell('day_number'));
    if (dayNum === null || Number.isNaN(dayNum)) {
      errors.push(`Línea ${lineNum}: número de día inválido ("${getCell('day_number')}").`);
      continue;
    }

    const rawBook = getCell('book_code');
    const resolvedBookCode = resolveBibleBookCode(rawBook);
    const book = resolvedBookCode ? BIBLE_BOOK_MAP.get(resolvedBookCode) : undefined;
    if (!resolvedBookCode || !book) {
      errors.push(`Línea ${lineNum}: libro bíblico no reconocido ("${rawBook}").`);
      continue;
    }

    const startChapter = parseOptionalPositiveInt(getCell('start_chapter'));
    if (startChapter === null || Number.isNaN(startChapter) || startChapter > book.chapters) {
      errors.push(
        `Línea ${lineNum}: capítulo inicial inválido para ${book.name} ("${getCell('start_chapter')}", rango 1–${book.chapters}).`
      );
      continue;
    }

    const rawEndChapter = getCell('end_chapter');
    const parsedEndChapter = rawEndChapter ? parseOptionalPositiveInt(rawEndChapter) : startChapter;
    if (
      parsedEndChapter === null ||
      Number.isNaN(parsedEndChapter) ||
      parsedEndChapter < startChapter ||
      parsedEndChapter > book.chapters
    ) {
      errors.push(
        `Línea ${lineNum}: capítulo final inválido para ${book.name} ("${rawEndChapter}", rango ${startChapter}–${book.chapters}).`
      );
      continue;
    }

    const rawStartVerse = getCell('start_verse');
    const rawEndVerse = getCell('end_verse');
    const startVerse = rawStartVerse ? parseOptionalPositiveInt(rawStartVerse) : null;
    const endVerse = rawEndVerse ? parseOptionalPositiveInt(rawEndVerse) : null;

    if (Number.isNaN(startVerse) || Number.isNaN(endVerse)) {
      errors.push(`Línea ${lineNum}: los versículos deben ser números enteros positivos.`);
      continue;
    }

    if ((startVerse !== null || endVerse !== null) && parsedEndChapter !== startChapter) {
      errors.push(
        `Línea ${lineNum}: los versículos solo se admiten cuando start_chapter y end_chapter son iguales.`
      );
      continue;
    }

    if (startVerse === null && endVerse !== null) {
      errors.push(`Línea ${lineNum}: se indicó versículo final sin versículo inicial.`);
      continue;
    }

    if (startVerse !== null) {
      const maxVerses = getChapterVerseCount(book.code, startChapter) ?? MAX_BIBLE_CHAPTER_VERSES;
      if (startVerse > maxVerses) {
        errors.push(
          `Línea ${lineNum}: versículo inicial ${startVerse} excede los ${maxVerses} versículos de ${book.name} ${startChapter}.`
        );
        continue;
      }
      if (endVerse !== null && (endVerse < startVerse || endVerse > maxVerses)) {
        errors.push(
          `Línea ${lineNum}: versículo final ${endVerse} inválido para ${book.name} ${startChapter} (${startVerse}–${maxVerses}).`
        );
        continue;
      }
    }

    let dayDraft = daysByNumber.get(dayNum);
    if (!dayDraft) {
      dayDraft = {
        tempId: createPlanTempId('day'),
        day_number: dayNum,
        devotional_title: getCell('devotional_title'),
        devotional_text: getCell('devotional_text'),
        memory_verse: getCell('memory_verse'),
        portions: [],
      };
      daysByNumber.set(dayNum, dayDraft);
    } else {
      if (!dayDraft.devotional_title && getCell('devotional_title')) {
        dayDraft.devotional_title = getCell('devotional_title');
      }
      if (!dayDraft.devotional_text && getCell('devotional_text')) {
        dayDraft.devotional_text = getCell('devotional_text');
      }
      if (!dayDraft.memory_verse && getCell('memory_verse')) {
        dayDraft.memory_verse = getCell('memory_verse');
      }
    }

    dayDraft.portions.push({
      tempId: createPlanTempId('por'),
      book_code: resolvedBookCode,
      start_chapter: startChapter,
      end_chapter: parsedEndChapter,
      start_verse: startVerse,
      end_verse: endVerse && startVerse && endVerse === startVerse ? null : endVerse,
    });
  }

  const sortedDays = Array.from(daysByNumber.values()).sort((a, b) => a.day_number - b.day_number);

  // Advertir si hay saltos en la numeración de días (se renumerarán al aplicar si hace falta)
  for (let i = 0; i < sortedDays.length; i++) {
    if (sortedDays[i].day_number !== i + 1) {
      warnings.push(
        `Los números de día no son estrictamente consecutivos desde 1 (se detectó Día ${sortedDays[i].day_number} en posición ${i + 1}); se normalizarán secuencialmente al aplicar.`
      );
      break;
    }
  }

  const normalizedDays = renumberPlanDays(sortedDays);
  const summary = summarizePlanDraft(normalizedDays);

  return {
    days: normalizedDays,
    errors,
    warnings,
    stats: {
      totalDays: summary.totalDays,
      totalPortions: summary.totalPortions,
      totalChapters: summary.totalChapters,
    },
  };
}

/**
 * Parsea un JSON con un plan completo (`{ title, description, category, days: [...] }`)
 * o directamente un arreglo de días (`[{ day_number, portions: [...] }]`).
 */
export function parsePlanImportJson(jsonText: string): PlanImportParseResult {
  const emptyStats = { totalDays: 0, totalPortions: 0, totalChapters: 0 };
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return {
      days: [],
      errors: ['Pega contenido JSON o selecciona un archivo .json para importar.'],
      warnings: [],
      stats: emptyStats,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      days: [],
      errors: [
        `JSON inválido: ${err instanceof Error ? err.message : 'verifica la sintaxis de llaves y comillas.'}`,
      ],
      warnings: [],
      stats: emptyStats,
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  let planMeta: PlanImportMeta | undefined;
  let rawDays: unknown[];

  if (Array.isArray(parsed)) {
    rawDays = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const meta: PlanImportMeta = {};
    if (typeof obj.title === 'string' && obj.title.trim()) meta.title = obj.title.trim();
    if (typeof obj.description === 'string') meta.description = obj.description.trim();
    if (typeof obj.category === 'string' && VALID_PLAN_CATEGORIES.has(obj.category as PlanCategory)) {
      meta.category = obj.category as PlanCategory;
    } else if (typeof obj.category === 'string') {
      warnings.push(`Categoría "${obj.category}" no reconocida; se conservará la categoría actual.`);
    }
    if (typeof obj.cover_image_url === 'string') meta.cover_image_url = obj.cover_image_url.trim();
    if (typeof obj.is_official === 'boolean') meta.is_official = obj.is_official;

    if (Object.keys(meta).length > 0) {
      planMeta = meta;
    }

    const candidateDays = obj.days ?? obj.plan_days;
    if (!Array.isArray(candidateDays)) {
      return {
        days: [],
        planMeta,
        errors: ['El objeto JSON debe incluir un arreglo "days" (o "plan_days").'],
        warnings,
        stats: emptyStats,
      };
    }
    rawDays = candidateDays;
  } else {
    return {
      days: [],
      errors: ['El JSON debe ser un objeto con "days" o un arreglo de días.'],
      warnings: [],
      stats: emptyStats,
    };
  }

  if (rawDays.length === 0) {
    return {
      days: [],
      planMeta,
      errors: ['El arreglo de días está vacío.'],
      warnings,
      stats: emptyStats,
    };
  }

  const parsedDays: PlanDayDraft[] = [];

  rawDays.forEach((rawDay, idx) => {
    if (!rawDay || typeof rawDay !== 'object') {
      errors.push(`Elemento #${idx + 1}: debe ser un objeto de día.`);
      return;
    }

    const d = rawDay as Record<string, unknown>;
    const dayNum =
      d.day_number !== undefined
        ? parseOptionalPositiveInt(d.day_number as string | number)
        : d.day !== undefined
          ? parseOptionalPositiveInt(d.day as string | number)
          : idx + 1;

    if (dayNum === null || Number.isNaN(dayNum)) {
      errors.push(`Día en posición #${idx + 1}: "day_number" inválido.`);
      return;
    }

    const rawPortions = d.portions ?? d.plan_portions;
    if (!Array.isArray(rawPortions) || rawPortions.length === 0) {
      errors.push(`Día ${dayNum}: debe incluir un arreglo "portions" con al menos una porción.`);
      return;
    }

    const portions: PlanPortionDraft[] = [];

    rawPortions.forEach((rawPortion, pIdx) => {
      if (!rawPortion || typeof rawPortion !== 'object') {
        errors.push(`Día ${dayNum}, porción #${pIdx + 1}: formato inválido.`);
        return;
      }

      const p = rawPortion as Record<string, unknown>;
      const rawBook = String(p.book_code ?? p.book ?? p.libro ?? '').trim();
      const bookCode = resolveBibleBookCode(rawBook);
      const book = bookCode ? BIBLE_BOOK_MAP.get(bookCode) : undefined;

      if (!bookCode || !book) {
        errors.push(`Día ${dayNum}, porción #${pIdx + 1}: libro no reconocido ("${rawBook}").`);
        return;
      }

      const startChapter = parseOptionalPositiveInt(
        (p.start_chapter ?? p.chapter ?? p.capitulo_inicio) as string | number
      );
      if (startChapter === null || Number.isNaN(startChapter) || startChapter > book.chapters) {
        errors.push(
          `Día ${dayNum}, porción #${pIdx + 1}: "start_chapter" inválido para ${book.name} (1–${book.chapters}).`
        );
        return;
      }

      const rawEnd = p.end_chapter ?? p.capitulo_fin;
      const endChapter =
        rawEnd !== undefined && rawEnd !== null && String(rawEnd).trim() !== ''
          ? parseOptionalPositiveInt(rawEnd as string | number)
          : startChapter;

      if (
        endChapter === null ||
        Number.isNaN(endChapter) ||
        endChapter < startChapter ||
        endChapter > book.chapters
      ) {
        errors.push(
          `Día ${dayNum}, porción #${pIdx + 1}: "end_chapter" inválido para ${book.name} (${startChapter}–${book.chapters}).`
        );
        return;
      }

      const startVerse = parseOptionalPositiveInt(
        (p.start_verse ?? p.versiculo_inicio) as string | number | null | undefined
      );
      const endVerse = parseOptionalPositiveInt(
        (p.end_verse ?? p.versiculo_fin) as string | number | null | undefined
      );

      if (Number.isNaN(startVerse) || Number.isNaN(endVerse)) {
        errors.push(`Día ${dayNum}, porción #${pIdx + 1}: los versículos deben ser enteros positivos.`);
        return;
      }

      if ((startVerse !== null || endVerse !== null) && endChapter !== startChapter) {
        errors.push(
          `Día ${dayNum}, porción #${pIdx + 1}: los versículos solo aplican cuando start_chapter === end_chapter.`
        );
        return;
      }

      if (startVerse === null && endVerse !== null) {
        errors.push(
          `Día ${dayNum}, porción #${pIdx + 1}: se indicó "end_verse" sin "start_verse".`
        );
        return;
      }

      if (startVerse !== null) {
        const maxVerses = getChapterVerseCount(book.code, startChapter) ?? MAX_BIBLE_CHAPTER_VERSES;
        if (startVerse > maxVerses) {
          errors.push(
            `Día ${dayNum}, porción #${pIdx + 1}: versículo inicial ${startVerse} supera ${maxVerses} en ${book.name} ${startChapter}.`
          );
          return;
        }
        if (endVerse !== null && (endVerse < startVerse || endVerse > maxVerses)) {
          errors.push(
            `Día ${dayNum}, porción #${pIdx + 1}: versículo final ${endVerse} inválido (${startVerse}–${maxVerses}).`
          );
          return;
        }
      }

      portions.push({
        tempId: createPlanTempId('por'),
        book_code: bookCode,
        start_chapter: startChapter,
        end_chapter: endChapter,
        start_verse: startVerse,
        end_verse: endVerse && startVerse && endVerse === startVerse ? null : endVerse,
      });
    });

    if (portions.length > 0) {
      parsedDays.push({
        tempId: createPlanTempId('day'),
        day_number: dayNum,
        devotional_title: typeof d.devotional_title === 'string' ? d.devotional_title.trim() : '',
        devotional_text: typeof d.devotional_text === 'string' ? d.devotional_text.trim() : '',
        memory_verse: typeof d.memory_verse === 'string' ? d.memory_verse.trim() : '',
        portions,
      });
    }
  });

  const rawDayNumbers = parsedDays.map((d) => d.day_number);
  const uniqueRawDayNumbers = new Set(rawDayNumbers);
  if (uniqueRawDayNumbers.size < rawDayNumbers.length) {
    warnings.push(
      'Se detectaron números de día duplicados en el JSON; se renumeraron secuencialmente.'
    );
  }
  const sortedAsc = [...parsedDays].sort((a, b) => a.day_number - b.day_number);
  const hasGaps = sortedAsc.some((d, idx) => d.day_number !== idx + 1);
  if (hasGaps && uniqueRawDayNumbers.size === rawDayNumbers.length) {
    warnings.push(
      'Los números de día en el JSON tenían huecos o no iniciaban en 1; se renumeraron secuencialmente.'
    );
  }

  const sortedDays = renumberPlanDays(sortedAsc);
  const summary = summarizePlanDraft(sortedDays);

  return {
    days: sortedDays,
    planMeta,
    errors,
    warnings,
    stats: {
      totalDays: summary.totalDays,
      totalPortions: summary.totalPortions,
      totalChapters: summary.totalChapters,
    },
  };
}

function escapeCsvCell(value: string): string {
  // Neutralizar inyección de fórmulas en Excel/Google Sheets (=, +, -, @, tab, CR)
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

export function serializePlanToCsv(days: PlanDayDraft[]): string {
  const header = [
    'day_number',
    'book_code',
    'start_chapter',
    'end_chapter',
    'start_verse',
    'end_verse',
    'devotional_title',
    'devotional_text',
    'memory_verse',
  ].join(',');

  const lines: string[] = [header];

  for (const day of days) {
    day.portions.forEach((portion, pIdx) => {
      const cells = [
        String(day.day_number),
        portion.book_code,
        String(portion.start_chapter),
        String(portion.end_chapter),
        portion.start_verse !== null ? String(portion.start_verse) : '',
        portion.end_verse !== null ? String(portion.end_verse) : '',
        pIdx === 0 ? day.devotional_title : '',
        pIdx === 0 ? day.devotional_text : '',
        pIdx === 0 ? day.memory_verse : '',
      ];
      lines.push(cells.map(escapeCsvCell).join(','));
    });
  }

  return lines.join('\n');
}

export function serializePlanToJson(meta: PlanMetadataDraft, days: PlanDayDraft[]): string {
  const payload = {
    title: meta.title,
    description: meta.description,
    category: meta.category,
    is_official: meta.is_official,
    ...(meta.cover_image_url.trim() ? { cover_image_url: meta.cover_image_url.trim() } : {}),
    days: days.map((day) => ({
      day_number: day.day_number,
      ...(day.devotional_title.trim() ? { devotional_title: day.devotional_title.trim() } : {}),
      ...(day.devotional_text.trim() ? { devotional_text: day.devotional_text.trim() } : {}),
      ...(day.memory_verse.trim() ? { memory_verse: day.memory_verse.trim() } : {}),
      portions: day.portions.map((p) => ({
        book_code: p.book_code,
        start_chapter: p.start_chapter,
        end_chapter: p.end_chapter,
        ...(p.start_verse !== null ? { start_verse: p.start_verse } : {}),
        ...(p.end_verse !== null ? { end_verse: p.end_verse } : {}),
      })),
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export const SAMPLE_PLAN_CSV = `day_number,book_code,start_chapter,end_chapter,start_verse,end_verse,devotional_title,devotional_text,memory_verse
1,PHP,1,1,,,Día 1 — Gozo en medio de las pruebas,Pablo escribe desde prisión recordándonos que Cristo es nuestra alegría.,Filipenses 1:6
2,PHP,2,2,,,Día 2 — La humildad de Cristo,Contempla el ejemplo de servicio y mansedumbre de Jesús.,Filipenses 2:5
3,PHP,3,3,,,Día 3 — Conocer a Cristo sobre todo,Dejando atrás el pasado para avanzar hacia la meta.,Filipenses 3:14
4,PHP,4,4,,,Día 4 — La paz que sobrepasa todo entendimiento,Lleva cada ansiedad a Dios en oración y gratitud.,Filipenses 4:6-7`;

export const SAMPLE_PLAN_JSON = `{
  "title": "Filipenses en 4 Días: Gozo y Paz",
  "description": "Un recorrido breve y práctico por la carta de Pablo a los Filipenses para renovar el gozo diario.",
  "category": "book_study",
  "is_official": true,
  "days": [
    {
      "day_number": 1,
      "devotional_title": "Día 1 — Gozo en medio de las pruebas",
      "devotional_text": "Pablo escribe desde prisión recordándonos que Cristo es nuestra alegría.",
      "memory_verse": "Filipenses 1:6",
      "portions": [{ "book_code": "PHP", "start_chapter": 1, "end_chapter": 1 }]
    },
    {
      "day_number": 2,
      "devotional_title": "Día 2 — La humildad de Cristo",
      "memory_verse": "Filipenses 2:5",
      "portions": [{ "book_code": "PHP", "start_chapter": 2, "end_chapter": 2 }]
    },
    {
      "day_number": 3,
      "devotional_title": "Día 3 — Conocer a Cristo sobre todo",
      "memory_verse": "Filipenses 3:14",
      "portions": [{ "book_code": "PHP", "start_chapter": 3, "end_chapter": 3 }]
    },
    {
      "day_number": 4,
      "devotional_title": "Día 4 — La paz que sobrepasa todo entendimiento",
      "memory_verse": "Filipenses 4:6-7",
      "portions": [
        { "book_code": "PHP", "start_chapter": 4, "end_chapter": 4 },
        { "book_code": "PSA", "start_chapter": 23, "end_chapter": 23 }
      ]
    }
  ]
}`;
