import {
  BIBLE_BOOK_MAP,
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

export interface AdminPlanEditorPayload {
  plan: ReadingPlan;
  metadata: PlanMetadataDraft;
  days: PlanDayDraft[];
  originalDays: PlanDayWithPortions[];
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
  author?: { full_name: string | null } | Array<{ full_name: string | null }> | null;
}

interface RawPlanDetailRow extends ReadingPlan {
  plan_days?: PlanDayWithPortions[] | null;
  user_reading_plans?: Array<{ count: number }> | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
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

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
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

function normalizeOptionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Obtiene todos los planes del catálogo (publicados y borradores) junto con el conteo de días
 * configurados, usuarios inscritos y autor. Exclusivo para administradores.
 */
export async function fetchAdminPlans(): Promise<{
  data: PlanCmsSummary[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('reading_plans')
    .select(
      'id, title, description, category, total_days, cover_image_url, is_published, is_official, author_id, created_at, updated_at, plan_days(count), user_reading_plans(count), author:profiles!author_id(full_name)'
    )
    .order('updated_at', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: mapCmsError(error.message) };
  }

  const rows = (data ?? []) as unknown as RawPlanListRow[];
  const mapped: PlanCmsSummary[] = rows.map((row) => {
    const authorRel = unwrapSingle(row.author);
    return {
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
      author_name: authorRel?.full_name?.trim() || null,
    };
  });

  return { data: mapped, error: null };
}

/**
 * Carga un plan completo con todos sus `plan_days` y `plan_portions` para edición en el CMS.
 */
export async function fetchAdminPlanDetail(planId: string): Promise<{
  data: AdminPlanEditorPayload | null;
  error: string | null;
}> {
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
  const originalDays: PlanDayWithPortions[] = (row.plan_days ?? [])
    .toSorted((a, b) => a.day_number - b.day_number)
    .map((day) => ({
      ...day,
      plan_portions: sortPortionsCanonically(day.plan_portions),
    }));

  const days: PlanDayDraft[] = originalDays.map((day) => ({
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
      originalDays,
      enrolledUsersCount: row.user_reading_plans?.[0]?.count ?? 0,
    },
    error: null,
  };
}

export interface SavePlanParams {
  planId: string | null;
  authorId: string;
  metadata: PlanMetadataDraft;
  days: PlanDayDraft[];
  originalDays: PlanDayWithPortions[];
}

/**
 * Crea o actualiza un plan y sincroniza `plan_days` y `plan_portions` mediante diff,
 * preservando los UUIDs existentes para proteger `daily_logs.plan_portion_id` de usuarios inscritos.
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

    const coverImageUrl = normalizeOptionalText(params.metadata.cover_image_url);

    // 0. Intentar guardado atómico transaccional vía RPC `save_plan_with_schedule` (migración 0006)
    if (normalizedDays.length > 0) {
      const rpcDaysPayload = normalizedDays.map((day) => ({
        id: day.id ?? null,
        day_number: day.day_number,
        devotional_title: normalizeOptionalText(day.devotional_title),
        devotional_text: normalizeOptionalText(day.devotional_text),
        memory_verse: normalizeOptionalText(day.memory_verse),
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
          cover_image_url: coverImageUrl,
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
        rpcMsg.includes('could not find the function') ||
        rpcMsg.includes('save_plan_with_schedule') ||
        rpcMsg.includes('schema cache');

      if (rpcRes.error && !rpcMissing) {
        return { planId: params.planId, error: mapCmsError(rpcRes.error.message) };
      }
    }

    const nowIso = new Date().toISOString();
    const totalDays = Math.max(1, normalizedDays.length);
    let savedPlanId = params.planId;

  if (!savedPlanId) {
    const { data: created, error: createError } = await supabase
      .from('reading_plans')
      .insert({
        title: params.metadata.title.trim(),
        description: params.metadata.description.trim(),
        category: params.metadata.category,
        total_days: totalDays,
        cover_image_url: coverImageUrl,
        is_published: params.metadata.is_published,
        is_official: params.metadata.is_official,
        author_id: params.authorId,
        updated_at: nowIso,
      })
      .select('id')
      .single<{ id: string }>();

    if (createError || !created) {
      return {
        planId: null,
        error: mapCmsError(createError?.message ?? 'No se pudo crear el plan.'),
      };
    }

    savedPlanId = created.id;
  } else {
    const { error: updateError } = await supabase
      .from('reading_plans')
      .update({
        title: params.metadata.title.trim(),
        description: params.metadata.description.trim(),
        category: params.metadata.category,
        total_days: totalDays,
        cover_image_url: coverImageUrl,
        is_published: params.metadata.is_published,
        is_official: params.metadata.is_official,
        updated_at: nowIso,
      })
      .eq('id', savedPlanId);

    if (updateError) {
      return { planId: savedPlanId, error: mapCmsError(updateError.message) };
    }
  }

  // 1. Indexar snapshot original de días y porciones
  const originalDayMap = new Map<string, PlanDayWithPortions>();
  for (const origDay of params.originalDays) {
    originalDayMap.set(origDay.id, origDay);
  }

  const keptExistingDayIds = new Set<string>();
  for (const day of normalizedDays) {
    if (day.id && originalDayMap.has(day.id)) {
      keptExistingDayIds.add(day.id);
    }
  }

  const removedDayIds = params.originalDays
    .filter((orig) => !keptExistingDayIds.has(orig.id))
    .map((orig) => orig.id);

  // 2. Eliminar días removidos (cascade elimina sus porciones)
  for (const chunk of chunkArray(removedDayIds, 100)) {
    const { error: delDaysError } = await supabase
      .from('plan_days')
      .delete()
      .in('id', chunk);

    if (delDaysError) {
      return { planId: savedPlanId, error: mapCmsError(delDaysError.message) };
    }
  }

  // 3. Actualizar días existentes (con protección de dos fases si cambió algún day_number)
  const remainingExistingDays = normalizedDays.filter(
    (day): day is PlanDayDraft & { id: string } => Boolean(day.id && originalDayMap.has(day.id))
  );

  const anyDayNumberChanged = remainingExistingDays.some((day) => {
    const orig = originalDayMap.get(day.id);
    return orig && orig.day_number !== day.day_number;
  });

  if (anyDayNumberChanged && remainingExistingDays.length > 0) {
    const tempOffsetRows = remainingExistingDays.map((day, idx) => ({
      id: day.id,
      plan_id: savedPlanId,
      day_number: 100000 + idx + 1,
      devotional_title: normalizeOptionalText(day.devotional_title),
      devotional_text: normalizeOptionalText(day.devotional_text),
      memory_verse: normalizeOptionalText(day.memory_verse),
    }));

    for (const chunk of chunkArray(tempOffsetRows, 100)) {
      const { error: tempErr } = await supabase
        .from('plan_days')
        .upsert(chunk, { onConflict: 'id' });

      if (tempErr) {
        return { planId: savedPlanId, error: mapCmsError(tempErr.message) };
      }
    }
  }

  const daysToUpdate = remainingExistingDays.filter((day) => {
    if (anyDayNumberChanged) return true;
    const orig = originalDayMap.get(day.id);
    if (!orig) return true;
    return (
      orig.day_number !== day.day_number ||
      (orig.devotional_title ?? null) !== normalizeOptionalText(day.devotional_title) ||
      (orig.devotional_text ?? null) !== normalizeOptionalText(day.devotional_text) ||
      (orig.memory_verse ?? null) !== normalizeOptionalText(day.memory_verse)
    );
  });

  if (daysToUpdate.length > 0) {
    const updateRows = daysToUpdate.map((day) => ({
      id: day.id,
      plan_id: savedPlanId,
      day_number: day.day_number,
      devotional_title: normalizeOptionalText(day.devotional_title),
      devotional_text: normalizeOptionalText(day.devotional_text),
      memory_verse: normalizeOptionalText(day.memory_verse),
    }));

    for (const chunk of chunkArray(updateRows, 100)) {
      const { error: updErr } = await supabase
        .from('plan_days')
        .upsert(chunk, { onConflict: 'id' });

      if (updErr) {
        return { planId: savedPlanId, error: mapCmsError(updErr.message) };
      }
    }
  }

  // 4. Insertar días nuevos en lotes y mapear `tempId -> realId`
  const dayIdByTempId = new Map<string, string>();
  for (const day of remainingExistingDays) {
    dayIdByTempId.set(day.tempId, day.id);
  }

  const newDays = normalizedDays.filter((day) => !day.id || !originalDayMap.has(day.id));
  if (newDays.length > 0) {
    const tempIdByDayNumber = new Map<number, string>();
    const insertRows = newDays.map((day) => {
      tempIdByDayNumber.set(day.day_number, day.tempId);
      return {
        plan_id: savedPlanId,
        day_number: day.day_number,
        devotional_title: normalizeOptionalText(day.devotional_title),
        devotional_text: normalizeOptionalText(day.devotional_text),
        memory_verse: normalizeOptionalText(day.memory_verse),
      };
    });

    for (const chunk of chunkArray(insertRows, 100)) {
      const { data: insertedDays, error: insDaysError } = await supabase
        .from('plan_days')
        .insert(chunk)
        .select('id, day_number')
        .returns<Array<{ id: string; day_number: number }>>();

      if (insDaysError) {
        return { planId: savedPlanId, error: mapCmsError(insDaysError.message) };
      }

      for (const inserted of insertedDays ?? []) {
        const tempId = tempIdByDayNumber.get(inserted.day_number);
        if (tempId) {
          dayIdByTempId.set(tempId, inserted.id);
        }
      }
    }
  }

  // 5. Sincronizar `plan_portions` preservando los IDs de porciones existentes
  const originalPortionMap = new Map<string, PlanPortion>();
  for (const origDay of params.originalDays) {
    if (!keptExistingDayIds.has(origDay.id)) continue;
    for (const origPortion of origDay.plan_portions ?? []) {
      originalPortionMap.set(origPortion.id, origPortion);
    }
  }

  const keptPortionIds = new Set<string>();
  const portionsToUpdate: Array<{
    id: string;
    plan_day_id: string;
    book_code: string;
    start_chapter: number;
    end_chapter: number;
    start_verse: number | null;
    end_verse: number | null;
  }> = [];
  const portionsToInsert: Array<{
    plan_day_id: string;
    book_code: string;
    start_chapter: number;
    end_chapter: number;
    start_verse: number | null;
    end_verse: number | null;
  }> = [];

  for (const day of normalizedDays) {
    const resolvedDayId = dayIdByTempId.get(day.tempId);
    if (!resolvedDayId) {
      return {
        planId: savedPlanId,
        error: `No se pudo resolver el identificador del Día ${day.day_number} al guardar porciones.`,
      };
    }

    for (const portion of day.portions) {
      const isSingleChapter = portion.start_chapter === portion.end_chapter;
      const startVerse = isSingleChapter ? portion.start_verse : null;
      const endVerse =
        isSingleChapter && startVerse !== null && portion.end_verse !== null && portion.end_verse > startVerse
          ? portion.end_verse
          : null;

      if (portion.id && originalPortionMap.has(portion.id)) {
        keptPortionIds.add(portion.id);
        const orig = originalPortionMap.get(portion.id)!;
        const changed =
          orig.plan_day_id !== resolvedDayId ||
          orig.book_code !== portion.book_code ||
          orig.start_chapter !== portion.start_chapter ||
          orig.end_chapter !== portion.end_chapter ||
          (orig.start_verse ?? null) !== startVerse ||
          (orig.end_verse ?? null) !== endVerse;

        if (changed) {
          portionsToUpdate.push({
            id: portion.id,
            plan_day_id: resolvedDayId,
            book_code: portion.book_code,
            start_chapter: portion.start_chapter,
            end_chapter: portion.end_chapter,
            start_verse: startVerse,
            end_verse: endVerse,
          });
        }
      } else {
        portionsToInsert.push({
          plan_day_id: resolvedDayId,
          book_code: portion.book_code,
          start_chapter: portion.start_chapter,
          end_chapter: portion.end_chapter,
          start_verse: startVerse,
          end_verse: endVerse,
        });
      }
    }
  }

  const removedPortionIds = Array.from(originalPortionMap.keys()).filter(
    (id) => !keptPortionIds.has(id)
  );

  for (const chunk of chunkArray(removedPortionIds, 150)) {
    const { error: delPortionsErr } = await supabase
      .from('plan_portions')
      .delete()
      .in('id', chunk);

    if (delPortionsErr) {
      return { planId: savedPlanId, error: mapCmsError(delPortionsErr.message) };
    }
  }

  for (const chunk of chunkArray(portionsToUpdate, 150)) {
    const { error: updPortionsErr } = await supabase
      .from('plan_portions')
      .upsert(chunk, { onConflict: 'id' });

    if (updPortionsErr) {
      return { planId: savedPlanId, error: mapCmsError(updPortionsErr.message) };
    }
  }

  for (const chunk of chunkArray(portionsToInsert, 200)) {
    const { error: insPortionsErr } = await supabase
      .from('plan_portions')
      .insert(chunk);

    if (insPortionsErr) {
      return { planId: savedPlanId, error: mapCmsError(insPortionsErr.message) };
    }
  }

  return { planId: savedPlanId, error: null };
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
  let syncedTotalDays: number | null = null;

  if (nextPublished) {
    const { data: days, error: checkError } = await supabase
      .from('plan_days')
      .select('id, day_number, plan_portions(id)')
      .eq('plan_id', planId)
      .order('day_number', { ascending: true })
      .returns<Array<{ id: string; day_number: number; plan_portions: Array<{ id: string }> }>>();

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

  const { error } = await supabase
    .from('reading_plans')
    .update(payload)
    .eq('id', planId);

  if (error) {
    return { error: mapCmsError(error.message) };
  }

  return { error: null };
}

/**
 * Duplica un plan existente (junto con todos sus días y porciones) como un nuevo Borrador.
 */
export async function duplicatePlan(
  planId: string,
  authorId: string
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
    authorId,
    metadata: {
      ...detail.data.metadata,
      title: `${detail.data.metadata.title} (Copia)`,
      is_published: false,
    },
    days: clonedDays,
    originalDays: [],
  });
}

/**
 * Elimina un plan de `reading_plans` (cascade en `plan_days`, `plan_portions` y `user_reading_plans`;
 * los `daily_logs` de usuarios conservan su historial intacto por `ON DELETE SET NULL`).
 */
export async function deletePlan(planId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('reading_plans').delete().eq('id', planId);
  if (error) {
    return { error: mapCmsError(error.message) };
  }
  return { error: null };
}
