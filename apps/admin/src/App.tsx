import { useCallback, useState } from 'react';
import { useAdminAuth } from './context/AuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { GroupsPage } from './pages/GroupsPage';
import { LoginPage, UnauthorizedAccessView } from './pages/LoginPage';
import { PlansCmsPage } from './pages/PlansCmsPage';

type Tab = 'dashboard' | 'groups' | 'plans';

const ROLE_LABELS = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
} as const;

export function App() {
  const { session, profile, loading, profileLoading, isAuthorized, signOut } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const handleOpenGroup = useCallback((groupId: string) => {
    setSelectedGroupId(groupId);
    setActiveTab('groups');
  }, []);

  const handleClearInitialSelection = useCallback(() => {
    setSelectedGroupId(null);
  }, []);

  if (loading || (session && profileLoading && !profile)) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="auth-brand">📖 Reading Devo</div>
          <p className="muted">Cargando sesión pastoral...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  if (!isAuthorized) {
    return <UnauthorizedAccessView />;
  }

  const isAdmin = profile?.role === 'admin';
  const effectiveTab: Tab = activeTab === 'plans' && !isAdmin ? 'dashboard' : activeTab;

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
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand">📖 Reading Devo</div>
          <div className="brand-sub">Panel Pastoral</div>

          <nav className="nav-list" aria-label="Navegación principal">
            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <span>Resumen Pastoral</span>
              {followUpCount > 0 ? (
                <span className="nav-alert-pill">{followUpCount}</span>
              ) : null}
            </button>

            <button
              type="button"
              className={`nav-btn ${effectiveTab === 'groups' ? 'active' : ''}`}
              onClick={() => setActiveTab('groups')}
            >
              <span>Grupos y Miembros</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                className={`nav-btn ${effectiveTab === 'plans' ? 'active' : ''}`}
                onClick={() => setActiveTab('plans')}
              >
                <span>Catálogo de Planes</span>
                <span className="nav-tag">M07</span>
              </button>
            ) : null}
          </nav>
        </div>

        <div className="sidebar-footer">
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

      <main className="main">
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
      </main>
    </div>
  );
}
