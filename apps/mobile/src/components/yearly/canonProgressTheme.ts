import type { CanonChapterSource } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

export interface BookTileVisualStyle {
  backgroundColor: string;
  borderColor: string;
  titleColor: string;
  subtitleColor: string;
  barTrackColor: string;
  barFillColor: string;
  badgeColor: string;
  isComplete: boolean;
}

/**
 * Escala cromática serena para el progreso de cada libro en la Matriz Canónica (0% -> 100%).
 */
export function getBookTileVisualStyle(
  completedChapters: number,
  totalChapters: number
): BookTileVisualStyle {
  const pct = totalChapters > 0 ? (completedChapters / totalChapters) * 100 : 0;

  if (completedChapters <= 0) {
    return {
      backgroundColor: Colors.surface,
      borderColor: Colors.border,
      titleColor: Colors.textPrimary,
      subtitleColor: Colors.textSecondary,
      barTrackColor: Colors.surfaceMuted,
      barFillColor: Colors.border,
      badgeColor: Colors.textSecondary,
      isComplete: false,
    };
  }

  if (completedChapters >= totalChapters) {
    return {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
      titleColor: '#FFFFFF',
      subtitleColor: '#D6E6DF',
      barTrackColor: 'rgba(255,255,255,0.25)',
      barFillColor: '#E8B88A',
      badgeColor: '#F3D2A6',
      isComplete: true,
    };
  }

  if (pct >= 67) {
    return {
      backgroundColor: '#CEE4D9',
      borderColor: '#7DB39B',
      titleColor: '#173227',
      subtitleColor: '#2B5343',
      barTrackColor: 'rgba(44, 74, 62, 0.16)',
      barFillColor: Colors.primary,
      badgeColor: Colors.primary,
      isComplete: false,
    };
  }

  if (pct >= 34) {
    return {
      backgroundColor: '#E3F0EA',
      borderColor: '#A6CBBA',
      titleColor: '#1E3C31',
      subtitleColor: '#3E6254',
      barTrackColor: 'rgba(44, 74, 62, 0.14)',
      barFillColor: Colors.success,
      badgeColor: Colors.success,
      isComplete: false,
    };
  }

  return {
    backgroundColor: '#F1F7F4',
    borderColor: '#CBE0D6',
    titleColor: Colors.textPrimary,
    subtitleColor: Colors.textSecondary,
    barTrackColor: 'rgba(44, 74, 62, 0.12)',
    barFillColor: '#5B9A7D',
    badgeColor: '#5B9A7D',
    isComplete: false,
  };
}

export interface ChapterCellVisualStyle {
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  dotColor: string | null;
  label: string;
}

/**
 * Estilo visual de cada capítulo dentro de la cuadrícula interactiva del libro.
 */
export function getChapterCellVisualStyle(source: CanonChapterSource): ChapterCellVisualStyle {
  switch (source) {
    case 'plan':
      return {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
        textColor: '#FFFFFF',
        dotColor: '#D6E6DF',
        label: 'Plan',
      };
    case 'free':
      return {
        backgroundColor: '#F6E8DA',
        borderColor: Colors.accent,
        textColor: '#6D431D',
        dotColor: Colors.accent,
        label: 'Lectura libre',
      };
    case 'both':
      return {
        backgroundColor: Colors.grace,
        borderColor: Colors.grace,
        textColor: '#FFFFFF',
        dotColor: '#F3D2A6',
        label: 'Plan + Libre',
      };
    case 'partial_verses':
      return {
        backgroundColor: '#FDF5E7',
        borderColor: Colors.warning,
        textColor: '#845614',
        dotColor: Colors.warning,
        label: 'Parcial (versículos)',
      };
    case 'none':
    default:
      return {
        backgroundColor: Colors.surface,
        borderColor: Colors.border,
        textColor: Colors.textPrimary,
        dotColor: null,
        label: 'Pendiente',
      };
  }
}
