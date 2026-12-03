import {
  applyPendingPrayerMutations,
  cleanOptionalText,
  type PrayerRequest,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchAllSupabasePages } from '../lib/supabasePagination';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  readCachedPrayerRequests,
  removeCachedPrayerRequest,
  upsertCachedPrayerRequest,
  writeCachedPrayerRequests,
} from '../offline/offlineCache';
import { enqueueOfflineMutation, readOfflineQueue } from '../offline/offlineQueue';
import { generateUuidV4 } from '../offline/uuid';

export interface CreatePrayerParams {
  userId: string;
  title: string;
  details?: string | null;
  linkedPassage?: string | null;
}

export interface UpdatePrayerParams {
  title?: string;
  details?: string | null;
  linked_passage?: string | null;
  is_answered?: boolean;
  answered_at?: string | null;
  testimony?: string | null;
}

export interface PrayerListResult {
  data: PrayerRequest[];
  fromCache: boolean;
  error: string | null;
}

export interface PrayerMutationResult {
  data: PrayerRequest | null;
  queuedOffline: boolean;
  error: string | null;
}

/**
 * Carga las peticiones de oración estrictamente privadas del usuario (`prayer_requests`).
 * Online: consulta Supabase paginado, actualiza caché y aplica cualquier cambio local pendiente.
 * Offline: responde de inmediato desde caché local + cola pendiente sin pérdida de datos.
 */
export async function fetchPrayerRequests(userId: string): Promise<PrayerListResult> {
  const readFromCache = async (): Promise<PrayerListResult> => {
    const [cached, queue] = await Promise.all([
      readCachedPrayerRequests(userId),
      readOfflineQueue(userId),
    ]);
    return {
      data: applyPendingPrayerMutations(cached, queue, userId),
      fromCache: true,
      error: null,
    };
  };

  if (!getGlobalOnlineState()) {
    return readFromCache();
  }

  try {
    const { data, error } = await fetchAllSupabasePages<PrayerRequest>((from, to) =>
      supabase
        .from('prayer_requests')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
        .returns<PrayerRequest[]>()
    );

    if (error) {
      if (isLikelyNetworkError(error)) {
        return readFromCache();
      }
      return { data: [], fromCache: false, error: error.message };
    }

    // Releer la cola después del fetch remoto para no pisar mutaciones creadas mientras cargaba
    const latestQueue = await readOfflineQueue(userId);
    const merged = applyPendingPrayerMutations(data, latestQueue, userId);
    await writeCachedPrayerRequests(userId, merged);
    return { data: merged, fromCache: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readFromCache();
    }
    return {
      data: [],
      fromCache: false,
      error: err instanceof Error ? err.message : 'No se pudieron cargar tus peticiones.',
    };
  }
}

export async function createPrayerRequest(
  params: CreatePrayerParams
): Promise<PrayerMutationResult> {
  const trimmedTitle = params.title.trim();
  if (!trimmedTitle) {
    return { data: null, queuedOffline: false, error: 'Ingresa un título para tu petición.' };
  }

  const optimistic: PrayerRequest = {
    id: generateUuidV4(),
    user_id: params.userId,
    title: trimmedTitle,
    details: cleanOptionalText(params.details),
    linked_passage: cleanOptionalText(params.linkedPassage),
    is_answered: false,
    answered_at: null,
    testimony: null,
    created_at: new Date().toISOString(),
  };

  const enqueueLocally = async (): Promise<PrayerMutationResult> => {
    try {
      await enqueueOfflineMutation(params.userId, optimistic.id, {
        type: 'PRAYER_CREATE',
        payload: { prayer: optimistic },
      });
      await upsertCachedPrayerRequest(params.userId, optimistic);
      return { data: optimistic, queuedOffline: true, error: null };
    } catch (err) {
      return {
        data: null,
        queuedOffline: false,
        error:
          err instanceof Error
            ? `No se pudo guardar localmente la petición: ${err.message}`
            : 'No se pudo guardar localmente la petición (almacenamiento lleno).',
      };
    }
  };

  if (!getGlobalOnlineState()) {
    return enqueueLocally();
  }

  try {
    const { data, error } = await supabase
      .from('prayer_requests')
      .insert({
        id: optimistic.id,
        user_id: optimistic.user_id,
        title: optimistic.title,
        details: optimistic.details,
        linked_passage: optimistic.linked_passage,
        is_answered: false,
        answered_at: null,
        testimony: null,
      })
      .select('*')
      .single<PrayerRequest>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return enqueueLocally();
      }
      return { data: null, queuedOffline: false, error: error.message };
    }

    await upsertCachedPrayerRequest(params.userId, data);
    return { data, queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return enqueueLocally();
    }
    return {
      data: null,
      queuedOffline: false,
      error: err instanceof Error ? err.message : 'No se pudo guardar la petición.',
    };
  }
}

