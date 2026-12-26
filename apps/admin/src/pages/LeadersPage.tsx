import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatShortDateLabel,
  normalizeSearchText,
  toLocalDateStringFromIsoOrTimestamp,
  type AdminLeaderRequestItem,
  type AdminManageableUser,
} from '@reading-devo/shared';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { UserAvatar } from '../components/ui/UserAvatar';
import {
  fetchLeaderRequests,
  fetchManageableUsers,
  reviewLeaderRequest,
  setUserLeaderRole,
} from '../services/leaderRequestsService';

interface LeadersPageProps {
  onPendingCountChange?: (count: number) => void;
}

const REQUEST_STATUS_META: Record<
  AdminLeaderRequestItem['status'],
  { label: string; badgeClass: string }
> = {
  pending: { label: 'Pendiente', badgeClass: 'badge-info' },
  approved: { label: 'Aprobada', badgeClass: 'badge-success' },
  rejected: { label: 'Rechazada', badgeClass: 'badge-danger' },
  cancelled: { label: 'Cancelada', badgeClass: 'badge-neutral' },
};

function formatRequestDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const local = toLocalDateStringFromIsoOrTimestamp(iso);
  return local ? formatShortDateLabel(local) : iso.slice(0, 10);
}

export function LeadersPage({ onPendingCountChange }: LeadersPageProps) {
  const [requests, setRequests] = useState<AdminLeaderRequestItem[]>([]);
  const [users, setUsers] = useState<AdminManageableUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [requestFilter, setRequestFilter] = useState<'pending' | 'history'>('pending');
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'leader' | 'user'>('all');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AdminManageableUser;
    nextRole: 'user' | 'leader';
  } | null>(null);

  const loadRequestIdRef = useRef(0);

  const loadAll = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [reqRes, usersRes] = await Promise.all([
        fetchLeaderRequests(null),
        fetchManageableUsers(null),
      ]);
      if (loadRequestIdRef.current !== requestId) return;

      if (reqRes.error) {
        setErrorMessage(reqRes.error);
        return;
      }
      if (usersRes.error) {
        setErrorMessage(usersRes.error);
        return;
      }

      setRequests(reqRes.data);
      setUsers(usersRes.data);
      onPendingCountChange?.(reqRes.data.filter((item) => item.status === 'pending').length);
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );
  const historyRequests = useMemo(
    () => requests.filter((r) => r.status !== 'pending'),
    [requests]
  );
  const visibleRequests = requestFilter === 'pending' ? pendingRequests : historyRequests;

  const filteredUsers = useMemo(() => {
    const query = normalizeSearchText(userSearch);
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!query) return true;
      return (
        normalizeSearchText(u.fullName).includes(query) ||
        normalizeSearchText(u.email).includes(query)
      );
    });
  }, [roleFilter, userSearch, users]);

  const leadersCount = useMemo(() => users.filter((u) => u.role === 'leader').length, [users]);
  const membersCount = useMemo(() => users.filter((u) => u.role === 'user').length, [users]);

  async function handleReview(
    item: AdminLeaderRequestItem,
    decision: 'approved' | 'rejected',
    note?: string
  ) {
    if (busyRequestId) return;
    setBusyRequestId(item.id);
    setFeedback(null);
    try {
      const res = await reviewLeaderRequest({
        requestId: item.id,
        decision,
        reviewNote: note ?? null,
      });

      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
        return;
      }

      if (rejectingRequestId === item.id) {
        setRejectingRequestId(null);
        setRejectNote('');
      }
      setFeedback({
        type: 'success',
        text:
          decision === 'approved'
            ? `¡${item.fullName} ahora es Líder y ya puede crear y supervisar grupos!`
            : `Solicitud de ${item.fullName} marcada como rechazada.`,
      });
      await loadAll();
    } finally {
      setBusyRequestId(null);
    }
  }

  async function handleConfirmRoleChange() {
    if (!pendingRoleChange || busyUserId) return;
    const { user, nextRole } = pendingRoleChange;
    setPendingRoleChange(null);
    setBusyUserId(user.userId);
    setFeedback(null);

    try {
      const res = await setUserLeaderRole(user.userId, nextRole);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
        return;
      }

      setFeedback({
        type: 'success',
        text:
          nextRole === 'leader'
            ? `${user.fullName} fue promovido a Líder.`
            : `${user.fullName} volvió a ser Miembro y perdió privilegios de liderazgo.`,
      });
      await loadAll();
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Líderes y Solicitudes</h1>
          <p className="muted">
            Aprueba solicitudes de liderazgo y administra quién puede crear y supervisar grupos de
            discipulado.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          {loading ? 'Actualizando...' : 'Actualizar'}
        </button>
      </header>

      {/* KPIs principales reutilizando .grid-3 y .card.kpi-card */}
      <div className="grid-3">
        <div className={`card kpi-card ${pendingRequests.length > 0 ? 'kpi-card-alert' : ''}`}>
          <div className="muted">Solicitudes pendientes</div>
          <div className="stat-value tabular-nums">
            {loading && requests.length === 0 && users.length === 0 ? '—' : pendingRequests.length}
          </div>
          <div className="kpi-sub">
            {pendingRequests.length === 0
              ? 'Bandeja al día'
              : 'Esperando revisión de un administrador'}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Líderes activos</div>
          <div className="stat-value stat-success tabular-nums">
            {loading && requests.length === 0 && users.length === 0 ? '—' : leadersCount}
          </div>
          <div className="kpi-sub">Pueden crear y supervisar grupos</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Miembros</div>
          <div className="stat-value tabular-nums">
            {loading && requests.length === 0 && users.length === 0 ? '—' : membersCount}
          </div>
          <div className="kpi-sub">Usuarios estándar registrados</div>
        </div>
      </div>

      {errorMessage ? (
        <div className="alert-error mt-md" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`${feedback.type === 'success' ? 'alert-success' : 'alert-error'} mt-md`}
          role={feedback.type === 'success' ? 'status' : 'alert'}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Sección 1: Solicitudes en tarjetas limpias */}
      <section className="card mt-lg">
        <div className="card-header">
          <div>
            <h2>Solicitudes para ser Líder</h2>
            <p className="muted">
              Al aprobar una solicitud, el usuario recibe el rol <code>leader</code> de inmediato.
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Filtro de solicitudes">
            <button
              type="button"
              className={`seg-btn ${requestFilter === 'pending' ? 'active' : ''}`}
              aria-pressed={requestFilter === 'pending'}
              onClick={() => setRequestFilter('pending')}
            >
              Pendientes ({pendingRequests.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${requestFilter === 'history' ? 'active' : ''}`}
              aria-pressed={requestFilter === 'history'}
              onClick={() => setRequestFilter('history')}
            >
              Historial ({historyRequests.length})
            </button>
          </div>
        </div>

        {loading && requests.length === 0 ? (
          <p className="muted mt-md" role="status">
            Cargando solicitudes...
          </p>
        ) : visibleRequests.length === 0 ? (
          <div
            className={`empty-state ${requestFilter === 'pending' ? 'empty-state-success' : ''}`}
          >
            {requestFilter === 'pending'
              ? 'No hay solicitudes pendientes por revisar.'
              : 'Aún no hay solicitudes revisadas en el historial.'}
          </div>
        ) : (
          <div className="leader-cards-grid mt-md">
            {visibleRequests.map((item, idx) => {
              const isBusy = busyRequestId === item.id;
              const isRejecting = rejectingRequestId === item.id;
              const statusMeta = REQUEST_STATUS_META[item.status];
              const tone = idx % 2 === 0 ? 'avatar-soft--coral' : 'avatar-soft--amber';

              return (
                <article key={item.id} className="leader-req-card-stitch">
                  <div className="leader-request-head">
                    <div className="member-ident">
                      <UserAvatar
                        avatarUrl={item.avatarUrl}
                        name={item.fullName}
                        email={item.email}
                        className={`avatar-soft ${tone}`}
                      />
                      <div>
                        <strong>{item.fullName}</strong>
                        <div className="table-sub">{item.email}</div>
                      </div>
                    </div>
                    <div className="leader-request-meta" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                      <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                      <span className="muted tabular-nums" style={{ fontSize: '0.75rem' }}>
                        {formatRequestDate(item.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="leader-request-reason">
                    {item.reason ? (
                      <p>“{item.reason}”</p>
                    ) : (
                      <p className="muted">El usuario no escribió un motivo adicional.</p>
                    )}
                    {item.reviewNote ? (
                      <p className="table-sub mt-xs">Nota del administrador: {item.reviewNote}</p>
                    ) : null}
                  </div>

                  <div className="leader-request-footer">
                    {item.status === 'pending' ? (
                      isRejecting ? (
                        <form
                          className="leader-reject-box"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleReview(item, 'rejected', rejectNote);
                          }}
                        >
                          <input
                            type="text"
                            className="search-input"
                            aria-label="Motivo opcional del rechazo"
                            placeholder="Motivo opcional del rechazo (visible para el usuario)..."
                            maxLength={300}
                            value={rejectNote}
                            disabled={isBusy}
                            autoFocus
                            onChange={(e) => setRejectNote(e.target.value)}
                          />
                          <button
                            type="submit"
                            className="btn btn-sm btn-danger"
                            disabled={isBusy}
                          >
                            {isBusy ? 'Procesando...' : 'Confirmar rechazo'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingRequestId(null);
                              setRejectNote('');
                            }}
                          >
                            Cancelar
                          </button>
                        </form>
                      ) : (
                        <div className="row-actions" style={{ inlineSize: '100%' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            style={{ flex: 1 }}
                            disabled={isBusy}
                            onClick={() => void handleReview(item, 'approved')}
                          >
                            {isBusy ? 'Aprobando...' : '✓ Aprobar como Líder'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingRequestId(item.id);
                              setRejectNote('');
                            }}
                          >
                            Rechazar
                          </button>
                        </div>
                      )
                    ) : (
                      <span className="table-sub">
                        {item.reviewedByName
                          ? `Revisado por ${item.reviewedByName} · ${formatRequestDate(item.reviewedAt)}`
                          : `Actualizado el ${formatRequestDate(item.reviewedAt ?? item.createdAt)}`}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Sección 2: Directorio de Usuarios y Líderes */}
      <section className="card mt-lg">
        <div className="card-header">
          <div>
            <h2>Directorio de Usuarios y Líderes</h2>
            <p className="muted">
              Promueve miembros a líder o revoca privilegios de liderazgo. Las cuentas{' '}
              <code>admin</code> están protegidas y no se muestran aquí.
            </p>
          </div>
        </div>

        <search className="toolbar" aria-label="Buscar y filtrar usuarios y líderes">
          <input
            type="search"
            className="search-input"
            enterKeyHint="search"
            placeholder="Buscar por nombre o correo..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            aria-label="Buscar usuario por nombre o correo"
          />
          <div className="filter-pills" role="group" aria-label="Filtrar por rol">
            <button
              type="button"
              className={`pill-btn ${roleFilter === 'all' ? 'active' : ''}`}
              aria-pressed={roleFilter === 'all'}
              onClick={() => setRoleFilter('all')}
            >
              Todos ({users.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${roleFilter === 'leader' ? 'active' : ''}`}
              aria-pressed={roleFilter === 'leader'}
              onClick={() => setRoleFilter('leader')}
            >
              Líderes ({leadersCount})
            </button>
            <button
              type="button"
              className={`pill-btn ${roleFilter === 'user' ? 'active' : ''}`}
              aria-pressed={roleFilter === 'user'}
              onClick={() => setRoleFilter('user')}
            >
              Miembros ({membersCount})
            </button>
          </div>
        </search>

        {loading && users.length === 0 ? (
          <p className="muted mt-md" role="status">
            Cargando directorio...
          </p>
        ) : filteredUsers.length === 0 ? (
          <div className="empty-state">No se encontraron usuarios con los filtros actuales.</div>
        ) : (
          <div className="alert-cards-stack mt-md">
            {filteredUsers.map((user) => {
              const isBusy = busyUserId === user.userId;
              const isLeader = user.role === 'leader';

              return (
                <div key={user.userId} className="alert-member-card">
                  <div className="member-ident">
                    <UserAvatar
                      avatarUrl={user.avatarUrl}
                      name={user.fullName}
                      email={user.email}
                      className={`avatar-soft ${isLeader ? 'avatar-soft--amber' : ''}`}
                    />
                    <div>
                      <strong>{user.fullName}</strong>
                      <div className="table-sub">{user.email}</div>
                    </div>
                  </div>

                  <div className="row-actions">
                    <span className={`badge ${isLeader ? 'badge-warning' : 'badge-neutral'}`}>
                      {isLeader ? 'Líder' : 'Miembro'}
                    </span>
                    {user.hasPendingRequest ? (
                      <span className="badge badge-info">Solicitud pendiente</span>
                    ) : null}
                    <span className="muted tabular-nums" style={{ fontSize: '0.82rem' }}>
                      {user.groupsLedCount}{' '}
                      {user.groupsLedCount === 1 ? 'grupo' : 'grupos'}
                    </span>

                    {isLeader ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={isBusy}
                        onClick={() => setPendingRoleChange({ user, nextRole: 'user' })}
                      >
                        {isBusy ? 'Guardando...' : 'Cambiar a Miembro'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={isBusy}
                        onClick={() => setPendingRoleChange({ user, nextRole: 'leader' })}
                      >
                        {isBusy ? 'Guardando...' : 'Promover a Líder'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        title={
          pendingRoleChange?.nextRole === 'leader' ? 'Promover a Líder' : 'Revocar rol de Líder'
        }
        message={
          pendingRoleChange?.nextRole === 'leader'
            ? `¿Deseas promover a ${pendingRoleChange.user.fullName} al rol de Líder? Podrá crear grupos de discipulado y consultar el avance cuantitativo de sus miembros.`
            : `¿Deseas revocar el rol de Líder a ${pendingRoleChange?.user.fullName ?? ''}? Perderá acceso al panel pastoral y a la gestión de sus grupos.`
        }
        confirmLabel={
          pendingRoleChange?.nextRole === 'leader' ? 'Sí, promover' : 'Sí, revocar rol'
        }
        destructive={pendingRoleChange?.nextRole === 'user'}
        onCancel={() => setPendingRoleChange(null)}
        onConfirm={() => void handleConfirmRoleChange()}
      />
    </div>
  );
}
