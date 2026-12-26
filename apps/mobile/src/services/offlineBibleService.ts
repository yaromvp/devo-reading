import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import {
  ACTIVE_BIBLE_TRANSLATIONS,
  buildOfflinePackFromBollsBulk,
  buildOfflinePackFromHelloAoComplete,
  extractChapterFromOfflinePack,
  getBibleTranslationOption,
  getBulkDownloadUrlForTranslation,
  type ActiveBibleTranslationCode,
  type BibleChapterContent,
  type BibleTranslationOption,
  type BollsBulkVerseRow,
  type HelloAoCompletePayload,
  type OfflineBiblePack,
} from '@reading-devo/shared';

export const BUNDLED_BIBLE_CODE: ActiveBibleTranslationCode = 'RVR1960';

export type OfflineBibleAvailability = 'bundled' | 'downloaded' | 'not_downloaded';

export interface OfflineBibleStatus {
  translation: BibleTranslationOption;
  availability: OfflineBibleAvailability;
  sizeBytes: number | null;
}

export interface OfflineBibleDownloadProgress {
  phase: 'downloading' | 'processing' | 'saving';
  percent: number; // 0..100
}

const MAX_LOADED_PACKS_IN_MEMORY = 2;
const DOWNLOAD_TIMEOUT_MS = 60_000;

const loadedPacksCache = new Map<ActiveBibleTranslationCode, OfflineBiblePack>();

function touchLoadedPack(code: ActiveBibleTranslationCode, pack: OfflineBiblePack): void {
  loadedPacksCache.delete(code);
  loadedPacksCache.set(code, pack);
  while (loadedPacksCache.size > MAX_LOADED_PACKS_IN_MEMORY) {
    const oldestKey = loadedPacksCache.keys().next().value;
    if (oldestKey) {
      loadedPacksCache.delete(oldestKey);
    } else {
      break;
    }
  }
}

function getBiblesDirectory(): Directory {
  const dir = new Directory(Paths.document, 'bibles');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getPackFile(code: ActiveBibleTranslationCode): File {
  return new File(getBiblesDirectory(), `${code}.json`);
}

function loadBundledRvr1960(): OfflineBiblePack | null {
  const cached = loadedPacksCache.get('RVR1960');
  if (cached) return cached;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const raw = require('../../assets/bibles/RVR1960.json') as OfflineBiblePack;
    if (raw && raw.version === 1 && raw.books) {
      touchLoadedPack('RVR1960', raw);
      return raw;
    }
    return null;
  } catch (err) {
    console.warn('[offlineBibleService] No se pudo cargar RVR1960 empaquetada:', err);
    return null;
  }
}

async function loadPackForTranslation(
  code: ActiveBibleTranslationCode
): Promise<OfflineBiblePack | null> {
  if (code === BUNDLED_BIBLE_CODE) {
    return loadBundledRvr1960();
  }

  const cached = loadedPacksCache.get(code);
  if (cached) return cached;

  if (Platform.OS === 'web') {
    return null;
  }

  try {
    const file = getPackFile(code);
    if (!file.exists) return null;
    const rawText = await file.text();
    const parsed = JSON.parse(rawText) as OfflineBiblePack;
    if (!parsed || parsed.version !== 1 || !parsed.books) {
      return null;
    }
    touchLoadedPack(code, parsed);
    return parsed;
  } catch (err) {
    console.warn(`[offlineBibleService] Error leyendo paquete offline ${code}:`, err);
    return null;
  }
}

/**
 * Intenta leer un capítulo directamente desde la Biblia empaquetada (RVR1960)
 * o desde un paquete previamente descargado en el dispositivo.
 */
export async function readChapterFromOfflineBible(
  translation: BibleTranslationOption,
  bookCode: string,
  chapter: number
): Promise<BibleChapterContent | null> {
  const pack = await loadPackForTranslation(translation.code);
  if (!pack) return null;
  return extractChapterFromOfflinePack(pack, translation, bookCode, chapter);
}

/**
 * Devuelve el estado de disponibilidad offline de todas las traducciones activas.
 */
