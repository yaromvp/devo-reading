import { useState } from 'react';
import { DashboardPage } from './pages/DashboardPage';
import { GroupsPage } from './pages/GroupsPage';
import { PlansCmsPage } from './pages/PlansCmsPage';

type Tab = 'dashboard' | 'groups' | 'plans';

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">📖 Reading Devo</div>
        <button
          className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          Resumen Pastoral
        </button>
        <button
          className={`nav-btn ${activeTab === 'groups' ? 'active' : ''}`}
          onClick={() => setActiveTab('groups')}
        >
          Grupos y Miembros
        </button>
        <button
          className={`nav-btn ${activeTab === 'plans' ? 'active' : ''}`}
          onClick={() => setActiveTab('plans')}
        >
          Catálogo de Planes
        </button>
      </aside>

      <main className="main">
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'groups' && <GroupsPage />}
        {activeTab === 'plans' && <PlansCmsPage />}
      </main>
    </div>
  );
}
