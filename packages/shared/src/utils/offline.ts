import type {
  DailyLog,
  DevotionalNote,
  PlanPortion,
  PrayerRequest,
} from '../types/database';
import { compareIsoTimestampsDesc } from './calendar';

export type OfflineMutationStatus = 'pending' | 'failed';

export interface OfflineDailyLogCreateFreePayload {
  log: DailyLog;
}

export interface OfflineDailyLogCreatePlanPayload {
  log: DailyLog;
  enrollmentId: string;
  planTotalDays: number;
  enrollmentCurrentDay: number;
  enrollmentStartedAt: string;
  currentDayPortions: PlanPortion[];
  completedKeysBefore: string[];
}

export interface OfflineDailyLogDeletePayload {
  logId: string;
  planId?: string | null;
  planPortionId?: string | null;
  bookCode?: string;
  chapter?: number;
  logDate?: string;
  isFreeReading?: boolean;
}

export interface OfflineSoapNoteCreatePayload {
  note: DevotionalNote;
}

export interface OfflineSoapNoteUpdatePayload {
  noteId: string;
  updates: {
    note_date?: string;
    book_code?: string | null;
    chapter?: number | null;
    scripture?: string | null;
    observation?: string | null;
    application?: string | null;
    prayer?: string | null;
    tags?: string[];
    is_favorite?: boolean;
    updated_at: string;
  };
}

export interface OfflineSoapNoteDeletePayload {
  noteId: string;
}

export interface OfflinePrayerCreatePayload {
  prayer: PrayerRequest;
}

export interface OfflinePrayerUpdatePayload {
  prayerId: string;
  updates: {
    title?: string;
    details?: string | null;
    linked_passage?: string | null;
    is_answered?: boolean;
    answered_at?: string | null;
    testimony?: string | null;
  };
}

export interface OfflinePrayerDeletePayload {
  prayerId: string;
}

export interface OfflineProfileUpdatePayload {
  full_name?: string;
  avatar_url?: string | null;
  preferred_translation?: string;
  daily_reminder_time?: string | null;
}

export type OfflineMutationBody =
  | { type: 'DAILY_LOG_CREATE_FREE'; payload: OfflineDailyLogCreateFreePayload }
  | { type: 'DAILY_LOG_CREATE_PLAN'; payload: OfflineDailyLogCreatePlanPayload }
  | { type: 'DAILY_LOG_DELETE'; payload: OfflineDailyLogDeletePayload }
  | { type: 'SOAP_NOTE_CREATE'; payload: OfflineSoapNoteCreatePayload }
  | { type: 'SOAP_NOTE_UPDATE'; payload: OfflineSoapNoteUpdatePayload }
  | { type: 'SOAP_NOTE_DELETE'; payload: OfflineSoapNoteDeletePayload }
  | { type: 'PRAYER_CREATE'; payload: OfflinePrayerCreatePayload }
  | { type: 'PRAYER_UPDATE'; payload: OfflinePrayerUpdatePayload }
  | { type: 'PRAYER_DELETE'; payload: OfflinePrayerDeletePayload }
  | { type: 'PROFILE_UPDATE'; payload: OfflineProfileUpdatePayload };

export type OfflineQueueItem = OfflineMutationBody & {
  queueId: string;
  userId: string;
  entityId: string;
  createdAt: string;
  attempts: number;
  status: OfflineMutationStatus;
  lastError: string | null;
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(obj) as Array<keyof T>) {
    if (obj[key] !== undefined) out[key] = obj[key];
  }
  return out;
}

/**
 * Encola una nueva mutación offline aplicando reglas determinísticas de compactación (*coalescing*):
 * - CREATE + DELETE de la misma entidad -> se cancelan mutuamente (0 operaciones a enviar).
 * - CREATE + UPDATE de la misma entidad -> se fusionan en el CREATE original (con nuevo queueId).
 * - UPDATE + UPDATE de la misma entidad -> se fusionan en un único UPDATE (con nuevo queueId).
 * - UPDATE + DELETE de la misma entidad -> se elimina el UPDATE y queda solo el DELETE.
 */
