import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  buildInviteShareMessage,
  formatShortDateLabel,
  normalizeInviteCode,
  toLocalDateStringFromIsoOrTimestamp,
  type GroupWithMeta,
  type LeaderRequest,
  type UserRole,
} from '@reading-devo/shared';
import {
  cancelMyLeaderRequest,
  deleteGroup,
  fetchMyGroups,
  fetchMyLatestLeaderRequest,
  joinGroupByCode,
  leaveGroup,
  submitLeaderRequest,
} from '@/services/groupService';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction, shareOrCopyMessage, showAlertMessage } from '@/utils/confirmDialog';
import { CreateGroupModal } from './CreateGroupModal';
import { GroupFriendsModal } from './GroupFriendsModal';
import { GroupSummaryModal } from './GroupSummaryModal';

interface DiscipleshipGroupsSectionProps {
  userId: string;
  role: UserRole;
  refreshSignal: number;
  joinModalVisible?: boolean;
  onCloseJoinModal?: () => void;
}

export function DiscipleshipGroupsSection({
  userId,
  role,
  refreshSignal,
  joinModalVisible = false,
  onCloseJoinModal,
}: DiscipleshipGroupsSectionProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const canLeadGroups = role === 'leader' || role === 'admin';

  const [groups, setGroups] = useState<GroupWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (joinModalVisible) {
      setJoinFeedback(null);
    }
  }, [joinModalVisible]);

  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [leavingGroupId, setLeavingGroupId] = useState<string | null>(null);
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [summaryGroup, setSummaryGroup] = useState<GroupWithMeta | null>(null);
  const [friendsGroup, setFriendsGroup] = useState<GroupWithMeta | null>(null);

  // Solicitud de rol de líder (solo para usuarios con role = 'user')
  const [leaderRequest, setLeaderRequest] = useState<LeaderRequest | null>(null);
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [cancellingRequest, setCancellingRequest] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [groupsRes, requestRes] = await Promise.all([
        fetchMyGroups(),
        canLeadGroups ? Promise.resolve({ data: null, error: null }) : fetchMyLatestLeaderRequest(userId),
      ]);

      if (!canLeadGroups && !requestRes.error) {
        setLeaderRequest(requestRes.data);
      } else if (canLeadGroups) {
        setLeaderRequest(null);
      }

      if (groupsRes.error) {
        setLoadError(groupsRes.error);
        return;
      }

      setGroups(groupsRes.data);
    } finally {
      setLoading(false);
    }
  }, [canLeadGroups, userId]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups, refreshSignal]);

  const ledGroups = useMemo(() => groups.filter((g) => g.isLeader), [groups]);
  const memberGroups = useMemo(() => groups.filter((g) => !g.isLeader), [groups]);

  async function handleJoinGroup() {
    const normalized = normalizeInviteCode(inviteCodeInput);
    if (!normalized) {
      setJoinFeedback({
        type: 'error',
        text: 'Escribe el código de invitación que te compartió tu líder.',
      });
      return;
    }

    setJoinFeedback(null);
    setJoining(true);
    try {
      const result = await joinGroupByCode(normalized);

      if (result.error) {
        setJoinFeedback({ type: 'error', text: result.error });
        return;
      }

      const alreadyMember = groups.some((g) => g.id === result.groupId);
      setInviteCodeInput('');
      setJoinFeedback({
        type: 'success',
        text: alreadyMember
          ? 'Ya formabas parte de este grupo.'
          : '¡Te uniste al grupo de discipulado correctamente!',
      });
      await loadGroups();
    } finally {
      setJoining(false);
    }
  }

  async function handleSubmitLeaderRequest() {
    if (submittingRequest) return;
    setSubmittingRequest(true);
    setRequestFeedback(null);
    try {
      const res = await submitLeaderRequest(requestReason);
      if (res.error) {
        setRequestFeedback({ type: 'error', text: res.error });
        return;
      }
      setLeaderRequest(res.data);
      setRequestReason('');
      setRequestFormOpen(false);
      setRequestFeedback({
        type: 'success',
        text: '¡Solicitud enviada! Un administrador la revisará pronto.',
      });
    } finally {
      setSubmittingRequest(false);
    }
  }

  function handleCancelLeaderRequest() {
    if (!leaderRequest || cancellingRequest) return;
    const requestId = leaderRequest.id;
    confirmAction({
      title: 'Cancelar solicitud',
      message: '¿Deseas cancelar tu solicitud pendiente para ser líder?',
      confirmLabel: 'Sí, cancelar',
      cancelLabel: 'Volver',
      destructive: true,
      onConfirm: async () => {
        setCancellingRequest(true);
        setRequestFeedback(null);
        try {
          const res = await cancelMyLeaderRequest(requestId);
          if (res.error) {
            setRequestFeedback({ type: 'error', text: res.error });
            return;
          }
          setLeaderRequest((prev) => (prev ? { ...prev, status: 'cancelled' } : null));
          setRequestFeedback({
            type: 'success',
            text: 'Tu solicitud fue cancelada.',
          });
        } finally {
          setCancellingRequest(false);
        }
      },
    });
  }

  async function handleCopyInviteCode(group: GroupWithMeta) {
    await Clipboard.setStringAsync(group.inviteCode);
    setCopiedGroupId(group.id);
    setTimeout(() => {
      setCopiedGroupId((current) => (current === group.id ? null : current));
    }, 2000);
  }

  async function handleShareInvite(group: GroupWithMeta) {
    const outcome = await shareOrCopyMessage(
      buildInviteShareMessage({
        groupName: group.name,
        inviteCode: group.inviteCode,
      })
    );
    if (outcome === 'copied') {
      showAlertMessage('Invitación copiada', 'El texto de invitación se copió al portapapeles.');
    }
  }

  function handleConfirmLeave(group: GroupWithMeta) {
    confirmAction({
      title: 'Salir del grupo',
      message: `¿Deseas salir de "${group.name}"? Podrás volver a unirte más adelante con su código de invitación.`,
      confirmLabel: 'Salir del grupo',
      destructive: true,
      onConfirm: async () => {
        setLeavingGroupId(group.id);
        try {
          const { error } = await leaveGroup(group.id, userId);
          if (error) {
            showAlertMessage('Error', error);
            return;
          }
          setGroups((prev) => prev.filter((item) => item.id !== group.id));
        } finally {
          setLeavingGroupId(null);
        }
      },
    });
  }

  function handleConfirmDeleteGroup(group: GroupWithMeta) {
    confirmAction({
      title: 'Eliminar grupo',
      message: `¿Seguro que deseas eliminar "${group.name}"? Se perderán las membresías asociadas (las lecturas de cada miembro se conservan).`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        setDeletingGroupId(group.id);
        try {
          const { error } = await deleteGroup(group.id);
          if (error) {
            showAlertMessage('Error', error);
            return;
          }
          setGroups((prev) => prev.filter((item) => item.id !== group.id));
        } finally {
          setDeletingGroupId(null);
        }
      },
    });
  }

  return (
    <View style={styles.wrapper}>
      {canLeadGroups ? (
        <View style={styles.leaderActionRow}>
          <Pressable
            style={styles.createBtn}
            onPress={() => setCreateModalVisible(true)}
          >
            <Ionicons name="add" size={16} color={colors.onPrimary} />
            <Text style={styles.createBtnText}>Crear grupo</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Listado directo de grupos */}
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.mutedText}>Cargando tus grupos...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.errorStateBox}>
          <Text style={styles.errorStateText}>{loadError}</Text>
          <Pressable style={styles.retryBtn} onPress={() => void loadGroups()}>
            <Text style={styles.retryBtnText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : groups.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Aún no participas en ningún grupo</Text>
          <Text style={styles.emptyHint}>
            {canLeadGroups
              ? 'Crea tu primer grupo de discipulado o usa "+ Unirme" arriba para unirte con un código.'
              : 'Toca "+ Unirme" arriba a la derecha e ingresa el código de invitación que te compartió tu líder.'}
          </Text>
        </View>
      ) : (
        <View style={styles.groupsList}>
          {/* Grupos que lidero */}
          {ledGroups.length > 0 ? (
            <View style={styles.groupBucket}>
              <Text style={styles.bucketTitle}>Grupos que lidero ({ledGroups.length})</Text>
              {ledGroups.map((group) => {
                const isCopied = copiedGroupId === group.id;
                return (
                  <View key={group.id} style={styles.groupItemCard}>
                    <View style={styles.groupItemTop}>
                      <View style={styles.groupItemInfo}>
                        <Text style={styles.groupName}>{group.name}</Text>
                        {group.description ? (
                          <Text style={styles.groupDesc} numberOfLines={2}>
                            {group.description}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.leaderPill}>
                        <Text style={styles.leaderPillText}>Líder</Text>
                      </View>
                    </View>

                    <View style={styles.metaRow}>
                      <View style={styles.metaChip}>
                        <Ionicons name="people-outline" size={13} color={colors.textSecondary} />
                        <Text style={styles.metaText}>
                          {group.memberCount} {group.memberCount === 1 ? 'miembro' : 'miembros'}
                        </Text>
                      </View>
                      {group.activePlanTitle ? (
                        <View style={styles.metaChip}>
                          <Ionicons name="layers-outline" size={13} color={colors.textSecondary} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {group.activePlanTitle}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Código de invitación */}
                    <View style={styles.inviteInlineBox}>
                      <View>
                        <Text style={styles.inviteMiniLabel}>Código</Text>
                        <Text style={styles.inviteMiniCode}>{group.inviteCode}</Text>
                      </View>
                      <View style={styles.inviteInlineActions}>
                        <Pressable
                          style={styles.inlineBtn}
                          onPress={() => void handleCopyInviteCode(group)}
                        >
                          <Ionicons
                            name={isCopied ? 'checkmark-outline' : 'copy-outline'}
                            size={14}
                            color={colors.primaryText}
                          />
                          <Text style={styles.inlineBtnText}>
                            {isCopied ? 'Copiado' : 'Copiar'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.inlineBtn}
                          onPress={() => void handleShareInvite(group)}
                        >
                          <Ionicons
                            name="share-social-outline"
                            size={14}
                            color={colors.primaryText}
                          />
                          <Text style={styles.inlineBtnText}>Compartir</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.groupFooterActions}>
                      <Pressable
                        style={styles.summaryBtn}
                        onPress={() => setSummaryGroup(group)}
                      >
                        <Ionicons name="stats-chart-outline" size={15} color={colors.onPrimary} />
                        <Text style={styles.summaryBtnText}>Resumen pastoral</Text>
                      </Pressable>
                      <Pressable
                        style={styles.friendsInlineBtn}
                        onPress={() => setFriendsGroup(group)}
                      >
                        <Ionicons name="heart-outline" size={15} color={colors.primaryText} />
                        <Text style={styles.friendsInlineBtnText}>Amigos</Text>
                      </Pressable>
                      <Pressable
                        style={styles.trashBtn}
                        onPress={() => handleConfirmDeleteGroup(group)}
                        disabled={deletingGroupId === group.id}
                      >
                        {deletingGroupId === group.id ? (
                          <ActivityIndicator size="small" color={colors.danger} />
                        ) : (
                          <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        )}
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Grupos a los que pertenezco */}
          {memberGroups.length > 0 ? (
            <View style={styles.groupBucket}>
              <Text style={styles.bucketTitle}>
                Mis grupos ({memberGroups.length})
              </Text>
              {memberGroups.map((group) => (
                <View key={group.id} style={styles.groupItemCard}>
                  <View style={styles.groupItemTop}>
                    <View style={styles.groupItemInfo}>
                      <Text style={styles.groupName}>{group.name}</Text>
                      {group.description ? (
                        <Text style={styles.groupDesc} numberOfLines={2}>
                          {group.description}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.memberPill}>
                      <Text style={styles.memberPillText}>Miembro</Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaChip}>
                      <Ionicons name="person-outline" size={13} color={colors.textSecondary} />
                      <Text style={styles.metaText}>Líder: {group.leaderName}</Text>
                    </View>
                    <View style={styles.metaChip}>
                      <Ionicons name="people-outline" size={13} color={colors.textSecondary} />
                      <Text style={styles.metaText}>
                        {group.memberCount} {group.memberCount === 1 ? 'miembro' : 'miembros'}
                      </Text>
                    </View>
                  </View>

                  {group.activePlanTitle ? (
                    <View style={styles.planSuggestRow}>
                      <Ionicons name="book-outline" size={13} color={colors.primaryText} />
                      <Text style={styles.planSuggestText}>
                        Plan sugerido: {group.activePlanTitle}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.memberActionsRow}>
                    <Pressable
                      style={styles.friendsBtn}
                      onPress={() => setFriendsGroup(group)}
                    >
                      <Ionicons name="people-outline" size={15} color={colors.onPrimary} />
                      <Text style={styles.friendsBtnText}>Ver amigos y animar</Text>
                    </Pressable>

                    <Pressable
                      style={styles.leaveBtn}
                      onPress={() => handleConfirmLeave(group)}
                      disabled={leavingGroupId === group.id}
                    >
                      {leavingGroupId === group.id ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <>
                          <Ionicons name="exit-outline" size={15} color={colors.danger} />
                          <Text style={styles.leaveBtnText}>Salir</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}

      {/* Al final: Solicitud de rol de líder (solo para miembros) */}
      {!canLeadGroups ? (
        <View style={styles.leaderRequestCard}>
          <View style={styles.leaderRequestHeader}>
            <Ionicons name="ribbon-outline" size={18} color={colors.primaryText} />
            <Text style={styles.leaderRequestTitle}>¿Diriges un grupo o célula?</Text>
          </View>

          {leaderRequest?.status === 'pending' ? (
            <View style={styles.leaderRequestBody}>
              <View style={styles.pendingPill}>
                <Ionicons name="time-outline" size={13} color={colors.warningText} />
                <Text style={styles.pendingPillText}>Solicitud en revisión</Text>
              </View>
              <Text style={styles.leaderRequestHint}>
                Enviada el{' '}
                {formatShortDateLabel(
                  toLocalDateStringFromIsoOrTimestamp(leaderRequest.created_at) ?? ''
                )}
                . Cuando un administrador la apruebe, podrás crear y supervisar tus grupos.
              </Text>
              {leaderRequest.reason ? (
                <Text style={styles.leaderRequestQuote}>“{leaderRequest.reason}”</Text>
              ) : null}
              <Pressable
                style={[styles.cancelReqBtn, cancellingRequest && styles.btnDisabled]}
                disabled={cancellingRequest}
                onPress={() => void handleCancelLeaderRequest()}
              >
                <Text style={styles.cancelReqBtnText}>
                  {cancellingRequest ? 'Cancelando...' : 'Cancelar solicitud'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.leaderRequestBody}>
              {leaderRequest?.status === 'rejected' ? (
                <View style={styles.rejectedBox}>
                  <Text style={styles.rejectedTitle}>Tu solicitud anterior no fue aprobada</Text>
                  {leaderRequest.review_note ? (
                    <Text style={styles.rejectedNote}>Nota: {leaderRequest.review_note}</Text>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.leaderRequestHint}>
                  Solicita el rol de líder para crear tus propios grupos de discipulado y acompañar el progreso de lectura de tus miembros.
                </Text>
              )}

              {requestFormOpen ? (
                <View style={styles.requestForm}>
                  <TextInput
                    style={styles.reasonInput}
                    placeholder="Motivo o ministerio (opcional, ej. Líder de jóvenes)"
                    placeholderTextColor={colors.textSecondary}
                    value={requestReason}
                    onChangeText={setRequestReason}
                    maxLength={300}
                    multiline
                    editable={!submittingRequest}
                  />
                  <View style={styles.requestFormActions}>
                    <Pressable
                      style={styles.cancelFormBtn}
                      disabled={submittingRequest}
                      onPress={() => {
                        setRequestFormOpen(false);
                        setRequestFeedback(null);
                      }}
                    >
                      <Text style={styles.cancelFormBtnText}>Cancelar</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.submitReqBtn, submittingRequest && styles.btnDisabled]}
                      disabled={submittingRequest}
                      onPress={() => void handleSubmitLeaderRequest()}
                    >
                      {submittingRequest ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <Text style={styles.submitReqBtnText}>Enviar solicitud</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  style={styles.openReqBtn}
                  onPress={() => {
                    setRequestFormOpen(true);
                    setRequestFeedback(null);
                  }}
                >
                  <Ionicons name="paper-plane-outline" size={15} color={colors.onPrimary} />
                  <Text style={styles.openReqBtnText}>
                    {leaderRequest?.status === 'rejected'
                      ? 'Enviar nueva solicitud'
                      : 'Solicitar ser líder'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {requestFeedback ? (
            <View
              style={[
                styles.feedbackBox,
                requestFeedback.type === 'success'
                  ? styles.feedbackSuccess
                  : styles.feedbackError,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  requestFeedback.type === 'success'
                    ? styles.feedbackTextSuccess
                    : styles.feedbackTextError,
                ]}
              >
                {requestFeedback.text}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Modal: Unirme con código de invitación */}
      <Modal
        visible={joinModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!joining) onCloseJoinModal?.();
        }}
      >
        <ModalKeyboardView style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalDismiss}
            onPress={() => {
              if (!joining) onCloseJoinModal?.();
            }}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Unirme a un grupo</Text>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => {
                  if (!joining) onCloseJoinModal?.();
                }}
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.joinSection}>
              <Text style={styles.subLabel}>Código de invitación</Text>
              <View style={styles.joinRow}>
                <TextInput
                  style={styles.codeInput}
                  placeholder="Ej. ABC123"
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={12}
                  value={inviteCodeInput}
                  onChangeText={(text) => {
                    setInviteCodeInput(text.toUpperCase());
                    if (joinFeedback) setJoinFeedback(null);
                  }}
                  editable={!joining}
                />
                <Pressable
                  style={[
                    styles.joinBtn,
                    (joining || inviteCodeInput.trim().length === 0) && styles.btnDisabled,
                  ]}
                  onPress={() => void handleJoinGroup()}
                  disabled={joining || inviteCodeInput.trim().length === 0}
                >
                  {joining ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.joinBtnText}>Unirme</Text>
                  )}
                </Pressable>
              </View>

              {joinFeedback ? (
                <View
                  style={[
                    styles.feedbackBox,
                    joinFeedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
                  ]}
                >
                  <Ionicons
                    name={
                      joinFeedback.type === 'success'
                        ? 'checkmark-circle-outline'
                        : 'alert-circle-outline'
                    }
                    size={16}
                    color={joinFeedback.type === 'success' ? colors.success : colors.danger}
                  />
                  <Text
                    style={[
                      styles.feedbackText,
                      joinFeedback.type === 'success'
                        ? styles.feedbackTextSuccess
                        : styles.feedbackTextError,
                    ]}
                  >
                    {joinFeedback.text}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.privacyBanner}>
              <Ionicons name="lock-closed-outline" size={15} color={colors.primaryText} />
              <Text style={styles.privacyText}>
                Tus reflexiones devocionales y oraciones son 100% privadas. Tus amigos del grupo solo ven si leíste hoy y tu racha activa; los líderes ven tu avance cuantitativo.
              </Text>
            </View>
          </View>
        </ModalKeyboardView>
      </Modal>

      {/* Modales para Líder/Admin */}
      <CreateGroupModal
        visible={createModalVisible}
        leaderId={userId}
        onClose={() => setCreateModalVisible(false)}
        onCreated={() => {
          void loadGroups();
        }}
      />

      <GroupSummaryModal
        visible={Boolean(summaryGroup)}
        group={summaryGroup}
        onClose={() => setSummaryGroup(null)}
        onGroupUpdated={() => {
          void loadGroups();
        }}
      />

      <GroupFriendsModal
        visible={Boolean(friendsGroup)}
        group={friendsGroup}
        onClose={() => setFriendsGroup(null)}
      />
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    createBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 10,
    },
    createBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    privacyBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderRadius: 10,
      padding: 10,
    },
    privacyText: { flex: 1, fontSize: 12, color: colors.primaryText, lineHeight: 17 },
    joinSection: { gap: 8 },
    subLabel: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    joinRow: { flexDirection: 'row', gap: 8 },
    codeInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 11,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 1.5,
    },
    joinBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 90,
    },
    joinBtnText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
    btnDisabled: { opacity: 0.55 },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
    },
    feedbackSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
    feedbackError: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    feedbackText: { flex: 1, fontSize: 12, lineHeight: 17 },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextError: { color: colors.danger },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 12,
    },
    mutedText: { fontSize: 13, color: colors.textSecondary },
    errorStateBox: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 12,
      padding: 12,
      gap: 10,
    },
    errorStateText: { fontSize: 13, color: colors.danger, lineHeight: 18 },
    retryBtn: {
      alignSelf: 'flex-start',
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    retryBtnText: { fontSize: 12, fontWeight: '700', color: colors.danger },
    emptyBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 4,
    },
    emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
    emptyHint: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
    groupsList: { gap: 16 },
    groupBucket: { gap: 10 },
    bucketTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    groupItemCard: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    groupItemTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    groupItemInfo: { flex: 1, gap: 3 },
    groupName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    groupDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
    leaderPill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    leaderPillText: { fontSize: 11, fontWeight: '700', color: colors.primaryText },
    memberPill: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    memberPillText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metaText: { fontSize: 12, color: colors.textSecondary },
    inviteInlineBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    inviteMiniLabel: { fontSize: 10, fontWeight: '600', color: colors.textSecondary },
    inviteMiniCode: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.primaryText,
      letterSpacing: 2,
    },
    inviteInlineActions: { flexDirection: 'row', gap: 6 },
    inlineBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      borderRadius: 8,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    inlineBtnText: { fontSize: 12, fontWeight: '600', color: colors.primaryText },
    groupFooterActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    summaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
    },
    summaryBtnText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
    trashBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    planSuggestRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    planSuggestText: { fontSize: 12, fontWeight: '600', color: colors.primaryText },
    leaveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.surface,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 14,
      flexShrink: 0,
    },
    leaveBtnText: { fontSize: 13, fontWeight: '600', color: colors.danger },
    leaderRequestCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    leaderRequestHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    leaderRequestTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    leaderRequestBody: {
      gap: 8,
    },
    leaderRequestHint: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.textSecondary,
    },
    leaderRequestQuote: {
      fontSize: 12,
      fontStyle: 'italic',
      color: colors.textPrimary,
      backgroundColor: colors.surface,
      padding: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pendingPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    pendingPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.warningText,
    },
    rejectedBox: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderWidth: 1,
      borderRadius: 8,
      padding: 9,
      gap: 3,
    },
    rejectedTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    rejectedNote: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    openReqBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 14,
    },
    openReqBtnText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    requestForm: {
      gap: 8,
    },
    reasonInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      minHeight: 68,
      textAlignVertical: 'top',
      color: colors.textPrimary,
      fontSize: 13,
    },
    requestFormActions: {
      flexDirection: 'row',
      gap: 8,
    },
    cancelFormBtn: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    cancelFormBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    submitReqBtn: {
      flex: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    submitReqBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    cancelReqBtn: {
      alignSelf: 'flex-start',
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.surface,
    },
    cancelReqBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.danger,
    },
    friendsInlineBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    friendsInlineBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    memberActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    friendsBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
    },
    friendsBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    wrapper: {
      gap: 14,
    },
    leaderActionRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    modalDismiss: {
      flex: 1,
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 16,
    },
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.border,
      alignSelf: 'center',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalCloseBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
