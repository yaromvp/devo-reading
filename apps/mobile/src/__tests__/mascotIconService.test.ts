import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import type { MascotMood } from '@reading-devo/shared';

const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const sharedDistIndex = path.join(repoRoot, 'packages', 'shared', '.test-dist', 'index.js');

// Interceptar imports nativos de RN/Expo y @reading-devo/shared en entorno Node test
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
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: () => null };
  }
  return originalLoad.call(this, request, parent, isMain);
};

// Cargar módulo bajo prueba después de instalar stubs
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mascotIconService = require('../services/mascotIconService') as typeof import('../services/mascotIconService');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withFosiDynamicIcons = require(path.resolve(
  __dirname,
  '../../plugins/withFosiDynamicIcons.js'
)) as {
  FOSI_BACKGROUND_COLOR: string;
  FOSI_ICON_VARIANTS: Array<{
    mood: MascotMood;
    androidAliasSuffix: string;
    iosAlternateIconName: string | null;
  }>;
  applyFosiAndroidManifest: (manifest: Record<string, unknown>) => Record<string, unknown>;
  applyFosiIosInfoPlist: (infoPlist: Record<string, unknown>) => Record<string, unknown>;
  getIosAlternateIconFilenames: () => string[];
};

describe('mascotIconService', () => {
  beforeEach(() => {
    storageBacking.clear();
    mascotIconService.__resetMascotIconTestDeps();
  });

  it('defaults dynamic icon to enabled on Android and disabled on iOS when unset', async () => {
    mascotIconService.__setMascotIconTestDeps({
      storage: mockAsyncStorage,
      adapter: {
        platformOs: 'android',
        isSupported: () => true,
        isAutoBackgroundSupported: () => true,
        getCurrentIconState: async () => 'morning',
        syncState: async () => 'morning',
        setManualIconState: async () => true,
      },
    });
    assert.equal(await mascotIconService.getDynamicIconEnabled(), true);

    mascotIconService.__setMascotIconTestDeps({
      storage: mockAsyncStorage,
      adapter: {
        platformOs: 'ios',
        isSupported: () => true,
        isAutoBackgroundSupported: () => false,
        getCurrentIconState: async () => 'morning',
        syncState: async () => 'morning',
        setManualIconState: async () => true,
      },
    });
    assert.equal(await mascotIconService.getDynamicIconEnabled(), false);

    await mascotIconService.setDynamicIconEnabled(true);
    assert.equal(await mascotIconService.getDynamicIconEnabled(), true);
  });

  it('syncs lastReadDate and dynamicEnabled on Android native module', async () => {
    const calls: Array<{ lastReadDate: string | null; dynamicEnabled: boolean }> = [];
    mascotIconService.__setMascotIconTestDeps({
      storage: mockAsyncStorage,
      adapter: {
        platformOs: 'android',
        isSupported: () => true,
        isAutoBackgroundSupported: () => true,
        getCurrentIconState: async () => 'morning',
        syncState: async (lastReadDate, dynamicEnabled) => {
          calls.push({ lastReadDate, dynamicEnabled });
          return lastReadDate ? 'completed' : 'afternoon';
        },
        setManualIconState: async () => true,
      },
    });

    const readRes = await mascotIconService.syncMascotIconWithDevice({
      hasReadToday: true,
      todayIso: '2026-12-21',
      dynamicEnabled: true,
    });
    assert.deepEqual(readRes, { ok: true, resolvedIcon: 'completed' });
    assert.deepEqual(calls[0], { lastReadDate: '2026-12-21', dynamicEnabled: true });

    const unreadRes = await mascotIconService.syncMascotIconWithDevice({
      hasReadToday: false,
      todayIso: '2026-12-21',
      dynamicEnabled: true,
    });
    assert.deepEqual(unreadRes, { ok: true, resolvedIcon: 'afternoon' });
    assert.deepEqual(calls[1], { lastReadDate: null, dynamicEnabled: true });
  });

  it('does NOT auto-trigger icon change on iOS during sync, but allows manual apply', async () => {
    let syncCalled = false;
    let manualApplied: MascotMood | null = null;
    mascotIconService.__setMascotIconTestDeps({
      storage: mockAsyncStorage,
      adapter: {
        platformOs: 'ios',
        isSupported: () => true,
        isAutoBackgroundSupported: () => false,
        getCurrentIconState: async () => 'morning',
        syncState: async () => {
          syncCalled = true;
          return 'completed';
        },
        setManualIconState: async (mood) => {
          manualApplied = mood;
          return true;
        },
      },
    });

    const syncRes = await mascotIconService.syncMascotIconWithDevice({
      hasReadToday: true,
      todayIso: '2026-12-21',
      dynamicEnabled: true,
    });
    assert.equal(syncCalled, false);
    assert.deepEqual(syncRes, { ok: true, resolvedIcon: 'morning' });

    const manualRes = await mascotIconService.applyManualMascotIcon('completed');
    assert.deepEqual(manualRes, { ok: true, error: null });
    assert.equal(manualApplied, 'completed');
  });

  it('degrades gracefully when native module is unavailable (Web / Expo Go)', async () => {
    mascotIconService.__setMascotIconTestDeps({
      storage: mockAsyncStorage,
      adapter: {
        platformOs: 'web',
        isSupported: () => false,
        isAutoBackgroundSupported: () => false,
        getCurrentIconState: async () => null,
        syncState: async () => null,
        setManualIconState: async () => false,
      },
    });

    const info = await mascotIconService.getMascotIconRuntimeInfo();
    assert.equal(info.supported, false);
    assert.equal(info.autoBackgroundSupported, false);
    assert.equal(info.currentDeviceIcon, null);

    const manual = await mascotIconService.applyManualMascotIcon('evening');
    assert.equal(manual.ok, false);
    assert.ok(manual.error);
  });
});

