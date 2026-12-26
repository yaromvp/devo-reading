import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import type {
  FosiNotificationsAdapter,
  ScheduledFosiRequestLike,
} from '../services/fosiNotificationService';
import type { ReminderPermissionState } from '../services/notificationService';

const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const sharedDistIndex = path.join(repoRoot, 'packages', 'shared', '.test-dist', 'index.js');

const originalLoad = (Module as unknown as {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
})._load;

const storageBacking = new Map<string, string>();
const mockAsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return storageBacking.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    storageBacking.set(key, value);
  },
};

(Module as unknown as {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
})._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@reading-devo/shared' && fs.existsSync(sharedDistIndex)) {
    return originalLoad.call(this, sharedDistIndex, parent, isMain);
  }
  if (request === '@react-native-async-storage/async-storage') {
    return { default: mockAsyncStorage, ...mockAsyncStorage };
  }
  if (request === 'react-native') {
    return { Platform: { OS: 'android' } };
  }
  if (request === 'expo-notifications') {
    return {
      PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
      AndroidImportance: { DEFAULT: 3 },
      SchedulableTriggerInputTypes: {
        DAILY: 'daily',
        DATE: 'date',
        TIME_INTERVAL: 'timeInterval',
      },
      setNotificationHandler: () => undefined,
      setNotificationChannelAsync: async () => undefined,
      getPermissionsAsync: async () => ({ status: 'granted' }),
      requestPermissionsAsync: async () => ({ status: 'granted' }),
      getAllScheduledNotificationsAsync: async () => [],
      cancelScheduledNotificationAsync: async () => undefined,
      scheduleNotificationAsync: async () => 'id',
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fosiNotifService = require('../services/fosiNotificationService') as typeof import('../services/fosiNotificationService');

function createFakeAdapter(initialPermission: ReminderPermissionState = 'granted') {
  let permission: ReminderPermissionState = initialPermission;
  let seq = 1;
  let requestPromptCount = 0;
  let scheduleCalls = 0;
  let cancelCalls = 0;
  const scheduled: ScheduledFosiRequestLike[] = [];

  // Incluir un Recordatorio Diario fijo para verificar que Fósi NUNCA lo borra
  scheduled.push({
    identifier: 'daily-fixed-1',
    content: {
      title: 'Tiempo con la Palabra',
      body: 'Recordatorio fijo',
      data: { kind: 'daily_reading_reminder', targetRoute: '/today' },
    },
  });

  const adapter: FosiNotificationsAdapter = {
    platformOs: 'android',
    configureRuntime: async () => undefined,
    getPermissionStatus: async () => permission,
    requestPermissionStatus: async () => {
      requestPromptCount += 1;
      return permission;
    },
    getAllScheduled: async () => [...scheduled],
    cancelScheduled: async (id: string) => {
      cancelCalls += 1;
      const idx = scheduled.findIndex((item) => item.identifier === id);
      if (idx >= 0) scheduled.splice(idx, 1);
    },
    scheduleDateNotification: async (params) => {
      scheduleCalls += 1;
      scheduled.push({
        identifier: `fosi-${seq++}`,
        content: {
          title: params.title,
          body: params.body,
          data: params.data,
        },
      });
    },
    scheduleTestNotification: async (params) => {
      scheduleCalls += 1;
      scheduled.push({
        identifier: `fosi-test-${seq++}`,
        content: {
          title: params.title,
          body: params.body,
          data: params.data,
        },
      });
    },
  };

  return {
    adapter,
    scheduled,
    setPermission: (next: ReminderPermissionState) => {
      permission = next;
    },
    getStats: () => ({ requestPromptCount, scheduleCalls, cancelCalls }),
  };
}

describe('fosiNotificationService', () => {
  beforeEach(() => {
    storageBacking.clear();
    fosiNotifService.__resetFosiNotificationTestDeps();
  });

  it('defaults enabled preference to true and persists changes', async () => {
    const fake = createFakeAdapter('granted');
    fosiNotifService.__setFosiNotificationTestDeps({
      adapter: fake.adapter,
      storage: mockAsyncStorage,
    });

    assert.equal(await fosiNotifService.getFosiNotificationsEnabled(), true);
    await fosiNotifService.setFosiNotificationsEnabled(false);
    assert.equal(await fosiNotifService.getFosiNotificationsEnabled(), false);
  });

  it('does NOT prompt for permissions silently when promptForPermission is false', async () => {
    const fake = createFakeAdapter('undetermined');
    fosiNotifService.__setFosiNotificationTestDeps({
      adapter: fake.adapter,
      storage: mockAsyncStorage,
    });

    const res = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: false,
      currentStreak: 3,
      promptForPermission: false,
      now: new Date(2026, 11, 22, 9, 0, 0),
    });

    assert.equal(res.ok, false);
    assert.equal(res.permissionState, 'undetermined');
    assert.equal(res.error, null);
    assert.equal(fake.getStats().requestPromptCount, 0);
    // El recordatorio diario fijo sigue intacto
    assert.equal(fake.scheduled.length, 1);
    assert.equal(fake.scheduled[0].identifier, 'daily-fixed-1');
  });

  it('schedules rolling horizon, skips redundant reschedules, and updates immediately when user reads or unreads today', async () => {
    const fake = createFakeAdapter('granted');
    fosiNotifService.__setFosiNotificationTestDeps({
      adapter: fake.adapter,
      storage: mockAsyncStorage,
    });

    const now = new Date(2026, 11, 22, 9, 0, 0);

    // 1. Primera programación (sin lectura hoy) -> 16 avisos de Fósi + 1 diario fijo = 17
    const first = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: false,
      currentStreak: 3,
      now,
    });
    assert.equal(first.ok, true);
    assert.equal(first.scheduledCount, 16);
    assert.equal(first.skippedUnchanged, false);
    assert.equal(fake.scheduled.length, 17);

    // 2. Segunda llamada idéntica -> no-op (0 cancelaciones ni reprogramaciones extra)
    const callsBeforeNoop = fake.getStats().scheduleCalls;
    const second = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: false,
      currentStreak: 3,
      now,
    });
    assert.equal(second.skippedUnchanged, true);
    assert.equal(fake.getStats().scheduleCalls, callsBeforeNoop);

    // 3. Usuario registra lectura hoy -> se cancelan los 3 avisos de hoy (quedan 13 futuros + 1 diario fijo)
    const afterRead = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: true,
      currentStreak: 4,
      now,
    });
    assert.equal(afterRead.ok, true);
    assert.equal(afterRead.scheduledCount, 13);
    assert.equal(
      fake.scheduled.some((item) => item.content?.data?.slotDateIso === '2026-12-22'),
      false
    );
    assert.equal(
      fake.scheduled.some((item) => item.identifier === 'daily-fixed-1'),
      true
    );

    // 4. Desactivar avisos de Fósi -> borra solo los de Fósi y preserva el recordatorio fijo
    const disabled = await fosiNotifService.reconcileFosiNotifications({
      enabled: false,
      hasReadToday: true,
      currentStreak: 4,
      now,
    });
    assert.equal(disabled.ok, true);
    assert.equal(disabled.scheduledCount, 0);
    assert.equal(fake.scheduled.length, 1);
    assert.equal(fake.scheduled[0].identifier, 'daily-fixed-1');
  });

  it('reschedules if stored fireAtMs differs (e.g. timezone shift)', async () => {
    const fake = createFakeAdapter('granted');
    fosiNotifService.__setFosiNotificationTestDeps({
      adapter: fake.adapter,
      storage: mockAsyncStorage,
    });

    const now = new Date(2026, 11, 22, 9, 0, 0);
    const first = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: false,
      currentStreak: 2,
      now,
    });
    assert.equal(first.skippedUnchanged, false);

    // Simular un corrimiento de zona horaria (+3h) en un aviso ya programado
    const fosiItem = fake.scheduled.find((s) => s.content?.data?.kind === 'fosi_reading_nudge');
    assert.ok(fosiItem?.content?.data);
    fosiItem.content.data.fireAtMs = Number(fosiItem.content.data.fireAtMs) + 3 * 3600 * 1000;

    const afterTzShift = await fosiNotifService.reconcileFosiNotifications({
      enabled: true,
      hasReadToday: false,
      currentStreak: 2,
      now,
    });
    assert.equal(afterTzShift.skippedUnchanged, false);
    assert.equal(afterTzShift.scheduledCount, 16);
  });
});
