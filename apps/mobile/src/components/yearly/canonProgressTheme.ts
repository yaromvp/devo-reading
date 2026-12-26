import type { CanonChapterSource } from '@reading-devo/shared';
import { DarkColors, LightColors } from '@/theme/colors';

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
          textColor: DarkColors.onPrimary,
          dotColor: DarkColors.onPrimary,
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
