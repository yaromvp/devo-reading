import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BIBLE_BOOK_MAP,
  parseBollsChapterResponse,
  parseHelloAoChapterResponse,
  resolveReadableTranslation,
  type ActiveBibleTranslationCode,
  type BibleChapterContent,
  type BibleTranslationOption,
  type BollsRawVerse,
  type HelloAoChapterPayload,
} from '@reading-devo/shared';
import { getGlobalOnlineState } from '@/offline/networkErrors';
import {
  readChapterFromOfflineBible,
  subscribeOfflineBibleDeleted,
} from '@/services/offlineBibleService';

const CACHE_INDEX_KEY = 'rd:v1:bible_reader:index';
const CACHE_ITEM_PREFIX = 'rd:v1:bible_reader:ch:';
const READER_PREFS_KEY = 'rd:v1:bible_reader:prefs';
const MAX_CACHED_CHAPTERS = 60;
const FETCH_TIMEOUT_MS = 12_000;

export type ReaderFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type ReaderFontFamily = 'sans' | 'serif' | 'humanist' | 'mono';
export type ReaderThemeId = 'paper' | 'light' | 'sepia' | 'dark';

export interface BibleReaderPreferences {
  fontSize: ReaderFontSize;
  fontFamily: ReaderFontFamily;
  theme: ReaderThemeId;
  showVerseNumbers: boolean;
}

export const DEFAULT_READER_PREFERENCES: BibleReaderPreferences = {
  fontSize: 'md',
  fontFamily: 'sans',
  theme: 'paper',
  showVerseNumbers: true,
};

export interface ReaderFontFamilyOption {
  id: ReaderFontFamily;
  label: string;
  description: string;
  fontFamily: string | undefined;
}

export const READER_FONT_FAMILIES: Record<ReaderFontFamily, ReaderFontFamilyOption> = {
  sans: {
    id: 'sans',
    label: 'Moderna',
    description: 'Limpia y neutra',
    fontFamily: Platform.select({
      ios: undefined,
      android: 'sans-serif',
      web: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      default: undefined,
    }),
  },
  serif: {
    id: 'serif',
    label: 'Clásica',
    description: 'Estilo Biblia impresa',
    fontFamily: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      web: 'Georgia, Cambria, "Times New Roman", Times, serif',
      default: 'serif',
    }),
  },
  humanist: {
    id: 'humanist',
    label: 'Compacta',
    description: 'Lectura ágil',
    fontFamily: Platform.select({
      ios: 'Avenir Next',
      android: 'sans-serif-condensed',
      web: '"Trebuchet MS", "Gill Sans", "Segoe UI", sans-serif',
      default: 'sans-serif',
    }),
  },
  mono: {
    id: 'mono',
    label: 'Estudio',
    description: 'Ancho fijo claro',
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      default: 'monospace',
    }),
  },
};

export interface ReaderThemePalette {
  id: ReaderThemeId;
  label: string;
  background: string;
  surface: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  accent: string;
  verseNumber: string;
  selectedBg: string;
  selectedBorder: string;
  highlightBg: string;
  readTodayBg: string;
  readTodayAccent: string;
  statusBarStyle: 'dark' | 'light';
}

