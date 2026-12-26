import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ActivePlanDailyState,
  DailyLog,
  DevotionalNote,
  OfflineQueueItem,
  PlanDayRequirement,
  PrayerRequest,
  UserProfile,
} from '@reading-devo/shared';
import { withUserQueueLock } from './offlineQueue';

const CACHE_PREFIX = 'rd:v1';

// Límites por clave para evitar superar CursorWindow (2 MB Android) o cuota localStorage Web (5 MB).
// 2,000 logs (~450 KB) cubren toda la Biblia (1,189 capítulos) + historial reciente offline.
const MAX_CACHED_DAILY_LOGS = 2000;
const MAX_CACHED_DEVOTIONAL_NOTES = 250;
const MAX_CACHED_PRAYER_REQUESTS = 300;
const MAX_CACHED_PLAN_DAY_REQUIREMENTS = 400;
const MAX_CACHED_PLAN_TITLES = 100;

export interface CachedCalendarMeta {
  portionToPlanDayId: Record<string, string>;
  planDayRequirements: Record<string, PlanDayRequirement>;
  planTitlesById: Record<string, string>;
}

const CACHE_ONLY_RESOURCES = [
  'profile',
  'daily_logs',
  'devotional_notes',
  'prayer_requests',
  'active_plans',
  'calendar_meta',
  'last_synced_at',
] as const;

const RESOURCE_KEYS = [...CACHE_ONLY_RESOURCES, 'mutation_queue'] as const;

type CacheResource = (typeof RESOURCE_KEYS)[number];

function buildKey(userId: string, resource: CacheResource): string {
  return `${CACHE_PREFIX}:${userId}:${resource}`;
}

const cacheLocks = new Map<string, Promise<unknown>>();
const dailyLogsChangeListeners = new Set<(userId: string) => void>();

/**
 * Suscribe un oyente que se ejecuta cada vez que cambia la caché local de `daily_logs`
 * (alta, fusión o eliminación, online u offline).
 */
export function subscribeDailyLogsCacheChanged(
  listener: (userId: string) => void
): () => void {
  dailyLogsChangeListeners.add(listener);
  return () => {
    dailyLogsChangeListeners.delete(listener);
  };
}

export function clearCachedActivePlans(userId: string): Promise<void> {
  return withCacheLock(userId, 'active_plans', async () => {
    try {
      await AsyncStorage.removeItem(buildKey(userId, 'active_plans'));
    } catch {
      // No bloquear flujos principales si falla limpieza de caché
    }
  });
}

function notifyDailyLogsCacheChanged(userId: string): void {
  for (const listener of dailyLogsChangeListeners) {
    try {
      listener(userId);
    } catch (err) {
      console.warn('[offlineCache] Error notificando cambio de daily_logs:', err);
    }
  }
}

function withCacheLock<T>(
  userId: string,
  resource: CacheResource,
  task: () => Promise<T>
): Promise<T> {
  const lockKey = `${userId}:${resource}`;
  const previous = cacheLocks.get(lockKey) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  cacheLocks.set(lockKey, next);
  const cleanup = () => {
    if (cacheLocks.get(lockKey) === next) {
      cacheLocks.delete(lockKey);
    }
  };
  void next.then(cleanup, cleanup);
  return next;
}

function withAllCacheLocks<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const acquireAt = (index: number): Promise<T> => {
    if (index >= CACHE_ONLY_RESOURCES.length) {
      return task();
    }
    return withCacheLock(userId, CACHE_ONLY_RESOURCES[index], () => acquireAt(index + 1));
  };
  return acquireAt(0);
}

