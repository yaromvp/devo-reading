import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  buildInviteShareMessage,
  calculateGroupPastoralMetrics,
  formatLastReadingLabel,
  normalizeSearchText,
  type GroupWithMeta,
  type MemberPastoralSummary,
  type PastoralMemberStatus,
} from '@reading-devo/shared';
import { EncouragementModal } from '../components/EncouragementModal';
import { GroupFormModal } from '../components/GroupFormModal';
import { MemberDetailModal } from '../components/MemberDetailModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { CopyButton } from '../components/ui/CopyButton';
import { MemberSevenDayStrip } from '../components/ui/PastoralCharts';
import { UserAvatar } from '../components/ui/UserAvatar';
import { useAdminAuth } from '../context/AuthContext';
import {
  deleteGroup,
  fetchGroupPastoralSummary,
  fetchPastoralGroups,
  regenerateGroupInviteCode,
  removeGroupMember,
  type AdminGroupScope,
} from '../services/pastoralService';

interface GroupsPageProps {
  initialSelectedGroupId: string | null;
  onClearInitialSelection?: () => void;
}

type StatusFilter = 'all' | PastoralMemberStatus;

type PendingConfirmAction =
  | { kind: 'regenerate_code'; group: GroupWithMeta }
  | { kind: 'delete_group'; group: GroupWithMeta }
  | { kind: 'remove_member'; group: GroupWithMeta; member: MemberPastoralSummary };

