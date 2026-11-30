import type { DayCompletionStatus } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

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

export const CALENDAR_STATUS_THEME: Record<DayCompletionStatus, CalendarStatusVisual> = {
  completed: {
    label: 'Completado',
    shortLabel: 'Completado',
    cellBackground: Colors.success,
    cellBorder: Colors.success,
    cellText: '#FFFFFF',
    badgeBackground: '#E4F3EC',
    badgeText: Colors.success,
    dotColor: Colors.success,
  },
  grace_catchup: {
    label: 'Al día con Gracia',
    shortLabel: 'Grace Catch-up',
    cellBackground: Colors.grace,
    cellBorder: Colors.grace,
    cellText: '#FFFFFF',
    badgeBackground: Colors.graceLight,
    badgeText: Colors.grace,
    dotColor: Colors.grace,
  },
  partial: {
    label: 'Plan parcial',
    shortLabel: 'Parcial',
    cellBackground: '#FEF3C7',
    cellBorder: Colors.warning,
    cellText: '#8A5A00',
    badgeBackground: '#FEF3C7',
    badgeText: '#9A6700',
    dotColor: Colors.warning,
  },
  free_only: {
    label: 'Lectura libre',
    shortLabel: 'Libre',
    cellBackground: '#F7E6D5',
    cellBorder: Colors.accent,
    cellText: '#6B4423',
    badgeBackground: '#F7E6D5',
    badgeText: '#8B5A2B',
    dotColor: Colors.accent,
  },
  missed: {
    label: 'Sin registro',
    shortLabel: 'Sin registro',
    cellBackground: Colors.surfaceMuted,
    cellBorder: Colors.border,
    cellText: Colors.textSecondary,
    badgeBackground: Colors.surfaceMuted,
    badgeText: Colors.textSecondary,
    dotColor: '#D6CFC4',
  },
  upcoming: {
    label: 'Próximo',
    shortLabel: 'Próximo',
    cellBackground: Colors.background,
    cellBorder: '#ECE7DF',
    cellText: '#A6ADA8',
    badgeBackground: Colors.surfaceMuted,
    badgeText: Colors.textSecondary,
    dotColor: '#ECE7DF',
  },
};