export function enqueueAndCoalesceMutation(
  queue: OfflineQueueItem[],
  incoming: OfflineQueueItem
): OfflineQueueItem[] {
  const next = [...queue];
  const sameEntity = (item: OfflineQueueItem) =>
    item.userId === incoming.userId && item.entityId === incoming.entityId;

  // 1. Lecturas (daily_logs): DELETE cancela un CREATE offline previo de la misma lectura
  if (incoming.type === 'DAILY_LOG_DELETE') {
    const createIdx = next.findIndex(
      (item) =>
        sameEntity(item) &&
        (item.type === 'DAILY_LOG_CREATE_FREE' || item.type === 'DAILY_LOG_CREATE_PLAN')
    );
    if (createIdx !== -1) {
      next.splice(createIdx, 1);
      return next;
    }
    const alreadyDeleting = next.some(
      (item) => sameEntity(item) && item.type === 'DAILY_LOG_DELETE'
    );
    if (alreadyDeleting) return next;
    next.push(incoming);
    return next;
  }

  // 2. Notas SOAP (devotional_notes)
  if (incoming.type === 'SOAP_NOTE_UPDATE') {
    const cleanUpdates = stripUndefined(incoming.payload.updates) as OfflineSoapNoteUpdatePayload['updates'];
    const createIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'SOAP_NOTE_CREATE'
    );
    if (createIdx !== -1) {
      const existing = next[createIdx];
      if (existing.type === 'SOAP_NOTE_CREATE') {
        next[createIdx] = {
          ...existing,
          queueId: incoming.queueId,
          attempts: 0,
          status: 'pending',
          lastError: null,
          payload: {
            note: {
              ...existing.payload.note,
              ...cleanUpdates,
            },
          },
        };
        return next;
      }
    }

    const updateIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'SOAP_NOTE_UPDATE'
    );
    if (updateIdx !== -1) {
      const existing = next[updateIdx];
      if (existing.type === 'SOAP_NOTE_UPDATE') {
        next[updateIdx] = {
          ...existing,
          queueId: incoming.queueId,
          attempts: 0,
          status: 'pending',
          lastError: null,
          payload: {
            noteId: existing.payload.noteId,
            updates: {
              ...existing.payload.updates,
              ...cleanUpdates,
            },
          },
        };
        return next;
      }
    }

    next.push({
      ...incoming,
      payload: { noteId: incoming.payload.noteId, updates: cleanUpdates },
    });
    return next;
  }

  if (incoming.type === 'SOAP_NOTE_DELETE') {
    const createIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'SOAP_NOTE_CREATE'
    );
    if (createIdx !== -1) {
      return next.filter(
        (item) =>
          !(
            sameEntity(item) &&
            (item.type === 'SOAP_NOTE_CREATE' || item.type === 'SOAP_NOTE_UPDATE')
          )
      );
    }

    const filtered = next.filter(
      (item) =>
        !(
          sameEntity(item) &&
          (item.type === 'SOAP_NOTE_UPDATE' || item.type === 'SOAP_NOTE_DELETE')
        )
    );
    filtered.push(incoming);
    return filtered;
  }

  // 3. Peticiones de Oración (prayer_requests)
  if (incoming.type === 'PRAYER_UPDATE') {
    const cleanUpdates = stripUndefined(incoming.payload.updates) as OfflinePrayerUpdatePayload['updates'];
    const createIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'PRAYER_CREATE'
    );
    if (createIdx !== -1) {
      const existing = next[createIdx];
      if (existing.type === 'PRAYER_CREATE') {
        next[createIdx] = {
          ...existing,
          queueId: incoming.queueId,
          attempts: 0,
          status: 'pending',
          lastError: null,
          payload: {
            prayer: {
              ...existing.payload.prayer,
              ...cleanUpdates,
            },
          },
        };
        return next;
      }
    }

    const updateIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'PRAYER_UPDATE'
    );
    if (updateIdx !== -1) {
      const existing = next[updateIdx];
      if (existing.type === 'PRAYER_UPDATE') {
        next[updateIdx] = {
          ...existing,
          queueId: incoming.queueId,
          attempts: 0,
          status: 'pending',
          lastError: null,
          payload: {
            prayerId: existing.payload.prayerId,
            updates: {
              ...existing.payload.updates,
              ...cleanUpdates,
            },
          },
        };
        return next;
      }
    }

    next.push({
      ...incoming,
      payload: { prayerId: incoming.payload.prayerId, updates: cleanUpdates },
    });
    return next;
  }

  if (incoming.type === 'PRAYER_DELETE') {
    const createIdx = next.findIndex(
      (item) => sameEntity(item) && item.type === 'PRAYER_CREATE'
    );
    if (createIdx !== -1) {
      return next.filter(
        (item) =>
          !(
            sameEntity(item) &&
            (item.type === 'PRAYER_CREATE' || item.type === 'PRAYER_UPDATE')
          )
      );
    }

    const filtered = next.filter(
      (item) =>
        !(
          sameEntity(item) &&
          (item.type === 'PRAYER_UPDATE' || item.type === 'PRAYER_DELETE')
        )
    );
    filtered.push(incoming);
    return filtered;
  }

  // 4. Perfil (profiles): fusionar múltiples actualizaciones de perfil en una sola
  if (incoming.type === 'PROFILE_UPDATE') {
    const cleanPayload = stripUndefined(incoming.payload as Record<string, unknown>) as OfflineProfileUpdatePayload;
    const profileIdx = next.findIndex(
      (item) => item.type === 'PROFILE_UPDATE' && sameEntity(item)
    );
    if (profileIdx !== -1) {
      const existing = next[profileIdx];
      if (existing.type === 'PROFILE_UPDATE') {
        next[profileIdx] = {
          ...existing,
          queueId: incoming.queueId,
          attempts: 0,
          status: 'pending',
          lastError: null,
          payload: {
            ...existing.payload,
            ...cleanPayload,
          },
        };
        return next;
      }
    }
    next.push({
      ...incoming,
      payload: cleanPayload,
    });
    return next;
  }

  next.push(incoming);
  return next;
}