export function GroupsPage({
  initialSelectedGroupId,
  onClearInitialSelection,
}: GroupsPageProps) {
  const { profile } = useAdminAuth();
  const isAdmin = profile?.role === 'admin';

  const searchId = useId();
  const membersTableCaptionId = useId();

  const [scope, setScope] = useState<AdminGroupScope>(isAdmin ? 'all' : 'mine');
  const [groups, setGroups] = useState<GroupWithMeta[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(initialSelectedGroupId);
  const [members, setMembers] = useState<MemberPastoralSummary[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupWithMeta | null>(null);
  const [detailMember, setDetailMember] = useState<MemberPastoralSummary | null>(null);
  const [encourageMember, setEncourageMember] = useState<MemberPastoralSummary | null>(null);

  const groupsRequestIdRef = useRef(0);
  const membersRequestIdRef = useRef(0);
  const pendingInitialGroupIdRef = useRef<string | null>(initialSelectedGroupId ?? null);

  useEffect(() => {
    if (initialSelectedGroupId) {
      pendingInitialGroupIdRef.current = initialSelectedGroupId;
    }
  }, [initialSelectedGroupId]);

  const loadGroups = useCallback(
    async (preferredGroupId?: string | null) => {
      if (!profile) return;
      const requestId = ++groupsRequestIdRef.current;
      setLoadingGroups(true);
      setGroupsError(null);
      try {
        const res = await fetchPastoralGroups(profile.id, profile.role, isAdmin ? scope : 'mine');
        if (groupsRequestIdRef.current !== requestId) return;

        if (res.error) {
          setGroupsError(res.error);
          setGroups([]);
          setSelectedGroupId(null);
          return;
        }

        setGroups(res.data);

        setSelectedGroupId((currentId) => {
          const target = preferredGroupId ?? currentId;
          if (target && res.data.some((g) => g.id === target)) {
            return target;
          }
          return res.data[0]?.id ?? null;
        });
      } catch (err) {
        if (groupsRequestIdRef.current !== requestId) return;
        setGroupsError(err instanceof Error ? err.message : 'No se pudieron cargar los grupos.');
        setGroups([]);
        setSelectedGroupId(null);
      } finally {
        if (groupsRequestIdRef.current === requestId) {
          setLoadingGroups(false);
        }
      }
    },
    [isAdmin, profile, scope]
  );

  useEffect(() => {
    const preferred = pendingInitialGroupIdRef.current;
    pendingInitialGroupIdRef.current = null;
    void loadGroups(preferred);
    if (preferred) {
      onClearInitialSelection?.();
    }
  }, [loadGroups, onClearInitialSelection]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const loadMembers = useCallback(async (groupId: string) => {
    const requestId = ++membersRequestIdRef.current;
    setLoadingMembers(true);
    setMembersError(null);
    try {
      const res = await fetchGroupPastoralSummary(groupId);
      if (membersRequestIdRef.current !== requestId) return;

      if (res.error) {
        setMembersError(res.error);
        setMembers([]);
        return;
      }

      setMembers(res.data);
      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, memberCount: res.data.length } : g))
      );
    } catch (err) {
      if (membersRequestIdRef.current !== requestId) return;
      setMembersError(
        err instanceof Error ? err.message : 'No se pudo cargar el avance de los miembros.'
      );
      setMembers([]);
    } finally {
      if (membersRequestIdRef.current === requestId) {
        setLoadingMembers(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedGroupId) {
      membersRequestIdRef.current += 1;
      setMembers([]);
      return;
    }
    setSearchTerm('');
    setStatusFilter('all');
    setActionError(null);
    void loadMembers(selectedGroupId);
  }, [loadMembers, selectedGroupId]);

  const metrics = useMemo(() => {
    if (!selectedGroup) return null;
    return calculateGroupPastoralMetrics(selectedGroup, members);
  }, [members, selectedGroup]);

  const statusCounts = useMemo(() => {
    const counts = { all: members.length, inactive: 0, active: 0, moderate: 0, new_member: 0 };
    for (const member of members) {
      counts[member.status] += 1;
    }
    return counts;
  }, [members]);

  const filteredMembers = useMemo(() => {
    const query = normalizeSearchText(searchTerm);
    return members
      .filter((m) => {
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (!query) return true;
        return (
          normalizeSearchText(m.fullName).includes(query) ||
          normalizeSearchText(m.activePlanTitle ?? '').includes(query)
        );
      })
      .sort((a, b) => {
        if (a.needsFollowUp !== b.needsFollowUp) return a.needsFollowUp ? -1 : 1;
        return b.chaptersLast7Days - a.chaptersLast7Days;
      });
  }, [members, searchTerm, statusFilter]);

  const inviteShareMessage = useMemo(() => {
    if (!selectedGroup) return '';
    return buildInviteShareMessage({
      groupName: selectedGroup.name,
      inviteCode: selectedGroup.inviteCode,
    });
  }, [selectedGroup]);

  async function executePendingConfirm(action: PendingConfirmAction) {
    setPendingConfirm(null);
    setActionError(null);

    if (action.kind === 'regenerate_code') {
      setRegeneratingCode(true);
      try {
        const res = await regenerateGroupInviteCode(action.group.id);
        if (res.error || !res.inviteCode) {
          setActionError(res.error ?? 'No se pudo regenerar el código de invitación.');
          return;
        }

        setGroups((prev) =>
          prev.map((g) => (g.id === action.group.id ? { ...g, inviteCode: res.inviteCode! } : g))
        );
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'No se pudo regenerar el código de invitación.'
        );
      } finally {
        setRegeneratingCode(false);
      }
      return;
    }

    if (action.kind === 'delete_group') {
      setDeletingGroup(true);
      try {
        const res = await deleteGroup(action.group.id);
        if (res.error) {
          setActionError(res.error);
          return;
        }
        await loadGroups(null);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'No se pudo eliminar el grupo.');
      } finally {
        setDeletingGroup(false);
      }
      return;
    }

    setRemovingUserId(action.member.userId);
    try {
      const res = await removeGroupMember(action.group.id, action.member.userId);
      if (res.error) {
        setActionError(res.error);
        return;
      }

      setMembers((prev) => prev.filter((item) => item.userId !== action.member.userId));
      setGroups((prev) =>
        prev.map((g) =>
          g.id === action.group.id ? { ...g, memberCount: Math.max(0, g.memberCount - 1) } : g
        )
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo retirar al miembro.');
    } finally {
      setRemovingUserId(null);
    }
  }

  const confirmDialogConfig = useMemo(() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.kind === 'regenerate_code') {
      return {
        title: 'Regenerar código de invitación',
        message: `¿Regenerar el código del grupo "${pendingConfirm.group.name}"?`,
        detail:
          'El código anterior dejará de funcionar para nuevos ingresos. Los miembros actuales no se ven afectados.',
        confirmLabel: 'Regenerar código',
        destructive: false,
      };
    }
    if (pendingConfirm.kind === 'delete_group') {
      return {
        title: 'Eliminar grupo',
        message: `¿Seguro que deseas eliminar permanentemente el grupo "${pendingConfirm.group.name}"?`,
        detail:
          'Se eliminarán las membresías del grupo. El historial de lectura personal de cada usuario se mantiene intacto.',
        confirmLabel: 'Eliminar grupo',
        destructive: true,
      };
    }
    return {
      title: 'Retirar miembro del grupo',
      message: `¿Retirar a ${pendingConfirm.member.fullName} del grupo "${pendingConfirm.group.name}"?`,
      detail: 'El usuario conservará su historial personal de lectura y sus notas privadas.',
      confirmLabel: 'Retirar miembro',
      destructive: true,
    };
  }, [pendingConfirm]);

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Grupos y Discipulado</h1>
          <p className="muted">
            Crea grupos, comparte códigos de invitación y acompaña el avance de lectura (en planes y
            lectura libre).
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
            className="btn btn-primary"
            onClick={() => {
              setEditingGroup(null);
              setGroupModalOpen(true);
            }}
          >
            + Nuevo grupo
          </button>
        </div>
      </header>

      {groupsError ? (
        <div className="alert-error mt-md" role="alert">
          {groupsError}
        </div>
      ) : null}

      {actionError ? (
        <div className="alert-error alert-dismissible mt-md" role="alert">
          <span>{actionError}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActionError(null)}
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {loadingGroups ? (
        <div className="card" role="status">
          <p className="muted">Cargando grupos de discipulado...</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="card empty-hero">
          <h2>Aún no tienes grupos creados</h2>
          <p className="muted empty-hero-desc">
            Crea tu primer grupo de discipulado o célula para generar un código de invitación. Tus
            miembros podrán unirse desde la app móvil en <strong>Perfil → Grupos</strong>.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingGroup(null);
              setGroupModalOpen(true);
            }}
          >
            Crear primer grupo
          </button>
        </div>
      ) : (
        <>
          {/* Selector de grupos */}
          <div className="groups-strip" role="group" aria-label="Seleccionar grupo">
            {groups.map((group) => {
              const active = group.id === selectedGroupId;
              return (
                <button
                  key={group.id}
                  type="button"
                  className={`group-tab-card ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setSelectedGroupId(group.id)}
                >
                  <div className="group-tab-name">{group.name}</div>
                  <div className="group-tab-meta">
                    <span className="tabular-nums">{group.memberCount} miembros</span>
                    <span aria-hidden="true">·</span>
                    <span className="mono">{group.inviteCode}</span>
                  </div>
                  {isAdmin && scope === 'all' ? (
                    <div className="group-tab-leader">Líder: {group.leaderName}</div>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Detalle del grupo seleccionado */}
          {selectedGroup ? (
            <section className="card">
              <div className="group-detail-header">
                <div>
                  <div className="group-title-row">
                    <h2>{selectedGroup.name}</h2>
                    {selectedGroup.activePlanTitle ? (
                      <span className="badge">Plan sugerido: {selectedGroup.activePlanTitle}</span>
                    ) : null}
                  </div>
                  {selectedGroup.description ? (
                    <p className="muted mt-2xs">{selectedGroup.description}</p>
                  ) : null}
                  <p className="table-sub mt-2xs">
                    Líder: <strong>{selectedGroup.leaderName}</strong> ·{' '}
                    {metrics?.totalMembers ?? selectedGroup.memberCount} integrantes
                  </p>
                </div>

                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void loadMembers(selectedGroup.id)}
                    disabled={loadingMembers}
                  >
                    {loadingMembers ? 'Actualizando...' : 'Actualizar'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEditingGroup(selectedGroup);
                      setGroupModalOpen(true);
                    }}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => setPendingConfirm({ kind: 'delete_group', group: selectedGroup })}
                    disabled={deletingGroup}
                  >
                    {deletingGroup ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </div>
              </div>

              {/* Banner ámbar del código de invitación estilo Stitch */}
              <div className="invite-amber-banner">
                <div>
                  <div className="invite-banner-label">Código de invitación</div>
                  <div className="invite-amber-code">{selectedGroup.inviteCode}</div>
                </div>
                <div className="row-actions">
                  <CopyButton
                    text={selectedGroup.inviteCode}
                    className="btn btn-secondary btn-sm"
                    copiedMessage={`Código ${selectedGroup.inviteCode} copiado`}
                    failedMessage="No se pudo copiar el código"
                    copiedChildren="✓ Código copiado"
                    failedChildren="Error al copiar"
                  >
                    Copiar código
                  </CopyButton>
                  <CopyButton
                    text={inviteShareMessage}
                    className="btn btn-primary btn-sm"
                    copiedMessage="Mensaje de invitación copiado"
                    failedMessage="No se pudo copiar la invitación"
                    copiedChildren="✓ Invitación copiada"
                    failedChildren="Error al copiar"
                  >
                    Compartir invitación
                  </CopyButton>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setPendingConfirm({ kind: 'regenerate_code', group: selectedGroup })
                    }
                    disabled={regeneratingCode}
                    aria-label="Regenerar código de invitación"
                    title="Regenerar código de invitación"
                  >
                    <span aria-hidden="true">{regeneratingCode ? '...' : '↻'}</span>
                  </button>
                </div>
              </div>

              {/* Barra proporcional de Salud del grupo */}
              {metrics && metrics.totalMembers > 0 ? (() => {
                const total = metrics.totalMembers;
                const activePct = Number(((statusCounts.active / total) * 100).toFixed(1));
                const moderatePct = Number(
                  (((statusCounts.moderate + statusCounts.new_member) / total) * 100).toFixed(1)
                );
                const inactivePct = Number(((statusCounts.inactive / total) * 100).toFixed(1));

                return (
                  <div style={{ marginBlockEnd: '1rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        marginBlockEnd: '0.45rem',
                        fontSize: '0.82rem',
                      }}
                    >
                      <strong>
                        Salud del grupo ({total} {total === 1 ? 'miembro' : 'miembros'})
                      </strong>
                      <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
                        <span className="tabular-nums">
                          <span style={{ color: 'var(--primary)' }}>●</span> Activos {activePct}%
                        </span>
                        <span className="tabular-nums">
                          <span style={{ color: '#f59e0b' }}>●</span> Moderados {moderatePct}%
                        </span>
                        <span className="tabular-nums">
                          <span style={{ color: '#e85d75' }}>●</span> Seguimiento {inactivePct}%
                        </span>
                      </div>
                    </div>
                    <div className="health-stacked-bar" aria-hidden="true">
                      {activePct > 0 ? (
                        <div className="health-seg-active" style={{ width: `${activePct}%` }} />
                      ) : null}
                      {moderatePct > 0 ? (
                        <div className="health-seg-moderate" style={{ width: `${moderatePct}%` }} />
                      ) : null}
                      {inactivePct > 0 ? (
                        <div className="health-seg-inactive" style={{ width: `${inactivePct}%` }} />
                      ) : null}
                    </div>
                  </div>
                );
              })() : null}

              {/* Filtros y búsqueda */}
              <search className="toolbar" aria-label="Buscar y filtrar miembros del grupo">
                <label htmlFor={searchId} className="visually-hidden">
                  Buscar miembro o plan
                </label>
                <input
                  id={searchId}
                  type="search"
                  className="search-input"
                  enterKeyHint="search"
                  placeholder="Buscar miembro o plan..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <div className="filter-pills" role="group" aria-label="Filtrar por estado">
                  {(
                    [
                      ['all', `Todos (${statusCounts.all})`],
                      ['inactive', `Requieren ánimo (${statusCounts.inactive})`],
                      ['active', `Constantes (${statusCounts.active})`],
                      ['moderate', `En ritmo (${statusCounts.moderate})`],
                      ['new_member', `Nuevos (${statusCounts.new_member})`],
                    ] as Array<[StatusFilter, string]>
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`pill-btn ${statusFilter === value ? 'active' : ''} ${
                        value === 'inactive' ? 'pill-alert' : ''
                      }`}
                      aria-pressed={statusFilter === value}
                      onClick={() => setStatusFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </search>

              {membersError ? (
                <div className="alert-error mt-sm" role="alert">
                  {membersError}
                </div>
              ) : loadingMembers ? (
                <p className="muted mt-md" role="status">
                  Cargando avance de los miembros...
                </p>
              ) : members.length === 0 ? (
                <div className="empty-state">
                  Este grupo todavía no tiene integrantes. Comparte el código{' '}
                  <strong className="mono">{selectedGroup.inviteCode}</strong> para que los
                  miembros se unan desde la app móvil (<strong>Comunidad → Grupos</strong>).
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="empty-state">
                  No se encontraron miembros que coincidan con el filtro seleccionado.
                </div>
              ) : (
                <section className="member-cards-stack" aria-labelledby={membersTableCaptionId}>
                  <h3 id={membersTableCaptionId} className="visually-hidden">
                    Integrantes y métricas de lectura del grupo {selectedGroup.name}
                  </h3>
                  {filteredMembers.map((member) => {
                    const statusMeta = getStatusBadgeMeta(member);
                    const avatarTone =
                      member.status === 'inactive'
                        ? 'avatar-soft--coral'
                        : member.status === 'moderate'
                          ? 'avatar-soft--amber'
                          : '';

                    return (
                      <div key={member.userId} className="member-visual-card">
                        <div className="member-card-top">
                          <div className="member-ident">
                            <UserAvatar
                              avatarUrl={member.avatarUrl}
                              name={member.fullName}
                              email={member.email}
                              className={`avatar-soft ${avatarTone}`}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="member-link-btn"
                                onClick={() => setDetailMember(member)}
                              >
                                {member.fullName}
                              </button>
                              <span className={`badge ${statusMeta.className}`}>
                                {statusMeta.label}
                              </span>
                              {member.hasReadToday ? (
                                <span className="badge badge-success">
                                  <span aria-hidden="true">✓</span> Leyó hoy
                                </span>
                              ) : null}
                              {member.currentStreak >= 1 ? (
                                <span className="badge badge-streak tabular-nums">
                                  <span aria-hidden="true">🔥</span> {member.currentStreak}{' '}
                                  {member.currentStreak === 1 ? 'día' : 'días'}
                                </span>
                              ) : null}
                              <span className="badge badge-neutral">
                                {member.activePlanTitle ?? 'Lectura libre'}
                              </span>
                            </div>
                          </div>

                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              aria-label={`Ver avance de ${member.fullName}`}
                              onClick={() => setDetailMember(member)}
                            >
                              Ver avance
                            </button>
                            <button
                              type="button"
                              className="btn-encourage-warm"
                              aria-label={`Enviar ánimo a ${member.fullName}`}
                              onClick={() => setEncourageMember(member)}
                            >
                              <span aria-hidden="true">💛</span> Animar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost-danger btn-sm"
                              aria-label={`Remover a ${member.fullName} del grupo`}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: 'remove_member',
                                  group: selectedGroup,
                                  member,
                                })
                              }
                              disabled={removingUserId === member.userId}
                            >
                              {removingUserId === member.userId ? '...' : 'Remover'}
                            </button>
                          </div>
                        </div>

                        <div className="member-card-bottom">
                          <div className="seven-day-wrap">
                            <span>Últimos 7 días:</span>
                            <MemberSevenDayStrip
                              activeDays={member.activeDaysLast7Days}
                              status={member.status}
                            />
                            <strong className="tabular-nums" style={{ color: 'var(--text)' }}>
                              {member.chaptersLast7Days}{' '}
                              {member.chaptersLast7Days === 1 ? 'cap' : 'caps'}
                            </strong>
                          </div>

                          <span>
                            Última lectura:{' '}
                            <strong style={{ color: 'var(--text)' }}>
                              {formatLastReadingLabel(
                                member.lastReadingDate,
                                member.daysSinceLastReading
                              )}
                            </strong>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
            </section>
          ) : null}
        </>
      )}

      {profile ? (
        <GroupFormModal
          open={groupModalOpen}
          leaderId={profile.id}
          initialGroup={editingGroup}
          onClose={() => setGroupModalOpen(false)}
          onSaved={(savedId) => {
            void loadGroups(savedId);
          }}
        />
      ) : null}

      <MemberDetailModal
        member={detailMember}
        groupName={selectedGroup?.name ?? ''}
        onClose={() => setDetailMember(null)}
        onEncourage={(member) => {
          setDetailMember(null);
          setEncourageMember(member);
        }}
      />

      <EncouragementModal
        member={encourageMember}
        groupId={selectedGroup?.id ?? null}
        groupName={selectedGroup?.name ?? ''}
        onClose={() => setEncourageMember(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm && confirmDialogConfig)}
        title={confirmDialogConfig?.title ?? ''}
        message={confirmDialogConfig?.message ?? ''}
        detail={confirmDialogConfig?.detail}
        confirmLabel={confirmDialogConfig?.confirmLabel}
        destructive={confirmDialogConfig?.destructive}
        onConfirm={() => {
          if (pendingConfirm) {
            void executePendingConfirm(pendingConfirm);
          }
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}

function getStatusBadgeMeta(member: MemberPastoralSummary): {
  label: string;
  className: string;
} {
  switch (member.status) {
    case 'active':
      return { label: 'Constante', className: 'badge-success' };
    case 'moderate':
      return { label: 'En ritmo', className: 'badge-info' };
    case 'new_member':
      return { label: 'Nuevo ingreso', className: 'badge-neutral' };
    case 'inactive':
      return {
        label:
          member.daysSinceLastReading !== null
            ? `Inactivo (+${member.daysSinceLastReading}d)`
            : 'Sin lecturas (+5d)',
        className: 'badge-danger',
      };
  }
}
