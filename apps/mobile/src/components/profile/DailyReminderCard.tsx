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
import {
  cancelDailyReadingReminders,
  getReminderRuntimeInfo,
  scheduleDailyReadingReminder,
  sendTestReadingNotification,
  type ReminderRuntimeInfo,
} from '@/services/notificationService';
import { isValidReminderTime, normalizeReminderTime } from '@/services/profileService';
import { Colors } from '@/theme/colors';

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
    setFeedback(null);

    if (!nextEnabled) {
      setSaving(true);
      await cancelDailyReadingReminders();
      const saveRes = await onSaveReminderTime(null);
      await refreshRuntimeInfo();
      setSaving(false);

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
    const scheduleRes = await scheduleDailyReadingReminder(trimmed, {
      promptForPermission: true,
    });
    const saveRes = await onSaveReminderTime(trimmed);
    await refreshRuntimeInfo();
    setSaving(false);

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
  }

  async function handleToggleSwitch(nextValue: boolean) {
    setEnabled(nextValue);
    const effectiveTime = timeInput.trim() || DEFAULT_REMINDER_TIME;
    if (nextValue && !timeInput.trim()) {
      setTimeInput(DEFAULT_REMINDER_TIME);
    }
    await applyReminderSchedule(nextValue, effectiveTime);
  }

  async function handleSendTest() {
    setFeedback(null);
    setSendingTest(true);
    const res = await sendTestReadingNotification();
    await refreshRuntimeInfo();
    setSendingTest(false);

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
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="notifications-outline" size={20} color={Colors.primary} />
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
          trackColor={{ false: Colors.border, true: Colors.primaryLight }}
          thumbColor={enabled ? Colors.primary : '#F4F4F4'}
        />
      </View>

      {/* Estado de permisos / plataforma */}
      {!runtimeInfo.supported ? (
        <View style={styles.infoPill}>
          <Ionicons name="information-circle-outline" size={16} color={Colors.grace} />
          <Text style={styles.infoPillText}>
            En Web guardamos tu horario en tu perfil; la alarma local se programa en Android e iOS.
          </Text>
        </View>
      ) : runtimeInfo.permissionState === 'denied' ? (
        <View style={styles.warnPill}>
          <Ionicons name="warning-outline" size={16} color="#8A5A12" />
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
                placeholderTextColor={Colors.textSecondary}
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
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name="alarm-outline"
                    size={16}
                    color={
                      !hasPendingTimeChange && runtimeInfo.hasScheduledReminder
                        ? Colors.primary
                        : '#FFFFFF'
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
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <>
                  <Ionicons name="paper-plane-outline" size={15} color={Colors.primary} />
                  <Text style={styles.testBtnText}>Probar ahora</Text>
                </>
              )}
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={styles.helperText}>
          Activa el interruptor para recibir una invitación diaria amable a leer tu porción y
          escribir tu devocional SOAP.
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
                ? Colors.success
                : feedback.type === 'info'
                  ? Colors.grace
                  : Colors.danger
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

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.graceLight,
    borderRadius: 10,
    padding: 10,
  },
  infoPillText: {
    flex: 1,
    fontSize: 12,
    color: Colors.grace,
    lineHeight: 17,
  },
  warnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF6E7',
    borderRadius: 10,
    padding: 10,
  },
  warnPillText: {
    flex: 1,
    fontSize: 12,
    color: '#7A4F0B',
    lineHeight: 17,
  },
  sectionBlock: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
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
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  presetChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  presetChipTextActive: {
    color: '#FFFFFF',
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
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  timeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: Colors.background,
    color: Colors.textPrimary,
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
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  saveBtnSecondary: {
    backgroundColor: Colors.primaryLight,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  saveBtnTextSecondary: {
    color: Colors.primary,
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
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    minHeight: 44,
  },
  testBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  helperText: {
    fontSize: 13,
    color: Colors.textSecondary,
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
  feedbackSuccess: { backgroundColor: '#EDF7F2', borderColor: '#C5E6D6' },
  feedbackInfo: { backgroundColor: Colors.graceLight, borderColor: '#BBDCE4' },
  feedbackError: { backgroundColor: '#FDF2F2', borderColor: '#F3D0D0' },
  feedbackText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  feedbackTextSuccess: { color: Colors.success },
  feedbackTextInfo: { color: Colors.grace },
  feedbackTextError: { color: Colors.danger },
  btnDisabled: { opacity: 0.55 },
});
