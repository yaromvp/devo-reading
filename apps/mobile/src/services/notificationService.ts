import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { parseReminderTime } from '@reading-devo/shared';

export const DAILY_REMINDER_CHANNEL_ID = 'daily-devotional-reminder';
export const FOSI_REMINDER_CHANNEL_ID = 'fosi-reading-nudges';
const DAILY_REMINDER_KIND = 'daily_reading_reminder';

export type ReminderPermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface ReminderScheduleResult {
  ok: boolean;
  permissionState: ReminderPermissionState;
  unsupportedOnWeb: boolean;
  error: string | null;
}

export interface ReminderRuntimeInfo {
  supported: boolean;
  permissionState: ReminderPermissionState;
  hasScheduledReminder: boolean;
}

let runtimeConfigured = false;
let reminderOperationQueue: Promise<unknown> = Promise.resolve();

function serializeReminderOp<T>(fn: () => Promise<T>): Promise<T> {
  const run = reminderOperationQueue.catch(() => undefined).then(fn);
  reminderOperationQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

/**
 * Configura el manejador global de notificaciones en primer plano y el canal de Android.
 * Seguro de invocar múltiples veces y en Expo Web (no-op en Web).
 */
export async function configureNotificationRuntime(): Promise<void> {
  if (Platform.OS === 'web') return;

  if (!runtimeConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    runtimeConfigured = true;
  }

  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(DAILY_REMINDER_CHANNEL_ID, {
        name: 'Recordatorio devocional diario',
        description: 'Avisos locales diarios para tu tiempo de lectura bíblica y oración.',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: '#2C4A3E',
        sound: 'default',
      });
      await Notifications.setNotificationChannelAsync(FOSI_REMINDER_CHANNEL_ID, {
        name: 'Avisos de Fósi',
        description: 'Recordatorios progresivos de Fósi (13:00, 18:00 y 21:00) si aún no registras lectura.',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: '#F59E0B',
        sound: 'default',
      });
    } catch (err) {
      console.warn('[notificationService] No se pudo configurar el canal Android:', err);
    }
  }
}

function mapPermissionStatus(
  status: Notifications.PermissionStatus
): ReminderPermissionState {
  if (status === Notifications.PermissionStatus.GRANTED) return 'granted';
  if (status === Notifications.PermissionStatus.DENIED) return 'denied';
  return 'undetermined';
}

export async function getReminderRuntimeInfo(): Promise<ReminderRuntimeInfo> {
  if (Platform.OS === 'web') {
    return {
      supported: false,
      permissionState: 'unsupported',
      hasScheduledReminder: false,
    };
  }

  try {
    const perms = await Notifications.getPermissionsAsync();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const hasScheduledReminder = scheduled.some(
      (req) => req.content?.data?.kind === DAILY_REMINDER_KIND
    );

    return {
      supported: true,
      permissionState: mapPermissionStatus(perms.status),
      hasScheduledReminder,
    };
  } catch (err) {
    console.warn('[notificationService] Error consultando estado de notificaciones:', err);
    return {
      supported: false,
      permissionState: 'unsupported',
      hasScheduledReminder: false,
    };
  }
}

async function requestReminderPermissions(): Promise<ReminderPermissionState> {
  if (Platform.OS === 'web') return 'unsupported';

  try {
    await configureNotificationRuntime();
    const current = await Notifications.getPermissionsAsync();
    if (current.status === Notifications.PermissionStatus.GRANTED) {
      return 'granted';
    }
    const requested = await Notifications.requestPermissionsAsync();
    return mapPermissionStatus(requested.status);
  } catch (err) {
    console.warn('[notificationService] Error solicitando permisos:', err);
    return 'denied';
  }
}

/**
 * Cancela únicamente las notificaciones locales programadas por Reading Devo
 * para el recordatorio devocional diario, evitando duplicados.
 */
async function cancelDailyReadingRemindersInternal(): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const targets = scheduled.filter(
      (req) => req.content?.data?.kind === DAILY_REMINDER_KIND
    );
    await Promise.all(
      targets.map((req) => Notifications.cancelScheduledNotificationAsync(req.identifier))
    );
  } catch (err) {
    console.warn('[notificationService] Error cancelando recordatorios:', err);
  }
}

export function cancelDailyReadingReminders(): Promise<void> {
  return serializeReminderOp(cancelDailyReadingRemindersInternal);
}

/**
 * Programa un recordatorio diario recurrente (`DAILY`) a la hora indicada ("HH:MM").
 * Solicita permisos si `promptForPermission` es `true`.
 */
export function scheduleDailyReadingReminder(
  timeHHMM: string,
  options?: { promptForPermission?: boolean }
): Promise<ReminderScheduleResult> {
  return serializeReminderOp(() => scheduleDailyReadingReminderInternal(timeHHMM, options));
}

