import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  buildFosiNotificationPlan,
  buildFosiNotificationPlanSignature,
  buildFosiTestNotificationCopy,
  type MascotMood,
} from '@reading-devo/shared';
import {
  FOSI_REMINDER_CHANNEL_ID,
  configureNotificationRuntime,
  type ReminderPermissionState,
} from './notificationService';

export const FOSI_NOTIFICATIONS_STORAGE_KEY = '@reading_devo/fosi_notifications_enabled_v1';
export const FOSI_NUDGE_KIND = 'fosi_reading_nudge';
const FOSI_NUDGE_TEST_KIND = 'fosi_reading_nudge_test';

export interface FosiNotificationRuntimeInfo {
  supported: boolean;
  permissionState: ReminderPermissionState;
  scheduledCount: number;
}

export interface FosiNotificationSyncResult {
  ok: boolean;
  permissionState: ReminderPermissionState;
  unsupportedOnWeb: boolean;
  scheduledCount: number;
  skippedUnchanged: boolean;
  error: string | null;
}

export interface FosiNotificationsStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface ScheduledFosiRequestLike {
  identifier: string;
  content?: {
    title?: string | null;
    body?: string | null;
    data?: Record<string, unknown> | null;
  } | null;
}

export interface FosiNotificationsAdapter {
  platformOs: string;
  configureRuntime: () => Promise<void>;
  getPermissionStatus: () => Promise<ReminderPermissionState>;
  requestPermissionStatus: () => Promise<ReminderPermissionState>;
  getAllScheduled: () => Promise<ScheduledFosiRequestLike[]>;
  cancelScheduled: (identifier: string) => Promise<void>;
  scheduleDateNotification: (params: {
    title: string;
    body: string;
    date: Date;
    data: Record<string, unknown>;
  }) => Promise<void>;
  scheduleTestNotification: (params: {
    title: string;
    body: string;
    data: Record<string, unknown>;
  }) => Promise<void>;
}

function mapPermission(status: Notifications.PermissionStatus): ReminderPermissionState {
  if (status === Notifications.PermissionStatus.GRANTED) return 'granted';
  if (status === Notifications.PermissionStatus.DENIED) return 'denied';
  return 'undetermined';
}

const defaultAdapter: FosiNotificationsAdapter = {
  platformOs: Platform.OS,
  configureRuntime: configureNotificationRuntime,
  async getPermissionStatus() {
    if (Platform.OS === 'web') return 'unsupported';
    const perms = await Notifications.getPermissionsAsync();
    return mapPermission(perms.status);
  },
  async requestPermissionStatus() {
    if (Platform.OS === 'web') return 'unsupported';
    await configureNotificationRuntime();
    const current = await Notifications.getPermissionsAsync();
    if (current.status === Notifications.PermissionStatus.GRANTED) {
      return 'granted';
    }
    const requested = await Notifications.requestPermissionsAsync();
    return mapPermission(requested.status);
  },
  async getAllScheduled() {
    if (Platform.OS === 'web') return [];
    return (await Notifications.getAllScheduledNotificationsAsync()) as ScheduledFosiRequestLike[];
  },
  async cancelScheduled(identifier: string) {
    if (Platform.OS === 'web') return;
    await Notifications.cancelScheduledNotificationAsync(identifier);
  },
  async scheduleDateNotification(params) {
    if (Platform.OS === 'web') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: true,
        data: params.data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: params.date,
        ...(Platform.OS === 'android'
          ? { channelId: FOSI_REMINDER_CHANNEL_ID, delivery: 'bestEffort' as const }
          : {}),
      },
    });
  },
  async scheduleTestNotification(params) {
    if (Platform.OS === 'web') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: true,
        data: params.data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: FOSI_REMINDER_CHANNEL_ID } : {}),
      },
    });
  },
};

let activeAdapter: FosiNotificationsAdapter = defaultAdapter;
let activeStorage: FosiNotificationsStorage = AsyncStorage;
let operationQueue: Promise<unknown> = Promise.resolve();

function serializeOperation<T>(task: () => Promise<T>): Promise<T> {
  const next = operationQueue.catch(() => undefined).then(task);
  operationQueue = next;
  return next;
}

export function __setFosiNotificationTestDeps(deps: {
  adapter?: FosiNotificationsAdapter;
  storage?: FosiNotificationsStorage;
}): void {
  activeAdapter = deps.adapter ?? defaultAdapter;
  activeStorage = deps.storage ?? AsyncStorage;
  operationQueue = Promise.resolve();
}

export function __resetFosiNotificationTestDeps(): void {
  activeAdapter = defaultAdapter;
  activeStorage = AsyncStorage;
  operationQueue = Promise.resolve();
}