export async function getOfflineBibleStatuses(): Promise<OfflineBibleStatus[]> {
  return ACTIVE_BIBLE_TRANSLATIONS.map((translation) => {
    if (translation.code === BUNDLED_BIBLE_CODE) {
      return {
        translation,
        availability: 'bundled',
        sizeBytes: null,
      };
    }

    if (Platform.OS === 'web') {
      return {
        translation,
        availability: 'not_downloaded',
        sizeBytes: null,
      };
    }

    try {
      const file = getPackFile(translation.code);
      if (file.exists) {
        return {
          translation,
          availability: 'downloaded',
          sizeBytes: typeof file.size === 'number' ? file.size : null,
        };
      }
    } catch {
      // Ignorar errores puntuales de lectura de directorio
    }

    return {
      translation,
      availability: 'not_downloaded',
      sizeBytes: null,
    };
  });
}

/**
 * Descarga una versión completa de la Biblia en un solo request, la compacta
 * a `OfflineBiblePack` y la guarda en el almacenamiento local persistente.
 */
export async function downloadOfflineBible(
  code: ActiveBibleTranslationCode,
  onProgress?: (progress: OfflineBibleDownloadProgress) => void
): Promise<{ sizeBytes: number; error: string | null }> {
  if (code === BUNDLED_BIBLE_CODE) {
    return { sizeBytes: 0, error: null };
  }

  if (Platform.OS === 'web') {
    return {
      sizeBytes: 0,
      error: 'La descarga de Biblias adicionales está disponible en la app móvil (Android/iOS).',
    };
  }

  const translation = getBibleTranslationOption(code);
  if (!translation) {
    return { sizeBytes: 0, error: 'Traducción no reconocida.' };
  }

  const url = getBulkDownloadUrlForTranslation(translation);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    onProgress?.({ phase: 'downloading', percent: 15 });

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        sizeBytes: 0,
        error: `No se pudo descargar ${translation.shortName} (HTTP ${response.status}).`,
      };
    }

    onProgress?.({ phase: 'downloading', percent: 55 });
    const rawJson = (await response.json()) as unknown;

    onProgress?.({ phase: 'processing', percent: 75 });
    const built =
      translation.provider === 'bolls'
        ? buildOfflinePackFromBollsBulk(rawJson as BollsBulkVerseRow[], translation)
        : buildOfflinePackFromHelloAoComplete(rawJson as HelloAoCompletePayload, translation);

    if (built.error || !built.pack) {
      return {
        sizeBytes: 0,
        error: built.error ?? `No se pudo procesar ${translation.shortName}.`,
      };
    }

    onProgress?.({ phase: 'saving', percent: 90 });
    const serialized = JSON.stringify(built.pack);
    const file = getPackFile(code);
    file.create({ overwrite: true });
    await file.write(serialized);

    touchLoadedPack(code, built.pack);
    onProgress?.({ phase: 'saving', percent: 100 });

    const sizeBytes = typeof file.size === 'number' && file.size > 0 ? file.size : serialized.length;
    return { sizeBytes, error: null };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      sizeBytes: 0,
      error: isAbort
        ? `La descarga de ${translation.shortName} tardó demasiado. Verifica tu conexión e inténtalo de nuevo.`
        : err instanceof Error
          ? `Error al descargar ${translation.shortName}: ${err.message}`
          : `No se pudo descargar ${translation.shortName}.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

const offlineBibleDeletedListeners = new Set<(code: ActiveBibleTranslationCode) => void>();

export function subscribeOfflineBibleDeleted(
  listener: (code: ActiveBibleTranslationCode) => void
): () => void {
  offlineBibleDeletedListeners.add(listener);
  return () => {
    offlineBibleDeletedListeners.delete(listener);
  };
}

/**
 * Elimina un paquete descargado para liberar espacio en el dispositivo.
 */
export async function deleteOfflineBible(
  code: ActiveBibleTranslationCode
): Promise<{ error: string | null }> {
  if (code === BUNDLED_BIBLE_CODE) {
    return { error: 'RVR1960 viene incluida en la app y no se puede eliminar.' };
  }

  loadedPacksCache.delete(code);
  for (const listener of offlineBibleDeletedListeners) {
    try {
      listener(code);
    } catch {
      // No bloquear eliminación por listeners
    }
  }

  if (Platform.OS === 'web') {
    return { error: null };
  }

  try {
    const file = getPackFile(code);
    if (file.exists) {
      file.delete();
    }
    return { error: null };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `No se pudo eliminar ${code}: ${err.message}`
          : `No se pudo eliminar ${code}.`,
    };
  }
}

export function formatOfflineBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}
