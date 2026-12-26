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
  calculateActiveStreakStatus,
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
import { fetchUserReadingDatesForStreak } from '@/services/calendarService';
import {
  getFosiNotificationRuntimeInfo,
  getFosiNotificationsEnabled,
  reconcileFosiNotifications,
  sendTestFosiNotification,
  setFosiNotificationsEnabled,
  type FosiNotificationSyncResult,
} from '@/services/fosiNotificationService';
import {
  applyManualMascotIcon,
  getDynamicIconEnabled,
  getMascotIconRuntimeInfo,
  setDynamicIconEnabled,
  syncMascotIconWithDevice,
} from '@/services/mascotIconService';
import type { ReminderPermissionState } from '@/services/notificationService';
import { fetchDailyLogsByDate } from '@/services/readingService';

interface MascotContextValue {
  mood: MascotMood;
  moodMeta: MascotMoodMeta;
  hasReadToday: boolean;
  currentStreak: number;
  initialized: boolean;
  todayIso: string;
  dynamicIconEnabled: boolean;
  iconSupported: boolean;
  autoBackgroundSupported: boolean;
  currentDeviceIcon: MascotMood | null;
  updatingIcon: boolean;
  notificationsEnabled: boolean;
  notificationsSupported: boolean;
  notificationPermissionState: ReminderPermissionState;
  updatingNotifications: boolean;
  refreshMascot: (options?: { remote?: boolean }) => Promise<void>;
  toggleDynamicIcon: (enabled: boolean) => Promise<void>;
  applyManualIcon: (targetMood: MascotMood) => Promise<{ ok: boolean; error: string | null }>;
  toggleFosiNotifications: (enabled: boolean) => Promise<FosiNotificationSyncResult>;
  sendTestFosiNudge: () => Promise<FosiNotificationSyncResult>;
}

const MascotContext = createContext<MascotContextValue | undefined>(undefined);