/**
 * Superpone mutaciones offline pendientes de `daily_logs` sobre una lista base (remota o en caché).
 */
export function applyPendingDailyLogMutations(
  baseLogs: DailyLog[],
  queue: OfflineQueueItem[],
  userId?: string
): DailyLog[] {
  const byId = new Map<string, DailyLog>();
  for (const log of baseLogs) {
    byId.set(log.id, log);
  }

  for (const item of queue) {
    if (userId && item.userId !== userId) continue;
    if (item.type === 'DAILY_LOG_CREATE_FREE' || item.type === 'DAILY_LOG_CREATE_PLAN') {
      byId.set(item.payload.log.id, item.payload.log);
    } else if (item.type === 'DAILY_LOG_DELETE') {
      byId.delete(item.payload.logId);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
    return compareIsoTimestampsDesc(a.created_at, b.created_at);
  });
}

/**
 * Superpone mutaciones offline pendientes de `devotional_notes` sobre una lista base.
 */
export function applyPendingSoapNoteMutations(
  baseNotes: DevotionalNote[],
  queue: OfflineQueueItem[],
  userId?: string
): DevotionalNote[] {
  const byId = new Map<string, DevotionalNote>();
  for (const note of baseNotes) {
    byId.set(note.id, note);
  }

  for (const item of queue) {
    if (userId && item.userId !== userId) continue;
    if (item.type === 'SOAP_NOTE_CREATE') {
      byId.set(item.payload.note.id, item.payload.note);
    } else if (item.type === 'SOAP_NOTE_UPDATE') {
      const existing = byId.get(item.payload.noteId);
      if (existing) {
        byId.set(item.payload.noteId, {
          ...existing,
          ...stripUndefined(item.payload.updates),
        });
      }
    } else if (item.type === 'SOAP_NOTE_DELETE') {
      byId.delete(item.payload.noteId);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
    return compareIsoTimestampsDesc(a.updated_at, b.updated_at);
  });
}

/**
 * Superpone mutaciones offline pendientes de `prayer_requests` sobre una lista base.
 */
export function applyPendingPrayerMutations(
  basePrayers: PrayerRequest[],
  queue: OfflineQueueItem[],
  userId?: string
): PrayerRequest[] {
  const byId = new Map<string, PrayerRequest>();
  for (const prayer of basePrayers) {
    byId.set(prayer.id, prayer);
  }

  for (const item of queue) {
    if (userId && item.userId !== userId) continue;
    if (item.type === 'PRAYER_CREATE') {
      byId.set(item.payload.prayer.id, item.payload.prayer);
    } else if (item.type === 'PRAYER_UPDATE') {
      const existing = byId.get(item.payload.prayerId);
      if (existing) {
        byId.set(item.payload.prayerId, {
          ...existing,
          ...stripUndefined(item.payload.updates),
        });
      }
    } else if (item.type === 'PRAYER_DELETE') {
      byId.delete(item.payload.prayerId);
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    compareIsoTimestampsDesc(a.created_at, b.created_at)
  );
}

/**
 * Recolecta los IDs de entidades que tienen alguna mutación pendiente o fallida en cola
 * para mostrar un indicador visual ("Pendiente") en la UI.
 */
export function collectPendingEntityIds(queue: OfflineQueueItem[], userId?: string): Set<string> {
  const ids = new Set<string>();
  for (const item of queue) {
    if (userId && item.userId !== userId) continue;
    ids.add(item.entityId);
  }
  return ids;
}
