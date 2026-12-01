import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  enqueueAndCoalesceMutation,
  type OfflineMutationBody,
  type OfflineQueueItem,
} from '@reading-devo/shared';
import { generateUuidV4 } from './uuid';

const QUEUE_KEY_PREFIX = 'rd:v1';

type QueueListener = (userId: string, queue: OfflineQueueItem[]) => void;

const listeners = new Set<QueueListener>();
const mutationLocks = new Map<string, Promise<unknown>>();

function buildQueueKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}:${userId}:mutation_queue`;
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
 * condiciones de carrera si el usuario marca varios capítulos rápidamente sin conexión.
 */
function withUserQueueLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const previous = mutationLocks.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  mutationLocks.set(userId, next);
  next.finally(() => {
    if (mutationLocks.get(userId) === next) {
      mutationLocks.delete(userId);
    }
  });
  return next;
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

async function persistQueue(userId: string, queue: OfflineQueueItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(buildQueueKey(userId), JSON.stringify(queue));
  } catch (err) {
    console.warn('[offlineQueue] Error guardando cola:', err);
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
    const next = enqueueAndCoalesceMutation(current, incoming);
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

export async function discardFailedQueueItems(userId: string): Promise<OfflineQueueItem[]> {
  return withUserQueueLock(userId, async () => {
    const current = await readOfflineQueue(userId);
    const next = current.filter((item) => item.status !== 'failed');
    await persistQueue(userId, next);
    return next;
  });
}
