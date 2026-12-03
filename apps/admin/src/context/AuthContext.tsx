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
import type { Session, User } from '@supabase/supabase-js';
import { mapAuthErrorMessage, type UserProfile } from '@reading-devo/shared';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AdminAuthActionResult {
  error: string | null;
}

interface AdminAuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  profileResolved: boolean;
  profileError: string | null;
  isAuthorized: boolean;
  signIn: (email: string, password: string) => Promise<AdminAuthActionResult>;
  signOut: () => Promise<AdminAuthActionResult>;
  refreshProfile: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

async function fetchProfileById(userId: string) {
  return supabase
    .from('profiles')
    .select(
      'id, email, full_name, avatar_url, role, preferred_translation, daily_reminder_time, created_at, updated_at'
    )
    .eq('id', userId)
    .maybeSingle<UserProfile>();
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [loadedProfileUserId, setLoadedProfileUserId] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const profileRequestIdRef = useRef(0);

  const loadProfile = useCallback(async (userId: string) => {
    const requestId = ++profileRequestIdRef.current;
    setProfileLoading(true);
    try {
      const { data, error } = await fetchProfileById(userId);
      if (profileRequestIdRef.current !== requestId) return;

      if (error) {
        console.warn('[AdminAuth] Error cargando perfil:', error.message);
        setProfile(null);
        setProfileError(mapAuthErrorMessage(error.message));
        setLoadedProfileUserId(userId);
        return;
      }
      setProfile(data ?? null);
      setProfileError(null);
      setLoadedProfileUserId(userId);
    } catch (err) {
      if (profileRequestIdRef.current !== requestId) return;
      console.warn('[AdminAuth] Excepción cargando perfil:', err);
      const message = err instanceof Error ? err.message : 'No se pudo cargar tu perfil.';
      setProfile(null);
      setProfileError(mapAuthErrorMessage(message));
      setLoadedProfileUserId(userId);
    } finally {
      if (profileRequestIdRef.current === requestId) {
        setProfileLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let resolvedInitial = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      resolvedInitial = true;
      setSession(nextSession ?? null);
      setLoading(false);
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted || resolvedInitial) return;
        resolvedInitial = true;
        setSession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted || resolvedInitial) return;
        resolvedInitial = true;
        setSession(null);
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
      // Invalidar cualquier carga de perfil en vuelo tras cerrar sesión
      profileRequestIdRef.current += 1;
      setProfile(null);
      setLoadedProfileUserId(null);
      setProfileError(null);
      setProfileLoading(false);
      return;
    }

    setProfileError(null);
    void loadProfile(userId);
  }, [loadProfile, userId]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AdminAuthActionResult> => {
      if (!isSupabaseConfigured) {
        return {
          error: 'Configuración de servidor incompleta. Verifica las variables de entorno del panel.',
        };
      }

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
        const message = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
        return { error: mapAuthErrorMessage(message) };
      }
    },
    []
  );

  const signOut = useCallback(async (): Promise<AdminAuthActionResult> => {
    // Invalidar cargas de perfil en vuelo antes de cerrar sesión
    profileRequestIdRef.current += 1;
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
      setLoadedProfileUserId(null);
      setProfileError(null);
      setProfileLoading(false);
    }
    return { error: null };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await loadProfile(userId);
  }, [loadProfile, userId]);

  const profileResolved = !userId || loadedProfileUserId === userId;
  const isAuthorized = profile?.role === 'leader' || profile?.role === 'admin';

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileLoading,
      profileResolved,
      profileError,
      isAuthorized,
      signIn,
      signOut,
      refreshProfile,
    }),
    [
      session,
      profile,
      loading,
      profileLoading,
      profileResolved,
      profileError,
      isAuthorized,
      signIn,
      signOut,
      refreshProfile,
    ]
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
