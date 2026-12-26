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
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import type { Session, User } from '@supabase/supabase-js';
import { mapAuthErrorMessage, type UserProfile } from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import {
  fetchUserProfile,
  updateUserProfile,
  type UpdateProfilePayload,
} from '../services/profileService';
import { cancelDailyReadingReminders } from '../services/notificationService';
import { cancelFosiReadingNotifications } from '../services/fosiNotificationService';
import { syncNativeFosiIconState } from '../services/fosiIconNative';
import { cleanupExportedTempFiles } from '../services/exportService';
import { getGlobalOnlineState, isLikelyNetworkError } from '../offline/networkErrors';
import {
  clearUserOfflineData,
  readCachedProfile,
  writeCachedProfile,
} from '../offline/offlineCache';
import { enqueueOfflineMutation } from '../offline/offlineQueue';
import { cancelUserSync } from '../offline/syncEngine';

export interface AuthActionResult {
  error: string | null;
  queuedOffline?: boolean;
}

export interface SignUpResult extends AuthActionResult {
  needsEmailConfirmation: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
  }) => Promise<SignUpResult>;
  signOut: () => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: UpdateProfilePayload) => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function extractAuthParamsFromUrl(url: string): {
  accessToken: string | null;
  refreshToken: string | null;
  code: string | null;
} {
  const parseSegment = (segment: string) => {
    const map = new Map<string, string>();
    for (const pair of segment.split('&')) {
      if (!pair) continue;
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) continue;
      const key = safeDecodeUriComponent(pair.slice(0, eqIdx));
      const value = safeDecodeUriComponent(pair.slice(eqIdx + 1));
      map.set(key, value);
    }
    return map;
  };

  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');

  const hashSegment = hashIndex !== -1 ? url.slice(hashIndex + 1) : '';
  const queryEnd = hashIndex !== -1 && hashIndex > queryIndex ? hashIndex : url.length;
  const querySegment =
    queryIndex !== -1 && queryIndex < queryEnd ? url.slice(queryIndex + 1, queryEnd) : '';

  const hashParams = parseSegment(hashSegment);
  const queryParams = parseSegment(querySegment);

  return {
    accessToken: hashParams.get('access_token') ?? queryParams.get('access_token') ?? null,
    refreshToken: hashParams.get('refresh_token') ?? queryParams.get('refresh_token') ?? null,
    code: queryParams.get('code') ?? hashParams.get('code') ?? null,
  };
}

function stripWebAuthParamsFromUrl(): void {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.history?.replaceState === 'function'
  ) {
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, typeof document !== 'undefined' ? document.title : '', cleanUrl);
    } catch {
      // Ignorar si el navegador restringe history.replaceState
    }
  }
}

