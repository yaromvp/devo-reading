import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';
import * as Network from 'expo-network';
import { collectPendingEntityIds, type OfflineQueueItem } from '@reading-devo/shared';
import { useAuth } from './AuthContext';
import { setGlobalOnlineState } from '../offline/networkErrors';
import { readLastSyncedAt, removeCachedOptimisticItems } from '../offline/offlineCache';
import {
  discardFailedQueueItems,
  readOfflineQueue,
  resetFailedQueueItems,
  subscribeQueueChanges,
} from '../offline/offlineQueue';
import { syncUserQueue, type SyncRunResult } from '../offline/syncEngine';

interface OfflineContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  queue: OfflineQueueItem[];
  pendingCount: number;
  failedCount: number;
  pendingEntityIds: ReadonlySet<string>;
  lastSyncedAt: string | null;
  lastSyncMessage: string | null;
  syncError: string | null;
  syncVersion: number;
  triggerSync: (options?: { silent?: boolean }) => Promise<SyncRunResult | null>;
  retryFailedItems: () => Promise<void>;
  discardFailedItems: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | undefined>(undefined);

function computeIsOnline(state: Network.NetworkState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { user, refreshProfile } = useAuth();
  const userId = user?.id ?? null;

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    const initialOnline =
      Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
    setGlobalOnlineState(initialOnline);
    return initialOnline;
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [queue, setQueue] = useState<OfflineQueueItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);

  const prevOnlineRef = useRef<boolean>(isOnline);
  const isOnlineRef = useRef<boolean>(isOnline);
  const queueRef = useRef<OfflineQueueItem[]>(queue);
  const userIdRef = useRef<string | null>(userId);
  const clearBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  isOnlineRef.current = isOnline;
  queueRef.current = queue;
  userIdRef.current = userId;

  const updateOnlineStatus = useCallback((nextOnline: boolean) => {
    isOnlineRef.current = nextOnline;
    setGlobalOnlineState(nextOnline);
    setIsOnline(nextOnline);
  }, []);

  const scheduleClearSyncMessage = useCallback(() => {
    if (clearBannerTimerRef.current) {
      clearTimeout(clearBannerTimerRef.current);
    }
    clearBannerTimerRef.current = setTimeout(() => {
      setLastSyncMessage(null);
    }, 3500);
  }, []);

  const triggerSync = useCallback(
    async (options?: { silent?: boolean }): Promise<SyncRunResult | null> => {
      if (!userId) return null;

      setIsSyncing(true);
      setSyncError(null);
      try {
        const result = await syncUserQueue(userId);
        if (userIdRef.current !== userId) return null;

        const latestQueue = await readOfflineQueue(userId);
        if (userIdRef.current !== userId) return null;
        setQueue(latestQueue);

        const syncedAt = await readLastSyncedAt(userId);
        if (userIdRef.current !== userId) return null;
        setLastSyncedAt(syncedAt);

        if (result.syncedCount > 0) {
          setSyncVersion((prev) => prev + 1);
          void refreshProfile();
          setLastSyncMessage(
            result.syncedCount === 1
              ? '1 cambio sincronizado en la nube.'
              : `${result.syncedCount} cambios sincronizados en la nube.`
          );
          scheduleClearSyncMessage();
        } else if (!options?.silent && result.abortedOffline) {
          setSyncError('Sin conexión a internet. Tus cambios permanecen guardados en este dispositivo.');
        } else if ((result.failedCount > 0 || result.remainingCount > 0) && result.lastError) {
          setSyncError(result.lastError);
        }

        return result;
      } finally {
        if (userIdRef.current === userId) {
          setIsSyncing(false);
        }
      }
    },
    [refreshProfile, scheduleClearSyncMessage, userId]
  );

  const triggerSyncRef = useRef(triggerSync);
  triggerSyncRef.current = triggerSync;

  // Monitoreo de conectividad (expo-network + eventos web online/offline + AppState)
  useEffect(() => {
    let mounted = true;

    const checkNetwork = async () => {
      try {
        const state = await Network.getNetworkStateAsync();
        if (!mounted) return;
        updateOnlineStatus(computeIsOnline(state));
      } catch {
        // Mantener estado actual si la plataforma falla al consultar
      }
    };

    void checkNetwork();

    const networkSub = Network.addNetworkStateListener((state) => {
      if (!mounted) return;
      updateOnlineStatus(computeIsOnline(state));
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkNetwork().then(() => {
          if (
            userIdRef.current &&
            isOnlineRef.current &&
            queueRef.current.some((item) => item.status === 'pending')
          ) {
            void triggerSyncRef.current({ silent: true });
          }
        });
      }
    });

    let cleanupWeb: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOnline = () => updateOnlineStatus(true);
      const handleOffline = () => updateOnlineStatus(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      cleanupWeb = () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      mounted = false;
      networkSub.remove();
      appStateSub.remove();
      cleanupWeb?.();
      if (clearBannerTimerRef.current) {
        clearTimeout(clearBannerTimerRef.current);
      }
    };
  }, [updateOnlineStatus]);

  // Cargar cola y última sincronización al cambiar de usuario
  useEffect(() => {
    if (!userId) {
      setIsSyncing(false);
      setQueue([]);
      setLastSyncedAt(null);
      setLastSyncMessage(null);
      setSyncError(null);
      return;
    }

    let cancelled = false;

    const hydrate = async () => {
      const [storedQueue, storedSyncedAt] = await Promise.all([
        readOfflineQueue(userId),
        readLastSyncedAt(userId),
      ]);
      if (cancelled) return;
      setQueue(storedQueue);
      setLastSyncedAt(storedSyncedAt);

      if (isOnlineRef.current && storedQueue.some((item) => item.status === 'pending')) {
        void triggerSyncRef.current({ silent: true });
      }
    };

    void hydrate();

    const unsubscribe = subscribeQueueChanges((changedUserId, nextQueue) => {
      if (changedUserId === userId) {
        setQueue(nextQueue);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId]);

  // Auto-sincronizar en cuanto vuelve la conexión
  useEffect(() => {
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    const hasPending = queueRef.current.some((item) => item.status === 'pending');
    if (isOnline && userId && (wasOffline || hasPending)) {
      if (hasPending) {
        void triggerSyncRef.current({ silent: true });
      } else if (wasOffline) {
        // Incluso sin cola pendiente, notificar a las pantallas para refrescar datos frescos
        setSyncVersion((prev) => prev + 1);
      }
    }
  }, [isOnline, userId]);

  const retryFailedItems = useCallback(async () => {
    if (!userId) return;
    await resetFailedQueueItems(userId);
    await triggerSync({ silent: false });
  }, [triggerSync, userId]);

  const discardFailedItems = useCallback(async () => {
    if (!userId) return;
    const discarded = await discardFailedQueueItems(userId);
    if (discarded.length > 0) {
      await removeCachedOptimisticItems(userId, discarded);
      setSyncVersion((prev) => prev + 1);
    }
    setSyncError(null);
  }, [userId]);

  const pendingCount = useMemo(
    () => queue.filter((item) => item.status === 'pending').length,
    [queue]
  );

  // Reintentar con backoff si hay mutaciones pendientes mientras el dispositivo reporta `isOnline`
  // (p. ej. fallo transitorio de Wi-Fi donde `isOnline` nunca cambió de false a true).
  const retryAttemptRef = useRef(0);
  useEffect(() => {
    if (!isOnline || !userId || pendingCount === 0) {
      retryAttemptRef.current = 0;
      return;
    }
    if (isSyncing) return;

    const delayMs = Math.min(60_000, 5_000 * Math.pow(2, Math.min(retryAttemptRef.current, 4)));
    const timer = setTimeout(() => {
      retryAttemptRef.current += 1;
      void triggerSyncRef.current({ silent: true });
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [isOnline, isSyncing, pendingCount, userId]);

  const failedCount = useMemo(
    () => queue.filter((item) => item.status === 'failed').length,
    [queue]
  );

  const pendingEntityIds = useMemo<ReadonlySet<string>>(
    () => collectPendingEntityIds(queue, userId ?? undefined),
    [queue, userId]
  );

  const value = useMemo<OfflineContextValue>(
    () => ({
      isOnline,
      isSyncing,
      queue,
      pendingCount,
      failedCount,
      pendingEntityIds,
      lastSyncedAt,
      lastSyncMessage,
      syncError,
      syncVersion,
      triggerSync,
      retryFailedItems,
      discardFailedItems,
    }),
    [
      isOnline,
      isSyncing,
      queue,
      pendingCount,
      failedCount,
      pendingEntityIds,
      lastSyncedAt,
      lastSyncMessage,
      syncError,
      syncVersion,
      triggerSync,
      retryFailedItems,
      discardFailedItems,
    ]
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    throw new Error('useOffline debe utilizarse dentro de un OfflineProvider.');
  }
  return ctx;
}
