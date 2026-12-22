export type MascotMood =
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'late_night'
  | 'completed';

export const MASCOT_NAME = 'Fósi';

export const MASCOT_MOOD_ORDER: readonly MascotMood[] = [
  'morning',
  'afternoon',
  'evening',
  'late_night',
  'completed',
] as const;

export const MASCOT_HOUR_THRESHOLDS = {
  afternoon: 13,
  evening: 18,
  lateNight: 21,
} as const;

export type MascotTone = 'primary' | 'accent' | 'warning' | 'danger' | 'success';

export interface MascotMoodMeta {
  mood: MascotMood;
  label: string;
  shortLabel: string;
  scheduleLabel: string;
  homeTitle: string;
  homeMessage: string;
  todayMessage: string;
  tone: MascotTone;
  /** `null` significa el AppIcon principal por defecto en iOS (`morning`). */
  iosAlternateIconName: string | null;
  /** Sufijo de `<activity-alias>` en Android relativo al paquete de la app. */
  androidAliasSuffix: string;
  /** Nombre del recurso mipmap/drawable en Android. */
  androidIconResourceName: string;
}

export const MASCOT_MOOD_META: Record<MascotMood, MascotMoodMeta> = {
  morning: {
    mood: 'morning',
    label: 'Mañana alegre',
    shortLabel: 'Mañana',
    scheduleLabel: '00:00 – 12:59',
    homeTitle: 'Fósi despierta contigo',
    homeMessage: 'Buen momento para encender tu día con un capítulo en la Palabra.',
    todayMessage: 'Fósi está lista y alegre esperando tu lectura de hoy.',
    tone: 'accent',
    iosAlternateIconName: null,
    androidAliasSuffix: '.FosiIconMorning',
    androidIconResourceName: 'ic_launcher_fosi_morning',
  },
  afternoon: {
    mood: 'afternoon',
    label: 'Tarde expectante',
    shortLabel: 'Tarde',
    scheduleLabel: '13:00 – 17:59',
    homeTitle: 'Fósi te espera esta tarde',
    homeMessage: '¿Hacemos una pausa breve para leer un pasaje hoy?',
    todayMessage: 'Fósi mira atenta: todavía estás a muy buen tiempo para leer.',
    tone: 'primary',
    iosAlternateIconName: 'FosiAfternoon',
    androidAliasSuffix: '.FosiIconAfternoon',
    androidIconResourceName: 'ic_launcher_fosi_afternoon',
  },
  evening: {
    mood: 'evening',
    label: 'Noche preocupada',
    shortLabel: 'Noche',
    scheduleLabel: '18:00 – 20:59',
    homeTitle: 'La llama de Fósi baja un poco',
    homeMessage: 'Aún queda noche para avivar a Fósi con tu lectura de hoy.',
    todayMessage: 'Fósi tirita un poquito… ¡un capítulo la vuelve a encender!',
    tone: 'warning',
    iosAlternateIconName: 'FosiEvening',
    androidAliasSuffix: '.FosiIconEvening',
    androidIconResourceName: 'ic_launcher_fosi_evening',
  },
  late_night: {
    mood: 'late_night',
    label: 'Última hora casi apagada',
    shortLabel: 'Última hora',
    scheduleLabel: '21:00 – 23:59',
    homeTitle: '¡No dejes que Fósi se apague!',
    homeMessage: 'Solo queda una brasita antes de medianoche. Lee un pasaje breve hoy.',
    todayMessage: '¡Últimos minutos del día! Registra tu lectura para rescatar a Fósi.',
    tone: 'danger',
    iosAlternateIconName: 'FosiLateNight',
    androidAliasSuffix: '.FosiIconLateNight',
    androidIconResourceName: 'ic_launcher_fosi_late_night',
  },
  completed: {
    mood: 'completed',
    label: 'Celebrando tu lectura',
    shortLabel: 'Al día',
    scheduleLabel: 'Al leer hoy',
    homeTitle: '¡Fósi brilla feliz hoy!',
    homeMessage: 'Ya registraste tu lectura de hoy. ¡Hermosa constancia en la Palabra!',
    todayMessage: '¡Fósi celebra contigo! Tu lectura de hoy ya está encendida.',
    tone: 'success',
    iosAlternateIconName: 'FosiCompleted',
    androidAliasSuffix: '.FosiIconCompleted',
    androidIconResourceName: 'ic_launcher_fosi_completed',
  },
};

export function isMascotMood(value: unknown): value is MascotMood {
  return (
    value === 'morning' ||
    value === 'afternoon' ||
    value === 'evening' ||
    value === 'late_night' ||
    value === 'completed'
  );
}

/**
 * Determina el estado emocional de Fósi según la hora local (0..23) y si el usuario
 * registró al menos una lectura en la fecha local de hoy.
 */
export function resolveMascotMood(params: {
  hour: number;
  hasReadToday: boolean;
}): MascotMood {
  if (params.hasReadToday) {
    return 'completed';
  }

  const normalizedHour = Number.isFinite(params.hour)
    ? Math.max(0, Math.min(23, Math.floor(params.hour)))
    : 0;

  if (normalizedHour < MASCOT_HOUR_THRESHOLDS.afternoon) {
    return 'morning';
  }
  if (normalizedHour < MASCOT_HOUR_THRESHOLDS.evening) {
    return 'afternoon';
  }
  if (normalizedHour < MASCOT_HOUR_THRESHOLDS.lateNight) {
    return 'evening';
  }
  return 'late_night';
}

/**
 * Resuelve el estado emocional de Fósi a partir de un `Date` local.
 */
export function resolveMascotMoodAtDate(now: Date, hasReadToday: boolean): MascotMood {
  return resolveMascotMood({
    hour: now.getHours(),
    hasReadToday,
  });
}

/**
 * Calcula la próxima frontera horaria local en la que Fósi cambia de estado:
 * `13:00`, `18:00`, `21:00` o `00:00` del día siguiente.
 */
export function getNextMascotTransitionDate(now: Date): Date {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const hour = now.getHours();

  if (hour < MASCOT_HOUR_THRESHOLDS.afternoon) {
    return new Date(year, month, day, MASCOT_HOUR_THRESHOLDS.afternoon, 0, 0, 0);
  }
  if (hour < MASCOT_HOUR_THRESHOLDS.evening) {
    return new Date(year, month, day, MASCOT_HOUR_THRESHOLDS.evening, 0, 0, 0);
  }
  if (hour < MASCOT_HOUR_THRESHOLDS.lateNight) {
    return new Date(year, month, day, MASCOT_HOUR_THRESHOLDS.lateNight, 0, 0, 0);
  }
  return new Date(year, month, day + 1, 0, 0, 0, 0);
}

/**
 * Indica si existe al menos una lectura registrada para `dateIso` (`YYYY-MM-DD`).
 */
export function hasReadingForDate(
  logs: ReadonlyArray<{ log_date: string }>,
  dateIso: string
): boolean {
  if (!dateIso) return false;
  return logs.some((log) => log.log_date === dateIso);
}

/**
 * Devuelve la metadata completa para un estado dado de Fósi.
 */
export function getMascotMoodMeta(mood: MascotMood): MascotMoodMeta {
  return MASCOT_MOOD_META[mood];
}
