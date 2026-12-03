import { createClient } from '@supabase/supabase-js';

const hasMetaEnv = typeof import.meta !== 'undefined' && Boolean(import.meta.env);
const rawUrl = (hasMetaEnv ? (import.meta.env.VITE_SUPABASE_URL ?? '') : '').trim();
const rawAnonKey = (hasMetaEnv ? (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '') : '').trim();

export const isSupabaseConfigured = Boolean(rawUrl && rawAnonKey);

const supabaseUrl = rawUrl || 'https://placeholder.supabase.co';
const supabaseAnonKey = rawAnonKey || 'placeholder-key';

if (!isSupabaseConfigured && hasMetaEnv) {
  console.error(
    '[Admin] Faltan variables de entorno VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY. Revisa apps/admin/.env.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}
