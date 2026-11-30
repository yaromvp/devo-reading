import { useCallback, useEffect, useState } from 'react';
import {
  formatLastReadingLabel,
  type MemberPastoralSummary,
  type PastoralDashboardOverview,
  type PastoralGroupMetrics,
} from '@reading-devo/shared';
import { EncouragementModal } from '../components/EncouragementModal';
import { MemberDetailModal } from '../components/MemberDetailModal';
import { useAdminAuth } from '../context/AuthContext';
import { fetchPastoralOverview, type AdminGroupScope } from '../services/pastoralService';

interface DashboardPageProps {
  onOpenGroup: (groupId: string) => void;
  onFollowUpCountChange?: (count: number) => void;
}

export function DashboardPage({ onOpenGroup, onFollowUpCountChange }: DashboardPageProps) {
  const { profile } = useAdminAuth();
  const isAdmin = profile?.role === 'admin';

  const [scope, setScope] = useState<AdminGroupScope>(isAdmin ? 'all' : 'mine');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [groupMetrics, setGroupMetrics] = useState<PastoralGroupMetrics[]>([]);
  const [overview, setOverview] = useState<PastoralDashboardOverview | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [copiedCodeGroupId, setCopiedCodeGroupId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    member: MemberPastoralSummary;
    groupName: string;
  } | null>(null);
  const [encourageTarget, setEncourageTarget] = useState<{
    member: MemberPastoralSummary;
    groupName: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError(null);
    const result = await fetchPastoralOverview(profile.id, profile.role, isAdmin ? scope : 'mine');
    setLoading(false);

    if (result.error) {
      setError(result.error);
    }

    setGroupMetrics(result.groupMetrics);
    setOverview(result.overview);
    setLastUpdated(
      new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    );
    onFollowUpCountChange?.(result.overview.membersNeedingFollowUpCount);
  }, [isAdmin, onFollowUpCountChange, profile, scope]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleCopyCode(groupId: string, inviteCode: string) {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopiedCodeGroupId(groupId);
      setTimeout(() => {
        setCopiedCodeGroupId((curr) => (curr === groupId ? null : curr));
      }, 2000);
    } catch {
      // Ignorar si portapapeles no disponible
    }
  }

  const activePercent =
    overview && overview.totalUniqueMembers > 0
      ? Math.round((overview.activeMembersLast7Days / overview.totalUniqueMembers) * 100)
      : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Resumen Pastoral</h1>
          <p className="muted">
            Supervisión cuantitativa en vivo del hábito bíblico de tus grupos.
            {lastUpdated ? ` · Actualizado a las ${lastUpdated}` : ''}
          </p>
        </div>

        <div className="header-controls">
          {isAdmin ? (
            <div className="segmented" role="group" aria-label="Alcance de grupos">
              <button
                type="button"
                className={`seg-btn ${scope === 'all' ? 'active' : ''}`}
                onClick={() => setScope('all')}
              >
                Todos los grupos
              </button>
              <button
                type="button"
                className={`seg-btn ${scope === 'mine' ? 'active' : ''}`}
                onClick={() => setScope('mine')}
              >
                Mis grupos
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      <div className="privacy-banner">
        <strong>Privacidad espiritual garantizada:</strong> Las métricas provienen únicamente del
        registro cuantitativo de capítulos leídos. Las notas devocionales SOAP y peticiones de
        oración nunca se consultan ni se exponen.
      </div>

      {error ? <div className="alert-error" style={{ marginTop: 16 }}>{error}</div> : null}

      {/* KPIs Principales */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div className="muted">Miembros Activos (7 días)</div>
          <div className="stat-value">
            {loading && !overview
              ? '—'
              : `${overview?.activeMembersLast7Days ?? 0} / ${overview?.totalUniqueMembers ?? 0}`}
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${activePercent}%` }} />
          </div>
          <div className="kpi-sub">{activePercent}% de constancia semanal</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Capítulos Leídos (30 días)</div>
          <div className="stat-value">
            {loading && !overview ? '—' : (overview?.totalChaptersLast30Days ?? 0)}
          </div>
          <div className="kpi-sub">
            {overview?.totalChaptersLast7Days ?? 0} capítulos en los últimos 7 días
          </div>
        </div>

        <div
          className={`card kpi-card ${
            (overview?.membersNeedingFollowUpCount ?? 0) > 0 ? 'kpi-card-alert' : ''
          }`}
        >
          <div className="muted">Requieren Seguimiento (+5 días)</div>
          <div
            className={`stat-value ${
              (overview?.membersNeedingFollowUpCount ?? 0) > 0 ? 'stat-danger' : 'stat-success'
            }`}
          >
            {loading && !overview ? '—' : (overview?.membersNeedingFollowUpCount ?? 0)}
          </div>
          <div className="kpi-sub">
            {(overview?.membersNeedingFollowUpCount ?? 0) > 0
              ? 'Miembros listos para recibir un mensaje de ánimo'
              : 'Sin alertas de inactividad'}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Grupos Activos</div>
          <div className="stat-value">
            {loading && !overview ? '—' : (overview?.totalGroups ?? 0)}
          </div>
          <div className="kpi-sub">
            {isAdmin && scope === 'all' ? 'Visión global de la iglesia' : 'Grupos bajo tu liderazgo'}
          </div>
        </div>
      </div>

      {/* Alertas de Acompañamiento (+5 días sin leer) */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Alertas de Acompañamiento (+5 días sin leer)</h3>
            <p className="muted">
              Miembros que llevan 5 o más días sin registrar lectura (excluye ingresos recientes de
              menos de 5 días).
            </p>
          </div>
          {overview && overview.followUpAlerts.length > 0 ? (
            <span className="badge badge-danger">
              {overview.followUpAlerts.length}{' '}
              {overview.followUpAlerts.length === 1 ? 'alerta' : 'alertas'}
            </span>
          ) : null}
        </div>

        {loading && !overview ? (
          <p className="muted" style={{ marginTop: 14 }}>
            Cargando alertas pastorales...
          </p>
        ) : !overview || overview.followUpAlerts.length === 0 ? (
          <div className="empty-state empty-state-success">
            <strong>¡Excelente constancia!</strong> No hay miembros con más de 5 días de inactividad
            en este momento.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Miembro</th>
                  <th>Grupo</th>
                  <th>Modalidad / Plan</th>
                  <th>Última Lectura</th>
                  <th>Acción rápida</th>
                </tr>
              </thead>
              <tbody>
                {overview.followUpAlerts.map((alert) => (
                  <tr key={`${alert.groupId}-${alert.member.userId}`} className="row-alert">
                    <td>
                      <button
                        type="button"
                        className="member-link-btn"
                        onClick={() =>
                          setDetailTarget({
                            member: alert.member,
                            groupName: alert.groupName,
                          })
                        }
                      >
                        {alert.member.fullName}
                      </button>
                    </td>
                    <td>{alert.groupName}</td>
                    <td>
                      {alert.member.activePlanTitle ?? 'Lectura libre (ritmo propio)'}
                    </td>
                    <td>
                      <span className="badge badge-danger">
                        {formatLastReadingLabel(
                          alert.member.lastReadingDate,
                          alert.member.daysSinceLastReading
                        )}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setDetailTarget({
                              member: alert.member,
                              groupName: alert.groupName,
                            })
                          }
                        >
                          Ver calendario
                        </button>
                        <button
                          type="button"
                          className="btn btn-accent btn-sm"
                          onClick={() =>
                            setEncourageTarget({
                              member: alert.member,
                              groupName: alert.groupName,
                            })
                          }
                        >
                          Enviar ánimo
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Resumen por Grupo */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Resumen por Grupo</h3>
            <p className="muted">Haz clic en un grupo para inspeccionar todos sus integrantes.</p>
          </div>
        </div>

        {loading && groupMetrics.length === 0 ? (
          <p className="muted" style={{ marginTop: 14 }}>
            Cargando grupos...
          </p>
        ) : groupMetrics.length === 0 ? (
          <div className="empty-state">
            Todavía no hay grupos registrados en esta vista. Ve a{' '}
            <strong>Grupos y Miembros</strong> para crear tu primer grupo y obtener su código de
            invitación.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Grupo</th>
                  {isAdmin && scope === 'all' ? <th>Líder</th> : null}
                  <th>Código</th>
                  <th>Activos (7d)</th>
                  <th>Capítulos (7d / 30d)</th>
                  <th>Alertas (+5d)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {groupMetrics.map((gm) => (
                  <tr key={gm.groupId}>
                    <td>
                      <strong>{gm.groupName}</strong>
                      {gm.activePlanTitle ? (
                        <div className="table-sub">Plan: {gm.activePlanTitle}</div>
                      ) : null}
                    </td>
                    {isAdmin && scope === 'all' ? <td>{gm.leaderName}</td> : null}
                    <td>
                      <button
                        type="button"
                        className="code-pill"
                        onClick={() => void handleCopyCode(gm.groupId, gm.inviteCode)}
                        title="Copiar código de invitación"
                      >
                        <span>{gm.inviteCode}</span>
                        <span className="code-pill-hint">
                          {copiedCodeGroupId === gm.groupId ? '✓' : 'Copiar'}
                        </span>
                      </button>
                    </td>
                    <td>
                      {gm.activeMembersLast7Days} / {gm.totalMembers}
                    </td>
                    <td>
                      <strong>{gm.totalChaptersLast7Days}</strong> / {gm.totalChaptersLast30Days}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          gm.inactiveMembersCount > 0 ? 'badge-danger' : 'badge-success'
                        }`}
                      >
                        {gm.inactiveMembersCount > 0
                          ? `${gm.inactiveMembersCount} inactivos`
                          : 'Al día'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenGroup(gm.groupId)}
                      >
                        Ver detalle →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <MemberDetailModal
        member={detailTarget?.member ?? null}
        groupName={detailTarget?.groupName ?? ''}
        onClose={() => setDetailTarget(null)}
        onEncourage={(member) => {
          const groupName = detailTarget?.groupName ?? '';
          setDetailTarget(null);
          setEncourageTarget({ member, groupName });
        }}
      />

      <EncouragementModal
        member={encourageTarget?.member ?? null}
        groupName={encourageTarget?.groupName ?? ''}
        onClose={() => setEncourageTarget(null)}
      />
    </div>
  );
}
