import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ActivePlanDailyState,
  DailyLog,
  DevotionalNote,
  PlanDayRequirement,
  PrayerRequest,
  UserProfile,
} from '@reading-devo/shared';

const CACHE_PREFIX = 'rd:v1';

export interface CachedCalendarMeta {
  portionToPlanDayId: Record<string, string>;
  planDayRequirements: Record<string, PlanDayRequirement>;
  planTitlesById: Record<string, string>;
}

const RESOURCE_KEYS = [
  'profile',
  'daily_logs',
  'devotional_notes',
  'prayer_requests',
  'active_plans',
  'calendar_meta',
  'last_synced_at',
  'mutation_queue',
] as const;

type CacheResource = (typeof RESOURCE_KEYS)[number];

function buildKey(userId: string, resource: CacheResource): string {
  return `${CACHE_PREFIX}:${userId}:${resource}`;
}

const cacheLocks = new Map<string, Promise<unknown>>();

function withCacheLock<T>(
  userId: string,
  resource: CacheResource,
  task: () => Promise<T>
): Promise<T> {
  const lockKey = `${userId}:${resource}`;
  const previous = cacheLocks.get(lockKey) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  cacheLocks.set(lockKey, next);
  next.finally(() => {
    if (cacheLocks.get(lockKey) === next) {
      cacheLocks.delete(lockKey);
    }
  });
  return next;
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

// --- Perfil ---

export async function readCachedProfile(userId: string): Promise<UserProfile | null> {
  return readJson<UserProfile>(userId, 'profile');
}

export async function writeCachedProfile(userId: string, profile: UserProfile): Promise<void> {
  await writeJson(userId, 'profile', profile);
}

// --- Lecturas Diarias (daily_logs) ---

export async function readCachedDailyLogs(userId: string): Promise<DailyLog[]> {
  return (await readJson<DailyLog[]>(userId, 'daily_logs')) ?? [];
}

export async function writeCachedDailyLogs(userId: string, logs: DailyLog[]): Promise<void> {
  const sorted = [...logs].sort((a, b) => {
    if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
    return b.created_at.localeCompare(a.created_at);
  });
  await writeJson(userId, 'daily_logs', sorted);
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

    const merged = Array.from(byId.values()).sort((a, b) => {
      if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
      return b.created_at.localeCompare(a.created_at);
    });

    await writeJson(userId, 'daily_logs', merged);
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
  });
}

// --- Notas Devocionales SOAP (devotional_notes) ---

export async function readCachedDevotionalNotes(userId: string): Promise<DevotionalNote[]> {
  return (await readJson<DevotionalNote[]>(userId, 'devotional_notes')) ?? [];
}

export async function writeCachedDevotionalNotes(
  userId: string,
  notes: DevotionalNote[]
): Promise<void> {
  const sorted = [...notes].sort((a, b) => {
    if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
    return b.updated_at.localeCompare(a.updated_at);
  });
  await writeJson(userId, 'devotional_notes', sorted);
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

    const merged = Array.from(byId.values()).sort((a, b) => {
      if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
      return b.updated_at.localeCompare(a.updated_at);
    });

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

export async function writeCachedPrayerRequests(
  userId: string,
  prayers: PrayerRequest[]
): Promise<void> {
  const sorted = [...prayers].sort((a, b) => b.created_at.localeCompare(a.created_at));
  await writeJson(userId, 'prayer_requests', sorted);
}

export function upsertCachedPrayerRequest(
  userId: string,
  prayer: PrayerRequest
): Promise<void> {
  return withCacheLock(userId, 'prayer_requests', async () => {
    const existing = await readCachedPrayerRequests(userId);
    const next = [prayer, ...existing.filter((item) => item.id !== prayer.id)];
    await writeCachedPrayerRequests(userId, next);
  });
}

export function removeCachedPrayerRequest(userId: string, prayerId: string): Promise<void> {
  return withCacheLock(userId, 'prayer_requests', async () => {
    const existing = await readCachedPrayerRequests(userId);
    await writeCachedPrayerRequests(
      userId,
      existing.filter((item) => item.id !== prayerId)
    );
  });
}

// --- Planes activos (para lectura de porciones del día en modo offline) ---

export async function readCachedActivePlans(userId: string): Promise<ActivePlanDailyState[]> {
  return (await readJson<ActivePlanDailyState[]>(userId, 'active_plans')) ?? [];
}

export async function writeCachedActivePlans(
  userId: string,
  plans: ActivePlanDailyState[]
): Promise<void> {
  await writeJson(userId, 'active_plans', plans);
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
    await writeJson(userId, 'calendar_meta', {
      portionToPlanDayId: { ...existing.portionToPlanDayId, ...incoming.portionToPlanDayId },
      planDayRequirements: { ...existing.planDayRequirements, ...incoming.planDayRequirements },
      planTitlesById: { ...existing.planTitlesById, ...incoming.planTitlesById },
    });
  });
}

// --- Marca de última sincronización ---

export async function readLastSyncedAt(userId: string): Promise<string | null> {
  return readJson<string>(userId, 'last_synced_at');
}

export async function writeLastSyncedAt(userId: string, iso: string): Promise<void> {
  await writeJson(userId, 'last_synced_at', iso);
}

// --- Limpieza al cerrar sesión (privacidad en dispositivos compartidos) ---

export async function clearUserOfflineData(userId: string): Promise<void> {
  try {
    await AsyncStorage.multiRemove(RESOURCE_KEYS.map((res) => buildKey(userId, res)));
  } catch (err) {
    console.warn('[offlineCache] Error limpiando caché del usuario:', err);
  }
}
