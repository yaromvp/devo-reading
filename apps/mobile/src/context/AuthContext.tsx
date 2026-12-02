import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as Linking from 'expo-linking';
import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile } from '@reading-devo/shared';
import { supabase } from '../lib/supabase';
import {
  fetchUserProfile,
  updateUserProfile,
  type UpdateProfilePayload,
} from '../services/profileService';
import { cancelDailyReadingReminders } from '../services/notificationService';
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

function extractAuthParamsFromUrl(url: string): {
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
      const key = decodeURIComponent(pair.slice(0, eqIdx));
      const value = decodeURIComponent(pair.slice(eqIdx + 1));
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

async function consumeAuthCallbackUrl(url: string): Promise<void> {
  const { accessToken, refreshToken, code } = extractAuthParamsFromUrl(url);

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.warn('[AuthContext] Error al procesar código de confirmación:', error.message);
    }
    return;
  }

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) {
      console.warn('[AuthContext] Error al establecer sesión desde enlace:', error.message);
    }
  }
}

function mapAuthErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada.';
  }
  if (lower.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con este correo electrónico.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (lower.includes('rate limit')) {
    return 'Demasiados intentos recientes. Espera un momento e inténtalo de nuevo.';
  }

  return rawMessage;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfile = useCallback(async (targetUserId: string) => {
    setProfileLoading(true);
    try {
      const cached = await readCachedProfile(targetUserId);
      if (cached) {
        setProfile((prev) => prev ?? cached);
      }

      if (!getGlobalOnlineState()) {
        if (cached) {
          setProfile(cached);
        }
        return;
      }

      let { data, error } = await fetchUserProfile(targetUserId);

      // Reintento breve por si el trigger handle_new_user acaba de crear el perfil
      if (!data && !error) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retry = await fetchUserProfile(targetUserId);
        data = retry.data;
        error = retry.error;
      }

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
        await writeCachedProfile(targetUserId, data);
        setProfile(data);
      } else if (!cached) {
        setProfile(null);
      }
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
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

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    let cancelled = false;

    const run = async () => {
      setProfileLoading(true);
      try {
        const cached = await readCachedProfile(userId);
        if (!cancelled && cached) {
          setProfile(cached);
        }

        if (!getGlobalOnlineState()) {
          return;
        }

        let { data, error } = await fetchUserProfile(userId);
        if (!data && !error && !cancelled) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          const retry = await fetchUserProfile(userId);
          data = retry.data;
          error = retry.error;
        }
        if (cancelled) return;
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
          await writeCachedProfile(userId, data);
          setProfile(data);
        } else if (!cached) {
          setProfile(null);
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        return { error: mapAuthErrorMessage(error.message) };
      }

      return { error: null };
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
    },
    []
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const signingOutUserId = session?.user?.id ?? null;
    try {
      await cancelDailyReadingReminders();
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
    await loadProfile(userId);
  }, [loadProfile, userId]);

  const updateProfile = useCallback(
    async (updates: UpdateProfilePayload): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'No hay una sesión activa.' };
      }

      const applyOfflineUpdate = async (): Promise<AuthActionResult> => {
        const baseProfile = profile ?? (await readCachedProfile(userId));
        if (baseProfile) {
          const optimistic: UserProfile = {
            ...baseProfile,
            ...(updates.full_name !== undefined ? { full_name: updates.full_name.trim() } : {}),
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

        await enqueueOfflineMutation(userId, userId, {
          type: 'PROFILE_UPDATE',
          payload: updates,
        });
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

        if (data) {
          await writeCachedProfile(userId, data);
          setProfile(data);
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
