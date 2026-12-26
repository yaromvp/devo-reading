import type { DailyLog, DevotionalNote } from '../types/database';
import type {
  CalendarDaySummary,
  CalendarMonthCell,
  DayCompletionStatus,
  MonthlyCalendarSummary,
  PlanScheduleStatus,
} from '../types/views';
import { getLocalDateString } from './bible';
import { buildPlanChapterKey } from './plans';

export const WEEKDAY_SHORT_MON_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export const WEEKDAY_NARROW_MON_ES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

const WEEKDAYS_FULL_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

const MONTHS_FULL_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

export const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

const STRICT_ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const GRACE_CATCHUP_MIDNIGHT_TOLERANCE_MS = 30 * 1000;

/**
 * Ordena dos timestamps ISO de más reciente a más antiguo tolerando zonas/formatos mixtos.
 */
export function compareIsoTimestampsDesc(a: string, b: string): number {
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
    return msB - msA;
  }
  return b.localeCompare(a);
}

export interface PlanDayRequirement {
  planDayId: string;
  planId: string;
  planTitle: string;
  dayNumber: number;
  requiredChapterKeys: string[];
}

export interface BuildCalendarDaySummariesParams {
  dates: string[];
  todayIso: string;
  logs: DailyLog[];
  notes: DevotionalNote[];
  portionToPlanDayId?: Record<string, string>;
  planDayRequirements?: Record<string, PlanDayRequirement>;
}

export function parseIsoDateParts(
  dateIso: string
): { year: number; month: number; day: number } | null {
  const match = STRICT_ISO_DATE_REGEX.exec(dateIso.trim());
  if (!match) return null;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  // Verificar round-trip UTC para rechazar fechas inexistentes como 2026-02-31
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Convierte un string YYYY-MM-DD (sin cambios) o un timestamp ISO (`timestamptz`)
 * a una fecha local YYYY-MM-DD, evitando desfases UTC nocturnos.
 */
export function toLocalDateStringFromIsoOrTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (parseIsoDateParts(trimmed)) {
    return trimmed;
  }

  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) return null;
  return getLocalDateString(new Date(parsedMs));
}

export function formatIsoDateParts(year: number, month: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Suma o resta días calendario sobre un string YYYY-MM-DD sin desfases de zona horaria ni DST.
 */
export function addDaysToDateString(dateIso: string, deltaDays: number): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return formatIsoDateParts(
    utcDate.getUTCFullYear(),
    utcDate.getUTCMonth() + 1,
    utcDate.getUTCDate()
  );
}

/**
 * Diferencia en días calendario: `toIso - fromIso`.
 */
export function diffCalendarDays(fromIso: string, toIso: string): number {
  const from = parseIsoDateParts(fromIso);
  const to = parseIsoDateParts(toIso);
  if (!from || !to) return 0;

  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

/**
 * Índice del día de la semana comenzando en Lunes (0 = Lun ... 6 = Dom).
 */
export function getIsoWeekdayIndex(dateIso: string): number {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return 0;
  const jsDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  return (jsDay + 6) % 7;
}

/**
 * Devuelve el Lunes (YYYY-MM-DD) de la semana a la que pertenece `dateIso`.
 */
export function getWeekStartMonday(dateIso: string): string {
  const offset = getIsoWeekdayIndex(dateIso);
  return addDaysToDateString(dateIso, -offset);
}

/**
 * Devuelve las 7 fechas (Lun–Dom) de la semana que comienza en `weekStartMonday`.
 */
export function getWeekDates(weekStartMonday: string): string[] {
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    dates.push(addDaysToDateString(weekStartMonday, i));
  }
  return dates;
}

/**
 * Devuelve inicio, fin y cantidad total de días de un mes (`monthIndex0` entre 0 y 11).
 */
export function getMonthDateBounds(
  year: number,
  monthIndex0: number
): { startDate: string; endDate: string; totalDays: number; monthDates: string[] } {
  const totalDays = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const monthNumber = monthIndex0 + 1;
  const monthDates: string[] = [];

  for (let day = 1; day <= totalDays; day++) {
    monthDates.push(formatIsoDateParts(year, monthNumber, day));
  }

  return {
    startDate: monthDates[0],
    endDate: monthDates[monthDates.length - 1],
    totalDays,
    monthDates,
  };
}

