import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface AuthHeroHeaderProps {
  activeTab: 'login' | 'register';
  disabled?: boolean;
}

export function AuthHeroHeader({ activeTab, disabled = false }: AuthHeroHeaderProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.heroWrap}>
      {/* Ilustración vectorial cálida: Biblia abierta + amanecer + hojas botánicas */}
      <View style={styles.illustrationBox}>
        <Svg width={200} height={116} viewBox="0 0 200 116">
          {/* Sol naciente */}
          <Path
            d="M52 84 A48 48 0 0 1 148 84 Z"
            fill={isDark ? '#3D3018' : '#FEF3C7'}
          />
          <Path
            d="M68 84 A32 32 0 0 1 132 84"
            stroke={colors.accent}
            strokeWidth="2.5"
            strokeDasharray="5 5"
            fill="none"
            opacity={0.7}
          />
          {/* Destellos */}
          <Path
            d="M100 10 L102.5 18 L110.5 20.5 L102.5 23 L100 31 L97.5 23 L89.5 20.5 L97.5 18 Z"
            fill={colors.accent}
          />
          <Circle cx="74" cy="28" r="2.6" fill={colors.accent} opacity={0.85} />
          <Circle cx="127" cy="27" r="2.2" fill={colors.primary} opacity={0.75} />

          {/* Hojas botánicas izquierda */}
          <Path
            d="M44 86 Q28 72 34 52 Q52 60 52 82 Z"
            fill={isDark ? '#1E4A36' : '#CDE9DB'}
          />
          <Path
            d="M58 84 Q44 62 52 44 Q66 56 62 82 Z"
            fill="none"
            stroke={colors.primary}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Hojas botánicas derecha */}
          <Path
            d="M156 86 Q172 72 166 52 Q148 60 148 82 Z"
            fill={isDark ? '#1E4A36' : '#CDE9DB'}
          />
          <Path
            d="M142 84 Q156 62 148 44 Q134 56 138 82 Z"
            fill="none"
            stroke={colors.primary}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Base verde de la Biblia */}
          <Path
            d="M54 90 Q77 82 100 92 Q123 82 146 90 L142 98 Q121 90 100 98 Q79 90 58 98 Z"
            fill={colors.primary}
          />

          {/* Páginas abiertas */}
          <Path
            d="M60 54 Q80 49 100 60 L100 92 Q80 82 60 88 Z"
            fill={isDark ? '#1F2D27' : '#FFFFFF'}
            stroke={colors.textPrimary}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <Path
            d="M140 54 Q120 49 100 60 L100 92 Q120 82 140 88 Z"
            fill={isDark ? '#1F2D27' : '#FFFFFF'}
            stroke={colors.textPrimary}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Líneas de texto sutiles */}
          <Path
            d="M70 64 H90 M70 72 H88 M70 80 H85"
            stroke={colors.textMuted}
            strokeWidth="2"
            strokeLinecap="round"
            opacity={0.55}
          />
          <Path
            d="M118 64 H131 M118 72 H131 M118 80 H128"
            stroke={colors.textMuted}
            strokeWidth="2"
            strokeLinecap="round"
            opacity={0.55}
          />

          {/* Marcapáginas esmeralda */}
          <Path
            d="M108 56 H115 V80 L111.5 76 L108 80 Z"
            fill={colors.primary}
          />
        </Svg>
      </View>

      <Text style={styles.brandTitle}>Reading Devo</Text>
      <Text style={styles.brandSubtitle}>
        Tu compañero diario de lectura bíblica, oración y crecimiento.
      </Text>

      {/* Segmented pill toggle */}
      <View style={styles.segment}>
        <Pressable
          style={[styles.segBtn, activeTab === 'login' && styles.segBtnActive]}
          onPress={() => {
            if (activeTab !== 'login') {
              router.replace('/(auth)/login');
            }
          }}
          disabled={disabled}
        >
          <Text style={[styles.segText, activeTab === 'login' && styles.segTextActive]}>
            Iniciar sesión
          </Text>
        </Pressable>

        <Pressable
          style={[styles.segBtn, activeTab === 'register' && styles.segBtnActive]}
          onPress={() => {
            if (activeTab !== 'register') {
              router.replace('/(auth)/register');
            }
          }}
          disabled={disabled}
        >
          <Text style={[styles.segText, activeTab === 'register' && styles.segTextActive]}>
            Crear cuenta
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function AuthTrustFooter() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.trustBlock}>
      <View style={styles.trustRow}>
        <Ionicons name="shield-checkmark" size={15} color={colors.primary} />
        <Text style={styles.trustText}>Tu diario SOAP y oraciones son 100% privados</Text>
      </View>
      <View style={styles.trustRow}>
        <Ionicons name="cloud-done" size={15} color={colors.grace} />
        <Text style={styles.trustText}>Funciona incluso sin conexión</Text>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    heroWrap: {
      alignItems: 'center',
      gap: 10,
      marginBottom: 18,
    },
    illustrationBox: {
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    brandTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 30,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    brandSubtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: 290,
      marginBottom: 6,
    },
    segment: {
      width: '100%',
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segBtn: {
      flex: 1,
      paddingVertical: 11,
      borderRadius: 999,
      alignItems: 'center',
    },
    segBtnActive: {
      backgroundColor: colors.primary,
    },
    segText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    trustBlock: {
      alignItems: 'center',
      gap: 8,
      marginTop: 20,
    },
    trustRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    trustText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.textSecondary,
    },
  });
}
