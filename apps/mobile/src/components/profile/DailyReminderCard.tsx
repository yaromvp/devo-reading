import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  REMINDER_PRESET_TIMES,
  formatReminderTimeDisplay,
  shiftReminderTime,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  cancelDailyReadingReminders,
  getReminderRuntimeInfo,
  scheduleDailyReadingReminder,
  sendTestReadingNotification,
  type ReminderRuntimeInfo,
} from '@/services/notificationService';
import { isValidReminderTime, normalizeReminderTime } from '@/services/profileService';
import type { ThemeColors } from '@/theme/colors';

interface DailyReminderCardProps {
  savedReminderTime?: string | null;
  disabled?: boolean;
  onSaveReminderTime: (
    nextTime: string | null
  ) => Promise<{ error: string | null; queuedOffline?: boolean }>;
}

const DEFAULT_REMINDER_TIME = '07:00';

export function DailyReminderCard({
  savedReminderTime,
  disabled = false,
  onSaveReminderTime,
}: DailyReminderCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const normalizedSaved = normalizeReminderTime(savedReminderTime);

  const [enabled, setEnabled] = useState<boolean>(normalizedSaved !== '');
  const [timeInput, setTimeInput] = useState<string>(normalizedSaved || DEFAULT_REMINDER_TIME);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [runtimeInfo, setRuntimeInfo] = useState<ReminderRuntimeInfo>({
    supported: Platform.OS !== 'web',
    permissionState: Platform.OS === 'web' ? 'unsupported' : 'undetermined',
    hasScheduledReminder: false,
  });
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const refreshRuntimeInfo = useCallback(async () => {
    const info = await getReminderRuntimeInfo();
    setRuntimeInfo(info);
  }, []);

  useEffect(() => {
    setEnabled(normalizedSaved !== '');
    if (normalizedSaved !== '') {
      setTimeInput(normalizedSaved);
    }
  }, [normalizedSaved]);

  useEffect(() => {
    void refreshRuntimeInfo();
  }, [refreshRuntimeInfo]);

  const hasPendingTimeChange =
    enabled && timeInput.trim() !== normalizedSaved;

  async function applyReminderSchedule(nextEnabled: boolean, targetTime: string) {
    if (saving) return;
    setFeedback(null);

    if (!nextEnabled) {
      setSaving(true);
      try {
        await cancelDailyReadingReminders();
        const saveRes = await onSaveReminderTime(null);
        await refreshRuntimeInfo();

        if (saveRes.error) {
          setFeedback({ type: 'error', text: `No se pudo desactivar: ${saveRes.error}` });
          setEnabled(true);
          return;
        }

        setFeedback({
          type: 'info',
          text: saveRes.queuedOffline
            ? 'Recordatorio desactivado localmente. Se sincronizará al reconectar.'
            : 'Recordatorio diario desactivado.',
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    const trimmed = targetTime.trim();
    if (!trimmed || !isValidReminderTime(trimmed)) {
      setFeedback({
        type: 'error',
        text: 'Ingresa una hora válida en formato 24h HH:MM (por ejemplo, 07:00).',
      });
      return;
    }

    setSaving(true);
    try {
      const scheduleRes = await scheduleDailyReadingReminder(trimmed, {
        promptForPermission: true,
      });
      const saveRes = await onSaveReminderTime(trimmed);
      await refreshRuntimeInfo();

      if (saveRes.error) {
        setFeedback({ type: 'error', text: `No se pudo guardar el horario: ${saveRes.error}` });
        return;
      }

      if (scheduleRes.unsupportedOnWeb) {
        setFeedback({
          type: 'info',
          text: `Horario guardado (${trimmed}). Las notificaciones locales se activan en la app móvil (Android / iOS).`,
        });
        return;
      }

      if (!scheduleRes.ok) {
        setFeedback({
          type: 'error',
          text:
            scheduleRes.error ??
            'Se guardó tu horario, pero el dispositivo no tiene permisos de notificación.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: saveRes.queuedOffline
          ? `Recordatorio local programado todos los días a las ${trimmed} (pendiente de sincronizar en tu perfil).`
          : `Recordatorio diario programado todos los días a las ${trimmed} (${formatReminderTimeDisplay(trimmed)}).`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSwitch(nextValue: boolean) {
    if (saving) return;
    setEnabled(nextValue);
    const effectiveTime = timeInput.trim() || DEFAULT_REMINDER_TIME;
    if (nextValue && !timeInput.trim()) {
      setTimeInput(DEFAULT_REMINDER_TIME);
    }
    await applyReminderSchedule(nextValue, effectiveTime);
  }

  async function handleSendTest() {
    if (sendingTest) return;
    setFeedback(null);
    setSendingTest(true);
    try {
      const res = await sendTestReadingNotification();
      await refreshRuntimeInfo();

      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error ?? 'No se pudo enviar la notificación de prueba.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: '¡Notificación de prueba enviada! Deberías verla en 2 segundos.',
      });
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="notifications-outline" size={20} color={colors.primaryText} />
          <View style={styles.titleTextGroup}>
            <Text style={styles.cardTitle}>Recordatorio Diario</Text>
            <Text style={styles.subtitle}>
              {enabled
                ? `Activo · ${formatReminderTimeDisplay(timeInput)}`
                : 'Desactivado'}
            </Text>
          </View>
        </View>
        <Switch
          value={enabled}
          onValueChange={(val) => void handleToggleSwitch(val)}
          disabled={disabled || saving}
          trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
          thumbColor={enabled ? colors.primaryText : colors.switchThumbInactive}
        />
      </View>

      {/* Estado de permisos / plataforma */}
      {!runtimeInfo.supported ? (
        <View style={styles.infoPill}>
          <Ionicons name="information-circle-outline" size={16} color={colors.graceText} />
          <Text style={styles.infoPillText}>
            En Web guardamos tu horario en tu perfil; la alarma local se programa en Android e iOS.
          </Text>
        </View>
      ) : runtimeInfo.permissionState === 'denied' ? (
        <View style={styles.warnPill}>
          <Ionicons name="warning-outline" size={16} color={colors.warningText} />
          <Text style={styles.warnPillText}>
            Permiso de notificaciones denegado en el sistema. Actívalo en Ajustes del teléfono.
          </Text>
        </View>
      ) : null}

      {enabled ? (
        <>
          {/* Chips de horarios sugeridos */}
          <View style={styles.sectionBlock}>
            <Text style={styles.label}>Horarios sugeridos</Text>
            <View style={styles.chipsRow}>
              {REMINDER_PRESET_TIMES.map((preset) => {
                const selected = timeInput.trim() === preset;
                return (
                  <Pressable
                    key={preset}
                    style={[styles.presetChip, selected && styles.presetChipActive]}
                    onPress={() => {
                      setTimeInput(preset);
                      if (feedback) setFeedback(null);
                    }}
                    disabled={disabled || saving}
                  >
                    <Text
                      style={[styles.presetChipText, selected && styles.presetChipTextActive]}
                    >
                      {preset}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Ajuste preciso HH:MM con botones -15m / +15m */}
          <View style={styles.sectionBlock}>
            <Text style={styles.label}>Hora personalizada (formato 24h)</Text>
            <View style={styles.stepperRow}>
              <Pressable
                style={styles.stepBtn}
                onPress={() => {
                  setTimeInput((prev) => shiftReminderTime(prev, -15));
                  if (feedback) setFeedback(null);
                }}
                disabled={disabled || saving}
              >
                <Text style={styles.stepBtnText}>-15 min</Text>
              </Pressable>

              <TextInput
                style={styles.timeInput}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                value={timeInput}
                onChangeText={(text) => {
                  setTimeInput(text);
                  if (feedback) setFeedback(null);
                }}
                placeholder="07:00"
                placeholderTextColor={colors.textSecondary}
                editable={!disabled && !saving}
              />

              <Pressable
                style={styles.stepBtn}
                onPress={() => {
                  setTimeInput((prev) => shiftReminderTime(prev, 15));
                  if (feedback) setFeedback(null);
                }}
                disabled={disabled || saving}
              >
                <Text style={styles.stepBtnText}>+15 min</Text>
              </Pressable>
            </View>
          </View>

          {/* Acciones: Guardar horario + Probar notificación */}
          <View style={styles.actionsRow}>
            <Pressable
              style={[
                styles.saveBtn,
                (!hasPendingTimeChange && runtimeInfo.hasScheduledReminder) &&
                  styles.saveBtnSecondary,
                (disabled || saving) && styles.btnDisabled,
              ]}
              onPress={() => void applyReminderSchedule(true, timeInput)}
              disabled={disabled || saving}
            >
              {saving ? (
                <ActivityIndicator
                  size="small"
                  color={
                    !hasPendingTimeChange && runtimeInfo.hasScheduledReminder
                      ? colors.primaryText
                      : colors.onPrimary
                  }
                />
              ) : (
                <>
                  <Ionicons
                    name="alarm-outline"
                    size={16}
                    color={
                      !hasPendingTimeChange && runtimeInfo.hasScheduledReminder
                        ? colors.primaryText
                        : colors.onPrimary
                    }
                  />
                  <Text
                    style={[
                      styles.saveBtnText,
                      !hasPendingTimeChange &&
                        runtimeInfo.hasScheduledReminder &&
                        styles.saveBtnTextSecondary,
                    ]}
                  >
                    {hasPendingTimeChange ? 'Guardar horario' : 'Reprogramar'}
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[styles.testBtn, (sendingTest || saving) && styles.btnDisabled]}
              onPress={() => void handleSendTest()}
              disabled={sendingTest || saving}
            >
              {sendingTest ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : (
                <>
                  <Ionicons name="paper-plane-outline" size={15} color={colors.primaryText} />
                  <Text style={styles.testBtnText}>Probar ahora</Text>
                </>
              )}
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={styles.helperText}>
          Activa el interruptor para recibir una invitación diaria amable a leer tu porción y
          escribir tu devocional.
        </Text>
      )}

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
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    infoPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.graceLight,
      borderRadius: 10,
      padding: 10,
    },
    infoPillText: {
      flex: 1,
      fontSize: 12,
      color: colors.graceText,
      lineHeight: 17,
    },
    warnPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.warningSoft,
      borderRadius: 10,
      padding: 10,
    },
    warnPillText: {
      flex: 1,
      fontSize: 12,
      color: colors.warningText,
      lineHeight: 17,
    },
    sectionBlock: {
      gap: 6,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    presetChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    presetChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    presetChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    presetChipTextActive: {
      color: colors.onPrimary,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    stepBtn: {
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    timeInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: '700',
      textAlign: 'center',
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    saveBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 12,
      minHeight: 44,
    },
    saveBtnSecondary: {
      backgroundColor: colors.primaryLight,
    },
    saveBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    saveBtnTextSecondary: {
      color: colors.primaryText,
    },
    testBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      minHeight: 44,
    },
    testBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    helperText: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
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
