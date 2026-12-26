import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import type {
  DailyLog,
  DevotionalNote,
  PlanPortion,
  PrayerRequest,
  UserReadingPlan,
} from '@reading-devo/shared';

// --- Mock controllable AsyncStorage ---
const storageMap = new Map<string, string>();
let setItemHook: ((key: string, value: string) => Promise<void> | void) | null = null;

const mockAsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return storageMap.has(key) ? (storageMap.get(key) as string) : null;
  },
  async setItem(key: string, value: string): Promise<void> {
    if (setItemHook) {
      await setItemHook(key, value);
    }
    storageMap.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    storageMap.delete(key);
  },
  async multiRemove(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      storageMap.delete(key);
    }
  },
};

// --- Mock controllable Supabase query builder ---
interface MockQueryState {
  table: string;
  op: 'select' | 'upsert' | 'insert' | 'update' | 'delete';
  payload?: unknown;
  filters: Array<{ method: string; args: unknown[] }>;
}

type MockSupabaseHandler = (
  query: MockQueryState
) => Promise<{ data: unknown; error: { message: string; code?: string } | null }> | {
  data: unknown;
  error: { message: string; code?: string } | null;
};

let supabaseHandler: MockSupabaseHandler = () => ({ data: null, error: null });

function createMockBuilder(table: string) {
  const state: MockQueryState = { table, op: 'select', filters: [] };

  const execute = () => Promise.resolve(supabaseHandler(state));

  const builder: Record<string, unknown> = {
    select(...args: unknown[]) {
      state.filters.push({ method: 'select', args });
      return builder;
    },
    upsert(payload: unknown, opts?: unknown) {
      state.op = 'upsert';
      state.payload = payload;
      state.filters.push({ method: 'upsert', args: [opts] });
      return builder;
    },
    insert(payload: unknown) {
      state.op = 'insert';
      state.payload = payload;
      return builder;
    },
    update(payload: unknown) {
      state.op = 'update';
      state.payload = payload;
      return builder;
    },
    delete() {
      state.op = 'delete';
      return builder;
    },
    eq(...args: unknown[]) {
      state.filters.push({ method: 'eq', args });
      return builder;
    },
    gt(...args: unknown[]) {
      state.filters.push({ method: 'gt', args });
      return builder;
    },
    gte(...args: unknown[]) {
      state.filters.push({ method: 'gte', args });
      return builder;
    },
    in(...args: unknown[]) {
      state.filters.push({ method: 'in', args });
      return builder;
    },
    is(...args: unknown[]) {
      state.filters.push({ method: 'is', args });
      return builder;
    },
    order(...args: unknown[]) {
      state.filters.push({ method: 'order', args });
      return builder;
    },
    range(...args: unknown[]) {
      state.filters.push({ method: 'range', args });
      return builder;
    },
    limit(...args: unknown[]) {
      state.filters.push({ method: 'limit', args });
      return builder;
    },
    returns() {
      return builder;
    },
    single() {
      return execute();
    },
    maybeSingle() {
      return execute();
    },
    then(onFulfilled: (val: unknown) => unknown, onRejected?: (err: unknown) => unknown) {
      return execute().then(onFulfilled, onRejected);
    },
  };

  return builder;
}

const mockSupabase = {
  from: (table: string) => createMockBuilder(table),
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ data: { session: null }, error: null }),
    signOut: async () => ({ error: null }),
    exchangeCodeForSession: async () => ({ error: null }),
    setSession: async () => ({ error: null }),
  },
};

// --- Resolver @reading-devo/shared en Node (usa .test-dist si existe o transpila al vuelo) ---
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const sharedDistIndex = path.join(repoRoot, 'packages', 'shared', '.test-dist', 'index.js');
let sharedModuleCache: unknown = null;

