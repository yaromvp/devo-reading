import {
  calculateGroupPastoralMetrics,
  calculatePastoralDashboardOverview,
  cleanOptionalText,
  ENCOURAGEMENT_MAX_LENGTH,
  getLocalDateString,
  mapPastoralSummaryRow,
  type DailyLog,
  type Group,
  type GroupWithMeta,
  type MemberPastoralSummary,
  type PastoralDashboardOverview,
  type PastoralGroupMetrics,
  type RawPastoralSummaryRow,
  type ReadingPlan,
  type UserReadingPlanWithPlan,
  type UserRole,
} from '@reading-devo/shared';
import { supabase, unwrapSingle } from '../lib/supabase';
import { fetchProfileAvatarsByIds } from './avatarService';

export interface MemberReadingDetailData {
  logs: DailyLog[];
  enrollments: UserReadingPlanWithPlan[];
  planTitlesById: Record<string, string>;
}

export type AdminGroupScope = 'mine' | 'all';
export type AdminPlanOption = Pick<ReadingPlan, 'id' | 'title' | 'total_days'>;

interface RawGroupRelationRow {
  id: string;
  name: string;
  description: string | null;
  leader_id: string;
  invite_code: string;
  active_plan_id: string | null;
  created_at: string;
  leader?: { full_name: string | null } | Array<{ full_name: string | null }> | null;
  active_plan?: { title: string | null } | Array<{ title: string | null }> | null;
  group_members?: Array<{ count: number }> | null;
}

const PAGE_SIZE = 1000;
const MAX_PAGES = 25;
const LEGACY_OVERVIEW_CONCURRENCY = 5;

function mapAdminError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('infinite recursion')) {
    return 'Error interno de políticas de acceso. Contacta al administrador del sistema.';
  }
  if (lower.includes('no autorizado')) {
    return 'No tienes autorización para consultar o modificar este grupo.';
  }
  if (lower.includes('row-level security')) {
    return 'Tu cuenta no cuenta con permisos suficientes para esta operación.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Error de conexión con el servidor. Verifica tu internet e inténtalo de nuevo.';
  }
  return rawMessage;
}

function getUnknownErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return mapAdminError(err.message);
  }
  return fallback;
}

function isMissingRpcSignatureError(error: { code?: string; message: string }): boolean {
  if (error.code === 'PGRST202') return true;
  const lower = error.message.toLowerCase();
  return lower.includes('could not find the function') && lower.includes('schema cache');
}

async function fetchPaginatedRpc<TRow>(
  fnName: string,
  args: Record<string, unknown>
): Promise<{ data: TRow[]; error: { code?: string; message: string } | null }> {
  const allRows: TRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const res = await supabase.rpc(fnName, args).range(from, to);

    if (res.error) {
      return { data: allRows, error: res.error };
    }

    const batch = (res.data ?? []) as TRow[];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return { data: allRows, error: null };
}

export async function fetchPastoralGroups(
  userId: string,
  role: UserRole,
  scope: AdminGroupScope = 'all'
): Promise<{ data: GroupWithMeta[]; error: string | null }> {
  try {
    let query = supabase
      .from('groups')
      .select(
        'id, name, description, leader_id, invite_code, active_plan_id, created_at, leader:profiles!leader_id(full_name), active_plan:reading_plans!active_plan_id(title), group_members(count)'
      )
      .order('created_at', { ascending: false });

    if (role !== 'admin' || scope === 'mine') {
      query = query.eq('leader_id', userId);
    }

    const { data, error } = await query;

    if (error) {
      return { data: [], error: mapAdminError(error.message) };
    }

    const rows = (data ?? []) as unknown as RawGroupRelationRow[];

    const mapped: GroupWithMeta[] = rows.map((row) => {
      const leaderRel = unwrapSingle(row.leader);
      const planRel = unwrapSingle(row.active_plan);
      const memberCount = row.group_members?.[0]?.count ?? 0;

      return {
        id: row.id,
        name: row.name,
        description: row.description ?? null,
        leaderId: row.leader_id,
        leaderName: leaderRel?.full_name?.trim() || 'Líder del grupo',
        inviteCode: row.invite_code,
        activePlanId: row.active_plan_id ?? null,
        activePlanTitle: planRel?.title ?? null,
        memberCount,
        isLeader: row.leader_id === userId,
        joinedAt: null,
        createdAt: row.created_at,
      };
    });

    return { data: mapped, error: null };
  } catch (err) {
    return {
      data: [],
      error: getUnknownErrorMessage(err, 'No se pudieron cargar los grupos pastorales.'),
    };
  }
}