export const READER_THEMES: Record<ReaderThemeId, ReaderThemePalette> = {
  paper: {
    id: 'paper',
    label: 'Papel',
    background: '#FAF8F5',
    surface: '#FFFFFF',
    surfaceMuted: '#F2EFE9',
    textPrimary: '#1E2421',
    textSecondary: '#5F6B65',
    border: '#E5E0D8',
    accent: '#2C4A3E',
    verseNumber: '#8C6239',
    selectedBg: '#E6F0EC',
    selectedBorder: '#2C4A3E',
    highlightBg: '#FDF3DF',
    readTodayBg: '#EEF5F1',
    readTodayAccent: '#3D7A5E',
    statusBarStyle: 'dark',
  },
  light: {
    id: 'light',
    label: 'Claro',
    background: '#FFFFFF',
    surface: '#F8F9FA',
    surfaceMuted: '#EFEFEF',
    textPrimary: '#171A18',
    textSecondary: '#5D6661',
    border: '#E4E7E5',
    accent: '#2C4A3E',
    verseNumber: '#2C4A3E',
    selectedBg: '#E6F0EC',
    selectedBorder: '#2C4A3E',
    highlightBg: '#FFF6DC',
    readTodayBg: '#EFF6F2',
    readTodayAccent: '#2F7D57',
    statusBarStyle: 'dark',
  },
  sepia: {
    id: 'sepia',
    label: 'Sepia',
    background: '#F4ECD8',
    surface: '#FAF4E6',
    surfaceMuted: '#EAE0C8',
    textPrimary: '#3B2F22',
    textSecondary: '#6F5E4A',
    border: '#DFD2B6',
    accent: '#7A4E24',
    verseNumber: '#9A632C',
    selectedBg: '#E8D9BC',
    selectedBorder: '#7A4E24',
    highlightBg: '#EFE0B9',
    readTodayBg: '#EAE6D3',
    readTodayAccent: '#5C7B53',
    statusBarStyle: 'dark',
  },
  dark: {
    id: 'dark',
    label: 'Noche',
    background: '#151917',
    surface: '#1F2623',
    surfaceMuted: '#28312D',
    textPrimary: '#ECEEEB',
    textSecondary: '#A4B0AA',
    border: '#323E38',
    accent: '#76B59C',
    verseNumber: '#D9A773',
    selectedBg: '#243C33',
    selectedBorder: '#76B59C',
    highlightBg: '#342D1E',
    readTodayBg: '#1C2A24',
    readTodayAccent: '#5FA686',
    statusBarStyle: 'light',
  },
};

export const READER_FONT_METRICS: Record<
  ReaderFontSize,
  { label: string; verseSize: number; lineHeight: number; headingSize: number }
> = {
  sm: { label: 'Pequeña', verseSize: 15, lineHeight: 24, headingSize: 16 },
  md: { label: 'Normal', verseSize: 17, lineHeight: 28, headingSize: 18 },
  lg: { label: 'Grande', verseSize: 20, lineHeight: 32, headingSize: 20 },
  xl: { label: 'Muy grande', verseSize: 23, lineHeight: 36, headingSize: 22 },
};

interface CacheIndexEntry {
  key: string;
  touchedAt: number;
}

const MAX_MEMORY_CACHE_ENTRIES = 40;
const memoryCache = new Map<string, BibleChapterContent>();

function setMemoryCacheEntry(cacheKey: string, content: BibleChapterContent): void {
  if (memoryCache.has(cacheKey)) {
    memoryCache.delete(cacheKey);
  }
  memoryCache.set(cacheKey, content);
  if (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
}

subscribeOfflineBibleDeleted((code) => {
  const prefix = `${code}:`;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
});

function buildChapterCacheKey(
  translationCode: ActiveBibleTranslationCode,
  bookCode: string,
  chapter: number
): string {
  return `${translationCode}:${bookCode}:${chapter}`;
}

function buildStorageKey(cacheKey: string): string {
  return `${CACHE_ITEM_PREFIX}${cacheKey}`;
}

async function readCacheIndex(): Promise<CacheIndexEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CacheIndexEntry =>
        Boolean(item) &&
        typeof (item as CacheIndexEntry).key === 'string' &&
        typeof (item as CacheIndexEntry).touchedAt === 'number'
    );
  } catch {
    return [];
  }
}

let cacheIndexLock: Promise<void> = Promise.resolve();

function touchCacheIndex(cacheKey: string): Promise<void> {
  cacheIndexLock = cacheIndexLock
    .catch(() => undefined)
    .then(async () => {
      try {
        const existing = await readCacheIndex();
        const filtered = existing.filter((item) => item.key !== cacheKey);
        filtered.unshift({ key: cacheKey, touchedAt: Date.now() });

        const toKeep = filtered.slice(0, MAX_CACHED_CHAPTERS);
        const toEvict = filtered.slice(MAX_CACHED_CHAPTERS);

        await AsyncStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(toKeep));
        if (toEvict.length > 0) {
          for (const item of toEvict) {
            memoryCache.delete(item.key);
          }
          await AsyncStorage.multiRemove(toEvict.map((item) => buildStorageKey(item.key)));
        }
      } catch (err) {
        console.warn('[bibleReaderService] Error actualizando índice LRU:', err);
      }
    });
  return cacheIndexLock;
}