export async function updatePrayerRequest(
  userId: string,
  prayerId: string,
  updates: UpdatePrayerParams
): Promise<PrayerMutationResult> {
  const payload: UpdatePrayerParams = {};
  if (updates.title !== undefined) {
    const trimmed = updates.title.trim();
    if (!trimmed) {
      return { data: null, queuedOffline: false, error: 'El título no puede quedar vacío.' };
    }
    payload.title = trimmed;
  }
  if (updates.details !== undefined) {
    payload.details = cleanOptionalText(updates.details);
  }
  if (updates.linked_passage !== undefined) {
    payload.linked_passage = cleanOptionalText(updates.linked_passage);
  }
  if (updates.is_answered !== undefined) {
    payload.is_answered = updates.is_answered;
  }
  if (updates.answered_at !== undefined) {
    payload.answered_at = updates.answered_at;
  }
  if (updates.testimony !== undefined) {
    payload.testimony = cleanOptionalText(updates.testimony);
  }

  const enqueueLocally = async (): Promise<PrayerMutationResult> => {
    const cached = await readCachedPrayerRequests(userId);
    const existing = cached.find((item) => item.id === prayerId);
    const merged: PrayerRequest = existing
      ? { ...existing, ...payload }
      : {
          id: prayerId,
          user_id: userId,
          title: payload.title ?? '',
          details: payload.details ?? null,
          linked_passage: payload.linked_passage ?? null,
          is_answered: Boolean(payload.is_answered),
          answered_at: payload.answered_at ?? null,
          testimony: payload.testimony ?? null,
          created_at: new Date().toISOString(),
        };

    try {
      await enqueueOfflineMutation(userId, prayerId, {
        type: 'PRAYER_UPDATE',
        payload: {
          prayerId,
          updates: payload,
        },
      });
      await upsertCachedPrayerRequest(userId, merged);
      return { data: merged, queuedOffline: true, error: null };
    } catch (err) {
      return {
        data: null,
        queuedOffline: false,
        error:
          err instanceof Error
            ? `No se pudo guardar localmente el cambio: ${err.message}`
            : 'No se pudo guardar localmente el cambio (almacenamiento lleno).',
      };
    }
  };

  if (!getGlobalOnlineState()) {
    return enqueueLocally();
  }

  try {
    const { data, error } = await supabase
      .from('prayer_requests')
      .update(payload)
      .eq('id', prayerId)
      .eq('user_id', userId)
      .select('*')
      .single<PrayerRequest>();

    if (error) {
      if (isLikelyNetworkError(error)) {
        return enqueueLocally();
      }
      return { data: null, queuedOffline: false, error: error.message };
    }

    await upsertCachedPrayerRequest(userId, data);
    return { data, queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return enqueueLocally();
    }
    return {
      data: null,
      queuedOffline: false,
      error: err instanceof Error ? err.message : 'No se pudo actualizar la petición.',
    };
  }
}

export async function markPrayerAnswered(
  userId: string,
  prayerId: string,
  params: { answeredAtIso: string; testimony?: string | null }
): Promise<PrayerMutationResult> {
  return updatePrayerRequest(userId, prayerId, {
    is_answered: true,
    answered_at: params.answeredAtIso,
    testimony: cleanOptionalText(params.testimony),
  });
}

export async function reopenPrayerRequest(
  userId: string,
  prayerId: string
): Promise<PrayerMutationResult> {
  return updatePrayerRequest(userId, prayerId, {
    is_answered: false,
    answered_at: null,
  });
}

export async function deletePrayerRequest(
  userId: string,
  prayerId: string
): Promise<{ queuedOffline: boolean; error: string | null }> {
  const enqueueLocally = async () => {
    try {
      await enqueueOfflineMutation(userId, prayerId, {
        type: 'PRAYER_DELETE',
        payload: { prayerId },
      });
      await removeCachedPrayerRequest(userId, prayerId);
      return { queuedOffline: true, error: null };
    } catch (err) {
      return {
        queuedOffline: false,
        error:
          err instanceof Error
            ? `No se pudo guardar localmente el borrado: ${err.message}`
            : 'No se pudo guardar localmente el borrado (almacenamiento lleno).',
      };
    }
  };

  if (!getGlobalOnlineState()) {
    return enqueueLocally();
  }

  try {
    const { error } = await supabase
      .from('prayer_requests')
      .delete()
      .eq('id', prayerId)
      .eq('user_id', userId);

    if (error) {
      if (isLikelyNetworkError(error)) {
        return enqueueLocally();
      }
      return { queuedOffline: false, error: error.message };
    }

    await removeCachedPrayerRequest(userId, prayerId);
    return { queuedOffline: false, error: null };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return enqueueLocally();
    }
    return {
      queuedOffline: false,
      error: err instanceof Error ? err.message : 'No se pudo eliminar la petición.',
    };
  }
}
