import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatLastReadingLabel,
  type MemberPastoralSummary,
  type PastoralDashboardOverview,
  type PastoralGroupMetrics,
} from '@reading-devo/shared';
import { EncouragementModal } from '../components/EncouragementModal';
import { MemberDetailModal } from '../components/MemberDetailModal';
import {
  CommunityHealthDonut,
  GroupActivityBars,
  KpiMiniRing,
  KpiSparkline,
  type CommunityHealthSegment,
  type GroupActivityBarItem,
} from '../components/ui/PastoralCharts';
import { UserAvatar } from '../components/ui/UserAvatar';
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
  const [detailTarget, setDetailTarget] = useState<{
    member: MemberPastoralSummary;
    groupId: string;
    groupName: string;
  } | null>(null);
  const [encourageTarget, setEncourageTarget] = useState<{
    member: MemberPastoralSummary;
    groupId: string;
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

  const groupBarItems = useMemo<GroupActivityBarItem[]>(
    () =>
      groupMetrics.map((gm) => ({
        groupId: gm.groupId,
        groupName: gm.groupName,
        activeCount: gm.activeMembersLast7Days,
        totalMembers: gm.totalMembers,
        activePercent:
          gm.totalMembers > 0
            ? Math.round((gm.activeMembersLast7Days / gm.totalMembers) * 100)
            : 0,
      })),
    [groupMetrics]
  );

  const healthSegments = useMemo<CommunityHealthSegment[]>(() => {
    const total = overview?.totalUniqueMembers ?? 0;
    const active = overview?.activeMembersLast7Days ?? 0;
    const inactive = overview?.membersNeedingFollowUpCount ?? 0;
    const remaining = Math.max(0, total - active - inactive);
    const moderate = remaining;

    return [
      { key: 'active', label: 'Activos', count: active, color: '#1F8A5B' },
      { key: 'moderate', label: 'Moderados', count: moderate, color: '#F59E0B' },
      { key: 'new_member', label: 'Recién unidos', count: 0, color: '#0EA5A4' },
      { key: 'inactive', label: 'Seguimiento +5d', count: inactive, color: '#E85D75' },
    ];
  }, [overview]);

  const avatarTones = ['avatar-soft--coral', 'avatar-soft--amber', 'avatar-soft--teal'];

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Resumen Pastoral</h1>
          <p className="muted">
            Supervisión cuantitativa en vivo del hábito bíblico de tus grupos.
            {lastUpdated ? ` · Actualizado ${lastUpdated}` : ''}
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
            {loading ? 'Actualizando...' : '↻ Actualizar'}
          </button>
        </div>
      </header>

      <div className="privacy-pill-banner">
        <span aria-hidden="true">🔒</span>
        <span>
          Privacidad protegida: solo se muestran métricas de lectura, nunca notas devocionales ni oraciones
          personales.
        </span>
      </div>

      {error ? (
        <div className="alert-error mt-md" role="alert">
          {error}
        </div>
      ) : null}

      {/* 4 Tarjetas KPI Stitch */}
      <div className="stitch-kpi-grid">
        <div className="stitch-kpi-card">
          <div className="stitch-kpi-top">
            <div className="stitch-kpi-icon stitch-kpi-icon--emerald" aria-hidden="true">
              👥
            </div>
            <KpiSparkline color="var(--primary)" variant="up" />
          </div>
          <div>
            <div className="stitch-kpi-label">Miembros totales</div>
            <div className="stitch-kpi-val-row">
              <span className="stitch-kpi-value tabular-nums">
                {loading && !overview ? '—' : (overview?.totalUniqueMembers ?? 0)}
              </span>
              <span className="stitch-kpi-delta stitch-kpi-delta--emerald tabular-nums">
                {overview?.totalGroups ?? 0}{' '}
                {(overview?.totalGroups ?? 0) === 1 ? 'grupo' : 'grupos'}
              </span>
            </div>
          </div>
        </div>

        <div className="stitch-kpi-card">
          <div className="stitch-kpi-top">
            <KpiMiniRing percentage={activePercent} />
            <span className="group-bar-pill group-bar-pill--emerald">Meta 75%</span>
          </div>
          <div>
            <div className="stitch-kpi-label">Activos últimos 7 días</div>
            <div className="stitch-kpi-val-row">
              <span className="stitch-kpi-value tabular-nums">
                {loading && !overview
                  ? '—'
                  : `${overview?.activeMembersLast7Days ?? 0} (${activePercent}%)`}
              </span>
            </div>
          </div>
        </div>

        <div className="stitch-kpi-card">
          <div className="stitch-kpi-top">
            <div className="stitch-kpi-icon stitch-kpi-icon--amber" aria-hidden="true">
              📖
            </div>
            <KpiSparkline color="#F59E0B" variant="gentle" />
          </div>
          <div>
            <div className="stitch-kpi-label">Capítulos leídos (7d)</div>
            <div className="stitch-kpi-val-row">
              <span className="stitch-kpi-value tabular-nums">
                {loading && !overview ? '—' : (overview?.totalChaptersLast7Days ?? 0)}
              </span>
              <span className="stitch-kpi-delta stitch-kpi-delta--amber tabular-nums">
                {overview?.totalChaptersLast30Days ?? 0} en 30d
              </span>
            </div>
          </div>
        </div>

        <div className="stitch-kpi-card">
          <div className="stitch-kpi-top">
            <div className="stitch-kpi-icon stitch-kpi-icon--coral" aria-hidden="true">
              🔔
            </div>
            <KpiSparkline color="#E85D75" variant="down" />
          </div>
          <div>
            <div className="stitch-kpi-label">Necesitan seguimiento</div>
            <div className="stitch-kpi-val-row">
              <span className="stitch-kpi-value tabular-nums">
                {loading && !overview ? '—' : (overview?.membersNeedingFollowUpCount ?? 0)}
              </span>
              <span className="stitch-kpi-delta stitch-kpi-delta--coral">+5 días sin leer</span>
            </div>
          </div>
        </div>
      </div>

      {/* Fila de Analítica Visual 60/40 */}
      <div className="analytics-split-grid">
        <section className="stitch-panel-card">
          <div className="stitch-panel-header">
            <h2 className="stitch-panel-title">Actividad por Grupo (Últimos 7 días)</h2>
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              % activos
            </span>
          </div>
          {loading && groupMetrics.length === 0 ? (
            <p className="muted" role="status">
              Cargando actividad por grupo...
            </p>
          ) : (
            <GroupActivityBars groups={groupBarItems} onOpenGroup={onOpenGroup} />
          )}
        </section>

        <section className="stitch-panel-card">
          <div className="stitch-panel-header">
            <h2 className="stitch-panel-title">Salud del Hábito Comunitario</h2>
          </div>
          <CommunityHealthDonut
            totalMembers={overview?.totalUniqueMembers ?? 0}
            segments={healthSegments}
          />
        </section>
      </div>

      {/* Alertas de Seguimiento Pastoral (+5 días sin leer) */}
      <section className="stitch-panel-card">
        <div className="stitch-panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span className="stitch-kpi-icon stitch-kpi-icon--coral" aria-hidden="true">
              💛
            </span>
            <h2 className="stitch-panel-title">
              Alertas de Seguimiento Pastoral (+5 días sin leer)
            </h2>
          </div>
          {overview && overview.followUpAlerts.length > 0 ? (
            <span className="nav-badge-coral tabular-nums">
              {overview.followUpAlerts.length}{' '}
              {overview.followUpAlerts.length === 1 ? 'prioritario' : 'prioritarios'}
            </span>
          ) : null}
        </div>

        {loading && !overview ? (
          <p className="muted" role="status">
            Cargando alertas pastorales...
          </p>
        ) : !overview || overview.followUpAlerts.length === 0 ? (
          <div className="empty-state empty-state-success">
            <strong>¡Excelente constancia!</strong> No hay miembros con más de 5 días de inactividad
            en este momento.
          </div>
        ) : (
          <div className="alert-cards-stack">
            {overview.followUpAlerts.map((alert, idx) => (
              <div
                key={`${alert.groupId}-${alert.member.userId}`}
                className="alert-member-card"
              >
                <div className="member-ident">
                  <UserAvatar
                    avatarUrl={alert.member.avatarUrl}
                    name={alert.member.fullName}
                    email={alert.member.email}
                    className={`avatar-soft ${avatarTones[idx % avatarTones.length]}`}
                  />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong>{alert.member.fullName}</strong>
                      <span className="badge badge-neutral">{alert.groupName}</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.82rem', marginTop: '0.15rem' }}>
                      Última lectura:{' '}
                      {formatLastReadingLabel(
                        alert.member.lastReadingDate,
                        alert.member.daysSinceLastReading
                      )}
                    </div>
                  </div>
                </div>

                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setDetailTarget({
                        member: alert.member,
                        groupId: alert.groupId,
                        groupName: alert.groupName,
                      })
                    }
                  >
                    Ver detalle
                  </button>
                  <button
                    type="button"
                    className="btn-encourage-warm"
                    onClick={() =>
                      setEncourageTarget({
                        member: alert.member,
                        groupId: alert.groupId,
                        groupName: alert.groupName,
                      })
                    }
                  >
                    <span aria-hidden="true">💛</span> Enviar ánimo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <MemberDetailModal
        member={detailTarget?.member ?? null}
        groupName={detailTarget?.groupName ?? ''}
        onClose={() => setDetailTarget(null)}
        onEncourage={(member) => {
          const groupId = detailTarget?.groupId ?? '';
          const groupName = detailTarget?.groupName ?? '';
          setDetailTarget(null);
          setEncourageTarget({ member, groupId, groupName });
        }}
      />

      <EncouragementModal
        member={encourageTarget?.member ?? null}
        groupId={encourageTarget?.groupId ?? null}
        groupName={encourageTarget?.groupName ?? ''}
        onClose={() => setEncourageTarget(null)}
      />
    </div>
  );
}
