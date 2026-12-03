import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  enqueueAndCoalesceMutation,
  type OfflineMutationBody,
  type OfflineQueueItem,
} from '@reading-devo/shared';
import { generateUuidV4 } from './uuid';

const QUEUE_KEY_PREFIX = 'rd:v1';
const BIBLE_READER_INDEX_KEY = 'rd:v1:bible_reader:index';
const BIBLE_READER_ITEM_PREFIX = 'rd:v1:bible_reader:ch:';

type QueueListener = (userId: string, queue: OfflineQueueItem[]) => void;

const listeners = new Set<QueueListener>();
const mutationLocks = new Map<string, Promise<unknown>>();
const inFlightCreateEntities = new Set<string>();

function buildQueueKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}:${userId}:mutation_queue`;
}

function buildInFlightKey(userId: string, entityId: string): string {
  return `${userId}:${entityId}`;
}

function notifyListeners(userId: string, queue: OfflineQueueItem[]): void {
  for (const listener of listeners) {
    try {
      listener(userId, queue);
    } catch (err) {
      console.warn('[offlineQueue] Error en listener:', err);
    }
  }
}

/**
 * Serializa operaciones de lectura/escritura sobre la cola de un usuario para evitar
 * condiciones de carrera si el usuario marca varios capítulos rápidamente sin conexión
 * o al limpiar los datos locales al cerrar sesión.
 */
export function withUserQueueLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const previous = mutationLocks.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  mutationLocks.set(userId, next);
  const cleanup = () => {
    if (mutationLocks.get(userId) === next) {
      mutationLocks.delete(userId);
    }
  };
  void next.then(cleanup, cleanup);
  return next;
}

/**
 * Marca una entidad cuyo `*_CREATE` está actualmente en vuelo hacia Supabase para evitar
 * que un `*_DELETE` concurrente cancele ambos en cola y deje el registro huérfano en servidor.
 */
export function setInFlightCreateEntity(userId: string, entityId: string, active: boolean): void {
  const key = buildInFlightKey(userId, entityId);
  if (active) {
    inFlightCreateEntities.add(key);
  } else {
    inFlightCreateEntities.delete(key);
  }
}

export function subscribeQueueChanges(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function readOfflineQueue(userId: string): Promise<OfflineQueueItem[]> {
  try {
    const raw = await AsyncStorage.getItem(buildQueueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch (err) {
    console.warn('[offlineQueue] Error leyendo cola:', err);
    return [];
  }
}

async function evictBibleReaderCacheForQuota(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(BIBLE_READER_INDEX_KEY);
    if (!raw) return false;
    const keysToRemove: string[] = [BIBLE_READER_INDEX_KEY];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (entry && typeof (entry as { key?: unknown }).key === 'string') {
          keysToRemove.push(`${BIBLE_READER_ITEM_PREFIX}${(entry as { key: string }).key}`);
        }
      }
    }
    await AsyncStorage.multiRemove(keysToRemove);
    return true;
  } catch {
    return false;
  }
}

async function persistQueue(userId: string, queue: OfflineQueueItem[]): Promise<void> {
  const key = buildQueueKey(userId);
  const serialized = JSON.stringify(queue);
  try {
    await AsyncStorage.setItem(key, serialized);
  } catch (firstErr) {
    // Si falló por cuota de almacenamiento, liberar primero la caché descartable del lector bíblico
    const evicted = await evictBibleReaderCacheForQuota();
    if (!evicted) {
      throw firstErr;
    }
    await AsyncStorage.setItem(key, serialized);
  }
  notifyListeners(userId, queue);
}

/**
 * Encola una nueva mutación offline aplicando las reglas de compactación (`enqueueAndCoalesceMutation`).
 */
export async function enqueueOfflineMutation(
  userId: string,
  entityId: string,
  mutation: OfflineMutationBody
): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const incoming: OfflineQueueItem = {
      ...mutation,
      queueId: generateUuidV4(),
      userId,
      entityId,
      createdAt: new Date().toISOString(),
      attempts: 0,
      status: 'pending',
      lastError: null,
    };

    const isDelete =
      incoming.type === 'DAILY_LOG_DELETE' ||
      incoming.type === 'SOAP_NOTE_DELETE' ||
      incoming.type === 'PRAYER_DELETE';

    let next: OfflineQueueItem[];
    if (isDelete && inFlightCreateEntities.has(buildInFlightKey(userId, entityId))) {
      // El CREATE ya salió al servidor: conservar el DELETE para limpiar el registro remoto
      next = [
        ...current.filter((item) => !(item.userId === userId && item.entityId === entityId)),
        incoming,
      ];
    } else {
      next = enqueueAndCoalesceMutation(current, incoming);
    }

    await persistQueue(userId, next);
    return next;
  });
}

export async function removeQueueItem(userId: string, queueId: string): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const next = current.filter((item) => item.queueId !== queueId);
    await persistQueue(userId, next);
    return next;
  });
}

export async function updateQueueItem(
  userId: string,
  queueId: string,
  patch: Partial<Pick<OfflineQueueItem, 'attempts' | 'status' | 'lastError'>>
): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const next = current.map((item) =>
      item.queueId === queueId ? { ...item, ...patch } : item
    );
    await persistQueue(userId, next);
    return next;
  });
}

export async function resetFailedQueueItems(userId: string): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const next = current.map((item) =>
      item.status === 'failed'
        ? { ...item, status: 'pending' as const, attempts: 0, lastError: null }
        : item
    );
    await persistQueue(userId, next);
    return next;
  });
}

/**
 * Descarta las mutaciones marcadas como `failed` y devuelve los elementos descartados
 * para que el llamador pueda limpiar registros optimistas en `offlineCache`.
 */
export async function discardFailedQueueItems(userId: string): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const discarded = current.filter((item) => item.status === 'failed');
    if (discarded.length === 0) {
      return [];
    }
    const next = current.filter((item) => item.status !== 'failed');
    await persistQueue(userId, next);
    return discarded;
  });
}