/**
 * Construye la cuadrícula mensual alineada Lun–Dom (múltiplo de 7 celdas).
 */
export function getMonthGrid(year: number, monthIndex0: number): CalendarMonthCell[] {
  const { startDate, totalDays } = getMonthDateBounds(year, monthIndex0);
  const leadingOffset = getIsoWeekdayIndex(startDate);
  const totalCells = Math.ceil((leadingOffset + totalDays) / 7) * 7;
  const startParts = parseIsoDateParts(startDate);
  const targetMonth = monthIndex0 + 1;

  const cells: CalendarMonthCell[] = [];
  if (!startParts) return cells;

  const baseUtcMs = Date.UTC(startParts.year, startParts.month - 1, startParts.day - leadingOffset);
  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < totalCells; i++) {
    const utcDate = new Date(baseUtcMs + i * dayMs);
    const cellYear = utcDate.getUTCFullYear();
    const cellMonth = utcDate.getUTCMonth() + 1;
    const cellDay = utcDate.getUTCDate();
    const date = formatIsoDateParts(cellYear, cellMonth, cellDay);

    cells.push({
      date,
      dayNumber: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === targetMonth,
    });
  }

  return cells;
}

export function formatWeekRangeLabel(weekStartMonday: string): string {
  const weekEndSunday = addDaysToDateString(weekStartMonday, 6);
  const start = parseIsoDateParts(weekStartMonday);
  const end = parseIsoDateParts(weekEndSunday);
  if (!start || !end) return weekStartMonday;

  const startMonth = MONTHS_SHORT_ES[start.month - 1] ?? '';
  const endMonth = MONTHS_SHORT_ES[end.month - 1] ?? '';

  if (start.year !== end.year) {
    return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year}`;
  }

  if (start.month !== end.month) {
    return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${end.year}`;
  }

  return `${start.day} – ${end.day} ${endMonth} ${end.year}`;
}

export function formatMonthYearLabel(year: number, monthIndex0: number): string {
  const monthName = MONTHS_FULL_ES[monthIndex0] ?? '';
  const capitalized = monthName ? monthName.charAt(0).toUpperCase() + monthName.slice(1) : '';
  return `${capitalized} ${year}`;
}

export function formatLongDateLabel(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const jsDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const weekday = WEEKDAYS_FULL_ES[jsDay] ?? '';
  const month = MONTHS_FULL_ES[parts.month - 1] ?? '';
  return `${weekday}, ${parts.day} de ${month}`;
}

export function formatShortDateLabel(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const month = MONTHS_SHORT_ES[parts.month - 1] ?? '';
  return `${parts.day} ${month}`;
}

export function formatCompactDateLabel(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const jsDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const weekday = WEEKDAYS_FULL_ES[jsDay] ?? '';
  const rawMonth = MONTHS_SHORT_ES[parts.month - 1] ?? '';
  const month = rawMonth ? rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1) : '';
  const day = String(parts.day).padStart(2, '0');
  const shortYear = String(parts.year).slice(-2);
  return `${weekday} ${day}/${month}/${shortYear}`;
}

/**
 * Determina si un registro de lectura (de plan o libre) fue ingresado retroactivamente
 * mediante Modo Gracia (`created_at` posterior al cierre del día local `log_date`).
 */
export function isGraceCatchUpLog(
  log: Pick<DailyLog, 'log_date' | 'created_at' | 'is_free_reading'>
): boolean {
  if (!log.created_at) return false;

  const parts = parseIsoDateParts(log.log_date);
  if (!parts) return false;

  const createdMs = Date.parse(log.created_at);
  if (!Number.isFinite(createdMs)) return false;

  const localEndOfLogDayMs = new Date(
    parts.year,
    parts.month - 1,
    parts.day,
    23,
    59,
    59,
    999
  ).getTime();

  return createdMs > localEndOfLogDayMs + GRACE_CATCHUP_MIDNIGHT_TOLERANCE_MS;
}

/**
 * Construye el resumen por fecha (`CalendarDaySummary`) diferenciando días completados
 * normalmente, completados mediante Grace Catch-up, parciales, lectura libre, sin registro y futuros.
 */