async function readJson<T>(userId: string, resource: CacheResource): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(buildKey(userId, resource));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[offlineCache] Error leyendo ${resource}:`, err);
    return null;
  }
}

async function writeJson(userId: string, resource: CacheResource, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(buildKey(userId, resource), JSON.stringify(value));
  } catch (err) {
    console.warn(`[offlineCache] Error escribiendo ${resource}:`, err);
  }
}

function sortAndBoundDailyLogs(logs: DailyLog[]): DailyLog[] {
  return [...logs]
    .sort((a, b) => {
      if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
      return b.created_at.localeCompare(a.created_at);
    })
    .slice(0, MAX_CACHED_DAILY_LOGS);
}

function sortAndBoundDevotionalNotes(notes: DevotionalNote[]): DevotionalNote[] {
  return [...notes]
    .sort((a, b) => {
      if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
      return b.updated_at.localeCompare(a.updated_at);
    })
    .slice(0, MAX_CACHED_DEVOTIONAL_NOTES);
}

function sortAndBoundPrayerRequests(prayers: PrayerRequest[]): PrayerRequest[] {
  return [...prayers]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, MAX_CACHED_PRAYER_REQUESTS);
}

function pruneCalendarMeta(meta: CachedCalendarMeta): CachedCalendarMeta {
  const reqEntries = Object.entries(meta.planDayRequirements);
  const keptReqEntries =
    reqEntries.length > MAX_CACHED_PLAN_DAY_REQUIREMENTS
      ? reqEntries.slice(reqEntries.length - MAX_CACHED_PLAN_DAY_REQUIREMENTS)
      : reqEntries;

  const keptDayIds = new Set(keptReqEntries.map(([dayId]) => dayId));
  const planDayRequirements = Object.fromEntries(keptReqEntries);

  const portionToPlanDayId: Record<string, string> = {};
  for (const [portionId, dayId] of Object.entries(meta.portionToPlanDayId)) {
    if (keptDayIds.has(dayId)) {
      portionToPlanDayId[portionId] = dayId;
    }
  }

  const titleEntries = Object.entries(meta.planTitlesById);
  const keptTitleEntries =
    titleEntries.length > MAX_CACHED_PLAN_TITLES
      ? titleEntries.slice(titleEntries.length - MAX_CACHED_PLAN_TITLES)
      : titleEntries;

  return {
    portionToPlanDayId,
    planDayRequirements,
    planTitlesById: Object.fromEntries(keptTitleEntries),
  };
}

// --- Perfil ---

export async function readCachedProfile(userId: string): Promise<UserProfile | null> {
  return readJson<UserProfile>(userId, 'profile');
}

export function writeCachedProfile(userId: string, profile: UserProfile): Promise<void> {
  return withCacheLock(userId, 'profile', async () => {
    await writeJson(userId, 'profile', profile);
  });
}

// --- Lecturas Diarias (daily_logs) ---

export async function readCachedDailyLogs(userId: string): Promise<DailyLog[]> {
  return (await readJson<DailyLog[]>(userId, 'daily_logs')) ?? [];
}

export function writeCachedDailyLogs(userId: string, logs: DailyLog[]): Promise<void> {
  return withCacheLock(userId, 'daily_logs', async () => {
    await writeJson(userId, 'daily_logs', sortAndBoundDailyLogs(logs));
    notifyDailyLogsCacheChanged(userId);
  });
}

/**
 * Fusiona un subconjunto recién consultado (por ejemplo un día o un rango de fechas)
 * dentro de la caché global de `daily_logs`, reemplazando los registros dentro del rango
 * indicado sin borrar los registros de otras fechas.
 */
export function mergeCachedDailyLogs(
  userId: string,
  incoming: DailyLog[],
  replaceScope?: { startDate: string; endDate: string }
): Promise<DailyLog[]> {
  return withCacheLock(userId, 'daily_logs', async () => {
    const existing = await readCachedDailyLogs(userId);
    const byId = new Map<string, DailyLog>();

    for (const log of existing) {
      if (
        replaceScope &&
        log.log_date >= replaceScope.startDate &&
        log.log_date <= replaceScope.endDate
      ) {
        continue;
      }
      byId.set(log.id, log);
    }

    for (const log of incoming) {
      byId.set(log.id, log);
    }

    const merged = sortAndBoundDailyLogs(Array.from(byId.values()));
    await writeJson(userId, 'daily_logs', merged);
    notifyDailyLogsCacheChanged(userId);
    return merged;
  });
}

export function removeCachedDailyLogsByIds(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return Promise.resolve();
  return withCacheLock(userId, 'daily_logs', async () => {
    const removeSet = new Set(ids);
    const existing = await readCachedDailyLogs(userId);
    const next = existing.filter((item) => !removeSet.has(item.id));
    await writeJson(userId, 'daily_logs', next);
    notifyDailyLogsCacheChanged(userId);
  });
}

// --- Notas Devocionales SOAP (devotional_notes) ---

export async function readCachedDevotionalNotes(userId: string): Promise<DevotionalNote[]> {
  return (await readJson<DevotionalNote[]>(userId, 'devotional_notes')) ?? [];
}

export function writeCachedDevotionalNotes(
  userId: string,
  notes: DevotionalNote[]
): Promise<void> {
  return withCacheLock(userId, 'devotional_notes', async () => {
    await writeJson(userId, 'devotional_notes', sortAndBoundDevotionalNotes(notes));
  });
}

export function mergeCachedDevotionalNotes(
  userId: string,
  incoming: DevotionalNote[],
  replaceScope?: { startDate: string; endDate: string }
): Promise<DevotionalNote[]> {
  return withCacheLock(userId, 'devotional_notes', async () => {
    const existing = await readCachedDevotionalNotes(userId);
    const byId = new Map<string, DevotionalNote>();

    for (const note of existing) {
      if (
        replaceScope &&
        note.note_date >= replaceScope.startDate &&
        note.note_date <= replaceScope.endDate
      ) {
        continue;
      }
      byId.set(note.id, note);
    }

    for (const note of incoming) {
      byId.set(note.id, note);
    }

    const merged = sortAndBoundDevotionalNotes(Array.from(byId.values()));
    await writeJson(userId, 'devotional_notes', merged);
    return merged;
  });
}

export function removeCachedDevotionalNote(userId: string, noteId: string): Promise<void> {
  return withCacheLock(userId, 'devotional_notes', async () => {
    const existing = await readCachedDevotionalNotes(userId);
    await writeJson(
      userId,
      'devotional_notes',
      existing.filter((item) => item.id !== noteId)
    );
  });
}

// --- Peticiones de Oración (prayer_requests) ---

export async function readCachedPrayerRequests(userId: string): Promise<PrayerRequest[]> {
  return (await readJson<PrayerRequest[]>(userId, 'prayer_requests')) ?? [];
}

export function writeCachedPrayerRequests(
  userId: string,
  prayers: PrayerRequest[]
): Promise<void> {
  return withCacheLock(userId, 'prayer_requests', async () => {
    await writeJson(userId, 'prayer_requests', sortAndBoundPrayerRequests(prayers));
  });
}

export function upsertCachedPrayerRequest(
  userId: string,
  prayer: PrayerRequest
): Promise<void> {
  return withCacheLock(userId, 'prayer_requests', async () => {
    const existing = await readCachedPrayerRequests(userId);
    const next = [prayer, ...existing.filter((item) => item.id !== prayer.id)];
    await writeJson(userId, 'prayer_requests', sortAndBoundPrayerRequests(next));
  });
}

export function removeCachedPrayerRequest(userId: string, prayerId: string): Promise<void> {
  return withCacheLock(userId, 'prayer_requests', async () => {
    const existing = await readCachedPrayerRequests(userId);
    await writeJson(
      userId,
      'prayer_requests',
      sortAndBoundPrayerRequests(existing.filter((item) => item.id !== prayerId))
    );
  });
}

/**
 * Elimina de la caché local los registros optimistas (`*_CREATE`) asociados a mutaciones
 * fallidas que el usuario decidió descartar.
 */
export async function removeCachedOptimisticItems(
  userId: string,
  discardedItems: OfflineQueueItem[]
): Promise<void> {
  if (discardedItems.length === 0) return;

  const logIds: string[] = [];
  const noteIds = new Set<string>();
  const prayerIds = new Set<string>();

  for (const item of discardedItems) {
    if (item.userId !== userId) continue;
    if (item.type === 'DAILY_LOG_CREATE_FREE' || item.type === 'DAILY_LOG_CREATE_PLAN') {
      logIds.push(item.payload.log.id);
    } else if (item.type === 'SOAP_NOTE_CREATE') {
      noteIds.add(item.payload.note.id);
    } else if (item.type === 'PRAYER_CREATE') {
      prayerIds.add(item.payload.prayer.id);
    }
  }

  const tasks: Array<Promise<void>> = [];

  if (logIds.length > 0) {
    tasks.push(removeCachedDailyLogsByIds(userId, logIds));
  }

  if (noteIds.size > 0) {
    tasks.push(
      withCacheLock(userId, 'devotional_notes', async () => {
        const existing = await readCachedDevotionalNotes(userId);
        await writeJson(
          userId,
          'devotional_notes',
          existing.filter((item) => !noteIds.has(item.id))
        );
      })
    );
  }

  if (prayerIds.size > 0) {
    tasks.push(
      withCacheLock(userId, 'prayer_requests', async () => {
        const existing = await readCachedPrayerRequests(userId);
        await writeJson(
          userId,
          'prayer_requests',
          existing.filter((item) => !prayerIds.has(item.id))
        );
      })
    );
  }

  await Promise.all(tasks);
}

// --- Planes activos (para lectura de porciones del día en modo offline) ---

export async function readCachedActivePlans(userId: string): Promise<ActivePlanDailyState[]> {
  return (await readJson<ActivePlanDailyState[]>(userId, 'active_plans')) ?? [];
}

export function writeCachedActivePlans(
  userId: string,
  plans: ActivePlanDailyState[]
): Promise<void> {
  return withCacheLock(userId, 'active_plans', async () => {
    await writeJson(userId, 'active_plans', plans);
  });
}

// --- Metadatos de Calendario ---

export async function readCachedCalendarMeta(userId: string): Promise<CachedCalendarMeta> {
  return (
    (await readJson<CachedCalendarMeta>(userId, 'calendar_meta')) ?? {
      portionToPlanDayId: {},
      planDayRequirements: {},
      planTitlesById: {},
    }
  );
}

export function mergeCachedCalendarMeta(
  userId: string,
  incoming: CachedCalendarMeta
): Promise<void> {
  return withCacheLock(userId, 'calendar_meta', async () => {
    const existing = await readCachedCalendarMeta(userId);
    const merged = pruneCalendarMeta({
      portionToPlanDayId: { ...existing.portionToPlanDayId, ...incoming.portionToPlanDayId },
      planDayRequirements: { ...existing.planDayRequirements, ...incoming.planDayRequirements },
      planTitlesById: { ...existing.planTitlesById, ...incoming.planTitlesById },
    });
    await writeJson(userId, 'calendar_meta', merged);
  });
}

// --- Marca de última sincronización ---

export async function readLastSyncedAt(userId: string): Promise<string | null> {
  return readJson<string>(userId, 'last_synced_at');
}

export function writeLastSyncedAt(userId: string, iso: string): Promise<void> {
  return withCacheLock(userId, 'last_synced_at', async () => {
    await writeJson(userId, 'last_synced_at', iso);
  });
}

// --- Limpieza al cerrar sesión (privacidad en dispositivos compartidos) ---

export async function clearUserOfflineData(userId: string): Promise<void> {
  await withUserQueueLock(userId, () =>
    withAllCacheLocks(userId, async () => {
      try {
        await AsyncStorage.multiRemove(RESOURCE_KEYS.map((res) => buildKey(userId, res)));
      } catch (err) {
        console.warn('[offlineCache] Error limpiando caché del usuario:', err);
      }
    })
  );
}
