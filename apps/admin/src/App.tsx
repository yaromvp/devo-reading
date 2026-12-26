import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LumbreraIcon } from './components/ui/LumbreraIcon';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { UserAvatar } from './components/ui/UserAvatar';
import { useAdminAuth } from './context/AuthContext';
import { LoginPage, UnauthorizedAccessView } from './pages/LoginPage';
import { fetchPendingLeaderRequestsCount } from './services/leaderRequestsService';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((mod) => ({ default: mod.DashboardPage }))
);
const GroupsPage = lazy(() =>
  import('./pages/GroupsPage').then((mod) => ({ default: mod.GroupsPage }))
);
const PlansCmsPage = lazy(() =>
  import('./pages/PlansCmsPage').then((mod) => ({ default: mod.PlansCmsPage }))
);
const LeadersPage = lazy(() =>
  import('./pages/LeadersPage').then((mod) => ({ default: mod.LeadersPage }))
);

type Tab = 'dashboard' | 'groups' | 'plans' | 'leaders';

const ROLE_LABELS = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
} as const;

const TAB_TITLES: Record<Tab, string> = {
  dashboard: 'Resumen Pastoral | Lumbrera',
  groups: 'Grupos y Discipulado | Lumbrera',
  plans: 'Catálogo de Planes (CMS) | Lumbrera',
  leaders: 'Líderes y Solicitudes | Lumbrera',
};