export function buildCalendarDaySummaries({
  dates,
  todayIso,
  logs,
  notes,
  portionToPlanDayId = {},
  planDayRequirements = {},
}: BuildCalendarDaySummariesParams): Record<string, CalendarDaySummary> {
  const logsByDate = new Map<string, DailyLog[]>();
  for (const log of logs) {
    const existing = logsByDate.get(log.log_date);
    if (existing) {
      existing.push(log);
    } else {
      logsByDate.set(log.log_date, [log]);
    }
  }

  const notesCountByDate = new Map<string, number>();
  for (const note of notes) {
    notesCountByDate.set(note.note_date, (notesCountByDate.get(note.note_date) ?? 0) + 1);
  }

  // Acumula claves de capítulos de plan completados por fecha en orden cronológico
  // para reconocer correctamente días de plan completados entre dos fechas.
  const sortedDatesAsc = Array.from(new Set([...dates, ...Array.from(logsByDate.keys())])).sort();
  const cumulativeKeysByPlanDay = new Map<string, Set<string>>();
  const dateMetricsMap = new Map<
    string,
    {
      status: DayCompletionStatus;
      planChaptersRead: number;
      freeChaptersRead: number;
      graceCatchUpChaptersRead: number;
    }
  >();

  for (const date of sortedDatesAsc) {
    const dayLogs = logsByDate.get(date) ?? [];
    const planChapterKeys = new Set<string>();
    const freeChapterKeys = new Set<string>();
    const graceChapterKeys = new Set<string>();

    const touchedPlanDayIds = new Set<string>();
    const graceTouchedPlanDayIds = new Set<string>();
    let hasUnresolvedNormalPlanLog = false;
    let hasUnresolvedGracePlanLog = false;
    let hasNormalFreeLog = false;
    let hasGraceFreeLog = false;

    // Precalcular límite local del día una sola vez por fecha
    const dateParts = parseIsoDateParts(date);
    const localEndOfDayCutoffMs = dateParts
      ? new Date(
          dateParts.year,
          dateParts.month - 1,
          dateParts.day,
          23,
          59,
          59,
          999
        ).getTime() + GRACE_CATCHUP_MIDNIGHT_TOLERANCE_MS
      : null;

    for (const log of dayLogs) {
      const chapterKey = `${log.book_code}:${log.chapter}`;
      let isGrace = false;
      if (localEndOfDayCutoffMs !== null && log.created_at) {
        const createdMs = Date.parse(log.created_at);
        isGrace = Number.isFinite(createdMs) && createdMs > localEndOfDayCutoffMs;
      }

      if (log.is_free_reading) {
        freeChapterKeys.add(chapterKey);
        if (isGrace) {
          hasGraceFreeLog = true;
          graceChapterKeys.add(chapterKey);
        } else {
          hasNormalFreeLog = true;
        }
        continue;
      }

      planChapterKeys.add(chapterKey);
      if (isGrace) {
        graceChapterKeys.add(chapterKey);
      }

      if (log.plan_portion_id) {
        const planDayId = portionToPlanDayId[log.plan_portion_id];
        if (planDayId && planDayRequirements[planDayId]) {
          touchedPlanDayIds.add(planDayId);
          if (isGrace) {
            graceTouchedPlanDayIds.add(planDayId);
          }

          let keySet = cumulativeKeysByPlanDay.get(planDayId);
          if (!keySet) {
            keySet = new Set<string>();
            cumulativeKeysByPlanDay.set(planDayId, keySet);
          }
          keySet.add(buildPlanChapterKey(log.plan_portion_id, log.chapter));
          continue;
        }
      }

      if (isGrace) {
        hasUnresolvedGracePlanLog = true;
      } else {
        hasUnresolvedNormalPlanLog = true;
      }
    }

    const planChaptersRead = planChapterKeys.size;
    const freeChaptersRead = freeChapterKeys.size;
    const graceCatchUpChaptersRead = graceChapterKeys.size;
    const totalChapters = planChaptersRead + freeChaptersRead;
    let status: DayCompletionStatus;

    if (totalChapters === 0) {
      status = date > todayIso ? 'upcoming' : 'missed';
    } else if (planChaptersRead > 0) {
      let completedNormally = hasUnresolvedNormalPlanLog;
      let completedViaGrace = hasUnresolvedGracePlanLog;

      for (const planDayId of touchedPlanDayIds) {
        const req = planDayRequirements[planDayId];
        const loggedKeys = cumulativeKeysByPlanDay.get(planDayId);
        const isDayComplete =
          req &&
          req.requiredChapterKeys.length > 0 &&
          req.requiredChapterKeys.every((key) => loggedKeys?.has(key));

        if (isDayComplete) {
          if (graceTouchedPlanDayIds.has(planDayId)) {
            completedViaGrace = true;
          } else {
            completedNormally = true;
          }
        }
      }

      if (completedNormally) {
        status = 'completed';
      } else if (completedViaGrace) {
        status = 'grace_catchup';
      } else {
        status = 'partial';
      }
    } else {
      status = hasNormalFreeLog ? 'free_only' : hasGraceFreeLog ? 'grace_catchup' : 'free_only';
    }

    dateMetricsMap.set(date, {
      status,
      planChaptersRead,
      freeChaptersRead,
      graceCatchUpChaptersRead,
    });
  }

  const summaries: Record<string, CalendarDaySummary> = {};

  for (const date of dates) {
    const metrics = dateMetricsMap.get(date);
    const planChaptersRead = metrics?.planChaptersRead ?? 0;
    const freeChaptersRead = metrics?.freeChaptersRead ?? 0;
    const graceCatchUpChaptersRead = metrics?.graceCatchUpChaptersRead ?? 0;
    const notesCount = notesCountByDate.get(date) ?? 0;

    summaries[date] = {
      date,
      chaptersRead: planChaptersRead + freeChaptersRead,
      planChaptersRead,
      freeChaptersRead,
      graceCatchUpChaptersRead,
      hasDevotionalNote: notesCount > 0,
      notesCount,
      status: metrics?.status ?? (date > todayIso ? 'upcoming' : 'missed'),
    };
  }

  return summaries;
}