/**
 * Consulta el resumen cuantitativo de un grupo mediante la RPC segura `get_group_pastoral_summary`.
 * Pagina en bloques de 1,000 filas para no truncar grupos numerosos.
 * Garantía de privacidad: jamás consulta notas devocionales privadas ni peticiones de oración.
 */
export async function fetchGroupPastoralSummary(groupId: string): Promise<{
  data: MemberPastoralSummary[];
  error: string | null;
}> {
  try {
    const todayIso = getLocalDateString();
    let rpcRes = await fetchPaginatedRpc<RawPastoralSummaryRow>('get_group_pastoral_summary', {
      p_group_id: groupId,
      p_reference_date: todayIso,
    });

    // Compatibilidad si la migración 0006 aún no se ha aplicado en la instancia
    if (rpcRes.error && isMissingRpcSignatureError(rpcRes.error)) {
      rpcRes = await fetchPaginatedRpc<RawPastoralSummaryRow>('get_group_pastoral_summary', {
        p_group_id: groupId,
      });
    }

    if (rpcRes.error) {
      return { data: [], error: mapAdminError(rpcRes.error.message) };
    }

    const mapped = rpcRes.data.map((row) => mapPastoralSummaryRow(row, todayIso));
    const missingAvatarColumnIds = rpcRes.data
      .filter((row) => !('avatar_url' in row))
      .map((row) => row.user_id);
    if (missingAvatarColumnIds.length > 0) {
      const avatarsById = await fetchProfileAvatarsByIds(missingAvatarColumnIds);
      for (const m of mapped) {
        if (!m.avatarUrl && avatarsById[m.userId]) {
          m.avatarUrl = avatarsById[m.userId];
        }
      }
    }

    return {
      data: mapped,
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: getUnknownErrorMessage(err, 'No se pudo cargar el resumen pastoral del grupo.'),
    };
  }
}

interface RawBatchPastoralSummaryRow extends RawPastoralSummaryRow {
  group_id: string;
}

export async function fetchPastoralOverview(
  userId: string,
  role: UserRole,
  scope: AdminGroupScope = 'all'
): Promise<{
  groupMetrics: PastoralGroupMetrics[];
  overview: PastoralDashboardOverview;
  error: string | null;
}> {
  try {
    const groupsResult = await fetchPastoralGroups(userId, role, scope);
    if (groupsResult.error) {
      return {
        groupMetrics: [],
        overview: calculatePastoralDashboardOverview([]),
        error: groupsResult.error,
      };
    }

    const groups = groupsResult.data;
    if (groups.length === 0) {
      return {
        groupMetrics: [],
        overview: calculatePastoralDashboardOverview([]),
        error: null,
      };
    }

    const todayIso = getLocalDateString();
    const groupIds = groups.map((g) => g.id);

    // Intenta primero la RPC batch paginada en bloques de 1,000 filas
    const batchRes = await fetchPaginatedRpc<RawBatchPastoralSummaryRow>(
      'get_groups_pastoral_summary',
      {
        p_group_ids: groupIds,
        p_reference_date: todayIso,
      }
    );

    if (!batchRes.error) {
      const missingAvatarColumnIds = batchRes.data
        .filter((row) => !('avatar_url' in row))
        .map((row) => row.user_id);
      const avatarsById =
        missingAvatarColumnIds.length > 0
          ? await fetchProfileAvatarsByIds(missingAvatarColumnIds)
          : {};

      const membersByGroupId = new Map<string, MemberPastoralSummary[]>();
      for (const row of batchRes.data) {
        const list = membersByGroupId.get(row.group_id) ?? [];
        const member = mapPastoralSummaryRow(row, todayIso);
        if (!member.avatarUrl && avatarsById[member.userId]) {
          member.avatarUrl = avatarsById[member.userId];
        }
        list.push(member);
        membersByGroupId.set(row.group_id, list);
      }

      const groupMetrics = groups.map((group) =>
        calculateGroupPastoralMetrics(group, membersByGroupId.get(group.id) ?? [])
      );
      const overview = calculatePastoralDashboardOverview(groupMetrics);

      return {
        groupMetrics,
        overview,
        error: null,
      };
    }

    // Fallback seguro si la migración 0006 aún no está aplicada
    if (!isMissingRpcSignatureError(batchRes.error)) {
      return {
        groupMetrics: [],
        overview: calculatePastoralDashboardOverview([]),
        error: mapAdminError(batchRes.error.message),
      };
    }

    const summaryResults: Array<{
      group: GroupWithMeta;
      summary: { data: MemberPastoralSummary[]; error: string | null };
    }> = [];

    for (let i = 0; i < groups.length; i += LEGACY_OVERVIEW_CONCURRENCY) {
      const chunk = groups.slice(i, i + LEGACY_OVERVIEW_CONCURRENCY);
      const chunkResults = await Promise.all(
        chunk.map(async (group) => ({
          group,
          summary: await fetchGroupPastoralSummary(group.id),
        }))
      );
      summaryResults.push(...chunkResults);
    }

    const firstError = summaryResults.find((item) => item.summary.error)?.summary.error ?? null;

    const groupMetrics: PastoralGroupMetrics[] = summaryResults.map(({ group, summary }) =>
      calculateGroupPastoralMetrics(group, summary.data)
    );

    const overview = calculatePastoralDashboardOverview(groupMetrics);

    return {
      groupMetrics,
      overview,
      error: firstError,
    };
  } catch (err) {
    return {
      groupMetrics: [],
      overview: calculatePastoralDashboardOverview([]),
      error: getUnknownErrorMessage(err, 'No se pudo cargar el resumen pastoral.'),
    };
  }
}

