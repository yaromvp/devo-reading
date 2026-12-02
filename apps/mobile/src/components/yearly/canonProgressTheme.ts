import type { CanonChapterSource } from '@reading-devo/shared';
import { DarkColors, LightColors } from '@/theme/colors';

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
  totalChapters: number,
  isDark = false
): BookTileVisualStyle {
  const pct = totalChapters > 0 ? (completedChapters / totalChapters) * 100 : 0;

  if (isDark) {
    if (completedChapters <= 0) {
      return {
        backgroundColor: '#171F1C',
        borderColor: DarkColors.border,
        titleColor: DarkColors.textPrimary,
        subtitleColor: DarkColors.textSecondary,
        barTrackColor: DarkColors.surfaceMuted,
        barFillColor: DarkColors.border,
        badgeColor: DarkColors.textSecondary,
        isComplete: false,
      };
    }

    if (completedChapters >= totalChapters) {
      return {
        backgroundColor: '#2F6552',
        borderColor: '#488E74',
        titleColor: '#FFFFFF',
        subtitleColor: '#D6EAE2',
        barTrackColor: 'rgba(255,255,255,0.22)',
        barFillColor: '#E8B88A',
        badgeColor: '#F3D2A6',
        isComplete: true,
      };
    }

    if (pct >= 67) {
      return {
        backgroundColor: '#244F3E',
        borderColor: '#3D7A62',
        titleColor: '#EDF6F2',
        subtitleColor: '#BBD8CC',
        barTrackColor: 'rgba(255,255,255,0.16)',
        barFillColor: '#8BD3B6',
        badgeColor: '#8BD3B6',
        isComplete: false,
      };
    }

    if (pct >= 34) {
      return {
        backgroundColor: '#1D3B2F',
        borderColor: '#326350',
        titleColor: '#E6F2EC',
        subtitleColor: '#A9C7BA',
        barTrackColor: 'rgba(255,255,255,0.14)',
        barFillColor: '#63C99C',
        badgeColor: '#63C99C',
        isComplete: false,
      };
    }

    return {
      backgroundColor: '#172922',
      borderColor: '#2B4B3E',
      titleColor: DarkColors.textPrimary,
      subtitleColor: DarkColors.textSecondary,
      barTrackColor: 'rgba(255,255,255,0.12)',
      barFillColor: '#54B38A',
      badgeColor: '#54B38A',
      isComplete: false,
    };
  }

  if (completedChapters <= 0) {
    return {
      backgroundColor: LightColors.surface,
      borderColor: LightColors.border,
      titleColor: LightColors.textPrimary,
      subtitleColor: LightColors.textSecondary,
      barTrackColor: LightColors.surfaceMuted,
      barFillColor: LightColors.border,
      badgeColor: LightColors.textSecondary,
      isComplete: false,
    };
  }

  if (completedChapters >= totalChapters) {
    return {
      backgroundColor: LightColors.primary,
      borderColor: LightColors.primary,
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
      barFillColor: LightColors.primary,
      badgeColor: LightColors.primary,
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
      barFillColor: LightColors.success,
      badgeColor: LightColors.success,
      isComplete: false,
    };
  }

  return {
    backgroundColor: '#F1F7F4',
    borderColor: '#CBE0D6',
    titleColor: LightColors.textPrimary,
    subtitleColor: LightColors.textSecondary,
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
export function getChapterCellVisualStyle(
  source: CanonChapterSource,
  isDark = false
): ChapterCellVisualStyle {
  if (isDark) {
    switch (source) {
      case 'plan':
        return {
          backgroundColor: DarkColors.primary,
          borderColor: '#468870',
          textColor: '#FFFFFF',
          dotColor: '#BCE5D4',
          label: 'Plan',
        };
      case 'free':
        return {
          backgroundColor: '#3A281A',
          borderColor: DarkColors.accent,
          textColor: DarkColors.accentText,
          dotColor: DarkColors.accent,
          label: 'Lectura libre',
        };
      case 'both':
        return {
          backgroundColor: '#2F6F7E',
          borderColor: '#4896A8',
          textColor: '#FFFFFF',
          dotColor: '#F3D2A6',
          label: 'Plan + Libre',
        };
      case 'partial_verses':
        return {
          backgroundColor: '#3B2E14',
          borderColor: DarkColors.warning,
          textColor: DarkColors.warningText,
          dotColor: DarkColors.warning,
          label: 'Parcial (versículos)',
        };
      case 'none':
      default:
        return {
          backgroundColor: DarkColors.surface,
          borderColor: DarkColors.border,
          textColor: DarkColors.textPrimary,
          dotColor: null,
          label: 'Pendiente',
        };
    }
  }

  switch (source) {
    case 'plan':
      return {
        backgroundColor: LightColors.primary,
        borderColor: LightColors.primary,
        textColor: '#FFFFFF',
        dotColor: '#D6E6DF',
        label: 'Plan',
      };
    case 'free':
      return {
        backgroundColor: '#F6E8DA',
        borderColor: LightColors.accent,
        textColor: '#6D431D',
        dotColor: LightColors.accent,
        label: 'Lectura libre',
      };
    case 'both':
      return {
        backgroundColor: LightColors.grace,
        borderColor: LightColors.grace,
        textColor: '#FFFFFF',
        dotColor: '#F3D2A6',
        label: 'Plan + Libre',
      };
    case 'partial_verses':
      return {
        backgroundColor: '#FDF5E7',
        borderColor: LightColors.warning,
        textColor: '#845614',
        dotColor: LightColors.warning,
        label: 'Parcial (versículos)',
      };
    case 'none':
    default:
      return {
        backgroundColor: LightColors.surface,
        borderColor: LightColors.border,
        textColor: LightColors.textPrimary,
        dotColor: null,
        label: 'Pendiente',
      };
  }
}