export async function getFosiNotificationsEnabled(): Promise<boolean> {
  try {
    const raw = await activeStorage.getItem(FOSI_NOTIFICATIONS_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch (err) {
    console.warn('[fosiNotificationService] Error leyendo preferencia:', err);
  }
  // Activado por defecto (solo se programará silenciosamente cuando haya permiso concedido).
  return true;
}

export async function setFosiNotificationsEnabled(enabled: boolean): Promise<void> {
  try {
    await activeStorage.setItem(FOSI_NOTIFICATIONS_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch (err) {
    console.warn('[fosiNotificationService] Error guardando preferencia:', err);
  }
}

function filterFosiNudges(
  scheduled: ScheduledFosiRequestLike[]
): ScheduledFosiRequestLike[] {
  return scheduled.filter((req) => req.content?.data?.kind === FOSI_NUDGE_KIND);
}

function buildScheduledSignature(fosiRequests: ScheduledFosiRequestLike[]): string | null {
  const entries: Array<{
    slotDateIso: string;
    hour: number;
    slotMood: string;
    title: string;
    body: string;
    fireAtMs: number;
  }> = [];

  for (const req of fosiRequests) {
    const data = req.content?.data;
    const slotDateIso = typeof data?.slotDateIso === 'string' ? data.slotDateIso : null;
    const hour = typeof data?.hour === 'number' ? data.hour : null;
    const slotMood = typeof data?.slotMood === 'string' ? data.slotMood : null;
    const fireAtMs = typeof data?.fireAtMs === 'number' ? data.fireAtMs : null;
    const title = typeof req.content?.title === 'string' ? req.content.title : null;
    const body = typeof req.content?.body === 'string' ? req.content.body : null;

    if (!slotDateIso || hour === null || !slotMood || fireAtMs === null || !title || !body) {
      return null;
    }
    entries.push({ slotDateIso, hour, slotMood, title, body, fireAtMs });
  }

  return entries
    .map((e) => `${e.slotDateIso}|${e.hour}|${e.fireAtMs}|${e.slotMood}|${e.title}|${e.body}`)
    .sort()
    .join('\n');
}

function buildDesiredPlanSignature(
  plan: ReadonlyArray<{
    slotDateIso: string;
    hour: number;
    slotMood: string;
    title: string;
    body: string;
    fireDate: Date;
  }>
): string {
  // Incluye el instante exacto (`fireDate.getTime()`) para reprogramar si cambia la zona horaria
  return plan
    .map(
      (e) =>
        `${e.slotDateIso}|${e.hour}|${e.fireDate.getTime()}|${e.slotMood}|${e.title}|${e.body}`
    )
    .sort()
    .join('\n');
}

export async function getFosiNotificationRuntimeInfo(): Promise<FosiNotificationRuntimeInfo> {
  if (activeAdapter.platformOs === 'web') {
    return {
      supported: false,
      permissionState: 'unsupported',
      scheduledCount: 0,
    };
  }

  try {
    const [permissionState, scheduled] = await Promise.all([
      activeAdapter.getPermissionStatus(),
      activeAdapter.getAllScheduled(),
    ]);
    return {
      supported: true,
      permissionState,
      scheduledCount: filterFosiNudges(scheduled).length,
    };
  } catch (err) {
    console.warn('[fosiNotificationService] Error consultando runtime:', err);
    return {
      supported: false,
      permissionState: 'unsupported',
      scheduledCount: 0,
    };
  }
}

async function cancelFosiNudgesInternal(): Promise<void> {
  if (activeAdapter.platformOs === 'web') return;
  const scheduled = await activeAdapter.getAllScheduled();
  const targets = filterFosiNudges(scheduled);
  if (targets.length === 0) return;
  await Promise.all(targets.map((req) => activeAdapter.cancelScheduled(req.identifier)));
}

/**
 * Cancela únicamente las notificaciones programadas por Fósi (`fosi_reading_nudge`),
 * sin afectar el Recordatorio Diario fijo del usuario.
 */
export function cancelFosiReadingNotifications(): Promise<void> {
  return serializeOperation(async () => {
    try {
      await cancelFosiNudgesInternal();
    } catch (err) {
      console.warn('[fosiNotificationService] Error cancelando avisos de Fósi:', err);
    }
  });
}

/**
 * Reconcilia de forma idempotente y serializada la ventana deslizante de avisos de Fósi.
 */
export function reconcileFosiNotifications(params: {
  enabled: boolean;
  hasReadToday: boolean;
  currentStreak: number;
  promptForPermission?: boolean;
  now?: Date;
}): Promise<FosiNotificationSyncResult> {
  return serializeOperation(async () => {
    if (activeAdapter.platformOs === 'web') {
      return {
        ok: true,
        permissionState: 'unsupported',
        unsupportedOnWeb: true,
        scheduledCount: 0,
        skippedUnchanged: true,
        error: null,
      };
    }

    try {
      await activeAdapter.configureRuntime();

      if (!params.enabled) {
        await cancelFosiNudgesInternal();
        const permissionState = await activeAdapter.getPermissionStatus();
        return {
          ok: true,
          permissionState,
          unsupportedOnWeb: false,
          scheduledCount: 0,
          skippedUnchanged: false,
          error: null,
        };
      }

      const permissionState = params.promptForPermission
        ? await activeAdapter.requestPermissionStatus()
        : await activeAdapter.getPermissionStatus();

      if (permissionState !== 'granted') {
        await cancelFosiNudgesInternal();
        return {
          ok: false,
          permissionState,
          unsupportedOnWeb: false,
          scheduledCount: 0,
          skippedUnchanged: false,
          error: params.promptForPermission
            ? 'Permite las notificaciones en tu dispositivo para recibir los avisos de Fósi.'
            : null,
        };
      }

      const plan = buildFosiNotificationPlan({
        now: params.now ?? new Date(),
        hasReadToday: params.hasReadToday,
        currentStreak: params.currentStreak,
      });

      const desiredSignature = buildDesiredPlanSignature(plan);
      const existingFosi = filterFosiNudges(await activeAdapter.getAllScheduled());
      const existingSignature = buildScheduledSignature(existingFosi);

      if (existingFosi.length === plan.length && existingSignature === desiredSignature) {
        return {
          ok: true,
          permissionState: 'granted',
          unsupportedOnWeb: false,
          scheduledCount: plan.length,
          skippedUnchanged: true,
          error: null,
        };
      }

      if (existingFosi.length > 0) {
        await Promise.all(
          existingFosi.map((req) => activeAdapter.cancelScheduled(req.identifier))
        );
      }

      for (const item of plan) {
        await activeAdapter.scheduleDateNotification({
          title: item.title,
          body: item.body,
          date: item.fireDate,
          data: {
            kind: FOSI_NUDGE_KIND,
            slotMood: item.slotMood,
            slotDateIso: item.slotDateIso,
            hour: item.hour,
            fireAtMs: item.fireDate.getTime(),
            targetRoute: '/today',
          },
        });
      }

      return {
        ok: true,
        permissionState: 'granted',
        unsupportedOnWeb: false,
        scheduledCount: plan.length,
        skippedUnchanged: false,
        error: null,
      };
    } catch (err) {
      console.warn('[fosiNotificationService] Error reconciliando avisos de Fósi:', err);
      return {
        ok: false,
        permissionState: 'undetermined',
        unsupportedOnWeb: false,
        scheduledCount: 0,
        skippedUnchanged: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudieron programar los avisos locales de Fósi.',
      };
    }
  });
}

/**
 * Envía un aviso local de prueba de Fósi en 2 segundos para validar entrega en el teléfono.
 */
export async function sendTestFosiNotification(
  mood: MascotMood,
  currentStreak: number
): Promise<FosiNotificationSyncResult> {
  if (activeAdapter.platformOs === 'web') {
    return {
      ok: false,
      permissionState: 'unsupported',
      unsupportedOnWeb: true,
      scheduledCount: 0,
      skippedUnchanged: false,
      error: 'Los avisos locales de prueba funcionan en Android e iOS.',
    };
  }

  try {
    await activeAdapter.configureRuntime();
    const permissionState = await activeAdapter.requestPermissionStatus();
    if (permissionState !== 'granted') {
      return {
        ok: false,
        permissionState,
        unsupportedOnWeb: false,
        scheduledCount: 0,
        skippedUnchanged: false,
        error: 'Necesitas permitir notificaciones para probar los avisos de Fósi.',
      };
    }

    const copy = buildFosiTestNotificationCopy(mood, currentStreak);
    await activeAdapter.scheduleTestNotification({
      title: copy.title,
      body: copy.body,
      data: {
        kind: FOSI_NUDGE_TEST_KIND,
        targetRoute: '/today',
      },
    });

    return {
      ok: true,
      permissionState: 'granted',
      unsupportedOnWeb: false,
      scheduledCount: 1,
      skippedUnchanged: false,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      permissionState: 'undetermined',
      unsupportedOnWeb: false,
      scheduledCount: 0,
      skippedUnchanged: false,
      error: err instanceof Error ? err.message : 'No se pudo enviar el aviso de prueba.',
    };
  }
}
