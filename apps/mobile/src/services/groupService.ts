import {
  cleanOptionalText,
  ENCOURAGEMENT_MAX_LENGTH,
  getLocalDateString,
  isValidInviteCodeFormat,
  mapGroupEncouragementRow,
  mapGroupFriendActivityRow,
  mapMyGroupRow,
  mapPastoralSummaryRow,
  normalizeInviteCode,
  type DailyLog,
  type Group,
  type GroupEncouragementItem,
  type GroupFriendActivity,
  type GroupWithMeta,
  type LeaderRequest,
  type MemberPastoralSummary,
  type RawGroupEncouragementRow,
  type RawGroupFriendActivityRow,
  type RawMyGroupRow,
  type RawPastoralSummaryRow,
  type ReadingPlan,
  type UserReadingPlanWithPlan,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchAllSupabasePages } from '../lib/supabasePagination';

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
  if (
    lower.includes('get_group_friends_activity') ||
    lower.includes('send_group_encouragement') ||
    lower.includes('get_my_unread_encouragements') ||
    lower.includes('mark_group_encouragements_read')
  ) {
    return 'Falta aplicar la migración SQL 0009 en Supabase para activar amigos del grupo y ánimos in-app.';
  }

  return rawMessage;
}

export async function fetchMyGroups(): Promise<{
  data: GroupWithMeta[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc('get_my_groups');

    if (error) {
      return { data: [], error: mapGroupErrorMessage(error.message) };
    }

    const rows = (data ?? []) as RawMyGroupRow[];
    return {
      data: rows.map(mapMyGroupRow),
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron cargar tus grupos.'
      ),
    };
  }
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

  try {
    const { data, error } = await supabase.rpc('join_group_by_code', {
      p_invite_code: normalized,
    });

    if (error) {
      return { groupId: null, error: mapGroupErrorMessage(error.message) };
    }

    return { groupId: (data as string | null) ?? null, error: null };
  } catch (err) {
    return {
      groupId: null,
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo unir al grupo.'
      ),
    };
  }
}

export async function leaveGroup(
  groupId: string,
  userId: string
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);

    if (error) {
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo salir del grupo.'
      ),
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

  const trimmedDescription = params.description?.trim() || null;

  try {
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
  } catch (err) {
    return {
      data: null,
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo crear el grupo.'
      ),
    };
  }
}

export async function deleteGroup(groupId: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('groups').delete().eq('id', groupId);

    if (error) {
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo eliminar el grupo.'
      ),
    };
  }
}

export async function removeMemberFromGroup(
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
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo retirar al miembro del grupo.'
      ),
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
      return { inviteCode: null, error: mapGroupErrorMessage(error.message) };
    }

    return { inviteCode: (data as string | null) ?? null, error: null };
  } catch (err) {
    return {
      inviteCode: null,
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo regenerar el código de invitación.'
      ),
    };
  }
}

/**
 * Consulta únicamente el avance cuantitativo de lectura del grupo vía RPC segura.
 * Nunca accede a notas devocionales privadas ni a peticiones de oración.
 */
export async function fetchGroupPastoralSummary(groupId: string): Promise<{
  data: MemberPastoralSummary[];
  error: string | null;
}> {
  const todayIso = getLocalDateString();
  try {
    const { data, error } = await supabase.rpc('get_group_pastoral_summary', {
      p_group_id: groupId,
      p_reference_date: todayIso,
    });

    if (error) {
      return { data: [], error: mapGroupErrorMessage(error.message) };
    }

    const rows = (data ?? []) as RawPastoralSummaryRow[];

    return {
      data: rows.map((row) => mapPastoralSummaryRow(row, todayIso)),
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cargar el resumen pastoral del grupo.'
      ),
    };
  }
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
  const { data, error } = await fetchAllSupabasePages<DailyLog>((from, to) =>
    supabase
      .from('daily_logs')
      .select(
        'id, user_id, plan_id, plan_portion_id, book_code, chapter, start_verse, end_verse, log_date, is_free_reading, created_at'
      )
      .eq('user_id', memberUserId)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
      .returns<DailyLog[]>()
  );

  if (error) {
    return { data: [], error: mapGroupErrorMessage(error.message) };
  }

  return { data, error: null };
}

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
  } catch (err) {
    return {
      data: { logs: [], enrollments: [], planTitlesById: {} },
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cargar el detalle de lecturas.'
      ),
    };
  }
}