async function consumeAuthCallbackUrl(url: string): Promise<void> {
  const { accessToken, refreshToken, code } = extractAuthParamsFromUrl(url);
  if (!code && !(accessToken && refreshToken)) {
    return;
  }

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.warn('[AuthContext] Error al procesar código de confirmación:', error.message);
      }
      return;
    }

    if (accessToken && refreshToken) {
      // Rechazar tokens implícitos no solicitados si ya existe una sesión activa (evita fijación de sesión)
      const { data: currentSession } = await supabase.auth.getSession();
      if (currentSession.session) {
        console.warn('[AuthContext] Enlace con tokens ignorado porque ya existe una sesión activa.');
        return;
      }

      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        console.warn('[AuthContext] Error al establecer sesión desde enlace:', error.message);
      }
    }
  } catch (err) {
    console.warn('[AuthContext] Excepción procesando enlace de autenticación:', err);
  } finally {
    stripWebAuthParamsFromUrl();
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const userId = session?.user?.id ?? null;
  const activeUserIdRef = useRef<string | null>(userId);
  const profileLoadGenRef = useRef(0);
  activeUserIdRef.current = userId;

  const loadProfileForUser = useCallback(async (targetUserId: string) => {
    const generation = ++profileLoadGenRef.current;
    const isStillCurrent = () =>
      activeUserIdRef.current === targetUserId && profileLoadGenRef.current === generation;

    setProfileLoading(true);
    try {
      const cached = await readCachedProfile(targetUserId);
      if (!isStillCurrent()) return;
      if (cached) {
        setProfile((prev) => prev ?? cached);
      }

      if (!getGlobalOnlineState()) {
        if (cached && isStillCurrent()) {
          setProfile(cached);
        }
        return;
      }

      let { data, error } = await fetchUserProfile(targetUserId);
      if (!isStillCurrent()) return;

      // Reintento breve por si el trigger handle_new_user acaba de crear el perfil
      if (!data && !error) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (!isStillCurrent()) return;
        const retry = await fetchUserProfile(targetUserId);
        data = retry.data;
        error = retry.error;
      }

      if (!isStillCurrent()) return;

      if (error) {
        console.warn('[AuthContext] Error al cargar perfil:', error.message);
        if (isLikelyNetworkError(error) && cached) {
          setProfile(cached);
          return;
        }
        if (!cached) {
          setProfile(null);
        }
        return;
      }

      if (data) {
        if (!isStillCurrent()) return;
        await writeCachedProfile(targetUserId, data);
        if (!isStillCurrent()) return;
        setProfile(data);
      } else if (!cached) {
        setProfile(null);
      }
    } catch (err) {
      if (!isStillCurrent()) return;
      console.warn('[AuthContext] Excepción al cargar perfil:', err);
    } finally {
      if (isStillCurrent()) {
        setProfileLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        activeUserIdRef.current = data.session?.user?.id ?? null;
        setSession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        activeUserIdRef.current = null;
        setSession(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      activeUserIdRef.current = nextSession?.user?.id ?? null;
      setSession(nextSession ?? null);
      setLoading(false);
    });

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (mounted && initialUrl) {
          void consumeAuthCallbackUrl(initialUrl);
        }
      })
      .catch(() => {
        // Ignorar si la plataforma no provee URL inicial
      });

    const linkingSub = Linking.addEventListener('url', ({ url }) => {
      if (mounted && url) {
        void consumeAuthCallbackUrl(url);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      linkingSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!userId) {
      profileLoadGenRef.current += 1;
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    void loadProfileForUser(userId);
  }, [loadProfileForUser, userId]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (error) {
          return { error: mapAuthErrorMessage(error.message) };
        }

        return { error: null };
      } catch (err) {
        return {
          error: mapAuthErrorMessage(
            err instanceof Error ? err.message : 'No se pudo iniciar sesión.'
          ),
        };
      }
    },
    []
  );

  const signUp = useCallback(
    async ({
      email,
      password,
      fullName,
    }: {
      email: string;
      password: string;
      fullName: string;
    }): Promise<SignUpResult> => {
      try {
        const emailRedirectTo = Linking.createURL('/');
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo,
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (error) {
          return {
            error: mapAuthErrorMessage(error.message),
            needsEmailConfirmation: false,
          };
        }

        return {
          error: null,
          needsEmailConfirmation: !data.session,
        };
      } catch (err) {
        return {
          error: mapAuthErrorMessage(
            err instanceof Error ? err.message : 'No se pudo completar el registro.'
          ),
          needsEmailConfirmation: false,
        };
      }
    },
    []
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const signingOutUserId = session?.user?.id ?? null;
    activeUserIdRef.current = null;
    profileLoadGenRef.current += 1;
    try {
      await Promise.allSettled([
        cancelDailyReadingReminders(),
        cancelFosiReadingNotifications(),
        syncNativeFosiIconState(null, false),
      ]);
      cleanupExportedTempFiles();
      if (signingOutUserId) {
        // Cancelar cualquier sincronización en vuelo ANTES de limpiar AsyncStorage
        cancelUserSync(signingOutUserId);
        await clearUserOfflineData(signingOutUserId);
      }
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        console.warn('[AuthContext] Aviso al cerrar sesión:', error.message);
      }
    } catch (err) {
      console.warn('[AuthContext] Excepción al cerrar sesión:', err);
    } finally {
      setSession(null);
      setProfile(null);
      setProfileLoading(false);
    }
    return { error: null };
  }, [session?.user?.id]);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await loadProfileForUser(userId);
  }, [loadProfileForUser, userId]);

  const updateProfile = useCallback(
    async (updates: UpdateProfilePayload): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'No hay una sesión activa.' };
      }

      const applyOfflineUpdate = async (): Promise<AuthActionResult> => {
        try {
          await enqueueOfflineMutation(userId, userId, {
            type: 'PROFILE_UPDATE',
            payload: updates,
          });
        } catch (err) {
          return {
            error:
              err instanceof Error
                ? `No se pudo guardar localmente tu perfil: ${err.message}`
                : 'No se pudo guardar localmente tu perfil (almacenamiento lleno).',
          };
        }

        const baseProfile = profile ?? (await readCachedProfile(userId));
        if (baseProfile && activeUserIdRef.current === userId) {
          const optimistic: UserProfile = {
            ...baseProfile,
            ...(updates.full_name !== undefined ? { full_name: updates.full_name.trim() } : {}),
            ...(updates.avatar_url !== undefined ? { avatar_url: updates.avatar_url } : {}),
            ...(updates.preferred_translation !== undefined
              ? { preferred_translation: updates.preferred_translation.trim() }
              : {}),
            ...(updates.daily_reminder_time !== undefined
              ? {
                  daily_reminder_time:
                    updates.daily_reminder_time && updates.daily_reminder_time.trim() !== ''
                      ? updates.daily_reminder_time.trim()
                      : null,
                }
              : {}),
          };
          setProfile(optimistic);
          await writeCachedProfile(userId, optimistic);
        }

        return { error: null, queuedOffline: true };
      };

      if (!getGlobalOnlineState()) {
        return applyOfflineUpdate();
      }

      try {
        const { data, error } = await updateUserProfile(userId, updates);
        if (error) {
          if (isLikelyNetworkError(error)) {
            return applyOfflineUpdate();
          }
          return { error: error.message };
        }

        if (data && activeUserIdRef.current === userId) {
          await writeCachedProfile(userId, data);
          if (activeUserIdRef.current === userId) {
            setProfile(data);
          }
        }
        return { error: null, queuedOffline: false };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          return applyOfflineUpdate();
        }
        return {
          error: err instanceof Error ? err.message : 'No se pudo actualizar el perfil.',
        };
      }
    },
    [profile, userId]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileLoading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateProfile,
    }),
    [
      session,
      profile,
      loading,
      profileLoading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }
  return context;
}
