import {
  calculateGroupPastoralMetrics,
  calculatePastoralDashboardOverview,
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
import { supabase } from '../lib/supabase';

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

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function mapAdminError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('infinite recursion')) {
    return 'Error de recursión RLS: ejecuta la migración SQL 0004_pastoral_groups_rls_and_rpcs.sql en Supabase.';
  }
  if (lower.includes('no autorizado')) {
    return 'No tienes autorización para consultar o modificar este grupo.';
  }
  if (lower.includes('row-level security')) {
    return 'Tu cuenta no cuenta con permisos suficientes para esta operación.';
  }
  return rawMessage;
}

export async function fetchPastoralGroups(
  userId: string,
  role: UserRole,
  scope: AdminGroupScope = 'all'
): Promise<{ data: GroupWithMeta[]; error: string | null }> {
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
}

/**
 * Consulta el resumen cuantitativo de un grupo mediante la RPC segura `get_group_pastoral_summary`.
 * Garantía de privacidad: jamás consulta notas devocionales privadas ni peticiones de oración.
 */
export async function fetchGroupPastoralSummary(groupId: string): Promise<{
  data: MemberPastoralSummary[];
  error: string | null;
}> {
  const { data, error } = await supabase.rpc('get_group_pastoral_summary', {
    p_group_id: groupId,
  });

  if (error) {
    return { data: [], error: mapAdminError(error.message) };
  }

  const todayIso = getLocalDateString();
  const rows = (data ?? []) as RawPastoralSummaryRow[];

  return {
    data: rows.map((row) => mapPastoralSummaryRow(row, todayIso)),
    error: null,
  };
}

export async function fetchPastoralOverview(
  userId: string,
  role: UserRole,
  scope: AdminGroupScope = 'all'
): Promise<{
  groups: GroupWithMeta[];
  groupMetrics: PastoralGroupMetrics[];
  overview: PastoralDashboardOverview;
  error: string | null;
}> {
  const groupsResult = await fetchPastoralGroups(userId, role, scope);
  if (groupsResult.error) {
    return {
      groups: [],
      groupMetrics: [],
      overview: calculatePastoralDashboardOverview([]),
      error: groupsResult.error,
    };
  }

  const groups = groupsResult.data;
  const summaryResults = await Promise.all(
    groups.map(async (group) => {
      const summary = await fetchGroupPastoralSummary(group.id);
      return { group, summary };
    })
  );

  const firstError = summaryResults.find((item) => item.summary.error)?.summary.error ?? null;

  const groupMetrics: PastoralGroupMetrics[] = summaryResults.map(({ group, summary }) =>
    calculateGroupPastoralMetrics(group, summary.data)
  );

  const overview = calculatePastoralDashboardOverview(groupMetrics);

  return {
    groups,
    groupMetrics,
    overview,
    error: firstError,
  };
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

  const { data, error } = await supabase
    .from('groups')
    .insert({
      leader_id: params.leaderId,
      name: trimmedName,
      description: params.description?.trim() || null,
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

  const { data, error } = await supabase
    .from('groups')
    .update({
      name: trimmedName,
      description: params.description?.trim() || null,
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
}

export async function deleteGroup(groupId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('groups').delete().eq('id', groupId);
  if (error) {
    return { error: mapAdminError(error.message) };
  }
  return { error: null };
}

export async function regenerateGroupInviteCode(groupId: string): Promise<{
  inviteCode: string | null;
  error: string | null;
}> {
  const { data, error } = await supabase.rpc('regenerate_group_invite_code', {
    p_group_id: groupId,
  });

  if (error) {
    return { inviteCode: null, error: mapAdminError(error.message) };
  }

  return { inviteCode: (data as string | null) ?? null, error: null };
}

export async function removeGroupMember(
  groupId: string,
  memberUserId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', memberUserId);

  if (error) {
    return { error: mapAdminError(error.message) };
  }
  return { error: null };
}

export async function fetchPublishedPlans(): Promise<{
  data: AdminPlanOption[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('reading_plans')
    .select('id, title, total_days')
    .eq('is_published', true)
    .order('is_official', { ascending: false })
    .order('title', { ascending: true })
    .returns<AdminPlanOption[]>();

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: data ?? [], error: null };
}

/**
 * Obtiene el detalle cuantitativo de lecturas (`daily_logs`) e inscripciones a planes
 * (`user_reading_plans`) de un miembro del grupo para renderizar su calendario semanal y mensual.
 * Privacidad inviolable: nunca consulta notas devocionales privadas ni peticiones de oración.
 */
export async function fetchMemberReadingDetail(memberUserId: string): Promise<{
  data: MemberReadingDetailData;
  error: string | null;
}> {
  const [logsRes, enrollmentsRes] = await Promise.all([
    supabase
      .from('daily_logs')
      .select(
        'id, user_id, plan_id, plan_portion_id, book_code, chapter, start_verse, end_verse, log_date, is_free_reading, created_at'
      )
      .eq('user_id', memberUserId)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .returns<DailyLog[]>(),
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
      error: mapAdminError(logsRes.error.message),
    };
  }

  if (enrollmentsRes.error) {
    return {
      data: { logs: logsRes.data ?? [], enrollments: [], planTitlesById: {} },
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
      logs: logsRes.data ?? [],
      enrollments,
      planTitlesById,
    },
    error: null,
  };
}
