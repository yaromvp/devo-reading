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
import { AppState } from 'react-native';
import {
  applyPendingDailyLogMutations,
  getLocalDateString,
  getMascotMoodMeta,
  getNextMascotTransitionDate,
  hasReadingForDate,
  resolveMascotMoodAtDate,
  type MascotMood,
  type MascotMoodMeta,
} from '@reading-devo/shared';
import { useAuth } from '@/context/AuthContext';
import {
  readCachedDailyLogs,
  subscribeDailyLogsCacheChanged,
} from '@/offline/offlineCache';
import { readOfflineQueue } from '@/offline/offlineQueue';
import {
  applyManualMascotIcon,
  getDynamicIconEnabled,
  getMascotIconRuntimeInfo,
  setDynamicIconEnabled,
  syncMascotIconWithDevice,
} from '@/services/mascotIconService';
import { fetchDailyLogsByDate } from '@/services/readingService';

interface MascotContextValue {
  mood: MascotMood;
  moodMeta: MascotMoodMeta;
  hasReadToday: boolean;
  initialized: boolean;
  todayIso: string;
  dynamicIconEnabled: boolean;
  iconSupported: boolean;
  autoBackgroundSupported: boolean;
  currentDeviceIcon: MascotMood | null;
  updatingIcon: boolean;
  refreshMascot: (options?: { remote?: boolean }) => Promise<void>;
  toggleDynamicIcon: (enabled: boolean) => Promise<void>;
  applyManualIcon: (targetMood: MascotMood) => Promise<{ ok: boolean; error: string | null }>;
}

const MascotContext = createContext<MascotContextValue | undefined>(undefined);

