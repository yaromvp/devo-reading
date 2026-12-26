import {
  formatReminderTime,
  parseReminderTime,
  type UserProfile,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

export interface UpdateProfilePayload {
  full_name?: string;
  preferred_translation?: string;
  daily_reminder_time?: string | null;
  avatar_url?: string | null;
}

/**
 * Normaliza un valor PostgreSQL `time` (p. ej. "07:00:00") al formato "HH:MM".
 */
export function normalizeReminderTime(value?: string | null): string {
  if (!value) return '';
  const parsed = parseReminderTime(value);
  return parsed ? formatReminderTime(parsed.hour, parsed.minute) : value.trim();
}

/**
 * Valida formato 24h "HH:MM" (00:00 a 23:59) o cadena vacía para desactivar.
 */
export function isValidReminderTime(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true;
  return parseReminderTime(trimmed) !== null;
}

export function buildProfileUpdatePayload(
  updates: UpdateProfilePayload
): Record<string, string | null> {
  const payload: Record<string, string | null> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.full_name !== undefined) {
    payload.full_name = updates.full_name.trim();
  }

  if (updates.preferred_translation !== undefined) {
    payload.preferred_translation = updates.preferred_translation.trim();
  }

  if (updates.daily_reminder_time !== undefined) {
    payload.daily_reminder_time =
      updates.daily_reminder_time && updates.daily_reminder_time.trim() !== ''
        ? updates.daily_reminder_time.trim()
        : null;
  }

  if (updates.avatar_url !== undefined) {
    payload.avatar_url =
      updates.avatar_url && updates.avatar_url.trim() !== '' ? updates.avatar_url.trim() : null;
  }

  return payload;
}

export async function fetchUserProfile(userId: string) {
  return supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle<UserProfile>();
}

export async function updateUserProfile(userId: string, updates: UpdateProfilePayload) {
  return supabase
    .from('profiles')
    .update(buildProfileUpdatePayload(updates))
    .eq('id', userId)
    .select('*')
    .single<UserProfile>();
}

const AVATARS_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function resolveAvatarMimeAndExt(
  imageUri: string,
  mimeType?: string | null
): { contentType: string; extension: string } {
  const normalizedMime = mimeType?.toLowerCase().trim() ?? '';
  if (normalizedMime === 'image/png' || imageUri.toLowerCase().endsWith('.png')) {
    return { contentType: 'image/png', extension: 'png' };
  }
  if (normalizedMime === 'image/webp' || imageUri.toLowerCase().endsWith('.webp')) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return { contentType: 'image/jpeg', extension: 'jpg' };
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const clean = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((clean.length * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, byteLength));

  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(clean[i]);
    const c2 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? 0 : BASE64_ALPHABET.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? 0 : BASE64_ALPHABET.indexOf(clean[i + 3]);

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (outIdx < bytes.length) bytes[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < bytes.length) bytes[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < bytes.length) bytes[outIdx++] = triple & 0xff;
  }

  return bytes;
}

/**
 * Sube una foto de perfil al bucket `avatars` en Supabase Storage y actualiza `profiles.avatar_url`.
 * Prefiere `base64Data` (devuelto por `expo-image-picker` con `base64: true`) para compatibilidad
 * confiable en Android/iOS (donde `fetch(file://...)` puede devolver `status: 0`) y Web.
 */
export async function uploadUserAvatar(
  userId: string,
  imageUri: string,
  mimeType?: string | null,
  base64Data?: string | null
): Promise<{ data: UserProfile | null; error: string | null }> {
  try {
    let payloadBytes: Uint8Array;

    if (base64Data && base64Data.trim().length > 0) {
      payloadBytes = decodeBase64ToBytes(base64Data);
    } else {
      const response = await fetch(imageUri);
      if (!response.ok && response.status !== 0) {
        return { data: null, error: 'No se pudo leer la imagen seleccionada.' };
      }
      const arrayBuffer = await response.arrayBuffer();
      payloadBytes = new Uint8Array(arrayBuffer);
    }

    if (payloadBytes.byteLength === 0) {
      return { data: null, error: 'La imagen seleccionada está vacía.' };
    }
    if (payloadBytes.byteLength > MAX_AVATAR_BYTES) {
      return { data: null, error: 'La imagen supera el límite de 5 MB. Elige una foto más ligera.' };
    }

    const { contentType, extension } = resolveAvatarMimeAndExt(imageUri, mimeType);
    const storagePath = `${userId}/avatar.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(AVATARS_BUCKET)
      .upload(storagePath, payloadBytes, {
        contentType,
        upsert: true,
        cacheControl: '3600',
      });

    if (uploadError) {
      return { data: null, error: `No se pudo subir la foto: ${uploadError.message}` };
    }

    // Limpiar avatares previos con otra extensión (p. ej. avatar.jpg al subir avatar.png)
    try {
      const { data: existingFiles } = await supabase.storage.from(AVATARS_BUCKET).list(userId);
      const stalePaths = (existingFiles ?? [])
        .map((file) => `${userId}/${file.name}`)
        .filter((filePath) => filePath !== storagePath);
      if (stalePaths.length > 0) {
        await supabase.storage.from(AVATARS_BUCKET).remove(stalePaths);
      }
    } catch {
      // Best-effort: no interrumpir actualización del perfil
    }

    const { data: publicUrlData } = supabase.storage
      .from(AVATARS_BUCKET)
      .getPublicUrl(storagePath);

    const cacheBustedUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;
    const { data: updatedProfile, error: updateError } = await updateUserProfile(userId, {
      avatar_url: cacheBustedUrl,
    });

    if (updateError) {
      return { data: null, error: `Foto subida, pero no se pudo guardar en tu perfil: ${updateError.message}` };
    }

    return { data: updatedProfile, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Ocurrió un error al subir la foto de perfil.',
    };
  }
}

/**
 * Elimina la foto de perfil del usuario en Storage (best-effort) y limpia `profiles.avatar_url`.
 */
export async function removeUserAvatar(
  userId: string
): Promise<{ data: UserProfile | null; error: string | null }> {
  try {
    const { data: existingFiles } = await supabase.storage.from(AVATARS_BUCKET).list(userId);
    if (existingFiles && existingFiles.length > 0) {
      const paths = existingFiles.map((file) => `${userId}/${file.name}`);
      await supabase.storage.from(AVATARS_BUCKET).remove(paths);
    }
  } catch {
    // Continuar para limpiar el perfil aunque la limpieza del bucket falle
  }

  const { data, error } = await updateUserProfile(userId, { avatar_url: null });
  if (error) {
    return { data: null, error: `No se pudo quitar la foto de perfil: ${error.message}` };
  }
  return { data, error: null };
}