async function readChapterFromCache(cacheKey: string): Promise<BibleChapterContent | null> {
  const inMemory = memoryCache.get(cacheKey);
  if (inMemory) return inMemory;

  try {
    const raw = await AsyncStorage.getItem(buildStorageKey(cacheKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BibleChapterContent;
    if (!parsed || !Array.isArray(parsed.verses) || parsed.verses.length === 0) {
      return null;
    }
    memoryCache.set(cacheKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

async function writeChapterToCache(cacheKey: string, content: BibleChapterContent): Promise<void> {
  memoryCache.set(cacheKey, content);
  try {
    await AsyncStorage.setItem(buildStorageKey(cacheKey), JSON.stringify(content));
    await touchCacheIndex(cacheKey);
  } catch (err) {
    console.warn('[bibleReaderService] Error guardando capítulo en caché:', err);
  }
}

export async function getBibleReaderCacheCount(): Promise<number> {
  const index = await readCacheIndex();
  return index.length;
}

export async function clearBibleReaderCache(): Promise<void> {
  memoryCache.clear();
  try {
    const index = await readCacheIndex();
    const keys = [CACHE_INDEX_KEY, ...index.map((item) => buildStorageKey(item.key))];
    await AsyncStorage.multiRemove(keys);
  } catch (err) {
    console.warn('[bibleReaderService] Error limpiando caché bíblica:', err);
  }
}

export async function loadBibleReaderPreferences(): Promise<BibleReaderPreferences> {
  try {
    const raw = await AsyncStorage.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<BibleReaderPreferences>;
    return {
      fontSize:
        parsed.fontSize && parsed.fontSize in READER_FONT_METRICS
          ? parsed.fontSize
          : DEFAULT_READER_PREFERENCES.fontSize,
      fontFamily:
        parsed.fontFamily && parsed.fontFamily in READER_FONT_FAMILIES
          ? parsed.fontFamily
          : DEFAULT_READER_PREFERENCES.fontFamily,
      theme:
        parsed.theme && parsed.theme in READER_THEMES
          ? parsed.theme
          : DEFAULT_READER_PREFERENCES.theme,
      showVerseNumbers:
        typeof parsed.showVerseNumbers === 'boolean'
          ? parsed.showVerseNumbers
          : DEFAULT_READER_PREFERENCES.showVerseNumbers,
    };
  } catch {
    return DEFAULT_READER_PREFERENCES;
  }
}

export async function saveBibleReaderPreferences(
  prefs: BibleReaderPreferences
): Promise<void> {
  try {
    await AsyncStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.warn('[bibleReaderService] Error guardando preferencias del lector:', err);
  }
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const hasNativeTimeout =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';

  if (hasNativeTimeout) {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  }

  // Fallback para runtimes nativos sin AbortSignal.timeout()
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromRemoteProvider(
  translation: BibleTranslationOption,
  bookCode: string,
  chapter: number
): Promise<{ content: BibleChapterContent | null; error: string | null }> {
  const book = BIBLE_BOOK_MAP.get(bookCode);
  if (!book) {
    return { content: null, error: 'Libro bíblico no encontrado en el canon.' };
  }

  if (translation.provider === 'bolls') {
    const url = `https://bolls.life/get-text/${encodeURIComponent(translation.remoteId)}/${book.order}/${chapter}/`;
    const raw = await fetchJsonWithTimeout<BollsRawVerse[]>(url);
    return parseBollsChapterResponse(raw, {
      translation,
      bookCode: book.code,
      chapter,
    });
  }

  const url = `https://bible.helloao.org/api/${encodeURIComponent(translation.remoteId)}/${encodeURIComponent(book.code)}/${chapter}.json`;
  const raw = await fetchJsonWithTimeout<HelloAoChapterPayload>(url);
  return parseHelloAoChapterResponse(raw, {
    translation,
    bookCode: book.code,
    chapter,
  });
}

export interface FetchBibleChapterParams {
  bookCode: string;
  chapter: number;
  translationCode?: string | null;
  forceRefresh?: boolean;
}

export interface FetchBibleChapterResult {
  data: BibleChapterContent | null;
  resolvedTranslation: BibleTranslationOption;
  fallbackNotice: string | null;
  fromCache: boolean;
  error: string | null;
}

/**
 * Obtiene un capítulo bíblico completo usando estrategia cache-first + API híbrida
 * (`bolls.life` para RVR1960/NTV/LBLA/PDT y `bible.helloao.org` para NBV/RV1909/VBL).
 */
export async function fetchBibleChapter(
  params: FetchBibleChapterParams
): Promise<FetchBibleChapterResult> {
  const { translation, fallbackNotice } = resolveReadableTranslation(params.translationCode);
  const book = BIBLE_BOOK_MAP.get(params.bookCode);

  if (!book || !Number.isInteger(params.chapter) || params.chapter < 1 || params.chapter > book.chapters) {
    return {
      data: null,
      resolvedTranslation: translation,
      fallbackNotice,
      fromCache: false,
      error: 'El libro o capítulo solicitado no es válido.',
    };
  }

  const cacheKey = buildChapterCacheKey(translation.code, book.code, params.chapter);

  if (!params.forceRefresh) {
    const inMemory = memoryCache.get(cacheKey);
    if (inMemory) {
      return {
        data: inMemory,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }

    // Prioridad 1: Biblia empaquetada (RVR1960) o versión descargada en disco
    const offlinePackChapter = await readChapterFromOfflineBible(
      translation,
      book.code,
      params.chapter
    );
    if (offlinePackChapter) {
      setMemoryCacheEntry(cacheKey, offlinePackChapter);
      return {
        data: offlinePackChapter,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }

    const cached = await readChapterFromCache(cacheKey);
    if (cached) {
      void touchCacheIndex(cacheKey);
      return {
        data: cached,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }
  }

  if (!getGlobalOnlineState()) {
    const offlinePackFallback = await readChapterFromOfflineBible(
      translation,
      book.code,
      params.chapter
    );
    if (offlinePackFallback) {
      setMemoryCacheEntry(cacheKey, offlinePackFallback);
      return {
        data: offlinePackFallback,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }
    const staleCache = await readChapterFromCache(cacheKey);
    if (staleCache) {
      return {
        data: staleCache,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }
    return {
      data: null,
      resolvedTranslation: translation,
      fallbackNotice,
      fromCache: false,
      error:
        'Sin conexión a internet. Este capítulo aún no está guardado localmente; ábrelo una vez con conexión para tenerlo disponible sin internet.',
    };
  }

  try {
    const remote = await fetchFromRemoteProvider(translation, book.code, params.chapter);
    if (remote.error || !remote.content) {
      return {
        data: null,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: false,
        error: remote.error ?? 'No se pudo cargar el pasaje bíblico.',
      };
    }

    await writeChapterToCache(cacheKey, remote.content);
    return {
      data: remote.content,
      resolvedTranslation: translation,
      fallbackNotice,
      fromCache: false,
      error: null,
    };
  } catch (err) {
    const fallbackCached = await readChapterFromCache(cacheKey);
    if (fallbackCached) {
      return {
        data: fallbackCached,
        resolvedTranslation: translation,
        fallbackNotice,
        fromCache: true,
        error: null,
      };
    }

    const isTimeoutOrAbort =
      err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    return {
      data: null,
      resolvedTranslation: translation,
      fallbackNotice,
      fromCache: false,
      error: isTimeoutOrAbort
        ? 'La conexión tardó demasiado al descargar el capítulo. Intenta nuevamente.'
        : 'No se pudo conectar con el servicio bíblico en este momento. Verifica tu conexión o prueba otra traducción.',
    };
  }
}