describe('withFosiDynamicIcons config plugin transforms', () => {
  it('moves MAIN/LAUNCHER from MainActivity to 5 activity-aliases and registers receiver idempotently', () => {
    const manifest = {
      'uses-permission': [],
      application: [
        {
          activity: [
            {
              $: { 'android:name': '.MainActivity', 'android:exported': 'false' },
              'intent-filter': [
                {
                  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                },
                {
                  action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
                  category: [{ $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
                },
              ],
            },
          ],
        },
      ],
    };

    // Ejecutar dos veces para verificar idempotencia
    withFosiDynamicIcons.applyFosiAndroidManifest(manifest);
    withFosiDynamicIcons.applyFosiAndroidManifest(manifest);

    const app = manifest.application[0] as Record<string, unknown>;
    const mainActivity = (app.activity as Array<Record<string, unknown>>)[0];
    assert.equal((mainActivity.$ as Record<string, string>)['android:exported'], 'true');
    assert.equal((mainActivity['intent-filter'] as unknown[]).length, 1);

    const aliases = app['activity-alias'] as Array<{ $: Record<string, string> }>;
    assert.equal(aliases.length, 5);
    const enabledAliases = aliases.filter((a) => a.$['android:enabled'] === 'true');
    assert.equal(enabledAliases.length, 1);
    assert.equal(enabledAliases[0].$['android:name'], '.FosiIconMorning');

    const receivers = app.receiver as Array<{ $: Record<string, string> }>;
    assert.equal(receivers.length, 1);
    assert.equal(receivers[0].$['android:name'], 'com.readingdevo.fosiicon.FosiIconReceiver');
    assert.equal(receivers[0].$['android:exported'], 'false');

    const perms = manifest['uses-permission'] as Array<{ $: Record<string, string> }>;
    assert.equal(
      perms.filter((p) => p.$['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED')
        .length,
      1
    );
  });

  it('declares all 4 alternate iOS icons for iPhone and iPad in Info.plist', () => {
    const plist: Record<string, unknown> = {};
    withFosiDynamicIcons.applyFosiIosInfoPlist(plist);

    for (const bundleKey of ['CFBundleIcons', 'CFBundleIcons~ipad']) {
      const bundle = plist[bundleKey] as {
        CFBundleAlternateIcons: Record<string, { CFBundleIconFiles: string[] }>;
      };
      assert.ok(bundle);
      assert.deepEqual(Object.keys(bundle.CFBundleAlternateIcons).sort(), [
        'FosiAfternoon',
        'FosiCompleted',
        'FosiEvening',
        'FosiLateNight',
      ]);
      assert.deepEqual(bundle.CFBundleAlternateIcons.FosiCompleted.CFBundleIconFiles, [
        'FosiCompleted',
      ]);
    }

    assert.equal(withFosiDynamicIcons.FOSI_BACKGROUND_COLOR, '#162B22');
    assert.equal(withFosiDynamicIcons.getIosAlternateIconFilenames().length, 12);
  });
});
