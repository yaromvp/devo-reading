import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useAdminAuth } from './context/AuthContext';
import { LoginPage, UnauthorizedAccessView } from './pages/LoginPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((mod) => ({ default: mod.DashboardPage }))
);
const GroupsPage = lazy(() =>
  import('./pages/GroupsPage').then((mod) => ({ default: mod.GroupsPage }))
);
const PlansCmsPage = lazy(() =>
  import('./pages/PlansCmsPage').then((mod) => ({ default: mod.PlansCmsPage }))
);

type Tab = 'dashboard' | 'groups' | 'plans';

const ROLE_LABELS = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
} as const;

const TAB_TITLES: Record<Tab, string> = {
  dashboard: 'Resumen Pastoral | Reading Devo',
  groups: 'Grupos y Discipulado | Reading Devo',
  plans: 'Catálogo de Planes (CMS) | Reading Devo',
};

export function App() {
  const { session, profile, loading, profileLoading, isAuthorized, signOut } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const effectiveTab: Tab = activeTab === 'plans' && !isAdmin ? 'dashboard' : activeTab;

  useEffect(() => {
    if (loading || (session && profileLoading && !profile)) {
      document.title = 'Cargando sesión | Reading Devo';
      return;
    }
    if (!session) {
      document.title = 'Iniciar sesión — Panel Pastoral | Reading Devo';
      return;
    }
    if (!isAuthorized) {
      document.title = 'Acceso restringido | Reading Devo';
      return;
    }
    document.title = TAB_TITLES[effectiveTab];
  }, [effectiveTab, isAuthorized, loading, profile, profileLoading, session]);

  const handleOpenGroup = useCallback((groupId: string) => {
    setSelectedGroupId(groupId);
    setActiveTab('groups');
  }, []);

  const handleClearInitialSelection = useCallback(() => {
    setSelectedGroupId(null);
  }, []);

  if (loading || (session && profileLoading && !profile)) {
    return (
      <main className="auth-shell">
        <div className="auth-card text-center" role="status">
          <div className="auth-brand">
            <span aria-hidden="true">📖</span> Reading Devo
          </div>
          <p className="muted">Cargando sesión pastoral...</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  if (!isAuthorized) {
    return <UnauthorizedAccessView />;
  }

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

  return (
    <div className="layout">
      <a href="#main-content" className="skip-link visually-hidden">
        Saltar al contenido principal
      </a>

      <aside className="sidebar" aria-label="Panel lateral">
        <div className="sidebar-top">
          <div className="brand">
            <span aria-hidden="true">📖</span> Reading Devo
          </div>
          <div className="brand-sub">Panel Pastoral</div>

          <nav className="nav-list" aria-label="Secciones principales">
            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'dashboard' ? 'active' : ''}`}
              aria-current={effectiveTab === 'dashboard' ? 'page' : undefined}
              onClick={() => setActiveTab('dashboard')}
            >
              <span>Resumen Pastoral</span>
              {followUpCount > 0 ? (
                <span
                  className="nav-alert-pill tabular-nums"
                  aria-label={`${followUpCount} alertas de seguimiento`}
                >
                  {followUpCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'groups' ? 'active' : ''}`}
              aria-current={effectiveTab === 'groups' ? 'page' : undefined}
              onClick={() => setActiveTab('groups')}
            >
              <span>Grupos y Miembros</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                className={`nav-btn ${effectiveTab === 'plans' ? 'active' : ''}`}
                aria-current={effectiveTab === 'plans' ? 'page' : undefined}
                onClick={() => setActiveTab('plans')}
              >
                <span>Catálogo de Planes</span>
              </button>
            ) : null}
          </nav>
        </div>

        <div className="sidebar-footer">
          <ThemeToggle />

          <div className="user-box">
            <div className="user-box-name">{profile?.full_name || 'Líder Pastoral'}</div>
            <div className="user-box-email">{profile?.email}</div>
            <span className="role-pill">
              {profile ? ROLE_LABELS[profile.role] : 'Líder'}
            </span>
          </div>

          <button
            type="button"
            className="logout-btn"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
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
        </Suspense>
      </main>
    </div>
  );
}
