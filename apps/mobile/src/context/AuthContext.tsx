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

export interface AuthActionResult {
  error: string | null;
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

  const loadProfile = useCallback(async (userId: string) => {
    setProfileLoading(true);
    try {
      let { data, error } = await fetchUserProfile(userId);

      // Reintento breve por si el trigger handle_new_user acaba de crear el perfil
      if (!data && !error) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retry = await fetchUserProfile(userId);
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        console.warn('[AuthContext] Error al cargar perfil:', error.message);
        setProfile(null);
        return;
      }

      setProfile(data ?? null);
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
          setProfile(null);
          return;
        }
        setProfile(data ?? null);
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
    try {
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
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await loadProfile(userId);
  }, [loadProfile, userId]);

  const updateProfile = useCallback(
    async (updates: UpdateProfilePayload): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'No hay una sesión activa.' };
      }

      const { data, error } = await updateUserProfile(userId, updates);
      if (error) {
        return { error: error.message };
      }

      if (data) {
        setProfile(data);
      }
      return { error: null };
    },
    [userId]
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