/**
 * Calcula las métricas de resumen del mes seleccionado.
 */
export function calculateMonthlySummary(
  year: number,
  monthIndex0: number,
  monthDates: string[],
  summariesByDate: Record<string, CalendarDaySummary>,
  todayIso: string
): MonthlyCalendarSummary {
  let elapsedDays = 0;
  let activeDays = 0;
  let completedDays = 0;
  let graceCatchUpDays = 0;
  let partialDays = 0;
  let freeOnlyDays = 0;
  let planChapters = 0;
  let freeChapters = 0;
  let notesCount = 0;

  for (const date of monthDates) {
    if (date <= todayIso) {
      elapsedDays++;
    }

    const summary = summariesByDate[date];
    if (!summary) continue;

    planChapters += summary.planChaptersRead;
    freeChapters += summary.freeChaptersRead;
    notesCount += summary.notesCount;

    if (summary.chaptersRead > 0) {
      activeDays++;
    }

    if (summary.status === 'completed') {
      completedDays++;
    } else if (summary.status === 'grace_catchup') {
      graceCatchUpDays++;
    } else if (summary.status === 'partial') {
      partialDays++;
    } else if (summary.status === 'free_only') {
      freeOnlyDays++;
    }
  }

  const consistencyPercentage =
    elapsedDays > 0 ? Math.min(100, Math.round((activeDays / elapsedDays) * 100)) : 0;

  return {
    year,
    monthIndex: monthIndex0,
    elapsedDays,
    totalDaysInMonth: monthDates.length,
    activeDays,
    completedDays,
    graceCatchUpDays,
    partialDays,
    freeOnlyDays,
    consistencyPercentage,
    totalChapters: planChapters + freeChapters,
    planChapters,
    freeChapters,
    notesCount,
  };
}

/**
 * Evalúa si una inscripción a plan activo está al día, adelantada o con días atrasados
 * respecto a su `started_at` y la fecha local de hoy.
 */
export function calculatePlanScheduleStatus(
  startedAt: string,
  currentDay: number,
  totalDays: number,
  todayIso: string
): PlanScheduleStatus {
  const safeTotal = Math.max(1, totalDays);
  const rawExpected = diffCalendarDays(startedAt, todayIso) + 1;
  const expectedDay = Math.max(1, Math.min(safeTotal, rawExpected));
  const behindDays = Math.max(0, expectedDay - currentDay);

  return {
    expectedDay,
    behindDays,
    isBehind: behindDays > 0,
    isAhead: currentDay > expectedDay,
  };
}
