import {
  cleanOptionalText,
  type AdminLeaderRequestItem,
  type AdminManageableUser,
  type LeaderRequestStatus,
  type UserRole,
} from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import { fetchProfileAvatarsByIds } from './avatarService';

const RPC_PAGE_SIZE = 1000;
const MAX_PAGES = 25;

interface RawAdminLeaderRequestRow {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url?: string | null;
  applicant_role: UserRole;
  status: LeaderRequestStatus;
  reason: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface RawAdminManageableUserRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url?: string | null;
  role: 'user' | 'leader';
  groups_led_count: number | string | null;
  has_pending_request: boolean | null;
  created_at: string;
}

function mapLeaderAdminError(raw: string, code?: string): string {
  const lower = raw.toLowerCase();
  if (
    code === 'PGRST202' ||
    (lower.includes('could not find the function') && lower.includes('schema cache'))
  ) {
    return 'Falta aplicar la migración SQL 0008 (solicitudes de líder y gestión de roles) en Supabase.';
  }
  if (lower.includes('solo administradores')) {
    return 'Esta sección es exclusiva para administradores.';
  }
  return raw;
}

function toSafeNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export async function fetchLeaderRequests(status?: LeaderRequestStatus | null): Promise<{
  data: AdminLeaderRequestItem[];
  error: string | null;
}> {
  try {
    const rows: RawAdminLeaderRequestRow[] = [];
    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex++) {
      const from = pageIndex * RPC_PAGE_SIZE;
      const { data, error } = await supabase
        .rpc('admin_list_leader_requests', { p_status: status ?? null })
        .range(from, from + RPC_PAGE_SIZE - 1);

      if (error) {
        return { data: [], error: mapLeaderAdminError(error.message, error.code) };
      }

      const page = (data ?? []) as RawAdminLeaderRequestRow[];
      rows.push(...page);
      if (page.length < RPC_PAGE_SIZE) break;
    }

    const missingAvatarColumnIds = rows
      .filter((row) => !('avatar_url' in row))
      .map((row) => row.user_id);
    const avatarsById =
      missingAvatarColumnIds.length > 0
        ? await fetchProfileAvatarsByIds(missingAvatarColumnIds)
        : {};

    const mapped: AdminLeaderRequestItem[] = rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name?.trim() || 'Usuario sin nombre',
      email: row.email?.trim() || '',
      avatarUrl: row.avatar_url?.trim() || avatarsById[row.user_id] || null,
      currentRole: row.applicant_role,
      status: row.status,
      reason: row.reason ?? null,
      reviewNote: row.review_note ?? null,
      reviewedBy: row.reviewed_by ?? null,
      reviewedByName: row.reviewed_by_name?.trim() || null,
      reviewedAt: row.reviewed_at ?? null,
      createdAt: row.created_at,
    }));

    return { data: mapped, error: null };
  } catch (err) {
    return {
      data: [],
      error: mapLeaderAdminError(
        err instanceof Error ? err.message : 'No se pudieron cargar las solicitudes de líder.'
      ),
    };
  }
}

export async function fetchPendingLeaderRequestsCount(): Promise<{
  count: number;
  error: string | null;
}> {
  try {
    const { count, error } = await supabase
      .from('leader_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending');

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return { count: 0, error: null };
      }
      return { count: 0, error: mapLeaderAdminError(error.message, error.code) };
    }

    return { count: count ?? 0, error: null };
  } catch (err) {
    return {
      count: 0,
      error: mapLeaderAdminError(
        err instanceof Error ? err.message : 'No se pudo consultar solicitudes pendientes.'
      ),
    };
  }
}

export async function reviewLeaderRequest(params: {
  requestId: string;
  decision: 'approved' | 'rejected';
  reviewNote?: string | null;
}): Promise<{ error: string | null }> {
  try {
    const cleanNote = cleanOptionalText(params.reviewNote);
    const { error } = await supabase.rpc('review_leader_request', {
      p_request_id: params.requestId,
      p_decision: params.decision,
      p_review_note: cleanNote ? cleanNote.slice(0, 300) : null,
    });

    if (error) {
      return { error: mapLeaderAdminError(error.message, error.code) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapLeaderAdminError(
        err instanceof Error ? err.message : 'No se pudo procesar la solicitud.'
      ),
    };
  }
}

export async function fetchManageableUsers(search?: string | null): Promise<{
  data: AdminManageableUser[];
  error: string | null;
}> {
  try {
    const cleanSearch = cleanOptionalText(search);
    const rows: RawAdminManageableUserRow[] = [];

    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex++) {
      const from = pageIndex * RPC_PAGE_SIZE;
      const { data, error } = await supabase
        .rpc('admin_list_users_for_role_management', { p_search: cleanSearch })
        .range(from, from + RPC_PAGE_SIZE - 1);

      if (error) {
        return { data: [], error: mapLeaderAdminError(error.message, error.code) };
      }

      const page = (data ?? []) as RawAdminManageableUserRow[];
      rows.push(...page);
      if (page.length < RPC_PAGE_SIZE) break;
    }

    const missingAvatarColumnIds = rows
      .filter((row) => !('avatar_url' in row))
      .map((row) => row.user_id);
    const avatarsById =
      missingAvatarColumnIds.length > 0
        ? await fetchProfileAvatarsByIds(missingAvatarColumnIds)
        : {};

    return {
      data: rows.map((row) => ({
        userId: row.user_id,
        fullName: row.full_name?.trim() || 'Usuario sin nombre',
        email: row.email?.trim() || '',
        avatarUrl: row.avatar_url?.trim() || avatarsById[row.user_id] || null,
        role: row.role,
        groupsLedCount: toSafeNumber(row.groups_led_count),
        hasPendingRequest: Boolean(row.has_pending_request),
        createdAt: row.created_at,
      })),
      error: null,
    };
  } catch (err) {
    return {
      data: [],
      error: mapLeaderAdminError(
        err instanceof Error ? err.message : 'No se pudo cargar el directorio de usuarios.'
      ),
    };
  }
}

export async function setUserLeaderRole(
  targetUserId: string,
  newRole: 'user' | 'leader'
): Promise<{ error: string | null }> {
  if (newRole !== 'user' && newRole !== 'leader') {
    return { error: 'Solo se permite asignar los roles de miembro o líder.' };
  }

  try {
    const { error } = await supabase.rpc('admin_set_user_role', {
      p_target_user_id: targetUserId,
      p_new_role: newRole,
    });

    if (error) {
      return { error: mapLeaderAdminError(error.message, error.code) };
    }

    return { error: null };
  } catch (err) {
    return {
      error: mapLeaderAdminError(
        err instanceof Error ? err.message : 'No se pudo actualizar el rol del usuario.'
      ),
    };
  }
}