export async function createGroup(params: {
  leaderId: string;
  name: string;
  description?: string;
  activePlanId?: string | null;
}): Promise<{ data: Group | null; error: string | null }> {
  const trimmedName = params.name.trim();
  if (trimmedName.length < 3) {
    return { data: null, error: 'El nombre del grupo debe tener al menos 3 caracteres.' };
  }

  try {
    const { data, error } = await supabase
      .from('groups')
      .insert({
        leader_id: params.leaderId,
        name: trimmedName,
        description: cleanOptionalText(params.description),
        active_plan_id: params.activePlanId || null,
      })
      .select('*')
      .single<Group>();

    if (error || !data) {
      return {
        data: null,
        error: mapAdminError(error?.message ?? 'No se pudo crear el grupo.'),
      };
    }

    return { data, error: null };
  } catch (err) {
    return {
      data: null,
      error: getUnknownErrorMessage(err, 'No se pudo crear el grupo.'),
    };
  }
}

export async function updateGroup(
  groupId: string,
  params: {
    name: string;
    description?: string;
    activePlanId?: string | null;
  }
): Promise<{ data: Group | null; error: string | null }> {
  const trimmedName = params.name.trim();
  if (trimmedName.length < 3) {
    return { data: null, error: 'El nombre del grupo debe tener al menos 3 caracteres.' };
  }

  try {
    const { data, error } = await supabase
      .from('groups')
      .update({
        name: trimmedName,
        description: cleanOptionalText(params.description),
        active_plan_id: params.activePlanId || null,
      })
      .eq('id', groupId)
      .select('*')
      .single<Group>();

    if (error || !data) {
      return {
        data: null,
        error: mapAdminError(error?.message ?? 'No se pudo actualizar el grupo.'),
      };
    }

    return { data, error: null };
  } catch (err) {
    return {
      data: null,
      error: getUnknownErrorMessage(err, 'No se pudo actualizar el grupo.'),
    };
  }
}

export async function deleteGroup(groupId: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('groups').delete().eq('id', groupId);
    if (error) {
      return { error: mapAdminError(error.message) };
    }
    return { error: null };
  } catch (err) {
    return {
      error: getUnknownErrorMessage(err, 'No se pudo eliminar el grupo.'),
    };
  }
}

export async function regenerateGroupInviteCode(groupId: string): Promise<{
  inviteCode: string | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc('regenerate_group_invite_code', {
      p_group_id: groupId,
    });

    if (error) {
      return { inviteCode: null, error: mapAdminError(error.message) };
    }

    return { inviteCode: (data as string | null) ?? null, error: null };
  } catch (err) {
    return {
      inviteCode: null,
      error: getUnknownErrorMessage(err, 'No se pudo regenerar el código de invitación.'),
    };
  }
}

