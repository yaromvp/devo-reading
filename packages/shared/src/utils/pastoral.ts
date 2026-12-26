import { BIBLE_BOOK_MAP } from '../data/bibleCanon';
import type { DailyLog } from '../types/database';
import type {
  CalendarDaySummary,
  GroupEncouragementItem,
  GroupFriendActivity,
  GroupWithMeta,
  MemberBookReadingBreakdown,
  MemberPastoralSummary,
  PastoralDashboardOverview,
  PastoralFollowUpAlert,
  PastoralGroupMetrics,
  PastoralMemberStatus,
} from '../types/views';
import { evaluateChapterCompletionFast, formatChapterNumbersSummary } from './bible';
import {
  diffCalendarDays,
  parseIsoDateParts,
  toLocalDateStringFromIsoOrTimestamp,
} from './calendar';

export const PASTORAL_INACTIVE_THRESHOLD_DAYS = 5;
export const ENCOURAGEMENT_MAX_LENGTH = 280;

export interface RawGroupFriendActivityRow {
  user_id: string;
  full_name: string | null;
  avatar_url?: string | null;
  is_leader: boolean | null;
  is_me: boolean | null;
  has_read_today: boolean | null;
  current_streak: number | string | null;
  encouraged_by_me_today: boolean | null;
}

export interface RawGroupEncouragementRow {
  id: string;
  group_id: string;
  group_name: string | null;
  sender_id: string;
  sender_name: string | null;
  message: string;
  sent_date: string;
  created_at: string;
}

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
  avatar_url?: string | null;
  joined_at?: string | null;
  chapters_last_7_days: number | string | null;
  chapters_last_30_days: number | string | null;
  active_days_last_7_days: number | string | null;
  last_reading_date: string | null;
  active_plan_title?: string | null;
  uses_free_reading: boolean | null;
  current_streak?: number | string | null;
  has_read_today?: boolean | null;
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

  const currentStreak = Math.max(0, toSafeNumber(row.current_streak));
  const hasReadToday =
    typeof row.has_read_today === 'boolean' ? row.has_read_today : daysSinceLastReading === 0;

  return {
    userId: row.user_id,
    fullName: row.full_name?.trim() || 'Miembro sin nombre',
    email: row.email ?? null,
    avatarUrl: row.avatar_url?.trim() || null,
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
    currentStreak,
    hasReadToday,
  };
}

/**
 * Mapea una fila de la RPC `get_group_friends_activity` a `GroupFriendActivity`.
 */
export function mapGroupFriendActivityRow(row: RawGroupFriendActivityRow): GroupFriendActivity {
  return {
    userId: row.user_id,
    fullName: row.full_name?.trim() || 'Miembro del grupo',
    avatarUrl: row.avatar_url?.trim() || null,
    isLeader: Boolean(row.is_leader),
    isMe: Boolean(row.is_me),
    hasReadToday: Boolean(row.has_read_today),
    currentStreak: Math.max(0, toSafeNumber(row.current_streak)),
    encouragedByMeToday: Boolean(row.encouraged_by_me_today),
  };
}

/**
 * Mapea una fila de la RPC `get_my_unread_encouragements` a `GroupEncouragementItem`.
 */
export function mapGroupEncouragementRow(row: RawGroupEncouragementRow): GroupEncouragementItem {
  return {
    id: row.id,
    groupId: row.group_id,
    groupName: row.group_name?.trim() || 'Tu grupo',
    senderId: row.sender_id,
    senderName: row.sender_name?.trim() || 'Un compañero del grupo',
    message: row.message.trim(),
    sentDate: row.sent_date.slice(0, 10),
    createdAt: row.created_at,
  };
}

/**
 * Frases cálidas de 1 toque (tono de gracia, sin culpa) para animar a un compañero de grupo.
 */
