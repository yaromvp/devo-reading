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