function loadSharedPackage(): unknown {
  if (sharedModuleCache) return sharedModuleCache;
  if (fs.existsSync(sharedDistIndex)) {
    sharedModuleCache = require(sharedDistIndex);
    return sharedModuleCache;
  }

  // Fallback para checkouts limpios: transpilar packages/shared/src con TypeScript ya instalado
  const ts = require('typescript') as typeof import('typescript');
  const sharedSrcDir = path.join(repoRoot, 'packages', 'shared', 'src');
  const cache = new Map<string, { exports: Record<string, unknown> }>();

  const loadTsFile = (filePath: string): Record<string, unknown> => {
    const resolved = fs.existsSync(filePath)
      ? filePath
      : fs.existsSync(`${filePath}.ts`)
        ? `${filePath}.ts`
        : path.join(filePath, 'index.ts');

    const cached = cache.get(resolved);
    if (cached) return cached.exports;

    const source = fs.readFileSync(resolved, 'utf8');
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: resolved,
    });

    const mod: { exports: Record<string, unknown> } = { exports: {} };
    cache.set(resolved, mod);
    const localRequire = (spec: string) => {
      if (spec.startsWith('.')) {
        return loadTsFile(path.resolve(path.dirname(resolved), spec));
      }
      return require(spec);
    };
    const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', output.outputText);
    fn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
    return mod.exports;
  };

  sharedModuleCache = loadTsFile(path.join(sharedSrcDir, 'index.ts'));
  return sharedModuleCache;
}

// Instalar interceptor CJS antes de cargar los módulos bajo prueba
type InternalModule = typeof Module & {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};
const internalModule = Module as InternalModule;
const originalLoad = internalModule._load;

internalModule._load = function patchedLoad(
  request: string,
  parent: NodeModule | null,
  isMain: boolean
) {
  if (request === '@react-native-async-storage/async-storage') {
    return { __esModule: true, default: mockAsyncStorage };
  }
  if (request === '@reading-devo/shared') {
    return loadSharedPackage();
  }
  if (request === '../lib/supabase' || request === '@/lib/supabase') {
    return { supabase: mockSupabase };
  }
  if (request === 'react-native') {
    return { Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.default } };
  }
  if (request === 'expo-linking') {
    return {
      getInitialURL: async () => null,
      addEventListener: () => ({ remove: () => undefined }),
      createURL: (p: string) => `readingdevo://${p}`,
    };
  }
  if (request === '../services/notificationService') {
    return { cancelDailyReadingReminders: async () => undefined };
  }
  if (request === '../services/fosiNotificationService') {
    return { cancelFosiReadingNotifications: async () => undefined };
  }
  if (request === '../services/fosiIconNative') {
    return { syncNativeFosiIconState: async () => null };
  }
  if (request === '../services/exportService') {
    return { cleanupExportedTempFiles: () => undefined };
  }
  return originalLoad.call(this, request, parent, isMain);
};

// Cargar módulos bajo prueba ya con los mocks activos
const networkErrors = require('../offline/networkErrors') as typeof import('../offline/networkErrors');
const offlineQueue = require('../offline/offlineQueue') as typeof import('../offline/offlineQueue');
const offlineCache = require('../offline/offlineCache') as typeof import('../offline/offlineCache');
const syncEngine = require('../offline/syncEngine') as typeof import('../offline/syncEngine');
const authContext = require('../context/AuthContext') as typeof import('../context/AuthContext');

const USER_A = 'user-a';

function makeNote(id: string, scripture: string): DevotionalNote {
  return {
    id,
    user_id: USER_A,
    note_date: '2026-04-10',
    book_code: 'PSA',
    chapter: 23,
    scripture,
    observation: 'Obs',
    application: null,
    prayer: null,
    tags: [],
    is_favorite: false,
    created_at: '2026-04-10T10:00:00.000Z',
    updated_at: '2026-04-10T10:00:00.000Z',
  };
}

function makeLog(id: string, overrides: Partial<DailyLog> = {}): DailyLog {
  return {
    id,
    user_id: USER_A,
    plan_id: null,
    plan_portion_id: null,
    book_code: 'PSA',
    chapter: 23,
    start_verse: null,
    end_verse: null,
    log_date: '2026-04-10',
    is_free_reading: true,
    created_at: '2026-04-10T10:00:00.000Z',
    ...overrides,
  };
}

