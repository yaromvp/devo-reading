import {
  getLocalDateString,
  isValidInviteCodeFormat,
  mapMyGroupRow,
  mapPastoralSummaryRow,
  normalizeInviteCode,
  type DailyLog,
  type Group,
  type GroupWithMeta,
  type MemberPastoralSummary,
  type RawMyGroupRow,
  type RawPastoralSummaryRow,
  type ReadingPlan,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

export type GroupPlanOption = Pick<ReadingPlan, 'id' | 'title' | 'total_days'>;

export interface MemberReadingDetailData {
  logs: DailyLog[];
  enrollments: UserReadingPlanWithPlan[];
  planTitlesById: Record<string, string>;
}

function mapGroupErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();

  if (lower.includes('código de invitación inválido')) {
    return 'El código de invitación no existe. Verifica las letras y números e inténtalo de nuevo.';
  }
  if (lower.includes('ya eres el líder de este grupo')) {
    return 'Ya eres el líder de este grupo.';
  }
  if (lower.includes('no autorizado')) {
    return 'No tienes permisos para realizar esta acción en el grupo.';
  }
  if (lower.includes('row-level security')) {
    return 'Tu cuenta no tiene permisos suficientes para esta operación.';
  }
  if (lower.includes('infinite recursion')) {
    return 'Ejecuta la migración SQL 0004 en Supabase para activar las políticas actualizadas de grupos.';
  }
  if (lower.includes('get_my_groups') || lower.includes('regenerate_group_invite_code')) {
    return 'Falta aplicar la migración SQL 0004 en Supabase para habilitar las funciones de grupos.';
  }

  return rawMessage;
}

export async function fetchMyGroups(): Promise<{
  data: GroupWithMeta[];
  error: string | null;
}> {
  const { data, error } = await supabase.rpc('get_my_groups');

  if (error) {
    return { data: [], error: mapGroupErrorMessage(error.message) };
  }

  const rows = (data ?? []) as RawMyGroupRow[];
  return {
    data: rows.map(mapMyGroupRow),
    error: null,
  };
}

export async function joinGroupByCode(rawInviteCode: string): Promise<{
  groupId: string | null;
  error: string | null;
}> {
  const normalized = normalizeInviteCode(rawInviteCode);
  if (!isValidInviteCodeFormat(normalized)) {
    return {
      groupId: null,
      error: 'Ingresa un código válido (4 a 12 caracteres alfanuméricos).',
    };
  }

  const { data, error } = await supabase.rpc('join_group_by_code', {
    p_invite_code: normalized,
  });

  if (error) {
    return { groupId: null, error: mapGroupErrorMessage(error.message) };
  }

  return { groupId: (data as string | null) ?? null, error: null };
}

export async function leaveGroup(
  groupId: string,
  userId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);

  if (error) {
    return { error: mapGroupErrorMessage(error.message) };
  }

  return { error: null };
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

  const trimmedDescription = params.description?.trim() || null;

  const { data, error } = await supabase
    .from('groups')
    .insert({
      leader_id: params.leaderId,
      name: trimmedName,
      description: trimmedDescription,
      active_plan_id: params.activePlanId || null,
    })
    .select('*')
    .single<Group>();

  if (error || !data) {
    return {
      data: null,
      error: mapGroupErrorMessage(error?.message ?? 'No se pudo crear el grupo.'),
    };
  }

  return { data, error: null };
}

export async function deleteGroup(groupId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('groups').delete().eq('id', groupId);

  if (error) {
    return { error: mapGroupErrorMessage(error.message) };
  }

  return { error: null };
}

export async function removeMemberFromGroup(
  groupId: string,
  memberUserId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', memberUserId);

  if (error) {
    return { error: mapGroupErrorMessage(error.message) };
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
    return { inviteCode: null, error: mapGroupErrorMessage(error.message) };
  }

  return { inviteCode: (data as string | null) ?? null, error: null };
}

/**
 * Consulta únicamente el avance cuantitativo de lectura del grupo vía RPC segura.
 * Nunca accede a notas devocionales privadas ni a peticiones de oración.
 */
export async function fetchGroupPastoralSummary(groupId: string): Promise<{
  data: MemberPastoralSummary[];
  error: string | null;
}> {
  const { data, error } = await supabase.rpc('get_group_pastoral_summary', {
    p_group_id: groupId,
  });

  if (error) {
    return { data: [], error: mapGroupErrorMessage(error.message) };
  }

  const todayIso = getLocalDateString();
  const rows = (data ?? []) as RawPastoralSummaryRow[];

  return {
    data: rows.map((row) => mapPastoralSummaryRow(row, todayIso)),
    error: null,
  };
}

export async function fetchPublishedPlansSummary(): Promise<{
  data: GroupPlanOption[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('reading_plans')
    .select('id, title, total_days')
    .eq('is_published', true)
    .order('is_official', { ascending: false })
    .order('title', { ascending: true })
    .returns<GroupPlanOption[]>();

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: data ?? [], error: null };
}

/**
 * Obtiene el detalle cuantitativo de lecturas (`daily_logs`) y planes inscritos
 * (`user_reading_plans`) de un miembro del grupo para su calendario semanal y mensual.
 * Privacidad inviolable: nunca consulta notas devocionales privadas ni peticiones de oración.
 */
async function fetchAllMemberDailyLogs(memberUserId: string): Promise<{
  data: DailyLog[];
  error: string | null;
}> {
  const PAGE_SIZE = 1000;
  const MAX_PAGES = 25;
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
      .range(from, to)
      .returns<DailyLog[]>();

    if (error) {
      return { data: allLogs, error: mapGroupErrorMessage(error.message) };
    }

    const batch = data ?? [];
    allLogs.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return { data: allLogs, error: null };
}

export async function fetchMemberReadingDetail(memberUserId: string): Promise<{
  data: MemberReadingDetailData;
  error: string | null;
}> {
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
      error: mapGroupErrorMessage(enrollmentsRes.error.message),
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
}
