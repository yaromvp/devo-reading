import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  applyPendingSoapNoteMutations,
  buildExportFilename,
  buildJournalHtml,
  buildJournalMarkdown,
  type DevotionalNote,
  type JournalExportDataset,
  type PrayerRequest,
} from '@reading-devo/shared';
import { supabase } from '@/lib/supabase';
import { fetchAllSupabasePages } from '@/lib/supabasePagination';
import { getGlobalOnlineState, isLikelyNetworkError } from '@/offline/networkErrors';
import {
  readCachedDevotionalNotes,
  writeCachedDevotionalNotes,
} from '@/offline/offlineCache';
import { readOfflineQueue } from '@/offline/offlineQueue';
import { fetchPrayerRequests } from '@/services/prayerService';

export interface ExportSourceDataResult {
  notes: DevotionalNote[];
  prayers: PrayerRequest[];
  fromCache: boolean;
  error: string | null;
}

export interface ExportActionResult {
  success: boolean;
  message: string;
  error?: string | null;
}

/**
 * Carga todas las notas SOAP y peticiones de oración estrictamente privadas del usuario
 * (`devotional_notes` y `prayer_requests` filtradas por `user_id`), con soporte offline.
 */
export async function fetchExportSourceData(
  userId: string
): Promise<ExportSourceDataResult> {
  const [notesRes, prayersRes] = await Promise.all([
    fetchAllPrivateDevotionalNotes(userId),
    fetchPrayerRequests(userId),
  ]);

  if (notesRes.error && prayersRes.error) {
    return {
      notes: [],
      prayers: [],
      fromCache: notesRes.fromCache || prayersRes.fromCache,
      error: notesRes.error,
    };
  }

  return {
    notes: notesRes.data,
    prayers: prayersRes.data,
    fromCache: notesRes.fromCache || prayersRes.fromCache,
    error: notesRes.error ?? prayersRes.error ?? null,
  };
}

async function fetchAllPrivateDevotionalNotes(
  userId: string
): Promise<{ data: DevotionalNote[]; fromCache: boolean; error: string | null }> {
  const readOffline = async () => {
    const [cached, queue] = await Promise.all([
      readCachedDevotionalNotes(userId),
      readOfflineQueue(userId),
    ]);
    return {
      data: applyPendingSoapNoteMutations(cached, queue, userId),
      fromCache: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readOffline();
  }

  try {
    const { data: remoteNotes, error } = await fetchAllSupabasePages<DevotionalNote>((from, to) =>
      supabase
        .from('devotional_notes')
        .select('*')
        .eq('user_id', userId)
        .order('note_date', { ascending: false })
        .order('updated_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
        .returns<DevotionalNote[]>()
    );

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readOffline();
      }
      return { data: [], fromCache: false, error: error.message };
    }

    // Releer la cola después del fetch remoto para no perder ediciones/borrados locales concurrentes
    const latestQueue = await readOfflineQueue(userId);
    const mergedNotes = applyPendingSoapNoteMutations(remoteNotes, latestQueue, userId);
    await writeCachedDevotionalNotes(userId, mergedNotes);
    return {
      data: mergedNotes,
      fromCache: false,
      error: null,
    };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readOffline();
    }
    return {
      data: [],
      fromCache: false,
      error:
        err instanceof Error ? err.message : 'No se pudieron cargar las notas devocionales.',
    };
  }
}

function safeDeleteTempFile(target: File | string): void {
  try {
    const file = typeof target === 'string' ? new File(target) : target;
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignorar fallos de borrado en caché temporal
  }
}

/**
 * Elimina archivos temporales de exportación (.md / .pdf) en `Paths.cache` (p. ej. al cerrar sesión).
 */
export function cleanupExportedTempFiles(): void {
  if (Platform.OS === 'web') return;

  const cleanDir = (dir: Directory) => {
    try {
      if (!dir.exists) return;
      for (const entry of dir.list()) {
        if (entry instanceof File && (entry.uri.endsWith('.md') || entry.uri.endsWith('.pdf'))) {
          safeDeleteTempFile(entry);
        }
      }
    } catch {
      // Ignorar errores de acceso al directorio de caché
    }
  };

  cleanDir(Paths.cache);
  try {
    cleanDir(new Directory(Paths.cache, 'Print'));
  } catch {
    // Ignorar si no existe subdirectorio Print
  }
}

function triggerWebFileDownload(content: string, filename: string, mimeType: string): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}