export function MascotProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [now, setNow] = useState<Date>(() => new Date());
  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const [hasReadToday, setHasReadToday] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [dynamicIconEnabled, setDynamicIconEnabledState] = useState(true);
  const [prefLoaded, setPrefLoaded] = useState(false);
  const [iconSupported, setIconSupported] = useState(false);
  const [autoBackgroundSupported, setAutoBackgroundSupported] = useState(false);
  const [currentDeviceIcon, setCurrentDeviceIcon] = useState<MascotMood | null>(null);
  const [updatingIcon, setUpdatingIcon] = useState(false);

  const checkSeqRef = useRef(0);

  const mood = useMemo(
    () => resolveMascotMoodAtDate(now, hasReadToday),
    [now, hasReadToday]
  );
  const moodMeta = useMemo(() => getMascotMoodMeta(mood), [mood]);

  const refreshRuntimeInfo = useCallback(async () => {
    const info = await getMascotIconRuntimeInfo();
    setIconSupported(info.supported);
    setAutoBackgroundSupported(info.autoBackgroundSupported);
    setCurrentDeviceIcon(info.currentDeviceIcon);
  }, []);

  // Cargar preferencia de ícono dinámico y capacidades nativas al montar
  useEffect(() => {
    let active = true;
    Promise.all([getDynamicIconEnabled(), getMascotIconRuntimeInfo()])
      .then(([enabled, runtime]) => {
        if (!active) return;
        setDynamicIconEnabledState(enabled);
        setIconSupported(runtime.supported);
        setAutoBackgroundSupported(runtime.autoBackgroundSupported);
        setCurrentDeviceIcon(runtime.currentDeviceIcon);
        setPrefLoaded(true);
      })
      .catch(() => {
        if (active) setPrefLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const readLocalTodayStatus = useCallback(async (uid: string, dateIso: string): Promise<boolean> => {
    const [cached, queue] = await Promise.all([
      readCachedDailyLogs(uid),
      readOfflineQueue(uid),
    ]);
    const overlaid = applyPendingDailyLogMutations(cached, queue, uid);
    return hasReadingForDate(overlaid, dateIso);
  }, []);

  const refreshMascot = useCallback(
    async (options?: { remote?: boolean }) => {
      const freshNow = new Date();
      const freshToday = getLocalDateString(freshNow);
      setNow(freshNow);
      setTodayIso(freshToday);

      if (!userId) {
        setHasReadToday(false);
        setInitialized(true);
        return;
      }

      const seq = ++checkSeqRef.current;

      // 1. Lectura inmediata desde caché local + cola offline (0 latencia)
      try {
        const localHasRead = await readLocalTodayStatus(userId, freshToday);
        if (seq !== checkSeqRef.current) return;
        setHasReadToday(localHasRead);
        setInitialized(true);
      } catch {
        if (seq === checkSeqRef.current) setInitialized(true);
      }

      // 2. Reconciliación remota opcional (arranque / retorno a primer plano)
      if (options?.remote) {
        try {
          const remoteRes = await fetchDailyLogsByDate(userId, freshToday);
          if (seq !== checkSeqRef.current) return;
          if (!remoteRes.error) {
            setHasReadToday(hasReadingForDate(remoteRes.data, freshToday));
          }
        } catch {
          // Mantener último estado local
        }
      }
    },
    [readLocalTodayStatus, userId]
  );

  // Reconciliar al iniciar sesión o cambiar de usuario
  useEffect(() => {
    void refreshMascot({ remote: true });
  }, [refreshMascot]);

  // Reaccionar instantáneamente a cualquier alta o borrado de `daily_logs` en toda la app
  useEffect(() => {
    if (!userId) return;
    return subscribeDailyLogsCacheChanged((changedUserId) => {
      if (changedUserId !== userId) return;
      void refreshMascot({ remote: false });
    });
  }, [refreshMascot, userId]);

  // Reconciliar al volver a primer plano (cubre cambio de día o lectura desde otro dispositivo)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshMascot({ remote: true });
        void refreshRuntimeInfo();
      }
    });
    return () => {
      sub.remove();
    };
  }, [refreshMascot, refreshRuntimeInfo]);

  // Temporizador exacto hacia la próxima frontera horaria local (13:00, 18:00, 21:00, 00:00)
  useEffect(() => {
    const current = new Date();
    const nextBoundary = getNextMascotTransitionDate(current);
    const delayMs = Math.max(1_000, nextBoundary.getTime() - current.getTime() + 1_000);

    const timer = setTimeout(() => {
      void refreshMascot({ remote: false });
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [now, refreshMascot]);

  // Sincronizar estado con el módulo nativo Android (SharedPreferences + AlarmManager/WorkManager)
  useEffect(() => {
    if (!prefLoaded) return;
    let active = true;

    const effectiveHasRead = Boolean(userId) && hasReadToday;
    const effectiveDynamic = Boolean(userId) && dynamicIconEnabled;

    syncMascotIconWithDevice({
      hasReadToday: effectiveHasRead,
      todayIso,
      dynamicEnabled: effectiveDynamic,
    })
      .then((result) => {
        if (!active) return;
        if (result.ok && result.resolvedIcon) {
          setCurrentDeviceIcon(result.resolvedIcon);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [dynamicIconEnabled, hasReadToday, mood, prefLoaded, todayIso, userId]);

  const toggleDynamicIcon = useCallback(
    async (enabled: boolean) => {
      setUpdatingIcon(true);
      setDynamicIconEnabledState(enabled);
      await setDynamicIconEnabled(enabled);
      try {
        const res = await syncMascotIconWithDevice({
          hasReadToday: Boolean(userId) && hasReadToday,
          todayIso,
          dynamicEnabled: Boolean(userId) && enabled,
        });
        if (res.ok && res.resolvedIcon) {
          setCurrentDeviceIcon(res.resolvedIcon);
        }
      } finally {
        setUpdatingIcon(false);
      }
    },
    [hasReadToday, todayIso, userId]
  );

  const applyManualIcon = useCallback(
    async (targetMood: MascotMood): Promise<{ ok: boolean; error: string | null }> => {
      setUpdatingIcon(true);
      try {
        const res = await applyManualMascotIcon(targetMood);
        if (res.ok) {
          setCurrentDeviceIcon(targetMood);
        }
        return res;
      } finally {
        setUpdatingIcon(false);
      }
    },
    []
  );

  const value = useMemo<MascotContextValue>(
    () => ({
      mood,
      moodMeta,
      hasReadToday,
      initialized,
      todayIso,
      dynamicIconEnabled,
      iconSupported,
      autoBackgroundSupported,
      currentDeviceIcon,
      updatingIcon,
      refreshMascot,
      toggleDynamicIcon,
      applyManualIcon,
    }),
    [
      applyManualIcon,
      autoBackgroundSupported,
      currentDeviceIcon,
      dynamicIconEnabled,
      hasReadToday,
      iconSupported,
      initialized,
      mood,
      moodMeta,
      refreshMascot,
      todayIso,
      toggleDynamicIcon,
      updatingIcon,
    ]
  );

  return <MascotContext.Provider value={value}>{children}</MascotContext.Provider>;
}

export function useMascot(): MascotContextValue {
  const ctx = useContext(MascotContext);
  if (!ctx) {
    throw new Error('useMascot debe usarse dentro de MascotProvider.');
  }
  return ctx;
}
