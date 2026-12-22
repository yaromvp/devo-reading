import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  MASCOT_MOOD_META,
  MASCOT_MOOD_ORDER,
  MASCOT_NAME,
  type MascotMood,
} from '@reading-devo/shared';
import { FosiMascot } from '@/components/mascot/FosiMascot';
import { useMascot } from '@/context/MascotContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export function FosiIconSettingsCard() {
  const {
    mood,
    moodMeta,
    dynamicIconEnabled,
    iconSupported,
    autoBackgroundSupported,
    currentDeviceIcon,
    updatingIcon,
    notificationsEnabled,
    notificationsSupported,
    notificationPermissionState,
    updatingNotifications,
    toggleDynamicIcon,
    applyManualIcon,
    toggleFosiNotifications,
    sendTestFosiNudge,
  } = useMascot();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [sendingTest, setSendingTest] = useState(false);

  const isIos = Platform.OS === 'ios';
  const isAndroid = Platform.OS === 'android';

  const notificationsSwitchOn =
    notificationsEnabled && notificationPermissionState === 'granted';

  async function handleToggleAndroidDynamic(nextValue: boolean) {
    setFeedback(null);
    await toggleDynamicIcon(nextValue);
    setFeedback({
      type: nextValue ? 'success' : 'info',
      text: nextValue
        ? `${MASCOT_NAME} cambiará el ícono automáticamente a lo largo del día al volver a tu pantalla de inicio.`
        : `Ícono dinámico desactivado. ${MASCOT_NAME} volverá al ícono de Mañana al salir de la app.`,
    });
  }

  async function handleApplyManualMood(targetMood: MascotMood) {
    setFeedback(null);
    const res = await applyManualIcon(targetMood);
    const targetMeta = MASCOT_MOOD_META[targetMood];
    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error ?? `No se pudo cambiar el ícono a ${targetMeta.label}.`,
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: isIos
        ? `Ícono actualizado a ${MASCOT_NAME} (${targetMeta.label}).`
        : `${MASCOT_NAME} (${targetMeta.label}) se aplicará al volver a tu pantalla de inicio.`,
    });
  }

  async function handleToggleNotifications(nextValue: boolean) {
    setFeedback(null);
    const res = await toggleFosiNotifications(nextValue);
    if (!nextValue) {
      setFeedback({
        type: 'info',
        text: `Avisos de ${MASCOT_NAME} desactivados.`,
      });
      return;
    }

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text:
          res.error ??
          'Permite las notificaciones en los ajustes de tu dispositivo para activar los avisos de Fósi.',
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `${MASCOT_NAME} te avisará a las 13:00, 18:00 y 21:00 únicamente si aún no registras lectura ese día.`,
    });
  }

  async function handleSendTestNudge() {
    setFeedback(null);
    setSendingTest(true);
    try {
      const res = await sendTestFosiNudge();
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error ?? 'No se pudo enviar el aviso de prueba.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        text: `¡Aviso de prueba de ${MASCOT_NAME} enviado! Llegará en 2 segundos.`,
      });
    } finally {
      setSendingTest(false);
    }
  }

  const subtitleText = autoBackgroundSupported
    ? dynamicIconEnabled
      ? `Ícono automático · Hoy: ${moodMeta.shortLabel}`
      : 'Ícono fijo (Mañana)'
    : isIos && iconSupported
      ? `Manual en iOS · Estado actual: ${moodMeta.shortLabel}`
      : `Estado actual: ${moodMeta.label}`;

  const notificationSubtitle = !notificationsSupported
    ? 'Disponible en Android e iOS'
    : notificationsSwitchOn
      ? 'Activos (13:00 · 18:00 · 21:00) si aún no lees'
      : notificationPermissionState === 'denied'
        ? 'Permiso denegado en Ajustes del teléfono'
        : notificationsEnabled
          ? 'Toca para activar permisos de notificación'
          : 'Desactivados';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <FosiMascot mood={mood} size={44} framed animated />
          <View style={styles.titleTextGroup}>
            <Text style={styles.cardTitle}>{MASCOT_NAME} · Ícono y avisos</Text>
            <Text style={styles.subtitle}>{subtitleText}</Text>
          </View>
        </View>

        {isAndroid && autoBackgroundSupported ? (
          <Switch
            value={dynamicIconEnabled}
            onValueChange={(val) => void handleToggleAndroidDynamic(val)}
            disabled={updatingIcon}
            trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
            thumbColor={dynamicIconEnabled ? colors.primaryText : colors.switchThumbInactive}
          />
        ) : null}
      </View>

      <Text style={styles.description}>
        {MASCOT_NAME} refleja cómo va tu lectura diaria: brilla feliz apenas registras tu primer
        pasaje del día, y se va encogiendo si avanza el día sin lectura.
      </Text>

      {/* Galería de los 5 estados de Fósi */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.statesRow}
      >
        {MASCOT_MOOD_ORDER.map((itemMood) => {
          const itemMeta = MASCOT_MOOD_META[itemMood];
          const isLiveMood = itemMood === mood;
          const isAppliedIcon = currentDeviceIcon === itemMood;
          const canTapToApply = isIos && iconSupported && !updatingIcon;

          return (
            <Pressable
              key={itemMood}
              disabled={!canTapToApply}
              onPress={() => void handleApplyManualMood(itemMood)}
              style={({ pressed }) => [
                styles.stateItem,
                isLiveMood && styles.stateItemActive,
                canTapToApply && pressed && styles.stateItemPressed,
              ]}
              accessibilityRole={canTapToApply ? 'button' : 'text'}
              accessibilityLabel={`${itemMeta.label}, ${itemMeta.scheduleLabel}${isLiveMood ? ', estado actual' : ''}`}
            >
              <FosiMascot mood={itemMood} size={54} framed />
              <Text
                style={[styles.stateName, isLiveMood && styles.stateNameActive]}
                numberOfLines={1}
              >
                {itemMeta.shortLabel}
              </Text>
              <Text style={styles.stateSchedule} numberOfLines={1}>
                {itemMeta.scheduleLabel}
              </Text>
              {isLiveMood ? (
                <View style={styles.nowChip}>
                  <Text style={styles.nowChipText}>Ahora</Text>
                </View>
              ) : isIos && isAppliedIcon ? (
                <View style={styles.appliedChip}>
                  <Text style={styles.appliedChipText}>En uso</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Control de notificaciones progresivas de Fósi (Android e iOS) */}
      {notificationsSupported ? (
        <View style={styles.notifySection}>
          <View style={styles.notifyRow}>
            <View style={styles.notifyIconWrap}>
              <Ionicons name="flame-outline" size={18} color={colors.accentText} />
            </View>
            <View style={styles.notifyTextGroup}>
              <Text style={styles.notifyTitle}>Avisos de {MASCOT_NAME}</Text>
              <Text style={styles.notifySubtitle}>{notificationSubtitle}</Text>
            </View>
            <Switch
              value={notificationsSwitchOn}
              onValueChange={(val) => void handleToggleNotifications(val)}
              disabled={updatingNotifications || sendingTest}
              trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
              thumbColor={notificationsSwitchOn ? colors.primaryText : colors.switchThumbInactive}
            />
          </View>

          {notificationsSwitchOn ? (
            <Pressable
              style={[styles.testBtn, (sendingTest || updatingNotifications) && styles.btnDisabled]}
              onPress={() => void handleSendTestNudge()}
              disabled={sendingTest || updatingNotifications}
            >
              {sendingTest ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : (
                <>
                  <Ionicons name="paper-plane-outline" size={14} color={colors.primaryText} />
                  <Text style={styles.testBtnText}>Probar aviso de {MASCOT_NAME}</Text>
                </>
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Control de ícono manual en iOS nativo */}
      {isIos && iconSupported ? (
        <Pressable
          style={[styles.iosApplyBtn, updatingIcon && styles.btnDisabled]}
          onPress={() => void handleApplyManualMood(mood)}
          disabled={updatingIcon}
        >
          {updatingIcon ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <>
              <Ionicons name="sparkles-outline" size={16} color={colors.onPrimary} />
              <Text style={styles.iosApplyBtnText}>
                Aplicar estado actual ({moodMeta.shortLabel})
              </Text>
            </>
          )}
        </Pressable>
      ) : null}

      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.type === 'success'
              ? styles.feedbackSuccess
              : feedback.type === 'info'
                ? styles.feedbackInfo
                : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={
              feedback.type === 'success'
                ? 'checkmark-circle-outline'
                : feedback.type === 'info'
                  ? 'information-circle-outline'
                  : 'alert-circle-outline'
            }
            size={17}
            color={
              feedback.type === 'success'
                ? colors.success
                : feedback.type === 'info'
                  ? colors.graceText
                  : colors.danger
            }
          />
          <Text
            style={[
              styles.feedbackText,
              feedback.type === 'success'
                ? styles.feedbackTextSuccess
                : feedback.type === 'info'
                  ? styles.feedbackTextInfo
                  : styles.feedbackTextError,
            ]}
          >
            {feedback.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    titleTextGroup: {
      flex: 1,
      gap: 2,
    },
    cardTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    description: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    statesRow: {
      gap: 10,
      paddingVertical: 2,
    },
    stateItem: {
      width: 92,
      alignItems: 'center',
      gap: 5,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    stateItemActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    stateItemPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.97 }],
    },
    stateName: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    stateNameActive: {
      color: colors.primaryText,
    },
    stateSchedule: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 10.5,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    nowChip: {
      marginTop: 2,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    nowChipText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 10,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    appliedChip: {
      marginTop: 2,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colors.accentSoft,
    },
    appliedChipText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 10,
      fontWeight: '700',
      color: colors.accentText,
    },
    notifySection: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 12,
      gap: 10,
    },
    notifyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    notifyIconWrap: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    notifyTextGroup: {
      flex: 1,
      gap: 2,
    },
    notifyTitle: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    notifySubtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    testBtn: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    testBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.primaryText,
    },
    iosApplyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      minHeight: 44,
    },
    iosApplyBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
    },
    feedbackSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
    feedbackInfo: { backgroundColor: colors.graceLight, borderColor: colors.graceBorder },
    feedbackError: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    feedbackText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextInfo: { color: colors.graceText },
    feedbackTextError: { color: colors.danger },
    btnDisabled: { opacity: 0.55 },
  });
}