export function App() {
  const {
    session,
    profile,
    loading,
    profileLoading,
    profileResolved,
    profileError,
    isAuthorized,
    signOut,
    refreshProfile,
  } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [pendingLeaderRequestsCount, setPendingLeaderRequestsCount] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const effectiveTab: Tab =
    (activeTab === 'plans' || activeTab === 'leaders') && !isAdmin ? 'dashboard' : activeTab;

  useEffect(() => {
    if (!isAdmin) {
      setPendingLeaderRequestsCount(0);
      return;
    }
    let active = true;
    void fetchPendingLeaderRequestsCount().then((res) => {
      if (active && !res.error) {
        setPendingLeaderRequestsCount(res.count);
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (loading || (session && !profileResolved)) {
      document.title = 'Cargando sesión | Lumbrera';
      return;
    }
    if (!session) {
      document.title = 'Iniciar sesión — Panel Pastoral | Lumbrera';
      return;
    }
    if (profileError) {
      document.title = 'Error de conexión | Lumbrera';
      return;
    }
    if (!isAuthorized) {
      document.title = 'Acceso restringido | Lumbrera';
      return;
    }
    document.title = TAB_TITLES[effectiveTab];
  }, [effectiveTab, isAuthorized, loading, profileError, profileResolved, session]);

  const handleOpenGroup = useCallback((groupId: string) => {
    setSelectedGroupId(groupId);
    setActiveTab('groups');
  }, []);

  const handleClearInitialSelection = useCallback(() => {
    setSelectedGroupId(null);
  }, []);

  useEffect(() => {
    if (!session) {
      setActiveTab('dashboard');
      setSelectedGroupId(null);
      setFollowUpCount(0);
    }
  }, [session]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      setActiveTab('dashboard');
      setSelectedGroupId(null);
      setFollowUpCount(0);
    } finally {
      setSigningOut(false);
    }
  }

  if (loading || (session && !profileResolved)) {
    return (
      <main className="auth-shell">
        <div className="auth-card text-center" role="status">
          <div className="auth-brand" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <LumbreraIcon size={26} />
            <span>Lumbrera</span>
          </div>
          <p className="muted">Cargando sesión pastoral...</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  if (profileError) {
    return (
      <main className="auth-shell">
        <div className="auth-card">
          <div className="auth-brand" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <LumbreraIcon size={26} />
            <span>Lumbrera</span>
          </div>
          <h1 className="auth-title">No se pudo verificar tu perfil</h1>
          <p className="muted">
            Tu sesión sigue activa, pero ocurrió un error al consultar tus permisos en el servidor.
          </p>
          <div className="alert-error mt-sm" role="alert">
            {profileError}
          </div>
          <div className="row-actions mt-lg">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void refreshProfile()}
              disabled={profileLoading || signingOut}
            >
              {profileLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? 'Cerrando...' : 'Cerrar sesión'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAuthorized) {
    return <UnauthorizedAccessView />;
  }

  return (
    <div className="layout">
      <a href="#main-content" className="skip-link visually-hidden">
        Saltar al contenido principal
      </a>

      <aside className="sidebar" aria-label="Panel lateral">
        <div className="sidebar-top">
          <div className="brand-row">
            <div className="brand-left">
              <LumbreraIcon size={36} />
              <div>
                <div className="brand">Lumbrera</div>
                <div className="brand-sub">Panel Pastoral</div>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <nav className="nav-list" aria-label="Secciones principales">
            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'dashboard' ? 'active' : ''}`}
              aria-current={effectiveTab === 'dashboard' ? 'page' : undefined}
              onClick={() => setActiveTab('dashboard')}
            >
              <span className="nav-btn-left">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
                <span>Resumen Pastoral</span>
              </span>
            </button>

            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'groups' ? 'active' : ''}`}
              aria-current={effectiveTab === 'groups' ? 'page' : undefined}
              onClick={() => setActiveTab('groups')}
            >
              <span className="nav-btn-left">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span>Grupos y Discipulado</span>
              </span>
              {followUpCount > 0 ? (
                <span
                  className="nav-badge-amber tabular-nums"
                  aria-label={`${followUpCount} alertas de seguimiento`}
                >
                  {followUpCount}
                </span>
              ) : null}
            </button>

            {isAdmin ? (
              <>
                <button
                  type="button"
                  className={`nav-btn ${effectiveTab === 'plans' ? 'active' : ''}`}
                  aria-current={effectiveTab === 'plans' ? 'page' : undefined}
                  onClick={() => setActiveTab('plans')}
                >
                  <span className="nav-btn-left">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    </svg>
                    <span>Catálogo de Planes (CMS)</span>
                  </span>
                </button>
                <button
                  type="button"
                  className={`nav-btn ${effectiveTab === 'leaders' ? 'active' : ''}`}
                  aria-current={effectiveTab === 'leaders' ? 'page' : undefined}
                  onClick={() => setActiveTab('leaders')}
                >
                  <span className="nav-btn-left">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                    <span>Líderes y Solicitudes</span>
                  </span>
                  {pendingLeaderRequestsCount > 0 ? (
                    <span
                      className="nav-badge-coral tabular-nums"
                      aria-label={`${pendingLeaderRequestsCount} solicitudes de líder pendientes`}
                    >
                      {pendingLeaderRequestsCount}
                    </span>
                  ) : null}
                </button>
              </>
            ) : null}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-box">
            <UserAvatar
              avatarUrl={profile?.avatar_url}
              name={profile?.full_name}
              email={profile?.email}
              className="user-avatar-circle"
            />
            <div className="user-box-meta">
              <div className="user-box-name">{profile?.full_name || 'Líder Pastoral'}</div>
              <div className="user-box-role">
                {profile ? ROLE_LABELS[profile.role] : 'Líder'}
              </div>
            </div>
          </div>

          <div className="sidebar-footer-actions">
            <button
              type="button"
              className="logout-btn"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? 'Saliendo...' : 'Salir'}
            </button>
          </div>
        </div>
      </aside>

      <main id="main-content" className="main" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="card" role="status">
              <p className="muted">Cargando sección...</p>
            </div>
          }
        >
          {effectiveTab === 'dashboard' && (
            <DashboardPage
              onOpenGroup={handleOpenGroup}
              onFollowUpCountChange={setFollowUpCount}
            />
          )}
          {effectiveTab === 'groups' && (
            <GroupsPage
              initialSelectedGroupId={selectedGroupId}
              onClearInitialSelection={handleClearInitialSelection}
            />
          )}
          {effectiveTab === 'plans' && isAdmin && <PlansCmsPage />}
          {effectiveTab === 'leaders' && isAdmin && (
            <LeadersPage onPendingCountChange={setPendingLeaderRequestsCount} />
          )}
        </Suspense>
      </main>
    </div>
  );
}
