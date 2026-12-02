import type {
  GroupWithMeta,
  MemberPastoralSummary,
  PastoralDashboardOverview,
  PastoralFollowUpAlert,
  PastoralGroupMetrics,
  PastoralMemberStatus,
} from '../types/views';
import {
  diffCalendarDays,
  parseIsoDateParts,
  toLocalDateStringFromIsoOrTimestamp,
} from './calendar';

export const PASTORAL_INACTIVE_THRESHOLD_DAYS = 5;

const MEMBER_STATUS_PRIORITY: Record<PastoralMemberStatus, number> = {
  inactive: 4,
  new_member: 3,
  moderate: 2,
  active: 1,
};

export interface RawPastoralSummaryRow {
  user_id: string;
  full_name: string | null;
  email?: string | null;
  joined_at?: string | null;
  chapters_last_7_days: number | string | null;
  chapters_last_30_days: number | string | null;
  active_days_last_7_days: number | string | null;
  last_reading_date: string | null;
  active_plan_title?: string | null;
  uses_free_reading: boolean | null;
}

export interface RawMyGroupRow {
  id: string;
  name: string;
  description: string | null;
  leader_id: string;
  leader_name: string | null;
  invite_code: string;
  active_plan_id: string | null;
  active_plan_title: string | null;
  member_count: number | string | null;
  is_leader: boolean | null;
  joined_at: string | null;
  created_at: string;
}

function diffDaysBetweenIsoDates(newerIso: string, olderIsoOrTimestamp: string): number | null {
  const newerDate = toLocalDateStringFromIsoOrTimestamp(newerIso);
  const olderDate = toLocalDateStringFromIsoOrTimestamp(olderIsoOrTimestamp);
  if (!newerDate || !olderDate || !parseIsoDateParts(newerDate) || !parseIsoDateParts(olderDate)) {
    return null;
  }
  return Math.max(0, diffCalendarDays(olderDate, newerDate));
}

function toSafeNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/**
 * Normaliza un código de invitación: quita espacios y guiones, y pasa a mayúsculas.
 */
export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().trim();
}

/**
 * Valida formato básico de código de invitación (entre 4 y 12 caracteres alfanuméricos).
 */
export function isValidInviteCodeFormat(raw: string): boolean {
  const normalized = normalizeInviteCode(raw);
  return /^[A-Z0-9]{4,12}$/.test(normalized);
}

/**
 * Mapea una fila de la RPC `get_my_groups` a `GroupWithMeta`.
 */
