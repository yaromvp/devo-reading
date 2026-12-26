import {
  BIBLE_BOOK_MAP,
  cleanOptionalText,
  createPlanTempId,
  renumberPlanDays,
  validatePlanDraft,
  type PlanCategory,
  type PlanCmsSummary,
  type PlanDayDraft,
  type PlanDayWithPortions,
  type PlanMetadataDraft,
  type PlanPortion,
  type ReadingPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

interface AdminPlanEditorPayload {
  plan: ReadingPlan;
  metadata: PlanMetadataDraft;
  days: PlanDayDraft[];
  enrolledUsersCount: number;
}

interface RawPlanListRow {
  id: string;
  title: string;
  description: string;
  category: PlanCategory;
  total_days: number;
  cover_image_url: string | null;
  is_published: boolean;
  is_official: boolean;
  author_id: string | null;
  created_at: string;
  updated_at?: string;
  plan_days?: Array<{ count: number }> | null;
  user_reading_plans?: Array<{ count: number }> | null;
}

interface RawPlanDetailRow extends ReadingPlan {
  plan_days?: PlanDayWithPortions[] | null;
  user_reading_plans?: Array<{ count: number }> | null;
}

function mapCmsError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('row-level security')) {
    return 'Solo los administradores tienen permisos para gestionar el catálogo de planes.';
  }
  if (lower.includes('plan_days_plan_id_day_number_key')) {
    return 'Se detectó una colisión de números de día duplicados. Intenta guardar nuevamente.';
  }
  if (lower.includes('reading_plans_total_days_check')) {
    return 'La duración total del plan debe ser de al menos 1 día.';
  }
  return rawMessage;
}

function sortPortionsCanonically(portions: PlanPortion[] | null | undefined): PlanPortion[] {
  return (portions ?? []).toSorted((a, b) => {
    const orderA = BIBLE_BOOK_MAP.get(a.book_code)?.order ?? 999;
    const orderB = BIBLE_BOOK_MAP.get(b.book_code)?.order ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    if (a.start_chapter !== b.start_chapter) return a.start_chapter - b.start_chapter;
    return (a.start_verse ?? 0) - (b.start_verse ?? 0);
  });
}

/**
 * Obtiene todos los planes del catálogo (publicados y borradores) junto con el conteo de días
 * configurados, usuarios inscritos y autor. Exclusivo para administradores.
 */
export async function fetchAdminPlans(): Promise<{
  data: PlanCmsSummary[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from('reading_plans')
      .select(
        'id, title, description, category, total_days, cover_image_url, is_published, is_official, author_id, created_at, updated_at, plan_days(count), user_reading_plans(count)'
      )
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      return { data: [], error: mapCmsError(error.message) };
    }

    const rows = (data ?? []) as unknown as RawPlanListRow[];
    const mapped: PlanCmsSummary[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description ?? '',
      category: row.category,
      total_days: row.total_days,
      cover_image_url: row.cover_image_url ?? null,
      is_published: row.is_published,
      is_official: row.is_official,
      author_id: row.author_id ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      configured_days_count: row.plan_days?.[0]?.count ?? 0,
      enrolled_users_count: row.user_reading_plans?.[0]?.count ?? 0,
      author_name: null,
    }));

    return { data: mapped, error: null };
  } catch (err) {
    return {
      data: [],
      error: mapCmsError(
        err instanceof Error ? err.message : 'No se pudo cargar el catálogo de planes.'
      ),
    };
  }
}

/**
 * Carga un plan completo con todos sus `plan_days` y `plan_portions` para edición en el CMS.
 */
