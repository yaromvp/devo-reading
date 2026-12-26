export type ResolvedTheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  primary: string;
  primaryDark: string;
  primaryText: string;
  primaryLight: string;
  primaryBorder: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  accentBorder: string;
  prayer: string;
  prayerSoft: string;
  prayerText: string;
  prayerBorder: string;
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
  onDanger: string;
  dangerSoft: string;
  dangerBorder: string;
  switchTrackFalse: string;
  switchTrackTrue: string;
  switchThumbInactive: string;
}

export const LightColors: ThemeColors = {
  background: '#FBF9F4',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EFE6',
  primary: '#1F8A5B',      // Esmeralda vibrante (Stitch Design System)
  primaryDark: '#176E48',
  primaryText: '#1F8A5B',
  primaryLight: '#E4F5EC',
  primaryBorder: '#BFE4D1',
  accent: '#F59E0B',       // Ámbar dorado cálido (rachas y SOAP)
  accentSoft: '#FEF3C7',
  accentText: '#92400E',
  accentBorder: '#F5D88A',
  prayer: '#0EA5A4',       // Teal sereno (oración y paz)
  prayerSoft: '#E0F7F6',
  prayerText: '#0F5E5E',
  prayerBorder: '#B0E6E4',
  textPrimary: '#1A2420',
  textSecondary: '#5B6962',
  textMuted: '#8A9690',
  onPrimary: '#FFFFFF',
  border: '#EAE4D8',
  overlay: 'rgba(20, 28, 24, 0.48)',
  success: '#1F8A5B',
  successSoft: '#E4F5EC',
  successBorder: '#BFE4D1',
  grace: '#0EA5A4',        // Teal sereno para Grace Catch-up
  graceLight: '#E0F7F6',
  graceText: '#0F5E5E',
  graceBorder: '#B0E6E4',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  warningText: '#92400E',
  warningBorder: '#F5D88A',
  danger: '#D14343',
  dangerSolid: '#D14343',
  onDanger: '#FFFFFF',
  dangerSoft: '#FDF2F2',
  dangerBorder: '#F2C6C6',
  switchTrackFalse: '#DDD7CB',
  switchTrackTrue: '#8CD1B1',
  switchThumbInactive: '#F7F5F0',
};

export const DarkColors: ThemeColors = {
  background: '#111916',   // Deep Forest Charcoal
  surface: '#192420',      // Elevated Pine
  surfaceMuted: '#212F2A',
  primary: '#47C98A',      // Luminous Emerald
  primaryDark: '#2FA66D',
  primaryText: '#93F7BE',
  primaryLight: '#163829',
  primaryBorder: '#2A5944',
  accent: '#F7C45F',       // Warm Sun Gold
  accentSoft: '#2C2314',
  accentText: '#FFDDB8',
  accentBorder: '#5E4924',
  prayer: '#3CBDBB',       // Luminous Teal
  prayerSoft: '#103232',
  prayerText: '#AEFFFD',
  prayerBorder: '#215B5B',
  textPrimary: '#F2F7F4',
  textSecondary: '#A3AEA8',
  textMuted: '#88938E',
  onPrimary: '#002111',
  border: '#2B3A34',
  overlay: 'rgba(0, 0, 0, 0.72)',
  success: '#47C98A',
  successSoft: '#163829',
  successBorder: '#2A5944',
  grace: '#3CBDBB',
  graceLight: '#103232',
  graceText: '#AEFFFD',
  graceBorder: '#215B5B',
  warning: '#F7C45F',
  warningSoft: '#2C2314',
  warningText: '#FFDDB8',
  warningBorder: '#5E4924',
  danger: '#F28B8B',
  dangerSolid: '#D64545',
  onDanger: '#FFFFFF',
  dangerSoft: '#351A1B',
  dangerBorder: '#693434',
  switchTrackFalse: '#32423B',
  switchTrackTrue: '#2F855D',
  switchThumbInactive: '#C2CEC8',
};