export async function removeGroupMember(
  groupId: string,
  memberUserId: string
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', memberUserId);

    if (error) {
      return { error: mapAdminError(error.message) };
    }
    return { error: null };
  } catch (err) {
    return {
      error: getUnknownErrorMessage(err, 'No se pudo quitar al miembro del grupo.'),
    };
  }
}

export async function fetchPublishedPlans(): Promise<{
  data: AdminPlanOption[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from('reading_plans')
      .select('id, title, total_days')
      .eq('is_published', true)
      .order('is_official', { ascending: false })
      .order('title', { ascending: true })
      .returns<AdminPlanOption[]>();

    if (error) {
      return { data: [], error: mapAdminError(error.message) };
    }

    return { data: data ?? [], error: null };
  } catch (err) {
    return {
      data: [],
      error: getUnknownErrorMessage(err, 'No se pudo cargar el catálogo de planes.'),
    };
  }
}

async function fetchAllMemberDailyLogs(memberUserId: string): Promise<{
  data: DailyLog[];
  error: string | null;
}> {
  const allLogs: DailyLog[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('daily_logs')
      .select(
        'id, user_id, plan_id, plan_portion_id, book_code, chapter, start_verse, end_verse, log_date, is_free_reading, created_at'
      )
      .eq('user_id', memberUserId)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
      .returns<DailyLog[]>();

    if (error) {
      return { data: allLogs, error: mapAdminError(error.message) };
    }

    const batch = data ?? [];
    allLogs.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return { data: allLogs, error: null };
}

/**
 * Obtiene el detalle cuantitativo de lecturas (`daily_logs`, paginado sin tope de 1,000 filas)
 * e inscripciones a planes (`user_reading_plans`) de un miembro del grupo.
 * Privacidad inviolable: nunca consulta notas devocionales privadas ni peticiones de oración.
 */
export async function fetchMemberReadingDetail(memberUserId: string): Promise<{
  data: MemberReadingDetailData;
  error: string | null;
}> {
  try {
    const [logsRes, enrollmentsRes] = await Promise.all([
      fetchAllMemberDailyLogs(memberUserId),
      supabase
        .from('user_reading_plans')
        .select('*, reading_plans(*)')
        .eq('user_id', memberUserId)
        .order('is_active', { ascending: false })
        .order('started_at', { ascending: false })
        .returns<UserReadingPlanWithPlan[]>(),
    ]);

    if (logsRes.error) {
      return {
        data: { logs: [], enrollments: [], planTitlesById: {} },
        error: logsRes.error,
      };
    }

    if (enrollmentsRes.error) {
      return {
        data: { logs: logsRes.data, enrollments: [], planTitlesById: {} },
        error: mapAdminError(enrollmentsRes.error.message),
      };
    }

    const enrollments = (enrollmentsRes.data ?? []).filter((item) => Boolean(item.reading_plans));
    const planTitlesById: Record<string, string> = {};
    for (const enrollment of enrollments) {
      planTitlesById[enrollment.plan_id] = enrollment.reading_plans.title;
    }

    return {
      data: {
        logs: logsRes.data,
        enrollments,
        planTitlesById,
      },
      error: null,
    };
  } catch (err) {
    return {
      data: { logs: [], enrollments: [], planTitlesById: {} },
      error: getUnknownErrorMessage(err, 'No se pudo cargar el detalle de lectura del miembro.'),
    };
  }
}

export async function sendGroupEncouragement(params: {
  groupId: string;
  recipientId: string;
  message: string;
}): Promise<{ error: string | null }> {
  const trimmed = params.message.trim();
  if (!trimmed) {
    return { error: 'Escribe un breve mensaje de ánimo antes de enviar.' };
  }
  if (trimmed.length > ENCOURAGEMENT_MAX_LENGTH) {
    return {
      error: `El mensaje de ánimo debe tener máximo ${ENCOURAGEMENT_MAX_LENGTH} caracteres.`,
    };
  }

  try {
    const { error } = await supabase.rpc('send_group_encouragement', {
      p_group_id: params.groupId,
      p_recipient_id: params.recipientId,
      p_message: trimmed,
      p_reference_date: getLocalDateString(),
    });

    if (error) {
      if (isMissingRpcSignatureError(error)) {
        return {
          error: 'Falta aplicar la migración SQL 0009 en Supabase para enviar ánimos dentro de la app.',
        };
      }
      return { error: mapAdminError(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: getUnknownErrorMessage(err, 'No se pudo enviar el ánimo en la app.'),
    };
  }
}