export async function fetchAdminPlanDetail(planId: string): Promise<{
  data: AdminPlanEditorPayload | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from('reading_plans')
      .select('*, plan_days(*, plan_portions(*)), user_reading_plans(count)')
      .eq('id', planId)
      .single();

    if (error || !data) {
      return {
        data: null,
        error: mapCmsError(error?.message ?? 'No se encontró el plan solicitado.'),
      };
    }

    const row = data as unknown as RawPlanDetailRow;
    const sortedDays: PlanDayWithPortions[] = (row.plan_days ?? [])
      .toSorted((a, b) => a.day_number - b.day_number)
      .map((day) => ({
        ...day,
        plan_portions: sortPortionsCanonically(day.plan_portions),
      }));

    const days: PlanDayDraft[] = sortedDays.map((day) => ({
      id: day.id,
      tempId: createPlanTempId('day'),
      day_number: day.day_number,
      devotional_title: day.devotional_title ?? '',
      devotional_text: day.devotional_text ?? '',
      memory_verse: day.memory_verse ?? '',
      portions: day.plan_portions.map((portion) => ({
        id: portion.id,
        tempId: createPlanTempId('por'),
        book_code: portion.book_code,
        start_chapter: portion.start_chapter,
        end_chapter: portion.end_chapter,
        start_verse: portion.start_verse ?? null,
        end_verse: portion.end_verse ?? null,
      })),
    }));

    const metadata: PlanMetadataDraft = {
      title: row.title,
      description: row.description ?? '',
      category: row.category,
      cover_image_url: row.cover_image_url ?? '',
      is_published: row.is_published,
      is_official: row.is_official,
    };

    return {
      data: {
        plan: {
          id: row.id,
          title: row.title,
          description: row.description ?? '',
          category: row.category,
          total_days: row.total_days,
          cover_image_url: row.cover_image_url ?? null,
          is_published: row.is_published,
          is_official: row.is_official,
          author_id: row.author_id ?? null,
          created_at: row.created_at,
          updated_at: row.updated_at,
        },
        metadata,
        days,
        enrolledUsersCount: row.user_reading_plans?.[0]?.count ?? 0,
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: mapCmsError(
        err instanceof Error ? err.message : 'No se pudo cargar el detalle del plan.'
      ),
    };
  }
}

interface SavePlanParams {
  planId: string | null;
  authorId?: string;
  metadata: PlanMetadataDraft;
  days: PlanDayDraft[];
}

/**
 * Crea o actualiza un plan y sincroniza `plan_days` y `plan_portions` de forma atómica
 * vía la RPC `save_plan_with_schedule`, preservando los UUIDs existentes para proteger
 * `daily_logs.plan_portion_id` de usuarios inscritos.
 */