function makePrayer(id: string, title: string): PrayerRequest {
  return {
    id,
    user_id: USER_A,
    title,
    details: null,
    linked_passage: null,
    is_answered: false,
    answered_at: null,
    testimony: null,
    created_at: '2026-04-10T10:00:00.000Z',
  };
}

beforeEach(() => {
  storageMap.clear();
  setItemHook = null;
  supabaseHandler = () => ({ data: null, error: null });
  networkErrors.setGlobalOnlineState(true);
});

describe('networkErrors', () => {
  it('detects global offline state and network error signatures', () => {
    assert.equal(networkErrors.getGlobalOnlineState(), true);
    assert.equal(networkErrors.isLikelyNetworkError(null), false);
    assert.equal(networkErrors.isLikelyNetworkError({ message: 'duplicate key value' }), false);
    assert.equal(networkErrors.isLikelyNetworkError({ status: 0, message: 'err' }), true);
    assert.equal(networkErrors.isLikelyNetworkError(new Error('Network request failed')), true);
    assert.equal(networkErrors.isLikelyNetworkError('Failed to fetch'), true);
    assert.equal(networkErrors.isLikelyNetworkError({ details: 'ETIMEDOUT' }), true);

    networkErrors.setGlobalOnlineState(false);
    assert.equal(networkErrors.getGlobalOnlineState(), false);
    assert.equal(networkErrors.isLikelyNetworkError({ message: 'any server msg' }), true);
  });
});

describe('extractAuthParamsFromUrl', () => {
  it('extracts hash and query auth parameters accurately', () => {
    const hashRes = authContext.extractAuthParamsFromUrl(
      'readingdevo://auth#access_token=tok_123&refresh_token=ref_456&type=signup'
    );
    assert.deepEqual(hashRes, {
      accessToken: 'tok_123',
      refreshToken: 'ref_456',
      code: null,
    });

    const queryRes = authContext.extractAuthParamsFromUrl(
      'https://app.example.com/callback?code=pkce_789&next=%2F'
    );
    assert.deepEqual(queryRes, {
      accessToken: null,
      refreshToken: null,
      code: 'pkce_789',
    });
  });

  it('handles malformed percent-encoding without throwing', () => {
    const res = authContext.extractAuthParamsFromUrl(
      'readingdevo://auth?code=ok%201#access_token=%E0%A4%A&refresh_token=ref%ZZ'
    );
    assert.equal(res.code, 'ok 1');
    assert.equal(res.accessToken, '%E0%A4%A');
    assert.equal(res.refreshToken, 'ref%ZZ');
  });
});

