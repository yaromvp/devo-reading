import { getLocalDateString } from './bible';
import { MASCOT_HOUR_THRESHOLDS, type MascotMood } from './mascot';

export type FosiNotificationSlotMood =
  | 'afternoon'
  | 'evening'
  | 'late_night'
  | 'gentle_return';

export const FOSI_NOTIFICATION_HOURS: Record<FosiNotificationSlotMood, number> = {
  afternoon: MASCOT_HOUR_THRESHOLDS.afternoon,
  evening: MASCOT_HOUR_THRESHOLDS.evening,
  late_night: MASCOT_HOUR_THRESHOLDS.lateNight,
  gentle_return: MASCOT_HOUR_THRESHOLDS.evening,
};

export const FOSI_INTENSIVE_DAYS = 3;
export const FOSI_HORIZON_DAYS = 10;
export const FOSI_MIN_LEAD_TIME_MS = 60_000;

export interface FosiNotificationCopy {
  title: string;
  body: string;
}

export interface PlannedFosiNotification {
  slotMood: FosiNotificationSlotMood;
  slotDateIso: string;
  hour: number;
  fireDate: Date;
  title: string;
  body: string;
  effectiveStreak: number;
}

const AFTERNOON_VARIANTS: readonly FosiNotificationCopy[] = [
  {
    title: 'Fósi te espera esta tarde',
    body: '¿Hacemos una pausa breve para leer un capítulo en la Palabra?',
  },
  {
    title: 'Un respiro con la Palabra',
    body: 'Fósi mira atenta: todavía estás a muy buen tiempo para tu lectura de hoy.',
  },
  {
    title: '¿Leemos un ratito?',
    body: 'Un pasaje breve basta para mantener encendida la llama de Fósi hoy.',
  },
];

const EVENING_VARIANTS: readonly FosiNotificationCopy[] = [
  {
    title: 'La llama de Fósi baja un poco',
    body: 'Aún queda noche para avivar a Fósi con tu lectura de hoy.',
  },
  {
    title: 'Fósi tirita un poquito',
    body: 'Toma unos minutos con la Palabra esta noche y vuelve a encender tu lámpara.',
  },
  {
    title: 'Fósi aún te espera hoy',
    body: 'Antes de terminar tu tarde, regálate un capítulo en Lumbrera.',
  },
];

const EVENING_STREAK_VARIANTS: ReadonlyArray<(days: number) => FosiNotificationCopy> = [
  (days) => ({
    title: `Tu racha de ${days} días · Fósi te espera`,
    body: 'La llama de Fósi baja un poquito. Lee un pasaje hoy para seguir con tu ritmo.',
  }),
  (days) => ({
    title: `¡Llevas ${days} días seguidos!`,
    body: 'Fósi tirita un poco esta noche… un capítulo hoy mantiene viva tu racha.',
  }),
];

const LATE_NIGHT_VARIANTS: readonly FosiNotificationCopy[] = [
  {
    title: '¡No dejes que Fósi se apague!',
    body: 'Solo queda una brasita antes de medianoche. Lee un pasaje breve hoy.',
  },
  {
    title: 'Últimos minutos del día',
    body: 'Fósi está hecha una chispita… registra tu lectura antes de dormir.',
  },
  {
    title: '¡Rescata a Fósi antes de dormir!',
    body: 'Unos versículos hoy bastan para volver a encender su luz.',
  },
];

const LATE_NIGHT_STREAK_VARIANTS: ReadonlyArray<(days: number) => FosiNotificationCopy> = [
  (days) => ({
    title: `¡Protege tu racha de ${days} días!`,
    body: 'Fósi casi se apaga antes de medianoche. Un pasaje breve hoy la rescata.',
  }),
  (days) => ({
    title: `Fósi y tus ${days} días de racha te necesitan`,
    body: 'Aún alcanzas antes de medianoche para registrar tu lectura de hoy.',
  }),
];

const GENTLE_RETURN_VARIANTS: readonly FosiNotificationCopy[] = [
  {
    title: 'Fósi te extraña',
    body: 'Cuando quieras volver, un solo pasaje basta para encender de nuevo tu lámpara.',
  },
  {
    title: 'Siempre es buen momento para volver',
    body: 'Fósi guarda una pequeña chispa esperando tu próxima lectura en Lumbrera.',
  },
  {
    title: 'Tu tiempo con la Palabra te espera',
    body: 'Sin prisa ni culpa: abre Lumbrera hoy y disfruta unos minutos de lectura.',
  },
];

function getDayOfYear(date: Date): number {
  if (!Number.isFinite(date.getTime())) return 0;
  const utcDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const utcStart = Date.UTC(date.getFullYear(), 0, 1);
  return Math.max(0, Math.floor((utcDay - utcStart) / 86_400_000));
}

function getSlotRotationOffset(slotMood: FosiNotificationSlotMood): number {
  switch (slotMood) {
    case 'afternoon':
      return 0;
    case 'evening':
      return 1;
    case 'late_night':
      return 2;
    case 'gentle_return':
      return 3;
  }
}

