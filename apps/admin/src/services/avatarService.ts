import { supabase } from '../lib/supabase';

const CHUNK_SIZE = 200;

/**
 * Obtiene un mapa { userId -> avatar_url } desde `public.profiles` usando las
 * políticas RLS existentes (admin o líder del grupo). Nunca lanza error para
 * degradar suavemente a iniciales si la consulta falla.
 */
export async function fetchProfileAvatarsByIds(
  userIds: string[]
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => Boolean(id && id.trim()))));
  if (uniqueIds.length === 0) return {};

  const map: Record<string, string> = {};

  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
      const { data, error } = await supabase
        .from('profiles')
        .select('id, avatar_url')
        .in('id', chunk);

      if (error || !Array.isArray(data)) {
        continue;
      }

      for (const row of data as Array<{ id?: string; avatar_url?: string | null }>) {
        const cleanUrl = row.avatar_url?.trim();
        if (row.id && cleanUrl) {
          map[row.id] = cleanUrl;
        }
      }
    }
  } catch {
    // Degradación silenciosa a iniciales si la red o el mock no soportan `profiles`
  }

  return map;
}
