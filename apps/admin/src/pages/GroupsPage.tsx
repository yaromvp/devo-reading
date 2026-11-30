import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildInviteShareMessage,
  calculateGroupPastoralMetrics,
  formatLastReadingLabel,
  type GroupWithMeta,
  type MemberPastoralSummary,
  type PastoralMemberStatus,
} from '@reading-devo/shared';
import { EncouragementModal } from '../components/EncouragementModal';
import { GroupFormModal } from '../components/GroupFormModal';
import { MemberDetailModal } from '../components/MemberDetailModal';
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

export function GroupsPage({
  initialSelectedGroupId,
  onClearInitialSelection,
}: GroupsPageProps) {
  const { profile } = useAdminAuth();
  const isAdmin = profile?.role === 'admin';

  const [scope, setScope] = useState<AdminGroupScope>(isAdmin ? 'all' : 'mine');
  const [groups, setGroups] = useState<GroupWithMeta[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(initialSelectedGroupId);
  const [members, setMembers] = useState<MemberPastoralSummary[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [copyFeedback, setCopyFeedback] = useState<'code' | 'invite' | null>(null);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupWithMeta | null>(null);
  const [detailMember, setDetailMember] = useState<MemberPastoralSummary | null>(null);
  const [encourageMember, setEncourageMember] = useState<MemberPastoralSummary | null>(null);

  const loadGroups = useCallback(
    async (preferredGroupId?: string | null) => {
      if (!profile) return;
      setLoadingGroups(true);
      setGroupsError(null);
      const res = await fetchPastoralGroups(profile.id, profile.role, isAdmin ? scope : 'mine');
      setLoadingGroups(false);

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
    },
    [isAdmin, profile, scope]
  );

  useEffect(() => {
    void loadGroups(initialSelectedGroupId);
    if (initialSelectedGroupId) {
      onClearInitialSelection?.();
    }
  }, [initialSelectedGroupId, loadGroups, onClearInitialSelection]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const loadMembers = useCallback(async (groupId: string) => {
    setLoadingMembers(true);
    setMembersError(null);
    const res = await fetchGroupPastoralSummary(groupId);
    setLoadingMembers(false);

    if (res.error) {
      setMembersError(res.error);
      setMembers([]);
      return;
    }

    setMembers(res.data);
  }, []);

  useEffect(() => {
    if (!selectedGroupId) {
      setMembers([]);
      return;
    }
    setSearchTerm('');
    setStatusFilter('all');
    void loadMembers(selectedGroupId);
  }, [loadMembers, selectedGroupId]);

  const metrics = useMemo(() => {
    if (!selectedGroup) return null;
    return calculateGroupPastoralMetrics(selectedGroup, members);
  }, [members, selectedGroup]);

  const filteredMembers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return members
      .filter((m) => {
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (!query) return true;
        return (
          m.fullName.toLowerCase().includes(query) ||
          (m.activePlanTitle ?? '').toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        if (a.needsFollowUp !== b.needsFollowUp) return a.needsFollowUp ? -1 : 1;
        return b.chaptersLast7Days - a.chaptersLast7Days;
      });
  }, [members, searchTerm, statusFilter]);

  async function handleCopyText(kind: 'code' | 'invite') {
    if (!selectedGroup) return;
    const text =
      kind === 'code'
        ? selectedGroup.inviteCode
        : buildInviteShareMessage({
            groupName: selectedGroup.name,
            inviteCode: selectedGroup.inviteCode,
          });
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(kind);
      setTimeout(() => setCopyFeedback(null), 2200);
    } catch {
      // Ignorar si portapapeles no disponible
    }
  }

  async function handleRegenerateCode() {
    if (!selectedGroup) return;
    const confirmed = window.confirm(
      '¿Regenerar el código de invitación? El código anterior dejará de funcionar para nuevos ingresos (los miembros actuales no se ven afectados).'
    );
    if (!confirmed) return;

    setRegeneratingCode(true);
    const res = await regenerateGroupInviteCode(selectedGroup.id);
    setRegeneratingCode(false);

    if (res.error || !res.inviteCode) {
      window.alert(res.error ?? 'No se pudo regenerar el código.');
      return;
    }

    setGroups((prev) =>
      prev.map((g) => (g.id === selectedGroup.id ? { ...g, inviteCode: res.inviteCode! } : g))
    );
  }

  async function handleDeleteGroup() {
    if (!selectedGroup) return;
    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar el grupo "${selectedGroup.name}"? Se eliminarán las membresías del grupo (el historial de lectura personal de cada usuario se mantiene intacto).`
    );
    if (!confirmed) return;

    setDeletingGroup(true);
    const res = await deleteGroup(selectedGroup.id);
    setDeletingGroup(false);

    if (res.error) {
      window.alert(res.error);
      return;
    }

    await loadGroups(null);
  }

  async function handleRemoveMember(member: MemberPastoralSummary) {
    if (!selectedGroup) return;
    const confirmed = window.confirm(
      `¿Retirar a ${member.fullName} del grupo "${selectedGroup.name}"?`
    );
    if (!confirmed) return;

    setRemovingUserId(member.userId);
    const res = await removeGroupMember(selectedGroup.id, member.userId);
    setRemovingUserId(null);

    if (res.error) {
      window.alert(res.error);
      return;
    }

    setMembers((prev) => prev.filter((item) => item.userId !== member.userId));
    setGroups((prev) =>
      prev.map((g) =>
        g.id === selectedGroup.id ? { ...g, memberCount: Math.max(0, g.memberCount - 1) } : g
      )
    );
  }

  return (
    <div>
      <div className="page-header">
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
            className="btn btn-primary"
            onClick={() => {
              setEditingGroup(null);
              setGroupModalOpen(true);
            }}
          >
            + Nuevo grupo
          </button>
        </div>
      </div>

      {groupsError ? <div className="alert-error" style={{ marginTop: 16 }}>{groupsError}</div> : null}

      {loadingGroups ? (
        <div className="card">
          <p className="muted">Cargando grupos de discipulado...</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="card empty-hero">
          <h3>Aún no tienes grupos creados</h3>
          <p className="muted" style={{ maxWidth: 460 }}>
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
          <div className="groups-strip">
            {groups.map((group) => {
              const active = group.id === selectedGroupId;
              return (
                <button
                  key={group.id}
                  type="button"
                  className={`group-tab-card ${active ? 'active' : ''}`}
                  onClick={() => setSelectedGroupId(group.id)}
                >
                  <div className="group-tab-name">{group.name}</div>
                  <div className="group-tab-meta">
                    <span>{group.memberCount} miembros</span>
                    <span>·</span>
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
            <div className="card">
              <div className="group-detail-header">
                <div>
                  <div className="group-title-row">
                    <h2>{selectedGroup.name}</h2>
                    {selectedGroup.activePlanTitle ? (
                      <span className="badge">Plan sugerido: {selectedGroup.activePlanTitle}</span>
                    ) : null}
                  </div>
                  {selectedGroup.description ? (
                    <p className="muted" style={{ marginTop: 4 }}>
                      {selectedGroup.description}
                    </p>
                  ) : null}
                  <p className="table-sub" style={{ marginTop: 4 }}>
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
                    onClick={() => void handleDeleteGroup()}
                    disabled={deletingGroup}
                  >
                    {deletingGroup ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </div>
              </div>

              {/* Banner del código de invitación */}
              <div className="invite-banner">
                <div>
                  <div className="invite-banner-label">Código de invitación del grupo</div>
                  <div className="invite-banner-code">{selectedGroup.inviteCode}</div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleCopyText('code')}
                  >
                    {copyFeedback === 'code' ? '✓ Código copiado' : 'Copiar código'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void handleCopyText('invite')}
                  >
                    {copyFeedback === 'invite' ? '✓ Invitación copiada' : 'Copiar invitación'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handleRegenerateCode()}
                    disabled={regeneratingCode}
                  >
                    {regeneratingCode ? 'Regenerando...' : 'Regenerar código'}
                  </button>
                </div>
              </div>

              {/* Resumen rápido del grupo */}
              {metrics ? (
                <div className="mini-kpi-row">
                  <div className="mini-kpi">
                    <span className="muted">Activos (7d)</span>
                    <strong>
                      {metrics.activeMembersLast7Days} / {metrics.totalMembers}
                    </strong>
                  </div>
                  <div className="mini-kpi">
                    <span className="muted">Capítulos (7d)</span>
                    <strong>{metrics.totalChaptersLast7Days}</strong>
                  </div>
                  <div className="mini-kpi">
                    <span className="muted">Capítulos (30d)</span>
                    <strong>{metrics.totalChaptersLast30Days}</strong>
                  </div>
                  <div className="mini-kpi">
                    <span className="muted">Promedio días activos</span>
                    <strong>{metrics.averageActiveDaysLast7Days} / 7</strong>
                  </div>
                  <div
                    className={`mini-kpi ${metrics.inactiveMembersCount > 0 ? 'mini-kpi-alert' : ''}`}
                  >
                    <span className="muted">Alertas (+5d)</span>
                    <strong>{metrics.inactiveMembersCount}</strong>
                  </div>
                </div>
              ) : null}

              {/* Filtros y búsqueda */}
              <div className="toolbar">
                <input
                  type="search"
                  className="search-input"
                  placeholder="Buscar miembro o plan..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <div className="filter-pills">
                  {(
                    [
                      ['all', `Todos (${members.length})`],
                      [
                        'inactive',
                        `Requieren ánimo (${members.filter((m) => m.status === 'inactive').length})`,
                      ],
                      ['active', `Constantes (${members.filter((m) => m.status === 'active').length})`],
                      ['moderate', `En ritmo (${members.filter((m) => m.status === 'moderate').length})`],
                      ['new_member', `Nuevos (${members.filter((m) => m.status === 'new_member').length})`],
                    ] as Array<[StatusFilter, string]>
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`pill-btn ${statusFilter === value ? 'active' : ''} ${
                        value === 'inactive' ? 'pill-alert' : ''
                      }`}
                      onClick={() => setStatusFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {membersError ? (
                <div className="alert-error" style={{ marginTop: 12 }}>
                  {membersError}
                </div>
              ) : loadingMembers ? (
                <p className="muted" style={{ marginTop: 16 }}>
                  Cargando avance de los miembros...
                </p>
              ) : members.length === 0 ? (
                <div className="empty-state">
                  Este grupo todavía no tiene integrantes. Comparte el código{' '}
                  <strong className="mono">{selectedGroup.inviteCode}</strong> para que los
                  miembros se unan desde la app móvil (<strong>Perfil → Grupos</strong>).
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="empty-state">
                  No se encontraron miembros que coincidan con el filtro seleccionado.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Miembro</th>
                        <th>Modalidad / Plan</th>
                        <th>Capítulos (7d / 30d)</th>
                        <th>Días Activos (7d)</th>
                        <th>Última Lectura</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMembers.map((member) => {
                        const statusMeta = getStatusBadgeMeta(member);
                        return (
                          <tr
                            key={member.userId}
                            className={member.needsFollowUp ? 'row-alert' : undefined}
                          >
                            <td>
                              <button
                                type="button"
                                className="member-link-btn"
                                onClick={() => setDetailMember(member)}
                              >
                                {member.fullName}
                              </button>
                              {member.joinedAt ? (
                                <div className="table-sub">
                                  Ingreso:{' '}
                                  {new Date(member.joinedAt).toLocaleDateString('es-ES', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </div>
                              ) : null}
                            </td>
                            <td>
                              <div>{member.activePlanTitle ?? 'Lectura libre (ritmo propio)'}</div>
                              {member.activePlanTitle && member.usesFreeReading ? (
                                <span className="table-sub">+ también usa lectura libre</span>
                              ) : null}
                            </td>
                            <td>
                              <strong>{member.chaptersLast7Days}</strong>{' '}
                              <span className="muted">/ {member.chaptersLast30Days}</span>
                            </td>
                            <td>
                              <div className="days-meter">
                                <div className="days-dots" aria-hidden="true">
                                  {Array.from({ length: 7 }, (_, idx) => (
                                    <span
                                      key={idx}
                                      className={`day-dot ${
                                        idx < member.activeDaysLast7Days ? 'filled' : ''
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span className="days-text">{member.activeDaysLast7Days} / 7</span>
                              </div>
                            </td>
                            <td>
                              {formatLastReadingLabel(
                                member.lastReadingDate,
                                member.daysSinceLastReading
                              )}
                            </td>
                            <td>
                              <span className={`badge ${statusMeta.className}`}>
                                {statusMeta.label}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setDetailMember(member)}
                                >
                                  Ver calendario
                                </button>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${
                                    member.needsFollowUp ? 'btn-accent' : 'btn-secondary'
                                  }`}
                                  onClick={() => setEncourageMember(member)}
                                >
                                  Enviar ánimo
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost-danger btn-sm"
                                  onClick={() => void handleRemoveMember(member)}
                                  disabled={removingUserId === member.userId}
                                >
                                  {removingUserId === member.userId ? '...' : 'Remover'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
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
        groupName={selectedGroup?.name ?? ''}
        onClose={() => setEncourageMember(null)}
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