export function getPeerEncouragementPresets(params: {
  friendName: string;
  hasReadToday: boolean;
  currentStreak: number;
}): Array<{ label: string; text: string }> {
  const firstName = params.friendName.trim().split(/\s+/)[0] || 'amigo';

  if (params.hasReadToday && params.currentStreak >= 2) {
    return [
      {
        label: '🔥 ¡Gran racha!',
        text: `¡Qué bendición tu racha de ${params.currentStreak} días, ${firstName}! Sigue adelante en la Palabra.`,
      },
      {
        label: '🙌 ¡Me inspiras!',
        text: `¡Hola ${firstName}! Me alegra mucho ver que ya leíste hoy. ¡Seguimos caminando juntos!`,
      },
      {
        label: '🙏 Orando por ti',
        text: `¡Hola ${firstName}! Doy gracias a Dios por tu constancia. Hoy oro por ti y tu semana.`,
      },
    ];
  }

  if (params.hasReadToday) {
    return [
      {
        label: '✨ ¡Qué bien!',
        text: `¡Hola ${firstName}! Qué alegría ver que ya tuviste tu tiempo en la Palabra hoy. ¡Ánimo!`,
      },
      {
        label: '🙏 Orando por ti',
        text: `¡Hola ${firstName}! Oro para que lo que leíste hoy fortalezca tu corazón toda la semana.`,
      },
      {
        label: '💛 Un abrazo',
        text: `¡Sigue así, ${firstName}! Qué bendición caminar juntos en nuestro grupo.`,
      },
    ];
  }

  if (params.currentStreak >= 2) {
    return [
      {
        label: '🔥 ¡Sigue tu racha!',
        text: `¡Ánimo ${firstName}! Llevas ${params.currentStreak} días seguidos. Cuando puedas hoy, tómate unos minutos en la Palabra.`,
      },
      {
        label: '🙏 Orando por ti',
        text: `¡Hola ${firstName}! Pensaba en ti hoy; oro por tu día y te envío un abrazo desde el grupo.`,
      },
      {
        label: '💛 Sin presión',
        text: `¡Hola ${firstName}! Un saludo con cariño; cuando tengas un respiro hoy, disfrutemos juntos de la Palabra.`,
      },
    ];
  }

  return [
    {
      label: '💛 Te mando ánimo',
      text: `¡Hola ${firstName}! Paso a saludarte con cariño y animarte hoy. Cuando puedas, un capítulo a tu ritmo es suficiente.`,
    },
    {
      label: '🙏 Orando por ti',
      text: `¡Hola ${firstName}! Hoy estuve orando por ti. ¡Cuentas conmigo en el grupo!`,
    },
    {
      label: '📖 ¡Caminamos juntos!',
      text: `¡Hola ${firstName}! Un abrazo grande; qué bendición compartir este grupo contigo. ¡Ánimo hoy!`,
    },
  ];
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
  const statusCounts: Record<PastoralMemberStatus, number> = {
    active: 0,
    moderate: 0,
    new_member: 0,
    inactive: 0,
  };

  for (const member of uniqueMembersById.values()) {
    statusCounts[member.status] += 1;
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
    statusCounts,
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

function truncateLabel(value: string, maxLen: number): string {
  const clean = value.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Genera un mensaje pastoral cálido (sin tono de culpa) para animar a un miembro.
 * Garantiza mantenerse dentro de `ENCOURAGEMENT_MAX_LENGTH` (280 caracteres).
 */
export function buildEncouragementMessage(params: {
  memberName: string;
  groupName: string;
  daysSinceLastReading: number | null;
  activePlanTitle?: string | null;
  needsFollowUp?: boolean;
}): string {
  const firstName = truncateLabel(params.memberName.trim().split(/\s+/)[0] || 'hola', 24);
  const groupLabel = truncateLabel(params.groupName || 'tu grupo', 40);
  const planLabel = params.activePlanTitle ? truncateLabel(params.activePlanTitle, 44) : null;

  if (params.needsFollowUp === false) {
    return `¡Hola ${firstName}! Qué bendición tu constancia leyendo la Palabra esta semana en "${groupLabel}". ¡Seguimos caminando juntos en la fe!`;
  }

  const planHint = planLabel
    ? ` cuando puedas retomar "${planLabel}" o leer un capítulo libre`
    : ' cuando puedas retomar con un capítulo a tu ritmo';

  if (params.daysSinceLastReading === null) {
    return `¡Hola ${firstName}! Qué alegría tenerte en "${groupLabel}". Te animo a comenzar tu primera lectura esta semana${planHint}. ¡Estoy orando por ti!`;
  }

  return `¡Hola ${firstName}! Te saludo con cariño desde "${groupLabel}". Dios camina contigo por gracia, sin presión${planHint}. ¡Cuentas conmigo en oración!`;
}

/**
 * Genera el texto de invitación para compartir el código de un grupo.
 */
export function buildInviteShareMessage(params: {
  groupName: string;
  inviteCode: string;
}): string {
  return `Te invito a unirte a nuestro grupo de discipulado "${params.groupName}" en Lumbrera.\n\nCódigo de invitación: ${params.inviteCode}\n\nIngresa a la app → Comunidad → Grupos de Discipulado (+ Unirme) y escribe este código. (Tus notas devocionales y oraciones siempre serán 100% privadas).`;
}

/**
 * Limpia texto opcional: devuelve `null` si está vacío o solo contiene espacios.
 */
export function cleanOptionalText(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Traduce los errores comunes de Supabase Auth a mensajes claros en español.
 */
export function mapAuthErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada.';
  }
  if (lower.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con este correo electrónico.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (lower.includes('rate limit')) {
    return 'Demasiados intentos recientes. Espera un momento e inténtalo nuevamente.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión e inténtalo nuevamente.';
  }

  return rawMessage;
}

/**
 * Agrupa `daily_logs` por `log_date` (YYYY-MM-DD) preservando el orden original.
 */
export function groupLogsByDate(logs: DailyLog[]): Map<string, DailyLog[]> {
  const map = new Map<string, DailyLog[]>();
  for (const log of logs) {
    const bucket = map.get(log.log_date);
    if (bucket) {
      bucket.push(log);
    } else {
      map.set(log.log_date, [log]);
    }
  }
  return map;
}

/**
 * Suma las métricas de lectura de una semana a partir de resúmenes diarios ya calculados.
 */
export function computeWeeklyReadingStats(
  weekDates: string[],
  summariesByDate: Record<string, CalendarDaySummary>
): { activeDays: number; totalChapters: number; planChapters: number; freeChapters: number } {
  let activeDays = 0;
  let totalChapters = 0;
  let planChapters = 0;
  let freeChapters = 0;
  for (const date of weekDates) {
    const s = summariesByDate[date];
    if (!s) continue;
    if (s.chaptersRead > 0) activeDays += 1;
    totalChapters += s.chaptersRead;
    planChapters += s.planChaptersRead;
    freeChapters += s.freeChaptersRead;
  }
  return { activeDays, totalChapters, planChapters, freeChapters };
}

/**
 * Resume la actividad por libro de un miembro diferenciando capítulos completados
 * (consistente con `calculateCanonProgress`) de capítulos con solo versículos parciales.
 */
export function buildMemberBookBreakdowns(logs: DailyLog[]): MemberBookReadingBreakdown[] {
  const byBook = new Map<
    string,
    {
      logsByChapter: Map<number, DailyLog[]>;
      planLogsCount: number;
      freeLogsCount: number;
    }
  >();

  for (const log of logs) {
    const book = BIBLE_BOOK_MAP.get(log.book_code);
    if (!book || !Number.isInteger(log.chapter) || log.chapter < 1 || log.chapter > book.chapters) {
      continue;
    }
    let entry = byBook.get(log.book_code);
    if (!entry) {
      entry = { logsByChapter: new Map(), planLogsCount: 0, freeLogsCount: 0 };
      byBook.set(log.book_code, entry);
    }
    const bucket = entry.logsByChapter.get(log.chapter);
    if (bucket) {
      bucket.push(log);
    } else {
      entry.logsByChapter.set(log.chapter, [log]);
    }
    if (log.is_free_reading) {
      entry.freeLogsCount += 1;
    } else {
      entry.planLogsCount += 1;
    }
  }

  const result: MemberBookReadingBreakdown[] = [];
  for (const [bookCode, entry] of byBook.entries()) {
    const completedChapters: number[] = [];
    const partialChapters: number[] = [];

    for (const [chapter, chapterLogs] of entry.logsByChapter.entries()) {
      if (evaluateChapterCompletionFast(bookCode, chapter, chapterLogs).isComplete) {
        completedChapters.push(chapter);
      } else {
        partialChapters.push(chapter);
      }
    }

    const summaryParts: string[] = [];
    if (completedChapters.length > 0) {
      summaryParts.push(formatChapterNumbersSummary(completedChapters));
    }
    if (partialChapters.length > 0) {
      summaryParts.push(`${formatChapterNumbersSummary(partialChapters)} (parcial)`);
    }

    result.push({
      bookCode,
      bookName: BIBLE_BOOK_MAP.get(bookCode)?.name ?? bookCode,
      chaptersSummary: summaryParts.join(' · '),
      uniqueChaptersCount: completedChapters.length,
      partialChaptersCount: partialChapters.length,
      planLogsCount: entry.planLogsCount,
      freeLogsCount: entry.freeLogsCount,
    });
  }

  return result.sort(
    (a, b) =>
      b.uniqueChaptersCount - a.uniqueChaptersCount ||
      b.partialChaptersCount - a.partialChaptersCount
  );
}
