import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FosiMascot } from '@/components/mascot/FosiMascot';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface AuthHeroHeaderProps {
  activeTab: 'login' | 'register';
  disabled?: boolean;
}

export function AuthHeroHeader({ activeTab, disabled = false }: AuthHeroHeaderProps) {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.heroWrap}>
      <View style={styles.illustrationBox}>
        <FosiMascot mood="morning" size={112} framed animated />
      </View>

      <Text style={styles.brandTitle}>Lumbrera</Text>
      <Text style={styles.brandSubtitle}>
        Caminamos juntos en la Palabra, cada día.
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
        <Text style={styles.trustText}>Tu Diario Devocional y oraciones son 100% privados</Text>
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