async function scheduleDailyReadingReminderInternal(
  timeHHMM: string,
  options?: { promptForPermission?: boolean }
): Promise<ReminderScheduleResult> {
  const parsed = parseReminderTime(timeHHMM);
  if (!parsed) {
    return {
      ok: false,
      permissionState: Platform.OS === 'web' ? 'unsupported' : 'undetermined',
      unsupportedOnWeb: Platform.OS === 'web',
      error: 'El horario debe tener el formato HH:MM (00:00 a 23:59).',
    };
  }

  if (Platform.OS === 'web') {
    return {
      ok: true,
      permissionState: 'unsupported',
      unsupportedOnWeb: true,
      error: null,
    };
  }

  try {
    await configureNotificationRuntime();
    const permissionState = options?.promptForPermission
      ? await requestReminderPermissions()
      : mapPermissionStatus((await Notifications.getPermissionsAsync()).status);

    if (permissionState !== 'granted') {
      return {
        ok: false,
        permissionState,
        unsupportedOnWeb: false,
        error:
          'Activa los permisos de notificación en tu dispositivo para recibir el recordatorio diario.',
      };
    }

    await cancelDailyReadingRemindersInternal();

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Tiempo con la Palabra',
        body: 'Toma unos minutos para tu lectura bíblica de hoy, tu reflexión devocional y tus oraciones.',
        sound: true,
        data: {
          kind: DAILY_REMINDER_KIND,
          targetRoute: '/today',
          scheduledTime: timeHHMM,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: parsed.hour,
        minute: parsed.minute,
        ...(Platform.OS === 'android' ? { channelId: DAILY_REMINDER_CHANNEL_ID } : {}),
      },
    });

    return {
      ok: true,
      permissionState: 'granted',
      unsupportedOnWeb: false,
      error: null,
    };
  } catch (err) {
    console.warn('[notificationService] Error programando recordatorio:', err);
    return {
      ok: false,
      permissionState: 'undetermined',
      unsupportedOnWeb: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo programar la notificación local en este dispositivo.',
    };
  }
}

/**
 * Envía una notificación local de prueba (en 2 segundos) para validar entrega en el teléfono.
 */
export async function sendTestReadingNotification(): Promise<ReminderScheduleResult> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      permissionState: 'unsupported',
      unsupportedOnWeb: true,
      error: 'Las notificaciones locales de prueba funcionan en Android e iOS.',
    };
  }

  try {
    await configureNotificationRuntime();
    const permissionState = await requestReminderPermissions();
    if (permissionState !== 'granted') {
      return {
        ok: false,
        permissionState,
        unsupportedOnWeb: false,
        error: 'Necesitas permitir notificaciones para recibir la prueba.',
      };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Lumbrera — Recordatorio activo',
        body: '¡Listo! Así llegará tu recordatorio diario para tu tiempo devocional.',
        sound: true,
        data: {
          kind: 'daily_reading_reminder_test',
          targetRoute: '/today',
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: DAILY_REMINDER_CHANNEL_ID } : {}),
      },
    });

    return {
      ok: true,
      permissionState: 'granted',
      unsupportedOnWeb: false,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      permissionState: 'undetermined',
      unsupportedOnWeb: false,
      error: err instanceof Error ? err.message : 'No se pudo enviar la notificación de prueba.',
    };
  }
}

/**
 * Sincroniza silenciosamente el recordatorio programado con el horario guardado en `profiles`
 * sin mostrar diálogos intrusivos de permiso al arrancar la app.
 */
export function reconcileReminderWithProfile(
  dailyReminderTime?: string | null
): Promise<void> {
  return serializeReminderOp(async () => {
    if (Platform.OS === 'web') return;

    const parsed = parseReminderTime(dailyReminderTime);
    if (!parsed) {
      await cancelDailyReadingRemindersInternal();
      return;
    }

    const info = await getReminderRuntimeInfo();
    if (info.permissionState === 'granted') {
      const hhmm = `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`;
      try {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        const matching = scheduled.filter(
          (req) => req.content?.data?.kind === DAILY_REMINDER_KIND
        );
        if (matching.length === 1) {
          const trigger = matching[0].trigger as {
            hour?: number;
            minute?: number;
            dateComponents?: { hour?: number; minute?: number };
          } | null;
          const scheduledHour = trigger?.hour ?? trigger?.dateComponents?.hour;
          const scheduledMinute = trigger?.minute ?? trigger?.dateComponents?.minute;
          if (scheduledHour === parsed.hour && scheduledMinute === parsed.minute) {
            return;
          }
        }
      } catch {
        // Si falla la inspección, reprogramar normalmente
      }
      await scheduleDailyReadingReminderInternal(hhmm, { promptForPermission: false });
    }
  });
}
