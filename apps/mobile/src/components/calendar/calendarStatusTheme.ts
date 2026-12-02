import type { DayCompletionStatus } from '@reading-devo/shared';
import { LightColors } from '@/theme/colors';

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
    shortLabel: 'Completado',
    cellBackground: LightColors.success,
    cellBorder: LightColors.success,
    cellText: '#FFFFFF',
    badgeBackground: '#E4F3EC',
    badgeText: LightColors.success,
    dotColor: LightColors.success,
  },
  grace_catchup: {
    label: 'Al día con Gracia',
    shortLabel: 'Grace Catch-up',
    cellBackground: LightColors.grace,
    cellBorder: LightColors.grace,
    cellText: '#FFFFFF',
    badgeBackground: LightColors.graceLight,
    badgeText: LightColors.grace,
    dotColor: LightColors.grace,
  },
  partial: {
    label: 'Plan parcial',
    shortLabel: 'Parcial',
    cellBackground: '#FEF3C7',
    cellBorder: LightColors.warning,
    cellText: '#8A5A00',
    badgeBackground: '#FEF3C7',
    badgeText: '#9A6700',
    dotColor: LightColors.warning,
  },
  free_only: {
    label: 'Lectura libre',
    shortLabel: 'Libre',
    cellBackground: '#F7E6D5',
    cellBorder: LightColors.accent,
    cellText: '#6B4423',
    badgeBackground: '#F7E6D5',
    badgeText: '#8B5A2B',
    dotColor: LightColors.accent,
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
    cellBackground: LightColors.background,
    cellBorder: '#ECE7DF',
    cellText: '#A6ADA8',
    badgeBackground: LightColors.surfaceMuted,
    badgeText: LightColors.textSecondary,
    dotColor: '#ECE7DF',
  },
};

const DARK_CALENDAR_STATUS_THEME: Record<DayCompletionStatus, CalendarStatusVisual> = {
  completed: {
    label: 'Completado',
    shortLabel: 'Completado',
    cellBackground: '#2E7D5B',
    cellBorder: '#2E7D5B',
    cellText: '#FFFFFF',
    badgeBackground: '#162D23',
    badgeText: '#63C99C',
    dotColor: '#63C99C',
  },
  grace_catchup: {
    label: 'Al día con Gracia',
    shortLabel: 'Grace Catch-up',
    cellBackground: '#2F6F7E',
    cellBorder: '#2F6F7E',
    cellText: '#FFFFFF',
    badgeBackground: '#172F36',
    badgeText: '#7ACCE0',
    dotColor: '#7ACCE0',
  },
  partial: {
    label: 'Plan parcial',
    shortLabel: 'Parcial',
    cellBackground: '#3B2E14',
    cellBorder: '#E6AE3F',
    cellText: '#F2C66D',
    badgeBackground: '#3B2E14',
    badgeText: '#F2C66D',
    dotColor: '#E6AE3F',
  },
  free_only: {
    label: 'Lectura libre',
    shortLabel: 'Libre',
    cellBackground: '#3A281A',
    cellBorder: '#D89B66',
    cellText: '#E8B88A',
    badgeBackground: '#3A281A',
    badgeText: '#E8B88A',
    dotColor: '#D89B66',
  },
  missed: {
    label: 'Sin registro',
    shortLabel: 'Sin registro',
    cellBackground: '#202A26',
    cellBorder: '#2E3B35',
    cellText: '#A6B4AD',
    badgeBackground: '#202A26',
    badgeText: '#A6B4AD',
    dotColor: '#4A5A53',
  },
  upcoming: {
    label: 'Próximo',
    shortLabel: 'Próximo',
    cellBackground: '#101513',
    cellBorder: '#232E29',
    cellText: '#687870',
    badgeBackground: '#202A26',
    badgeText: '#A6B4AD',
    dotColor: '#2E3B35',
  },
};

export function getCalendarStatusTheme(
  isDark: boolean
): Record<DayCompletionStatus, CalendarStatusVisual> {
  return isDark ? DARK_CALENDAR_STATUS_THEME : LIGHT_CALENDAR_STATUS_THEME;
}

export const CALENDAR_STATUS_THEME: Record<DayCompletionStatus, CalendarStatusVisual> =
  getCalendarStatusTheme(false);
