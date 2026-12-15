import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import {
  copyAndOpenYapeApp,
  copyYapePhoneNumber,
  openYapeStore,
  YAPE_DONATION_INFO,
} from '@/utils/yapeDonation';

interface DonationModalProps {
  visible: boolean;
  onClose: () => void;
}

const YAPE_STEPS = [
  'Toca el botón "Copiar número y abrir Yape" de abajo.',
  `En Yape, elige Yapear y pega el número ${YAPE_DONATION_INFO.formattedPhoneNumber}.`,
  `Verifica que aparezca ${YAPE_DONATION_INFO.recipientName}, ingresa el monto que desees y confirma.`,
] as const;

export function DonationModal({ visible, onClose }: DonationModalProps) {
  const { colors, resolvedTheme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showStoreLink, setShowStoreLink] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDark = resolvedTheme === 'dark';
  const yapePrimary = isDark ? '#9333EA' : '#742384';
  const yapeSoftBg = isDark ? '#271733' : '#F6ECFA';
  const yapeBorder = isDark ? '#581C87' : '#DFC2EC';
  const yapeText = isDark ? '#E9D5FF' : '#581C87';

  useEffect(() => {
    if (!visible) {
      setCopied(false);
      setOpening(false);
      setStatusMessage(null);
      setShowStoreLink(false);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  function markCopiedTemporarily() {
    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2800);
  }

  async function handleCopyOnly() {
    setStatusMessage(null);
    const ok = await copyYapePhoneNumber();
    if (ok) {
      markCopiedTemporarily();
    } else {
      setStatusMessage(
        `No pudimos copiar automáticamente. Anota el número ${YAPE_DONATION_INFO.formattedPhoneNumber}.`
      );
    }
  }

  async function handleCopyAndOpenYape() {
    setStatusMessage(null);
    setShowStoreLink(false);
    setOpening(true);
    try {
      const { copied: didCopy, launch } = await copyAndOpenYapeApp();
      if (didCopy) {
        markCopiedTemporarily();
      }
      if (launch.status !== 'opened_app') {
        setStatusMessage(launch.message);
        setShowStoreLink(launch.status === 'manual_open' && launch.canOpenStore);
      }
    } finally {
      setOpening(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Ionicons name="heart" size={20} color={colors.prayer} />
            <Text style={styles.headerTitle}>Hacer una donación</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Cerrar ventana de donación"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Mensaje de agradecimiento */}
          <View style={styles.thankYouCard}>
            <View style={styles.thankYouIconCircle}>
              <Ionicons name="sparkles" size={24} color={colors.accent} />
            </View>
            <Text style={styles.thankYouTitle}>¡Muchas gracias por tu generosidad!</Text>
            <Text style={styles.thankYouBody}>
              Cada aporte voluntario, sin importar el monto, nos ayuda a cubrir los costos del
              proyecto y seguir construyendo herramientas gratuitas para el estudio diario de la
              Biblia y el discipulado.
            </Text>
          </View>

          {/* Tarjeta de datos Yape */}
          <View
            style={[
              styles.yapeCard,
              { backgroundColor: yapeSoftBg, borderColor: yapeBorder },
            ]}
          >
            <View style={styles.yapeCardTopRow}>
              <View style={[styles.yapePill, { backgroundColor: yapePrimary }]}>
                <Text style={styles.yapePillText}>Yape · Perú</Text>
              </View>
              <Text style={[styles.yapeMethodNote, { color: yapeText }]}>
                Transferencia manual
              </Text>
            </View>

            <View style={styles.yapeInfoBlock}>
              <Text style={[styles.yapeFieldLabel, { color: yapeText }]}>Titular</Text>
              <Text style={styles.yapeRecipientName}>{YAPE_DONATION_INFO.recipientName}</Text>
            </View>

            <View style={styles.yapeNumberRow}>
              <View style={styles.yapeNumberBlock}>
                <Text style={[styles.yapeFieldLabel, { color: yapeText }]}>Número Yape</Text>
                <Text style={styles.yapeNumberText} selectable>
                  {YAPE_DONATION_INFO.formattedPhoneNumber}
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.copyChip,
                  copied && styles.copyChipCopied,
                  pressed && styles.btnPressed,
                ]}
                onPress={() => void handleCopyOnly()}
                accessibilityRole="button"
                accessibilityLabel="Copiar número de Yape"
              >
                <Ionicons
                  name={copied ? 'checkmark-circle' : 'copy-outline'}
                  size={16}
                  color={copied ? colors.success : colors.textPrimary}
                />
                <Text style={[styles.copyChipText, copied && styles.copyChipTextCopied]}>
                  {copied ? '¡Copiado!' : 'Copiar'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Instrucciones paso a paso */}
          <View style={styles.stepsCard}>
            <Text style={styles.stepsTitle}>Así puedes yapear tu donación</Text>
            {YAPE_STEPS.map((step, index) => (
              <View key={step} style={styles.stepRow}>
                <View style={[styles.stepBadge, { backgroundColor: yapePrimary }]}>
                  <Text style={styles.stepBadgeText}>{index + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>

          {statusMessage ? (
            <View style={styles.infoBanner}>
              <Ionicons name="information-circle-outline" size={18} color={colors.primaryText} />
              <View style={styles.infoBannerBody}>
                <Text style={styles.infoBannerText}>{statusMessage}</Text>
                {showStoreLink ? (
                  <Pressable
                    onPress={() => void openYapeStore()}
                    accessibilityRole="link"
                    accessibilityLabel="Descargar Yape en la tienda de aplicaciones"
                  >
                    <Text style={styles.storeLinkText}>
                      ¿No tienes Yape? Descárgalo aquí
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Acciones principales */}
          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.primaryYapeBtn,
                { backgroundColor: yapePrimary },
                opening && styles.btnDisabled,
                pressed && !opening && styles.btnPressed,
              ]}
              onPress={() => void handleCopyAndOpenYape()}
              disabled={opening}
              accessibilityRole="button"
              accessibilityLabel="Copiar número y abrir aplicación Yape"
            >
              {opening ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="open-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.primaryYapeBtnText}>Copiar número y abrir Yape</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.secondaryCloseBtn, pressed && styles.btnPressed]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <Text style={styles.secondaryCloseBtnText}>Cerrar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    scroll: {
      flex: 1,
    },
    content: {
      padding: 16,
      gap: 16,
      paddingBottom: 28,
    },
    thankYouCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 8,
    },
    thankYouIconCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    thankYouTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    thankYouBody: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    yapeCard: {
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      gap: 14,
    },
    yapeCardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    yapePill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    yapePillText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    yapeMethodNote: {
      fontSize: 12,
      fontWeight: '600',
    },
    yapeInfoBlock: {
      gap: 2,
    },
    yapeFieldLabel: {
      fontSize: 12,
      fontWeight: '600',
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    yapeRecipientName: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    yapeNumberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    yapeNumberBlock: {
      gap: 2,
      flexShrink: 1,
    },
    yapeNumberText: {
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.textPrimary,
    },
    copyChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    copyChipCopied: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    copyChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    copyChipTextCopied: {
      color: colors.success,
    },
    stepsCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    stepsTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    stepBadge: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    stepText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    infoBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
    },
    infoBannerBody: {
      flex: 1,
      gap: 6,
    },
    infoBannerText: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textPrimary,
    },
    storeLinkText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
      textDecorationLine: 'underline',
    },
    actions: {
      gap: 10,
      marginTop: 2,
    },
    primaryYapeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    primaryYapeBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    secondaryCloseBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryCloseBtnText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    btnPressed: {
      opacity: 0.85,
    },
    btnDisabled: {
      opacity: 0.6,
    },
  });
}