describe('offlineQueue and offlineCache', () => {
  it('evicts Bible reader cache on quota failure and succeeds on retry', async () => {
    storageMap.set('rd:v1:bible_reader:index', JSON.stringify([{ key: 'RVR1960:PSA:23', touchedAt: 1 }]));
    storageMap.set('rd:v1:bible_reader:ch:RVR1960:PSA:23', '{"verses":[]}');

    let attempts = 0;
    setItemHook = () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('QuotaExceededError');
      }
    };

    const notified: number[] = [];
    const unsubscribe = offlineQueue.subscribeQueueChanges((_u, q) => notified.push(q.length));
    try {
      const note = makeNote('n-quota', 'Salmo 23');
      const queue = await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
        type: 'SOAP_NOTE_CREATE',
        payload: { note },
      });

      assert.equal(queue.length, 1);
      assert.equal(attempts, 2);
      assert.equal(storageMap.has('rd:v1:bible_reader:index'), false);
      assert.equal(storageMap.has('rd:v1:bible_reader:ch:RVR1960:PSA:23'), false);
      assert.deepEqual(notified, [1]);
    } finally {
      unsubscribe();
    }
  });

  it('propagates quota error and does NOT notify listeners when setItem keeps failing', async () => {
    setItemHook = () => {
      throw new Error('QuotaExceededError');
    };

    let listenerCalls = 0;
    const unsubscribe = offlineQueue.subscribeQueueChanges(() => {
      listenerCalls += 1;
    });
    try {
      const note = makeNote('n-fail', 'Salmo 1');
      await assert.rejects(
        () =>
          offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
            type: 'SOAP_NOTE_CREATE',
            payload: { note },
          }),
        /QuotaExceededError/
      );
      assert.equal(listenerCalls, 0);
    } finally {
      unsubscribe();
    }
  });

  it('assigns a new queueId on coalesced edits so removing old queueId keeps the edit', async () => {
    const note = makeNote('n-coal', 'v1');
    const q1 = await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note },
    });
    const firstQueueId = q1[0].queueId;

    const q2 = await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_UPDATE',
      payload: {
        noteId: note.id,
        updates: { scripture: 'v2', updated_at: '2026-04-10T10:05:00.000Z' },
      },
    });
    assert.equal(q2.length, 1);
    assert.notEqual(q2[0].queueId, firstQueueId);

    const afterRemoveOld = await offlineQueue.removeQueueItem(USER_A, firstQueueId);
    assert.equal(afterRemoveOld.length, 1);
    assert.equal(afterRemoveOld[0].type, 'SOAP_NOTE_CREATE');
    if (afterRemoveOld[0].type === 'SOAP_NOTE_CREATE') {
      assert.equal(afterRemoveOld[0].payload.note.scripture, 'v2');
    }
  });

  it('discards failed queue items and removes their optimistic records from offlineCache', async () => {
    const failedLog = makeLog('log-failed');
    const keptLog = makeLog('log-kept', { chapter: 24 });
    const failedNote = makeNote('note-failed', 'Fail');
    const failedPrayer = makePrayer('prayer-failed', 'Peticion');

    await offlineCache.writeCachedDailyLogs(USER_A, [failedLog, keptLog]);
    await offlineCache.writeCachedDevotionalNotes(USER_A, [failedNote]);
    await offlineCache.writeCachedPrayerRequests(USER_A, [failedPrayer]);

    const q1 = await offlineQueue.enqueueOfflineMutation(USER_A, failedLog.id, {
      type: 'DAILY_LOG_CREATE_FREE',
      payload: { log: failedLog },
    });
    const q2 = await offlineQueue.enqueueOfflineMutation(USER_A, failedNote.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note: failedNote },
    });
    const q3 = await offlineQueue.enqueueOfflineMutation(USER_A, failedPrayer.id, {
      type: 'PRAYER_CREATE',
      payload: { prayer: failedPrayer },
    });

    await offlineQueue.updateQueueItem(USER_A, q1[0].queueId, { status: 'failed', attempts: 3 });
    await offlineQueue.updateQueueItem(USER_A, q2[1].queueId, { status: 'failed', attempts: 3 });
    await offlineQueue.updateQueueItem(USER_A, q3[2].queueId, { status: 'failed', attempts: 3 });

    const discarded = await offlineQueue.discardFailedQueueItems(USER_A);
    assert.equal(discarded.length, 3);

    await offlineCache.removeCachedOptimisticItems(USER_A, discarded);

    assert.deepEqual(
      (await offlineCache.readCachedDailyLogs(USER_A)).map((l) => l.id),
      ['log-kept']
    );
    assert.deepEqual(await offlineCache.readCachedDevotionalNotes(USER_A), []);
    assert.deepEqual(await offlineCache.readCachedPrayerRequests(USER_A), []);
  });

  it('serializes clearUserOfflineData behind in-flight cache writes without leaving residual data', async () => {
    let releaseSlowWrite!: () => void;
    const slowWriteGate = new Promise<void>((resolve) => {
      releaseSlowWrite = resolve;
    });

    let blockedOnce = false;
    setItemHook = async (key) => {
      if (!blockedOnce && key.endsWith(':daily_logs')) {
        blockedOnce = true;
        await slowWriteGate;
      }
    };

    const writePromise = offlineCache.mergeCachedDailyLogs(USER_A, [makeLog('log-inflight')]);
    // Esperar a que mergeCachedDailyLogs entre en setItemHook
    await new Promise((resolve) => setTimeout(resolve, 10));

    const clearPromise = offlineCache.clearUserOfflineData(USER_A);
    releaseSlowWrite();

    await Promise.all([writePromise, clearPromise]);
    assert.deepEqual(await offlineCache.readCachedDailyLogs(USER_A), []);
  });
});