export async function fetchMyLatestLeaderRequest(userId: string): Promise<{
  data: LeaderRequest | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from('leader_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<LeaderRequest>();

    if (error) {
      const lower = error.message.toLowerCase();
      if (error.code === '42P01' || error.code === 'PGRST205' || lower.includes('leader_requests')) {
        return { data: null, error: null };
      }
      return { data: null, error: mapGroupErrorMessage(error.message) };
    }

    return { data: data ?? null, error: null };
  } catch (err) {
    return {
      data: null,
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo consultar tu solicitud de líder.'
      ),
    };
  }
}

export async function submitLeaderRequest(reason?: string | null): Promise<{
  data: LeaderRequest | null;
  error: string | null;
}> {
  try {
    const cleanReason = cleanOptionalText(reason);
    const { data, error } = await supabase
      .rpc('request_leader_role', {
        p_reason: cleanReason ? cleanReason.slice(0, 300) : null,
      })
      .single<LeaderRequest>();

    if (error) {
      if (error.code === 'PGRST202') {
        return {
          data: null,
          error: 'Falta aplicar la migración SQL 0008 (solicitudes de líder) en Supabase.',
        };
      }
      return { data: null, error: mapGroupErrorMessage(error.message) };
    }

    return { data: data ?? null, error: null };
  } catch (err) {
    return {
      data: null,
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo enviar tu solicitud de líder.'
      ),
    };
  }
}

export async function cancelMyLeaderRequest(requestId?: string | null): Promise<{
  error: string | null;
}> {
  try {
    const { error } = await supabase.rpc('cancel_my_leader_request', {
      p_request_id: requestId ?? null,
    });

    if (error) {
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cancelar tu solicitud.'
      ),
    };
  }
}

/**
 * Consulta la actividad básica de amigos del grupo (solo si leyeron hoy y su racha activa).
 * Privacidad: nunca expone correos, días ausentes, notas SOAP ni peticiones de oración.
 */
export async function fetchGroupFriendsActivity(groupId: string): Promise<{
  data: GroupFriendActivity[];
  error: string | null;
}> {
  const todayIso = getLocalDateString();
  try {
    const { data, error } = await supabase.rpc('get_group_friends_activity', {
      p_group_id: groupId,
      p_reference_date: todayIso,
    });

    if (error) {
      return { data: [], error: mapGroupErrorMessage(error.message) };
    }

    const rows = (data ?? []) as RawGroupFriendActivityRow[];
    return {
      data: rows.map(mapGroupFriendActivityRow),
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cargar la actividad de tus amigos.'
      ),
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
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudo enviar el ánimo.'
      ),
    };
  }
}

export async function fetchMyUnreadEncouragements(limit = 10): Promise<{
  data: GroupEncouragementItem[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc('get_my_unread_encouragements', {
      p_limit: limit,
    });

    if (error) {
      if (error.code === 'PGRST202' || error.message.toLowerCase().includes('get_my_unread_encouragements')) {
        return { data: [], error: null };
      }
      return { data: [], error: mapGroupErrorMessage(error.message) };
    }

    const rows = (data ?? []) as RawGroupEncouragementRow[];
    return {
      data: rows.map(mapGroupEncouragementRow),
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron cargar tus ánimos recibidos.'
      ),
    };
  }
}

export async function markGroupEncouragementsRead(ids?: string[]): Promise<{
  error: string | null;
}> {
  try {
    const { error } = await supabase.rpc('mark_group_encouragements_read', {
      p_ids: ids && ids.length > 0 ? ids : null,
    });

    if (error) {
      return { error: mapGroupErrorMessage(error.message) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapGroupErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron marcar los ánimos como leídos.'
      ),
    };
  }
}