export function mapMyGroupRow(row: RawMyGroupRow): GroupWithMeta {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    leaderId: row.leader_id,
    leaderName: row.leader_name?.trim() || 'Líder del grupo',
    inviteCode: row.invite_code,
    activePlanId: row.active_plan_id ?? null,
    activePlanTitle: row.active_plan_title ?? null,
    memberCount: toSafeNumber(row.member_count),
    isLeader: Boolean(row.is_leader),
    joinedAt: row.joined_at ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Transforma una fila de la RPC `get_group_pastoral_summary` a `MemberPastoralSummary`,
 * aplicando la regla de seguimiento (+5 días sin leer) sin generar falsas alertas para
 * miembros recién unidos hace menos de `inactiveThresholdDays`.
 */
export function mapPastoralSummaryRow(
  row: RawPastoralSummaryRow,
  todayIso: string,
  inactiveThresholdDays = PASTORAL_INACTIVE_THRESHOLD_DAYS
): MemberPastoralSummary {
  const chaptersLast7Days = toSafeNumber(row.chapters_last_7_days);
  const chaptersLast30Days = toSafeNumber(row.chapters_last_30_days);
  const activeDaysLast7Days = Math.min(7, Math.max(0, toSafeNumber(row.active_days_last_7_days)));
  const lastReadingDate = row.last_reading_date ? row.last_reading_date.slice(0, 10) : null;

  const daysSinceLastReading = lastReadingDate
    ? diffDaysBetweenIsoDates(todayIso, lastReadingDate)
    : null;

  const daysSinceJoined = row.joined_at
    ? diffDaysBetweenIsoDates(todayIso, row.joined_at)
    : null;

  let status: PastoralMemberStatus;
  let needsFollowUp: boolean;

  if (lastReadingDate === null) {
    if (daysSinceJoined !== null && daysSinceJoined < inactiveThresholdDays) {
      status = 'new_member';
      needsFollowUp = false;
    } else {
      status = 'inactive';
      needsFollowUp = true;
    }
  } else if (daysSinceLastReading !== null && daysSinceLastReading >= inactiveThresholdDays) {
    status = 'inactive';
    needsFollowUp = true;
  } else if (activeDaysLast7Days >= 4) {
    status = 'active';
    needsFollowUp = false;
  } else {
    status = 'moderate';
    needsFollowUp = false;
  }

  return {
    userId: row.user_id,
    fullName: row.full_name?.trim() || 'Miembro sin nombre',
    email: row.email ?? null,
    joinedAt: row.joined_at ?? null,
    chaptersLast7Days,
    chaptersLast30Days,
    activeDaysLast7Days,
    lastReadingDate,
    daysSinceLastReading,
    activePlanTitle: row.active_plan_title?.trim() || null,
    usesFreeReading: Boolean(row.uses_free_reading),
    needsFollowUp,
    status,
  };
}

/**
 * Calcula métricas agregadas para un grupo a partir de los resúmenes de sus miembros.
 */
export function calculateGroupPastoralMetrics(
  group: Pick<GroupWithMeta, 'id' | 'name' | 'inviteCode' | 'leaderName' | 'activePlanTitle'>,
  members: MemberPastoralSummary[]
): PastoralGroupMetrics {
  const totalMembers = members.length;
  let activeMembersLast7Days = 0;
  let inactiveMembersCount = 0;
  let totalChaptersLast7Days = 0;
  let totalChaptersLast30Days = 0;
  let sumActiveDays = 0;

  for (const member of members) {
    if (member.activeDaysLast7Days > 0) {
      activeMembersLast7Days += 1;
    }
    if (member.needsFollowUp) {
      inactiveMembersCount += 1;
    }
    totalChaptersLast7Days += member.chaptersLast7Days;
    totalChaptersLast30Days += member.chaptersLast30Days;
    sumActiveDays += member.activeDaysLast7Days;
  }

  const averageActiveDaysLast7Days =
    totalMembers > 0 ? Number((sumActiveDays / totalMembers).toFixed(1)) : 0;

  return {
    groupId: group.id,
    groupName: group.name,
    inviteCode: group.inviteCode,
    leaderName: group.leaderName,
    activePlanTitle: group.activePlanTitle,
    totalMembers,
    activeMembersLast7Days,
    inactiveMembersCount,
    totalChaptersLast7Days,
    totalChaptersLast30Days,
    averageActiveDaysLast7Days,
    members,
  };
}

/**
 * Calcula el resumen global del Dashboard Pastoral deduplicando miembros que pertenezcan
 * a más de un grupo para no inflar KPIs globales.
 */
export function calculatePastoralDashboardOverview(
  groupMetricsList: PastoralGroupMetrics[]
): PastoralDashboardOverview {
  const uniqueMembersById = new Map<string, MemberPastoralSummary>();
  const followUpAlerts: PastoralFollowUpAlert[] = [];

  for (const group of groupMetricsList) {
    for (const member of group.members) {
      const existing = uniqueMembersById.get(member.userId);
      if (!existing) {
        uniqueMembersById.set(member.userId, member);
      } else {
        // Deduplicación determinística: prioriza el estado de mayor prioridad pastoral (ej. inactive > new_member)
        const incomingPriority = MEMBER_STATUS_PRIORITY[member.status];
        const existingPriority = MEMBER_STATUS_PRIORITY[existing.status];
        if (
          incomingPriority > existingPriority ||
          (member.needsFollowUp && !existing.needsFollowUp)
        ) {
          uniqueMembersById.set(member.userId, member);
        }
      }
      if (member.needsFollowUp) {
        followUpAlerts.push({
          groupId: group.groupId,
          groupName: group.groupName,
          member,
        });
      }
    }
  }

  let activeMembersLast7Days = 0;
  let totalChaptersLast7Days = 0;
  let totalChaptersLast30Days = 0;
  let membersNeedingFollowUpCount = 0;

  for (const member of uniqueMembersById.values()) {
    if (member.activeDaysLast7Days > 0) {
      activeMembersLast7Days += 1;
    }
    if (member.needsFollowUp) {
      membersNeedingFollowUpCount += 1;
    }
    totalChaptersLast7Days += member.chaptersLast7Days;
    totalChaptersLast30Days += member.chaptersLast30Days;
  }

  followUpAlerts.sort((a, b) => {
    const aDays = a.member.daysSinceLastReading ?? Number.POSITIVE_INFINITY;
    const bDays = b.member.daysSinceLastReading ?? Number.POSITIVE_INFINITY;
    if (bDays !== aDays) return bDays - aDays;
    return a.member.fullName.localeCompare(b.member.fullName);
  });

  return {
    totalGroups: groupMetricsList.length,
    totalUniqueMembers: uniqueMembersById.size,
    activeMembersLast7Days,
    totalChaptersLast7Days,
    totalChaptersLast30Days,
    membersNeedingFollowUpCount,
    followUpAlerts,
  };
}

/**
 * Etiqueta legible en español de la última fecha de lectura.
 */
export function formatLastReadingLabel(
  lastReadingDate: string | null,
  daysSinceLastReading: number | null
): string {
  if (!lastReadingDate || daysSinceLastReading === null) {
    return 'Sin lecturas aún';
  }
  if (daysSinceLastReading === 0) return 'Hoy';
  if (daysSinceLastReading === 1) return 'Ayer';
  return `Hace ${daysSinceLastReading} días`;
}

/**
 * Genera un mensaje pastoral cálido (sin tono de culpa) para animar a un miembro.
 */
export function buildEncouragementMessage(params: {
  memberName: string;
  groupName: string;
  daysSinceLastReading: number | null;
  activePlanTitle?: string | null;
  needsFollowUp?: boolean;
}): string {
  const firstName = params.memberName.trim().split(/\s+/)[0] || 'hola';

  if (params.needsFollowUp === false) {
    return `¡Hola ${firstName}! Quería animarte y felicitarte por tu constancia leyendo la Palabra esta semana en nuestro grupo "${params.groupName}". ¡Seguimos caminando juntos en la fe!`;
  }

  const planHint = params.activePlanTitle
    ? ` cuando puedas retomar "${params.activePlanTitle}" o leer un capítulo libre`
    : ' cuando puedas retomar con un capítulo a tu propio ritmo';

  if (params.daysSinceLastReading === null) {
    return `¡Hola ${firstName}! Qué alegría tenerte en el grupo "${params.groupName}". Te envío un abrazo y te animo a comenzar tu primera lectura esta semana${planHint}. ¡Estoy orando por ti!`;
  }

  return `¡Hola ${firstName}! Te saludo con mucho cariño desde el grupo "${params.groupName}". Pensaba en ti hoy y quería saber cómo estás; recuerda que Dios camina contigo por gracia, así que sin presión${planHint}. ¡Cuentas conmigo si necesitas oración!`;
}

/**
 * Genera el texto de invitación para compartir el código de un grupo.
 */
export function buildInviteShareMessage(params: {
  groupName: string;
  inviteCode: string;
}): string {
  return `Te invito a unirte a nuestro grupo de discipulado "${params.groupName}" en Reading Devo.\n\nCódigo de invitación: ${params.inviteCode}\n\nIngresa a la app → pestaña Perfil → Grupos de Discipulado y escribe este código. (Tus notas devocionales y oraciones siempre serán 100% privadas).`;
}