export async function savePlanWithSchedule(
  params: SavePlanParams
): Promise<{ planId: string | null; error: string | null }> {
  try {
    const normalizedDays = renumberPlanDays(params.days);
    const issues = validatePlanDraft(params.metadata, normalizedDays, {
      forPublish: params.metadata.is_published,
    });
    const blockingError = issues.find((issue) => issue.level === 'error');

    if (blockingError) {
      return { planId: params.planId, error: blockingError.message };
    }

    const rpcDaysPayload = normalizedDays.map((day) => ({
      id: day.id ?? null,
      day_number: day.day_number,
      devotional_title: cleanOptionalText(day.devotional_title),
      devotional_text: cleanOptionalText(day.devotional_text),
      memory_verse: cleanOptionalText(day.memory_verse),
      portions: day.portions.map((portion) => {
        const isSingleChapter = portion.start_chapter === portion.end_chapter;
        const startVerse = isSingleChapter ? portion.start_verse : null;
        const endVerse =
          isSingleChapter &&
          startVerse !== null &&
          portion.end_verse !== null &&
          portion.end_verse > startVerse
            ? portion.end_verse
            : null;

        return {
          id: portion.id ?? null,
          book_code: portion.book_code,
          start_chapter: portion.start_chapter,
          end_chapter: portion.end_chapter,
          start_verse: startVerse,
          end_verse: endVerse,
        };
      }),
    }));

    const rpcRes = await supabase.rpc('save_plan_with_schedule', {
      p_plan_id: params.planId,
      p_metadata: {
        title: params.metadata.title.trim(),
        description: params.metadata.description.trim(),
        category: params.metadata.category,
        cover_image_url: cleanOptionalText(params.metadata.cover_image_url),
        is_published: params.metadata.is_published,
        is_official: params.metadata.is_official,
      },
      p_days: rpcDaysPayload,
    });

    if (!rpcRes.error && rpcRes.data) {
      return { planId: String(rpcRes.data), error: null };
    }

    const rpcMsg = rpcRes.error?.message?.toLowerCase() ?? '';
    const rpcMissing =
      rpcRes.error?.code === 'PGRST202' ||
      (rpcMsg.includes('could not find the function') && rpcMsg.includes('schema cache'));

    if (rpcMissing) {
      return {
        planId: params.planId,
        error:
          'Falta aplicar las migraciones SQL 0006/0007 (RPC save_plan_with_schedule) en Supabase para guardar planes de forma atómica.',
      };
    }

    return {
      planId: params.planId,
      error: mapCmsError(rpcRes.error?.message ?? 'No se pudo guardar el plan de lectura.'),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo guardar el plan de lectura.';
    return { planId: params.planId, error: mapCmsError(message) };
  }
}

/**
 * Alterna el estado `is_published` de un plan (`Borrador` <-> `Publicado`).
 * Antes de publicar, valida que tenga al menos 1 día y que ningún día esté sin porciones.
 */
export async function togglePlanPublished(
  planId: string,
  nextPublished: boolean
): Promise<{ error: string | null }> {
  try {
    let syncedTotalDays: number | null = null;

    if (nextPublished) {
      const { data: days, error: checkError } = await supabase
        .from('plan_days')
        .select('id, day_number, plan_portions(id)')
        .eq('plan_id', planId)
        .order('day_number', { ascending: true })
        .returns<
          Array<{ id: string; day_number: number; plan_portions: Array<{ id: string }> }>
        >();

      if (checkError) {
        return { error: mapCmsError(checkError.message) };
      }

      if (!days || days.length === 0) {
        return {
          error:
            'No se puede publicar este plan porque aún no tiene días configurados. Edítalo y añade porciones primero.',
        };
      }

      const emptyDay = days.find((day) => !day.plan_portions || day.plan_portions.length === 0);
      if (emptyDay) {
        return {
          error: `No se puede publicar: el Día ${emptyDay.day_number} no tiene porciones bíblicas asignadas.`,
        };
      }

      syncedTotalDays = days.length;
    }

    const payload: Record<string, unknown> = {
      is_published: nextPublished,
      updated_at: new Date().toISOString(),
    };

    if (syncedTotalDays !== null) {
      payload.total_days = syncedTotalDays;
    }

    const { error } = await supabase.from('reading_plans').update(payload).eq('id', planId);

    if (error) {
      return { error: mapCmsError(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapCmsError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado del plan.'
      ),
    };
  }
}

/**
 * Duplica un plan existente (junto con todos sus días y porciones) como un nuevo Borrador.
 */
export async function duplicatePlan(
  planId: string
): Promise<{ planId: string | null; error: string | null }> {
  const detail = await fetchAdminPlanDetail(planId);
  if (detail.error || !detail.data) {
    return { planId: null, error: detail.error ?? 'No se pudo cargar el plan a duplicar.' };
  }

  const clonedDays: PlanDayDraft[] = detail.data.days.map((day) => ({
    tempId: createPlanTempId('day'),
    day_number: day.day_number,
    devotional_title: day.devotional_title,
    devotional_text: day.devotional_text,
    memory_verse: day.memory_verse,
    portions: day.portions.map((portion) => ({
      tempId: createPlanTempId('por'),
      book_code: portion.book_code,
      start_chapter: portion.start_chapter,
      end_chapter: portion.end_chapter,
      start_verse: portion.start_verse,
      end_verse: portion.end_verse,
    })),
  }));

  return savePlanWithSchedule({
    planId: null,
    metadata: {
      ...detail.data.metadata,
      title: `${detail.data.metadata.title} (Copia)`,
      is_published: false,
    },
    days: clonedDays,
  });
}

/**
 * Elimina un plan de `reading_plans` (cascade en `plan_days`, `plan_portions` y `user_reading_plans`;
 * los `daily_logs` de usuarios conservan su historial intacto por `ON DELETE SET NULL`).
 */
export async function deletePlan(planId: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('reading_plans').delete().eq('id', planId);
    if (error) {
      return { error: mapCmsError(error.message) };
    }
    return { error: null };
  } catch (err) {
    return {
      error: mapCmsError(err instanceof Error ? err.message : 'No se pudo eliminar el plan.'),
    };
  }
}