export async function exportJournalAsMarkdown(
  dataset: JournalExportDataset
): Promise<ExportActionResult> {
  const markdown = buildJournalMarkdown(dataset);
  const filename = buildExportFilename(dataset.fileSlug, 'md');

  try {
    if (Platform.OS === 'web') {
      const downloaded = triggerWebFileDownload(
        markdown,
        filename,
        'text/markdown;charset=utf-8'
      );
      if (downloaded) {
        return {
          success: true,
          message: `Archivo ${filename} descargado correctamente.`,
        };
      }
      await Clipboard.setStringAsync(markdown);
      return {
        success: true,
        message: 'Markdown copiado al portapapeles.',
      };
    }

    cleanupExportedTempFiles();
    const targetFile = new File(Paths.cache, filename);
    try {
      targetFile.create({ overwrite: true });
      await targetFile.write(markdown);

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        safeDeleteTempFile(targetFile);
        await Clipboard.setStringAsync(markdown);
        return {
          success: true,
          message:
            'Este dispositivo no admite compartir archivos; copiamos el Markdown al portapapeles.',
        };
      }

      // No borrar `targetFile` inmediatamente en Android: apps externas (Gmail/WhatsApp/Drive)
      // leen el URI `content://` de forma asíncrona después de que `shareAsync` resuelve.
      await Sharing.shareAsync(targetFile.uri, {
        mimeType: 'text/markdown',
        dialogTitle: `Exportar diario (${dataset.periodLabel})`,
        UTI: 'net.daringfireball.markdown',
      });

      return {
        success: true,
        message: `Archivo ${filename} listo para guardar o compartir.`,
      };
    } catch (shareErr) {
      safeDeleteTempFile(targetFile);
      throw shareErr;
    }
  } catch (err) {
    return {
      success: false,
      message: '',
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo generar el archivo Markdown.',
    };
  }
}

function triggerWebHtmlPrint(html: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      resolve(false);
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.title = 'Vista de impresión del diario espiritual';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.position = 'fixed';
    iframe.style.insetInlineEnd = '0';
    iframe.style.insetBlockEnd = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      iframe.remove();
    };

    const executePrint = () => {
      const frameWindow = iframe.contentWindow;
      if (!frameWindow) {
        cleanup();
        resolve(false);
        return;
      }

      try {
        frameWindow.addEventListener(
          'afterprint',
          () => {
            setTimeout(cleanup, 300);
          },
          { once: true }
        );
        frameWindow.focus();
        frameWindow.print();
        // Limpieza de respaldo si el navegador no dispara `afterprint`
        setTimeout(cleanup, 60_000);
        resolve(true);
      } catch {
        cleanup();
        resolve(false);
      }
    };

    iframe.addEventListener(
      'load',
      () => {
        // Esperar un frame para que el navegador calcule estilos y fuentes antes de imprimir
        setTimeout(executePrint, 120);
      },
      { once: true }
    );

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}

export async function exportJournalAsPdf(
  dataset: JournalExportDataset
): Promise<ExportActionResult> {
  const html = buildJournalHtml(dataset);

  try {
    if (Platform.OS === 'web') {
      const printed = await triggerWebHtmlPrint(html);
      if (printed) {
        return {
          success: true,
          message:
            'Se abrió la vista de impresión con tu diario completo. Elige «Guardar como PDF» para descargarlo.',
        };
      }
      return {
        success: false,
        message: '',
        error: 'No se pudo preparar el documento PDF en este navegador.',
      };
    }

    cleanupExportedTempFiles();
    const { uri, base64 } = await Print.printToFileAsync({
      html,
      base64: true,
    });

    const filename = buildExportFilename(dataset.fileSlug, 'pdf');
    const targetFile = new File(Paths.cache, filename);

    try {
      let shareUri = uri;
      if (base64) {
        targetFile.create({ overwrite: true });
        await targetFile.write(base64, { encoding: 'base64' });
        shareUri = targetFile.uri;
      } else {
        await new File(uri).copy(targetFile, { overwrite: true });
        shareUri = targetFile.uri;
      }

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        await Print.printAsync({ uri: shareUri });
        return {
          success: true,
          message: 'PDF generado y enviado a la vista de impresión.',
        };
      }

      await Sharing.shareAsync(shareUri, {
        mimeType: 'application/pdf',
        dialogTitle: `Diario Espiritual (${dataset.periodLabel})`,
        UTI: 'com.adobe.pdf',
      });

      return {
        success: true,
        message: `PDF de ${dataset.periodLabel} generado correctamente.`,
      };
    } catch (shareErr) {
      safeDeleteTempFile(targetFile);
      throw shareErr;
    } finally {
      safeDeleteTempFile(uri);
    }
  } catch (err) {
    return {
      success: false,
      message: '',
      error: err instanceof Error ? err.message : 'No se pudo generar el archivo PDF.',
    };
  }
}

export async function copyJournalMarkdownToClipboard(
  dataset: JournalExportDataset
): Promise<ExportActionResult> {
  try {
    const markdown = buildJournalMarkdown(dataset);
    await Clipboard.setStringAsync(markdown);
    return {
      success: true,
      message: 'El contenido en formato Markdown se copió al portapapeles.',
    };
  } catch (err) {
    return {
      success: false,
      message: '',
      error: err instanceof Error ? err.message : 'No se pudo copiar el Markdown.',
    };
  }
}
