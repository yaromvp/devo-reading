import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  formatLastReadingLabel,
  type MemberPastoralSummary,
  type PastoralDashboardOverview,
  type PastoralGroupMetrics,
} from '@reading-devo/shared';
import { EncouragementModal } from '../components/EncouragementModal';
import { MemberDetailModal } from '../components/MemberDetailModal';
import { CopyButton } from '../components/ui/CopyButton';
import { useAdminAuth } from '../context/AuthContext';
import { fetchPastoralOverview, type AdminGroupScope } from '../services/pastoralService';

interface DashboardPageProps {
  onOpenGroup: (groupId: string) => void;
  onFollowUpCountChange?: (count: number) => void;
}

export function DashboardPage({ onOpenGroup, onFollowUpCountChange }: DashboardPageProps) {
  const { profile } = useAdminAuth();
  const isAdmin = profile?.role === 'admin';

  const alertsTableCaptionId = useId();
  const groupsTableCaptionId = useId();
  const progressLabelId = useId();

  const [scope, setScope] = useState<AdminGroupScope>(isAdmin ? 'all' : 'mine');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [groupMetrics, setGroupMetrics] = useState<PastoralGroupMetrics[]>([]);
  const [overview, setOverview] = useState<PastoralDashboardOverview | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    member: MemberPastoralSummary;
    groupName: string;
  } | null>(null);
  const [encourageTarget, setEncourageTarget] = useState<{
    member: MemberPastoralSummary;
    groupName: string;
  } | null>(null);

  const requestIdRef = useRef(0);

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPastoralOverview(profile.id, profile.role, isAdmin ? scope : 'mine');
      if (requestIdRef.current !== requestId) return;

      if (result.error) {
        setError(result.error);
      }

      setGroupMetrics(result.groupMetrics);
      setOverview(result.overview);
      setLastUpdated(
        new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
      );
      onFollowUpCountChange?.(result.overview.membersNeedingFollowUpCount);
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : 'No se pudo cargar el resumen pastoral.');
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [isAdmin, onFollowUpCountChange, profile, scope]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activePercent =
    overview && overview.totalUniqueMembers > 0
      ? Math.round((overview.activeMembersLast7Days / overview.totalUniqueMembers) * 100)
      : 0;

  return (
    <div>
      <header className="page-header">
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
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
              >
                Todos los grupos
              </button>
              <button
                type="button"
                className={`seg-btn ${scope === 'mine' ? 'active' : ''}`}
                aria-pressed={scope === 'mine'}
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
      </header>

      <div className="privacy-banner">
        <strong>Privacidad espiritual garantizada:</strong> Las métricas provienen únicamente del
        registro cuantitativo de capítulos leídos. Las notas devocionales SOAP y peticiones de
        oración nunca se consultan ni se exponen.
      </div>

      {error ? (
        <div className="alert-error mt-md" role="alert">
          {error}
        </div>
      ) : null}

      {/* KPIs Principales */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div id={progressLabelId} className="muted">
            Miembros Activos (7 días)
          </div>
          <div className="stat-value tabular-nums">
            {loading && !overview
              ? '—'
              : `${overview?.activeMembersLast7Days ?? 0} / ${overview?.totalUniqueMembers ?? 0}`}
          </div>
          <progress
            className="kpi-progress"
            value={activePercent}
            max={100}
            aria-labelledby={progressLabelId}
          />
          <div className="kpi-sub tabular-nums">{activePercent}% de constancia semanal</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Capítulos Leídos (30 días)</div>
          <div className="stat-value tabular-nums">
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
            className={`stat-value tabular-nums ${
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
          <div className="stat-value tabular-nums">
            {loading && !overview ? '—' : (overview?.totalGroups ?? 0)}
          </div>
          <div className="kpi-sub">
            {isAdmin && scope === 'all' ? 'Visión global de la iglesia' : 'Grupos bajo tu liderazgo'}
          </div>
        </div>
      </div>

      {/* Alertas de Acompañamiento (+5 días sin leer) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Alertas de Acompañamiento (+5 días sin leer)</h2>
            <p className="muted">
              Miembros que llevan 5 o más días sin registrar lectura (excluye ingresos recientes de
              menos de 5 días).
            </p>
          </div>
          {overview && overview.followUpAlerts.length > 0 ? (
            <span className="badge badge-danger tabular-nums">
              {overview.followUpAlerts.length}{' '}
              {overview.followUpAlerts.length === 1 ? 'alerta' : 'alertas'}
            </span>
          ) : null}
        </div>

        {loading && !overview ? (
          <p className="muted mt-md" role="status">
            Cargando alertas pastorales...
          </p>
        ) : !overview || overview.followUpAlerts.length === 0 ? (
          <div className="empty-state empty-state-success">
            <strong>¡Excelente constancia!</strong> No hay miembros con más de 5 días de inactividad
            en este momento.
          </div>
        ) : (
          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby={alertsTableCaptionId}
          >
            <table className="responsive-table">
              <caption id={alertsTableCaptionId} className="visually-hidden">
                Alertas de acompañamiento pastoral de miembros con más de 5 días sin leer
              </caption>
              <thead>
                <tr>
                  <th scope="col">Miembro</th>
                  <th scope="col">Grupo</th>
                  <th scope="col">Modalidad / Plan</th>
                  <th scope="col">Última Lectura</th>
                  <th scope="col">Acción rápida</th>
                </tr>
              </thead>
              <tbody>
                {overview.followUpAlerts.map((alert) => (
                  <tr key={`${alert.groupId}-${alert.member.userId}`} className="row-alert">
                    <th scope="row" data-label="Miembro">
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
                    </th>
                    <td data-label="Grupo">{alert.groupName}</td>
                    <td data-label="Modalidad / Plan">
                      {alert.member.activePlanTitle ?? 'Lectura libre (ritmo propio)'}
                    </td>
                    <td data-label="Última Lectura">
                      <span className="badge badge-danger">
                        {formatLastReadingLabel(
                          alert.member.lastReadingDate,
                          alert.member.daysSinceLastReading
                        )}
                      </span>
                    </td>
                    <td data-label="Acción rápida">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          aria-label={`Ver calendario de ${alert.member.fullName}`}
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
                          aria-label={`Enviar ánimo a ${alert.member.fullName}`}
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
      </section>

      {/* Resumen por Grupo */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Resumen por Grupo</h2>
            <p className="muted">Haz clic en un grupo para inspeccionar todos sus integrantes.</p>
          </div>
        </div>

        {loading && groupMetrics.length === 0 ? (
          <p className="muted mt-md" role="status">
            Cargando grupos...
          </p>
        ) : groupMetrics.length === 0 ? (
          <div className="empty-state">
            Todavía no hay grupos registrados en esta vista. Ve a{' '}
            <strong>Grupos y Miembros</strong> para crear tu primer grupo y obtener su código de
            invitación.
          </div>
        ) : (
          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby={groupsTableCaptionId}
          >
            <table className="responsive-table">
              <caption id={groupsTableCaptionId} className="visually-hidden">
                Resumen de actividad y constancia por grupo de discipulado
              </caption>
              <thead>
                <tr>
                  <th scope="col">Grupo</th>
                  {isAdmin && scope === 'all' ? <th scope="col">Líder</th> : null}
                  <th scope="col">Código</th>
                  <th scope="col">Activos (7d)</th>
                  <th scope="col">Capítulos (7d / 30d)</th>
                  <th scope="col">Alertas (+5d)</th>
                  <th scope="col">
                    <span className="visually-hidden">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groupMetrics.map((gm) => (
                  <tr key={gm.groupId}>
                    <th scope="row" data-label="Grupo">
                      <strong>{gm.groupName}</strong>
                      {gm.activePlanTitle ? (
                        <div className="table-sub">Plan: {gm.activePlanTitle}</div>
                      ) : null}
                    </th>
                    {isAdmin && scope === 'all' ? (
                      <td data-label="Líder">{gm.leaderName}</td>
                    ) : null}
                    <td data-label="Código">
                      <CopyButton
                        text={gm.inviteCode}
                        className="code-pill"
                        ariaLabel={`Copiar código ${gm.inviteCode} del grupo ${gm.groupName}`}
                        copiedMessage={`Código ${gm.inviteCode} copiado`}
                        failedMessage="No se pudo copiar el código"
                        copiedChildren={
                          <>
                            <span>{gm.inviteCode}</span>
                            <span className="code-pill-hint">✓</span>
                          </>
                        }
                        failedChildren={
                          <>
                            <span>{gm.inviteCode}</span>
                            <span className="code-pill-hint">Error</span>
                          </>
                        }
                      >
                        <span>{gm.inviteCode}</span>
                        <span className="code-pill-hint">Copiar</span>
                      </CopyButton>
                    </td>
                    <td data-label="Activos (7d)" className="tabular-nums">
                      {gm.activeMembersLast7Days} / {gm.totalMembers}
                    </td>
                    <td data-label="Capítulos (7d / 30d)" className="tabular-nums">
                      <strong>{gm.totalChaptersLast7Days}</strong> / {gm.totalChaptersLast30Days}
                    </td>
                    <td data-label="Alertas (+5d)">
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
                    <td data-label="Acciones" className="text-end">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-label={`Ver detalle de ${gm.groupName}`}
                        onClick={() => onOpenGroup(gm.groupId)}
                      >
                        Ver detalle <span aria-hidden="true">→</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
