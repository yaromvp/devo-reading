export function DashboardPage() {
  return (
    <div>
      <h1>Resumen Pastoral</h1>
      <p className="muted">
        Supervisión cuantitativa del hábito bíblico de tus grupos (las notas devocionales privadas nunca se muestran).
      </p>

      <div className="grid-3">
        <div className="card">
          <div className="muted">Miembros Activos (7 días)</div>
          <div className="stat-value">18 / 24</div>
        </div>
        <div className="card">
          <div className="muted">Capítulos Leídos (Mes)</div>
          <div className="stat-value">412</div>
        </div>
        <div className="card">
          <div className="muted">Requieren Seguimiento (+5 días)</div>
          <div className="stat-value">3</div>
        </div>
      </div>
    </div>
  );
}
