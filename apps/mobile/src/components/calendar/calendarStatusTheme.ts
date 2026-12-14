import type { DayCompletionStatus } from '@reading-devo/shared';
import { DarkColors, LightColors } from '@/theme/colors';

export interface CalendarStatusVisual {
  label: string;
  shortLabel: string;
  cellBackground: string;
  cellBorder: string;
  cellText: string;
  badgeBackground: string;
  badgeText: string;
  dotColor: string;
}

const LIGHT_CALENDAR_STATUS_THEME: Record<DayCompletionStatus, CalendarStatusVisual> = {
  completed: {
    label: 'Completado',
    shortLabel: 'Normal',
    cellBackground: LightColors.primary,
    cellBorder: LightColors.primary,
    cellText: '#FFFFFF',
    badgeBackground: LightColors.primaryLight,
    badgeText: LightColors.primaryText,
    dotColor: LightColors.primary,
  },
  grace_catchup: {
    label: 'Al día con Gracia',
    shortLabel: 'Modo Gracia',
    cellBackground: LightColors.grace,
    cellBorder: LightColors.grace,
    cellText: '#FFFFFF',
    badgeBackground: LightColors.graceLight,
    badgeText: LightColors.graceText,
    dotColor: LightColors.grace,
  },
  partial: {
    label: 'Plan parcial',
    shortLabel: 'Parcial',
    cellBackground: LightColors.accentSoft,
    cellBorder: LightColors.accent,
    cellText: LightColors.accentText,
    badgeBackground: LightColors.accentSoft,
    badgeText: LightColors.accentText,
    dotColor: LightColors.accent,
  },
  free_only: {
    label: 'Lectura libre',
    shortLabel: 'Libre',
    cellBackground: LightColors.primary,
    cellBorder: LightColors.primary,
    cellText: '#FFFFFF',
    badgeBackground: LightColors.primaryLight,
    badgeText: LightColors.primaryText,
    dotColor: LightColors.primary,
  },
  missed: {
    label: 'Sin registro',
    shortLabel: 'Sin registro',
    cellBackground: LightColors.surfaceMuted,
    cellBorder: LightColors.border,
    cellText: LightColors.textSecondary,
    badgeBackground: LightColors.surfaceMuted,
    badgeText: LightColors.textSecondary,
    dotColor: '#D6CFC4',
  },
  upcoming: {
    label: 'Próximo',
    shortLabel: 'Próximo',
    cellBackground: LightColors.surfaceMuted,
    cellBorder: 'transparent',
    cellText: LightColors.textMuted,
    badgeBackground: LightColors.surfaceMuted,
    badgeText: LightColors.textSecondary,
    dotColor: LightColors.border,
  },
};

const DARK_CALENDAR_STATUS_THEME: Record<DayCompletionStatus, CalendarStatusVisual> = {
  completed: {
    label: 'Completado',
    shortLabel: 'Normal',
    cellBackground: DarkColors.primary,
    cellBorder: DarkColors.primary,
    cellText: DarkColors.onPrimary,
    badgeBackground: DarkColors.primaryLight,
    badgeText: DarkColors.primaryText,
    dotColor: DarkColors.primary,
  },
  grace_catchup: {
    label: 'Al día con Gracia',
    shortLabel: 'Modo Gracia',
    cellBackground: DarkColors.grace,
    cellBorder: DarkColors.grace,
    cellText: DarkColors.onPrimary,
    badgeBackground: DarkColors.graceLight,
    badgeText: DarkColors.graceText,
    dotColor: DarkColors.grace,
  },
  partial: {
    label: 'Plan parcial',
    shortLabel: 'Parcial',
    cellBackground: DarkColors.accentSoft,
    cellBorder: DarkColors.accent,
    cellText: DarkColors.accentText,
    badgeBackground: DarkColors.accentSoft,
    badgeText: DarkColors.accentText,
    dotColor: DarkColors.accent,
  },
  free_only: {
    label: 'Lectura libre',
    shortLabel: 'Libre',
    cellBackground: DarkColors.primary,
    cellBorder: DarkColors.primary,
    cellText: DarkColors.onPrimary,
    badgeBackground: DarkColors.primaryLight,
    badgeText: DarkColors.primaryText,
    dotColor: DarkColors.primary,
  },
  missed: {
    label: 'Sin registro',
    shortLabel: 'Sin registro',
    cellBackground: DarkColors.surfaceMuted,
    cellBorder: DarkColors.border,
    cellText: DarkColors.textSecondary,
    badgeBackground: DarkColors.surfaceMuted,
    badgeText: DarkColors.textSecondary,
    dotColor: '#4A5A53',
  },
  upcoming: {
    label: 'Próximo',
    shortLabel: 'Próximo',
    cellBackground: DarkColors.surfaceMuted,
    cellBorder: 'transparent',
    cellText: DarkColors.textMuted,
    badgeBackground: DarkColors.surfaceMuted,
    badgeText: DarkColors.textSecondary,
    dotColor: DarkColors.border,
  },
};

export function getCalendarStatusTheme(
  isDark: boolean
): Record<DayCompletionStatus, CalendarStatusVisual> {
  return isDark ? DARK_CALENDAR_STATUS_THEME : LIGHT_CALENDAR_STATUS_THEME;
}