describe('syncEngine', () => {
  it('does NOT drop a newer edit coalesced while CREATE is in flight', async () => {
    const note = makeNote('note-edit-race', 'v1');
    await offlineCache.mergeCachedDevotionalNotes(USER_A, [note]);
    await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note },
    });

    const syncedScriptures: string[] = [];
    let firstCallGate!: () => void;
    let firstCallStarted!: () => void;
    const firstCallStartedPromise = new Promise<void>((r) => {
      firstCallStarted = r;
    });
    const firstCallGatePromise = new Promise<void>((r) => {
      firstCallGate = r;
    });

    let callCount = 0;
    supabaseHandler = async (query) => {
      if (query.table === 'devotional_notes' && query.op === 'upsert') {
        callCount += 1;
        const payload = query.payload as { scripture: string };
        syncedScriptures.push(payload.scripture);
        if (callCount === 1) {
          firstCallStarted();
          await firstCallGatePromise;
        }
        return { data: { ...note, scripture: payload.scripture }, error: null };
      }
      return { data: null, error: null };
    };

    const syncPromise = syncEngine.syncUserQueue(USER_A);
    await firstCallStartedPromise;

    // El usuario edita la misma nota mientras el primer upsert ("v1") sigue en vuelo
    await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_UPDATE',
      payload: {
        noteId: note.id,
        updates: { scripture: 'v2', updated_at: '2026-04-10T10:10:00.000Z' },
      },
    });
    firstCallGate();

    const result = await syncPromise;
    assert.equal(result.remainingCount, 0);
    assert.deepEqual(syncedScriptures, ['v1', 'v2']);

    const cachedNotes = await offlineCache.readCachedDevotionalNotes(USER_A);
    assert.equal(cachedNotes.length, 1);
    assert.equal(cachedNotes[0].scripture, 'v2');
  });

  it('sends DELETE if an offline-created item is deleted while its CREATE is in flight', async () => {
    const note = makeNote('note-del-race', 'borrable');
    await offlineCache.mergeCachedDevotionalNotes(USER_A, [note]);
    await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note },
    });

    const ops: string[] = [];
    let releaseCreate!: () => void;
    let createStarted!: () => void;
    const createStartedPromise = new Promise<void>((r) => {
      createStarted = r;
    });
    const createGatePromise = new Promise<void>((r) => {
      releaseCreate = r;
    });

    supabaseHandler = async (query) => {
      if (query.table === 'devotional_notes') {
        ops.push(query.op);
        if (query.op === 'upsert') {
          createStarted();
          await createGatePromise;
          return { data: note, error: null };
        }
        if (query.op === 'delete') {
          return { data: null, error: null };
        }
      }
      return { data: null, error: null };
    };

    const syncPromise = syncEngine.syncUserQueue(USER_A);
    await createStartedPromise;

    await offlineCache.removeCachedDevotionalNote(USER_A, note.id);
    await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_DELETE',
      payload: { noteId: note.id },
    });
    releaseCreate();

    const result = await syncPromise;
    assert.equal(result.remainingCount, 0);
    assert.deepEqual(ops, ['upsert', 'delete']);
    assert.deepEqual(await offlineCache.readCachedDevotionalNotes(USER_A), []);
  });

  it('cancelUserSync prevents post-logout cache write-back', async () => {
    const note = makeNote('note-logout', 'privada');
    await offlineQueue.enqueueOfflineMutation(USER_A, note.id, {
      type: 'SOAP_NOTE_CREATE',
      payload: { note },
    });

    let releaseUpsert!: () => void;
    let upsertStarted!: () => void;
    const upsertStartedPromise = new Promise<void>((r) => {
      upsertStarted = r;
    });
    const upsertGate = new Promise<void>((r) => {
      releaseUpsert = r;
    });

    supabaseHandler = async (query) => {
      if (query.table === 'devotional_notes' && query.op === 'upsert') {
        upsertStarted();
        await upsertGate;
        return { data: note, error: null };
      }
      return { data: null, error: null };
    };

    const syncPromise = syncEngine.syncUserQueue(USER_A);
    await upsertStartedPromise;

    // Simular cierre de sesión mientras la respuesta de Supabase todavía no llega
    syncEngine.cancelUserSync(USER_A);
    await offlineCache.clearUserOfflineData(USER_A);

    releaseUpsert();
    await syncPromise;

    assert.deepEqual(await offlineCache.readCachedDevotionalNotes(USER_A), []);
    assert.equal(await offlineCache.readLastSyncedAt(USER_A), null);
  });

  it('propagates Supabase errors when advancing plan enrollment fails', async () => {
    const portion: PlanPortion = {
      id: 'portion-1',
      plan_day_id: 'day-1',
      book_code: 'PSA',
      start_chapter: 1,
      end_chapter: 1,
      start_verse: null,
      end_verse: null,
    };
    const planLog = makeLog('plan-log-1', {
      plan_id: 'plan-1',
      plan_portion_id: portion.id,
      book_code: 'PSA',
      chapter: 1,
      is_free_reading: false,
    });
    const enrollment: UserReadingPlan = {
      id: 'enroll-1',
      user_id: USER_A,
      plan_id: 'plan-1',
      started_at: '2026-04-01',
      current_day: 1,
      is_active: true,
      completed_at: null,
    };

    await offlineQueue.enqueueOfflineMutation(USER_A, planLog.id, {
      type: 'DAILY_LOG_CREATE_PLAN',
      payload: {
        log: planLog,
        enrollmentId: enrollment.id,
        planTotalDays: 7,
        enrollmentCurrentDay: 1,
        enrollmentStartedAt: '2026-04-01',
        currentDayPortions: [portion],
        completedKeysBefore: [],
      },
    });

    supabaseHandler = async (query) => {
      if (query.table === 'daily_logs' && query.op === 'select') {
        // 1ra consulta: comprobar duplicado -> vacío; consultas posteriores de progreso -> log ya insertado
        const isLimitOne = query.filters.some((f) => f.method === 'limit');
        if (isLimitOne) {
          return { data: [], error: null };
        }
        return { data: [{ plan_portion_id: portion.id, chapter: 1 }], error: null };
      }
      if (query.table === 'daily_logs' && query.op === 'upsert') {
        return { data: planLog, error: null };
      }
      if (query.table === 'user_reading_plans' && query.op === 'select') {
        return { data: enrollment, error: null };
      }
      if (query.table === 'plan_days' && query.op === 'select') {
        return {
          data: [
            {
              day_number: 2,
              plan_portions: [{ ...portion, id: 'portion-2', start_chapter: 2, end_chapter: 2 }],
            },
          ],
          error: null,
        };
      }
      if (query.table === 'user_reading_plans' && query.op === 'update') {
        return { data: null, error: { message: 'RLS policy violation on user_reading_plans' } };
      }
      return { data: null, error: null };
    };

    const result = await syncEngine.syncUserQueue(USER_A);
    assert.equal(result.syncedCount, 0);
    assert.equal(result.remainingCount, 1);
    assert.match(result.lastError ?? '', /RLS policy violation/);

    const remainingQueue = await offlineQueue.readOfflineQueue(USER_A);
    assert.equal(remainingQueue.length, 1);
    assert.equal(remainingQueue[0].attempts, 1);
    assert.match(remainingQueue[0].lastError ?? '', /RLS policy violation/);
  });
});