export function MascotProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [now, setNow] = useState<Date>(() => new Date());
  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const [hasReadToday, setHasReadToday] = useState(false);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [initialized, setInitialized] = useState(false);

  const [dynamicIconEnabled, setDynamicIconEnabledState] = useState(true);
  const [prefLoaded, setPrefLoaded] = useState(false);
  const [iconSupported, setIconSupported] = useState(false);
  const [autoBackgroundSupported, setAutoBackgroundSupported] = useState(false);
  const [currentDeviceIcon, setCurrentDeviceIcon] = useState<MascotMood | null>(null);
  const [updatingIcon, setUpdatingIcon] = useState(false);

  const [notificationsEnabled, setNotificationsEnabledState] = useState(true);
  const [notificationsSupported, setNotificationsSupported] = useState(false);
  const [notificationPermissionState, setNotificationPermissionState] =
    useState<ReminderPermissionState>('undetermined');
  const [updatingNotifications, setUpdatingNotifications] = useState(false);

  const checkSeqRef = useRef(0);
  const initializedForUserIdRef = useRef<string | null>(null);
  const skipNextIconEffectRef = useRef(false);
  const skipNextNotifEffectRef = useRef(false);

  const mood = useMemo(
    () => resolveMascotMoodAtDate(now, hasReadToday),
    [now, hasReadToday]
  );
  const moodMeta = useMemo(() => getMascotMoodMeta(mood), [mood]);

  const refreshRuntimeInfo = useCallback(async () => {
    const [iconRuntime, notifRuntime] = await Promise.all([
      getMascotIconRuntimeInfo(),
      getFosiNotificationRuntimeInfo(),
    ]);
    setIconSupported(iconRuntime.supported);
    setAutoBackgroundSupported(iconRuntime.autoBackgroundSupported);
    setCurrentDeviceIcon(iconRuntime.currentDeviceIcon);
    setNotificationsSupported(notifRuntime.supported);
    setNotificationPermissionState(notifRuntime.permissionState);
  }, []);

  // Cargar preferencias y capacidades nativas al montar
  useEffect(() => {
    let active = true;
    Promise.all([
      getDynamicIconEnabled(),
      getMascotIconRuntimeInfo(),
      getFosiNotificationsEnabled(),
      getFosiNotificationRuntimeInfo(),
    ])
      .then(([iconEnabled, iconRuntime, notifEnabled, notifRuntime]) => {
        if (!active) return;
        setDynamicIconEnabledState(iconEnabled);
        setIconSupported(iconRuntime.supported);
        setAutoBackgroundSupported(iconRuntime.autoBackgroundSupported);
        setCurrentDeviceIcon(iconRuntime.currentDeviceIcon);
        setNotificationsEnabledState(notifEnabled);
        setNotificationsSupported(notifRuntime.supported);
        setNotificationPermissionState(notifRuntime.permissionState);
        setPrefLoaded(true);
      })
      .catch(() => {
        if (active) setPrefLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const readLocalReadingState = useCallback(
    async (uid: string, dateIso: string): Promise<{ hasRead: boolean; streak: number }> => {
      const [cached, queue] = await Promise.all([
        readCachedDailyLogs(uid),
        readOfflineQueue(uid),
      ]);
      const overlaid = applyPendingDailyLogMutations(cached, queue, uid);
      const hasRead = hasReadingForDate(overlaid, dateIso);
      const streakStatus = calculateActiveStreakStatus(
        overlaid.map((row) => row.log_date),
        dateIso
      );
      return { hasRead, streak: streakStatus.currentStreak };
    },
    []
  );

  const refreshMascot = useCallback(
    async (options?: { remote?: boolean }) => {
      const freshNow = new Date();
      const freshToday = getLocalDateString(freshNow);
      setNow(freshNow);
      setTodayIso(freshToday);

      if (!userId) {
        initializedForUserIdRef.current = null;
        setHasReadToday(false);
        setCurrentStreak(0);
        setInitialized(true);
        return;
      }

      const seq = ++checkSeqRef.current;

      // 1. Lectura inmediata desde caché local + cola offline (0 latencia)
      try {
        const localState = await readLocalReadingState(userId, freshToday);
        if (seq !== checkSeqRef.current) return;
        initializedForUserIdRef.current = userId;
        setHasReadToday(localState.hasRead);
        setCurrentStreak(localState.streak);
        setInitialized(true);
      } catch {
        if (seq === checkSeqRef.current) {
          initializedForUserIdRef.current = userId;
          setInitialized(true);
        }
      }

      // 2. Reconciliación remota opcional (arranque / retorno a primer plano)
      if (options?.remote) {
        try {
          const [todayRes, streakRes] = await Promise.allSettled([
            fetchDailyLogsByDate(userId, freshToday),
            fetchUserReadingDatesForStreak(userId),
          ]);
          if (seq !== checkSeqRef.current) return;

          if (todayRes.status === 'fulfilled' && !todayRes.value.error) {
            setHasReadToday(hasReadingForDate(todayRes.value.data, freshToday));
          }
          if (streakRes.status === 'fulfilled' && !streakRes.value.error) {
            const streakStatus = calculateActiveStreakStatus(
              streakRes.value.dates,
              freshToday
            );
            setCurrentStreak(streakStatus.currentStreak);
          }
        } catch {
          // Mantener último estado local
        }
      }
    },
    [readLocalReadingState, userId]
  );

  // Reconciliar al iniciar sesión o cambiar de usuario (resetea `initialized` para evitar
  // sincronizar con estado stale del usuario anterior o valores iniciales false/0)
  useEffect(() => {
    if (userId && initializedForUserIdRef.current !== userId) {
      setInitialized(false);
    }
    void refreshMascot({ remote: true });
  }, [refreshMascot, userId]);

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

  // Temporizador acotado (máx. 30 min) hacia la próxima frontera horaria local (evita long-timer warning Android)
  useEffect(() => {
    const current = new Date();
    const nextBoundary = getNextMascotTransitionDate(current);
    const rawDelayMs = Math.max(1_000, nextBoundary.getTime() - current.getTime() + 1_000);
    const MAX_SAFE_TIMER_MS = 30 * 60 * 1000;
    const delayMs = Math.min(rawDelayMs, MAX_SAFE_TIMER_MS);

    const timer = setTimeout(() => {
      void refreshMascot({ remote: false });
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [now, refreshMascot]);

  // Sincronizar estado con el módulo nativo Android (SharedPreferences + AlarmManager/WorkManager)
  useEffect(() => {
    if (!prefLoaded || !initialized) return;
    if (userId && initializedForUserIdRef.current !== userId) return;
    if (skipNextIconEffectRef.current) {
      skipNextIconEffectRef.current = false;
      return;
    }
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
  }, [dynamicIconEnabled, hasReadToday, initialized, mood, prefLoaded, todayIso, userId]);

  // Reconciliar silenciosamente las notificaciones locales deslizantes de Fósi (sin pedir permisos automáticamente)
  useEffect(() => {
    if (!prefLoaded || !initialized) return;
    if (userId && initializedForUserIdRef.current !== userId) return;
    if (skipNextNotifEffectRef.current) {
      skipNextNotifEffectRef.current = false;
      return;
    }
    let active = true;

    const shouldSchedule = Boolean(userId) && notificationsEnabled;

    reconcileFosiNotifications({
      enabled: shouldSchedule,
      hasReadToday: Boolean(userId) && hasReadToday,
      currentStreak: Boolean(userId) ? currentStreak : 0,
      promptForPermission: false,
    })
      .then((result) => {
        if (!active) return;
        setNotificationPermissionState(result.permissionState);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [
    currentStreak,
    hasReadToday,
    initialized,
    notificationsEnabled,
    prefLoaded,
    todayIso,
    userId,
  ]);

  const toggleDynamicIcon = useCallback(
    async (enabled: boolean) => {
      setUpdatingIcon(true);
      skipNextIconEffectRef.current = true;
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

  const toggleFosiNotifications = useCallback(
    async (enabled: boolean): Promise<FosiNotificationSyncResult> => {
      setUpdatingNotifications(true);
      try {
        await setFosiNotificationsEnabled(enabled);
        skipNextNotifEffectRef.current = true;
        setNotificationsEnabledState(enabled);

        const result = await reconcileFosiNotifications({
          enabled: Boolean(userId) && enabled,
          hasReadToday: Boolean(userId) && hasReadToday,
          currentStreak: Boolean(userId) ? currentStreak : 0,
          promptForPermission: enabled,
        });
        setNotificationPermissionState(result.permissionState);
        return result;
      } finally {
        setUpdatingNotifications(false);
      }
    },
    [currentStreak, hasReadToday, userId]
  );

  const sendTestFosiNudge = useCallback(async (): Promise<FosiNotificationSyncResult> => {
    setUpdatingNotifications(true);
    try {
      const result = await sendTestFosiNotification(mood, currentStreak);
      setNotificationPermissionState(result.permissionState);
      return result;
    } finally {
      setUpdatingNotifications(false);
    }
  }, [currentStreak, mood]);

  const value = useMemo<MascotContextValue>(
    () => ({
      mood,
      moodMeta,
      hasReadToday,
      currentStreak,
      initialized,
      todayIso,
      dynamicIconEnabled,
      iconSupported,
      autoBackgroundSupported,
      currentDeviceIcon,
      updatingIcon,
      notificationsEnabled,
      notificationsSupported,
      notificationPermissionState,
      updatingNotifications,
      refreshMascot,
      toggleDynamicIcon,
      applyManualIcon,
      toggleFosiNotifications,
      sendTestFosiNudge,
    }),
    [
      applyManualIcon,
      autoBackgroundSupported,
      currentDeviceIcon,
      currentStreak,
      dynamicIconEnabled,
      hasReadToday,
      iconSupported,
      initialized,
      mood,
      moodMeta,
      notificationPermissionState,
      notificationsEnabled,
      notificationsSupported,
      refreshMascot,
      sendTestFosiNudge,
      todayIso,
      toggleDynamicIcon,
      toggleFosiNotifications,
      updatingIcon,
      updatingNotifications,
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
