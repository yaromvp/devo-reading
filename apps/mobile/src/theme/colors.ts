export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  primary: string;
  primaryText: string;
  primaryLight: string;
  primaryBorder: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  accentBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  onPrimary: string;
  border: string;
  overlay: string;
  success: string;
  successSoft: string;
  successBorder: string;
  grace: string;
  graceLight: string;
  graceText: string;
  graceBorder: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  warningBorder: string;
  danger: string;
  dangerSolid: string;
  dangerSoft: string;
  dangerBorder: string;
  switchTrackFalse: string;
  switchTrackTrue: string;
  switchThumbInactive: string;
}

export const LightColors: ThemeColors = {
  background: '#FAF8F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F2EFE9',
  primary: '#2C4A3E',      // Verde olivo profundo
  primaryText: '#2C4A3E',
  primaryLight: '#E6F0EC',
  primaryBorder: '#B9D3C7',
  accent: '#C68B59',       // Ámbar cálido / dorado suave
  accentSoft: '#F7EBD9',
  accentText: '#8A5A12',
  accentBorder: '#E5CBA6',
  textPrimary: '#1E2421',
  textSecondary: '#5F6B65',
  textMuted: '#8B9690',
  onPrimary: '#FFFFFF',
  border: '#E5E0D8',
  overlay: 'rgba(20, 28, 24, 0.45)',
  success: '#2E7D5B',
  successSoft: '#EDF7F2',
  successBorder: '#CBE6D9',
  grace: '#2F6F7E',        // Verde azulado sereno para Grace Catch-up
  graceLight: '#E2F1F4',
  graceText: '#2F6F7E',
  graceBorder: '#B8DBE3',
  warning: '#D99B26',
  warningSoft: '#FEF5E7',
  warningText: '#8A5A12',
  warningBorder: '#EED3A1',
  danger: '#C04848',
  dangerSolid: '#C04848',
  dangerSoft: '#FDF2F2',
  dangerBorder: '#EBC8C8',
  switchTrackFalse: '#D8D3CA',
  switchTrackTrue: '#9FC2B4',
  switchThumbInactive: '#F4F4F4',
};

export const DarkColors: ThemeColors = {
  background: '#101513',
  surface: '#171F1C',
  surfaceMuted: '#202A26',
  primary: '#2F6552',
  primaryText: '#8BD3B6',
  primaryLight: '#1C332B',
  primaryBorder: '#356150',
  accent: '#D89B66',
  accentSoft: '#2E2317',
  accentText: '#E8B88A',
  accentBorder: '#63482B',
  textPrimary: '#EDF2EF',
  textSecondary: '#A6B4AD',
  textMuted: '#7D8D85',
  onPrimary: '#FFFFFF',
  border: '#2E3B35',
  overlay: 'rgba(0, 0, 0, 0.72)',
  success: '#63C99C',
  successSoft: '#162D23',
  successBorder: '#2B5B46',
  grace: '#3E8FA3',
  graceLight: '#172F36',
  graceText: '#7ACCE0',
  graceBorder: '#2A5865',
  warning: '#E6AE3F',
  warningSoft: '#302614',
  warningText: '#F2C66D',
  warningBorder: '#664E22',
  danger: '#F28B8B',
  dangerSolid: '#B94141',
  dangerSoft: '#331B1B',
  dangerBorder: '#693434',
  switchTrackFalse: '#35443D',
  switchTrackTrue: '#3F7D66',
  switchThumbInactive: '#C2CEC8',
};

/** Compatibilidad con constantes estáticas existentes (modo claro por defecto). */
export const Colors = LightColors;
