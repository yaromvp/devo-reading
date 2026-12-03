export const SUPABASE_PAGE_SIZE = 1000;

export interface SupabasePageError {
  message: string;
  code?: string;
  details?: string;
  hint?: string;
  status?: number;
}

/**
 * Pagina automáticamente consultas Supabase con `.range(from, to)` para superar
 * el límite predeterminado de 1,000 filas de PostgREST. El llamador debe aplicar
 * un `.order(...)` determinístico (p. ej. con desempate por `id`).
 */
export async function fetchAllSupabasePages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: SupabasePageError | null }>,
  pageSize = SUPABASE_PAGE_SIZE
): Promise<{ data: T[]; error: SupabasePageError | null }> {
  const all: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) {
      return { data: [], error };
    }
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return { data: all, error: null };
}

/**
 * Deduplica y divide una lista de IDs en lotes seguros para cláusulas `.in(...)`.
 */
export function chunkUniqueIds(ids: readonly string[], chunkSize = 100): string[][] {
  const unique = Array.from(new Set(ids));
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += chunkSize) {
    chunks.push(unique.slice(i, i + chunkSize));
  }
  return chunks;
}
