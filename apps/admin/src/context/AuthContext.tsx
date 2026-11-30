import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile } from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

interface AdminAuthActionResult {
  error: string | null;
}

interface AdminAuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  isAuthorized: boolean;
  signIn: (email: string, password: string) => Promise<AdminAuthActionResult>;
  signOut: () => Promise<AdminAuthActionResult>;
  refreshProfile: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

function mapAuthErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada.';
  }
  if (lower.includes('invalid email')) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (lower.includes('rate limit')) {
    return 'Demasiados intentos recientes. Espera un momento e inténtalo nuevamente.';
  }

  return rawMessage;
}

async function fetchProfileById(userId: string) {
  return supabase
    .from('profiles')
    .select('id, email, full_name, avatar_url, role, preferred_translation, daily_reminder_time, created_at')
    .eq('id', userId)
    .maybeSingle<UserProfile>();
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfile = useCallback(async (userId: string) => {
    setProfileLoading(true);
    try {
      const { data, error } = await fetchProfileById(userId);
      if (error) {
        console.warn('[AdminAuth] Error cargando perfil:', error.message);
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

    return () => {
      mounted = false;
      subscription.unsubscribe();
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
    setProfileLoading(true);
    fetchProfileById(userId)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn('[AdminAuth] Error cargando perfil:', error.message);
          setProfile(null);
          return;
        }
        setProfile(data ?? null);
      })
      .finally(() => {
        if (!cancelled) {
          setProfileLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string): Promise<AdminAuthActionResult> => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      return { error: mapAuthErrorMessage(error.message) };
    }

    return { error: null };
  }, []);

  const signOut = useCallback(async (): Promise<AdminAuthActionResult> => {
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        console.warn('[AdminAuth] Aviso al cerrar sesión:', error.message);
      }
    } catch (err) {
      console.warn('[AdminAuth] Excepción al cerrar sesión:', err);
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

  const isAuthorized = profile?.role === 'leader' || profile?.role === 'admin';

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileLoading,
      isAuthorized,
      signIn,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, profileLoading, isAuthorized, signIn, signOut, refreshProfile]
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth debe usarse dentro de AdminAuthProvider.');
  }
  return ctx;
}