export function buildFosiNotificationCopy(params: {
  slotMood: FosiNotificationSlotMood;
  date: Date;
  effectiveStreak: number;
}): FosiNotificationCopy {
  const indexSeed = getDayOfYear(params.date) + getSlotRotationOffset(params.slotMood);
  const streak = Math.max(0, Math.floor(params.effectiveStreak));

  if (params.slotMood === 'afternoon') {
    return AFTERNOON_VARIANTS[indexSeed % AFTERNOON_VARIANTS.length];
  }

  if (params.slotMood === 'evening') {
    if (streak >= 2) {
      const builder = EVENING_STREAK_VARIANTS[indexSeed % EVENING_STREAK_VARIANTS.length];
      return builder(streak);
    }
    return EVENING_VARIANTS[indexSeed % EVENING_VARIANTS.length];
  }

  if (params.slotMood === 'late_night') {
    if (streak >= 2) {
      const builder = LATE_NIGHT_STREAK_VARIANTS[indexSeed % LATE_NIGHT_STREAK_VARIANTS.length];
      return builder(streak);
    }
    return LATE_NIGHT_VARIANTS[indexSeed % LATE_NIGHT_VARIANTS.length];
  }

  return GENTLE_RETURN_VARIANTS[indexSeed % GENTLE_RETURN_VARIANTS.length];
}

export function buildFosiTestNotificationCopy(
  mood: MascotMood,
  currentStreak: number,
  now: Date = new Date()
): FosiNotificationCopy {
  if (mood === 'completed') {
    return {
      title: '¡Fósi brilla feliz!',
      body: 'Así llegarán tus avisos de Fósi a las 13:00, 18:00 y 21:00 cuando aún no hayas leído.',
    };
  }
  const slotMood: FosiNotificationSlotMood =
    mood === 'morning' ? 'afternoon' : mood;
  return buildFosiNotificationCopy({
    slotMood,
    date: now,
    effectiveStreak: currentStreak,
  });
}

/**
 * Construye el plan local deslizante de notificaciones de Fósi (sin servidor push):
 * - Días `0..intensiveDays-1` (por defecto 3 días): 13:00, 18:00 y 21:00 (nunca 00:00).
 * - Días `intensiveDays..horizonDays-1` (días 4..10): 1 solo aviso cálido a las 18:00.
 * - Si `hasReadToday` es `true`, el día 0 queda completamente libre de avisos.
 * - La racha activa solo se menciona en días donde realmente seguirá vigente.
 */
export function buildFosiNotificationPlan(params: {
  now: Date;
  hasReadToday: boolean;
  currentStreak: number;
  horizonDays?: number;
  intensiveDays?: number;
  minLeadTimeMs?: number;
}): PlannedFosiNotification[] {
  const now = params.now;
  if (!now || !Number.isFinite(now.getTime())) {
    return [];
  }
  const horizonDays = Math.max(1, Math.floor(params.horizonDays ?? FOSI_HORIZON_DAYS));
  const intensiveDays = Math.max(1, Math.floor(params.intensiveDays ?? FOSI_INTENSIVE_DAYS));
  const minLeadTimeMs = Math.max(0, params.minLeadTimeMs ?? FOSI_MIN_LEAD_TIME_MS);
  const safeStreak = Math.max(0, Math.floor(params.currentStreak));
  const earliestAllowedMs = now.getTime() + minLeadTimeMs;

  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();
  const baseDay = now.getDate();

  const items: PlannedFosiNotification[] = [];

  for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
    if (dayOffset === 0 && params.hasReadToday) {
      continue;
    }

    const slotMoods: readonly FosiNotificationSlotMood[] =
      dayOffset < intensiveDays
        ? ['afternoon', 'evening', 'late_night']
        : ['gentle_return'];

    // La racha solo está realmente en juego hoy (si no ha leído) o mañana (si ya leyó hoy).
    const effectiveStreak =
      dayOffset === 0 && !params.hasReadToday
        ? safeStreak
        : dayOffset === 1 && params.hasReadToday
          ? safeStreak
          : 0;

    for (const slotMood of slotMoods) {
      const hour = FOSI_NOTIFICATION_HOURS[slotMood];
      const fireDate = new Date(baseYear, baseMonth, baseDay + dayOffset, hour, 0, 0, 0);
      if (fireDate.getTime() <= earliestAllowedMs) {
        continue;
      }

      const slotDateIso = getLocalDateString(fireDate);
      const copy = buildFosiNotificationCopy({
        slotMood,
        date: fireDate,
        effectiveStreak,
      });

      items.push({
        slotMood,
        slotDateIso,
        hour,
        fireDate,
        title: copy.title,
        body: copy.body,
        effectiveStreak:
          (slotMood === 'evening' || slotMood === 'late_night') && effectiveStreak >= 2
            ? effectiveStreak
            : 0,
      });
    }
  }

  return items;
}

export function buildFosiNotificationEntryKey(entry: {
  slotDateIso: string;
  hour: number;
  slotMood: string;
  title: string;
  body: string;
}): string {
  return `${entry.slotDateIso}|${entry.hour}|${entry.slotMood}|${entry.title}|${entry.body}`;
}

export function buildFosiNotificationPlanSignature(
  plan: ReadonlyArray<{
    slotDateIso: string;
    hour: number;
    slotMood: string;
    title: string;
    body: string;
  }>
): string {
  return plan.map(buildFosiNotificationEntryKey).sort().join('\n');
}
