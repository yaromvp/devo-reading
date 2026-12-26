import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  buildEncouragementMessage,
  buildInviteShareMessage,
  calculateGroupPastoralMetrics,
  formatLastReadingLabel,
  type GroupWithMeta,
  type MemberPastoralSummary,
} from '@reading-devo/shared';
import {
  fetchGroupPastoralSummary,
  regenerateGroupInviteCode,
  removeMemberFromGroup,
} from '@/services/groupService';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction, shareOrCopyMessage, showAlertMessage } from '@/utils/confirmDialog';
import { MemberReadingDetailView } from './MemberReadingDetailView';

interface GroupSummaryModalProps {
  visible: boolean;
  group: GroupWithMeta | null;
  onClose: () => void;
  onGroupUpdated: () => void;
}

type FilterMode = 'all' | 'follow_up';

export function GroupSummaryModal({
  visible,
  group,
  onClose,
  onGroupUpdated,
}: GroupSummaryModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [members, setMembers] = useState<MemberPastoralSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedMember, setSelectedMember] = useState<MemberPastoralSummary | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeInviteCode, setActiveInviteCode] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadSummary = useCallback(async (groupId: string) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchGroupPastoralSummary(groupId);
      if (seq !== requestSeqRef.current) return;

      if (result.error) {
        setError(result.error);
        setMembers([]);
        return;
      }

      setMembers(result.data);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!visible || !group) {
      requestSeqRef.current += 1;
      return;
    }
    setActiveInviteCode(group.inviteCode);
    setFilterMode('all');
    setSelectedMember(null);
    setCopiedCode(false);
    void loadSummary(group.id);
  }, [group, loadSummary, visible]);

  const metrics = useMemo(() => {
    if (!group) return null;
    return calculateGroupPastoralMetrics(
      {
        id: group.id,
        name: group.name,
        inviteCode: activeInviteCode || group.inviteCode,
        leaderName: group.leaderName,
        activePlanTitle: group.activePlanTitle,
      },
      members
    );
  }, [activeInviteCode, group, members]);

  const displayedMembers = useMemo(() => {
    const sorted = [...members].sort((a, b) => {
      if (a.needsFollowUp !== b.needsFollowUp) {
        return a.needsFollowUp ? -1 : 1;
      }
      return b.chaptersLast7Days - a.chaptersLast7Days;
    });
    if (filterMode === 'follow_up') {
      return sorted.filter((m) => m.needsFollowUp);
    }
    return sorted;
  }, [filterMode, members]);

  async function handleCopyCode() {
    if (!activeInviteCode) return;
    await Clipboard.setStringAsync(activeInviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  async function handleShareInvite() {
    if (!group) return;
    const outcome = await shareOrCopyMessage(
      buildInviteShareMessage({
        groupName: group.name,
        inviteCode: activeInviteCode || group.inviteCode,
      })
    );
    if (outcome === 'copied') {
      showAlertMessage('Invitación copiada', 'El mensaje de invitación se copió al portapapeles.');
    }
  }

  function handleConfirmRegenerate() {
    if (!group) return;
    confirmAction({
      title: 'Regenerar código de invitación',
      message:
        'El código anterior dejará de funcionar para nuevos ingresos (los miembros actuales permanecerán en el grupo). ¿Continuar?',
      confirmLabel: 'Regenerar',
      onConfirm: async () => {
        setRegenerating(true);
        try {
          const result = await regenerateGroupInviteCode(group.id);
          if (result.error || !result.inviteCode) {
            showAlertMessage('Error', result.error ?? 'No se pudo regenerar el código.');
            return;
          }
          setActiveInviteCode(result.inviteCode);
          onGroupUpdated();
        } finally {
          setRegenerating(false);
        }
      },
    });
  }

  async function handleSendEncouragement(member: MemberPastoralSummary) {
    if (!group) return;
    const message = buildEncouragementMessage({
      memberName: member.fullName,
      groupName: group.name,
      daysSinceLastReading: member.daysSinceLastReading,
      activePlanTitle: member.activePlanTitle,
      needsFollowUp: member.needsFollowUp,
    });

    const outcome = await shareOrCopyMessage(message);
    if (outcome === 'copied') {
      showAlertMessage(
        'Mensaje de ánimo copiado',
        `Se copió el mensaje personalizado para ${member.fullName}. Ya puedes pegarlo en WhatsApp o correo.`
      );
    }
  }

  function handleConfirmRemoveMember(member: MemberPastoralSummary) {
    if (!group) return;
    confirmAction({
      title: 'Remover miembro',
      message: `¿Deseas retirar a ${member.fullName} del grupo "${group.name}"?`,
      confirmLabel: 'Remover',
      destructive: true,
      onConfirm: async () => {
        setRemovingUserId(member.userId);
        try {
          const { error: removeError } = await removeMemberFromGroup(group.id, member.userId);
          if (removeError) {
            showAlertMessage('Error', removeError);
            return;
          }
          setMembers((prev) => prev.filter((item) => item.userId !== member.userId));
          if (selectedMember?.userId === member.userId) {
            setSelectedMember(null);
          }
          onGroupUpdated();
        } finally {
          setRemovingUserId(null);
        }
      },
    });
  }

  if (!group) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Encabezado */}
          <View style={styles.header}>
            {selectedMember ? (
              <Pressable
                style={styles.backBtn}
                onPress={() => setSelectedMember(null)}
                hitSlop={8}
              >
                <Ionicons name="arrow-back" size={20} color={colors.primaryText} />
              </Pressable>
            ) : null}

            <View style={styles.headerTitleWrap}>
              <Text style={styles.title} numberOfLines={1}>
                {selectedMember ? selectedMember.fullName : group.name}
              </Text>
              <Text style={styles.subtitle}>
                {selectedMember
                  ? 'Calendario semanal/mensual y lecturas'
                  : 'Resumen pastoral cuantitativo'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              {!selectedMember ? (
                <Pressable
                  style={styles.iconBtn}
                  onPress={() => void loadSummary(group.id)}
                  disabled={loading}
                >
                  <Ionicons name="refresh-outline" size={20} color={colors.primaryText} />
                </Pressable>
              ) : null}
              <Pressable style={styles.iconBtn} onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {selectedMember ? (
              <MemberReadingDetailView
                member={selectedMember}
                groupName={group.name}
                onEncourage={(m) => void handleSendEncouragement(m)}
              />
            ) : (
              <>
                {/* Caja de Código de Invitación */}
                <View style={styles.inviteCard}>
                  <View style={styles.inviteLeft}>
                    <Text style={styles.inviteLabel}>Código de invitación</Text>
                    <Text style={styles.inviteCode}>{activeInviteCode}</Text>
                  </View>
                  <View style={styles.inviteBtns}>
                    <Pressable style={styles.smallBtn} onPress={() => void handleCopyCode()}>
                      <Ionicons
                        name={copiedCode ? 'checkmark-outline' : 'copy-outline'}
                        size={15}
                        color={colors.primaryText}
                      />
                      <Text style={styles.smallBtnText}>{copiedCode ? 'Copiado' : 'Copiar'}</Text>
                    </Pressable>
                    <Pressable
                      style={styles.smallBtnPrimary}
                      onPress={() => void handleShareInvite()}
                    >
                      <Ionicons name="share-social-outline" size={15} color={colors.onPrimary} />
                      <Text style={styles.smallBtnPrimaryText}>Enviar</Text>
                    </Pressable>
                    <Pressable
                      style={styles.smallIconOnlyBtn}
                      onPress={handleConfirmRegenerate}
                      disabled={regenerating}
                    >
                      {regenerating ? (
                        <ActivityIndicator size="small" color={colors.textSecondary} />
                      ) : (
                        <Ionicons name="sync-outline" size={16} color={colors.textSecondary} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {/* KPIs */}
                {metrics ? (
                  <View style={styles.kpiRow}>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiValue}>
                        {metrics.activeMembersLast7Days}/{metrics.totalMembers}
                      </Text>
                      <Text style={styles.kpiLabel}>Activos (7d)</Text>
                    </View>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiValue}>{metrics.totalChaptersLast7Days}</Text>
                      <Text style={styles.kpiLabel}>
                        Cap. 7d · {metrics.totalChaptersLast30Days} (30d)
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.kpiCard,
                        metrics.inactiveMembersCount > 0 && styles.kpiCardAlert,
                      ]}
                    >
                      <Text
                        style={[
                          styles.kpiValue,
                          metrics.inactiveMembersCount > 0 && styles.kpiValueAlert,
                        ]}
                      >
                        {metrics.inactiveMembersCount}
                      </Text>
                      <Text style={styles.kpiLabel}>Ánimo (+5d)</Text>
                    </View>
                  </View>
                ) : null}

                {/* Filtros */}
                <View style={styles.filterRow}>
                  <Pressable
                    style={[styles.filterPill, filterMode === 'all' && styles.filterPillActive]}
                    onPress={() => setFilterMode('all')}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        filterMode === 'all' && styles.filterPillTextActive,
                      ]}
                    >
                      Todos ({members.length})
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.filterPill,
                      filterMode === 'follow_up' && styles.filterPillAlertActive,
                    ]}
                    onPress={() => setFilterMode('follow_up')}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        filterMode === 'follow_up' && styles.filterPillAlertTextActive,
                      ]}
                    >
                      Requieren ánimo ({metrics?.inactiveMembersCount ?? 0})
                    </Text>
                  </Pressable>
                </View>

                {/* Lista de miembros */}
                {loading ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={colors.primaryText} />
                    <Text style={styles.mutedText}>Cargando avance del grupo...</Text>
                  </View>
                ) : error ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : displayedMembers.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons
                      name={
                        filterMode === 'follow_up' ? 'checkmark-circle-outline' : 'people-outline'
                      }
                      size={34}
                      color={filterMode === 'follow_up' ? colors.success : colors.textSecondary}
                    />
                    <Text style={styles.emptyTitle}>
                      {filterMode === 'follow_up'
                        ? 'Sin alertas de inactividad'
                        : 'Aún no hay miembros en este grupo'}
                    </Text>
                    <Text style={styles.emptyHint}>
                      {filterMode === 'follow_up'
                        ? 'Todos los integrantes han estado activos recientemente.'
                        : 'Comparte el código de invitación para que puedan unirse desde Comunidad (+ Unirme).'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.membersList}>
                    {displayedMembers.map((member) => {
                      const statusInfo = getMemberStatusStyle(member, colors);
                      return (
                        <View
                          key={member.userId}
                          style={[
                            styles.memberCard,
                            member.needsFollowUp && styles.memberCardAlert,
                          ]}
                        >
                          <Pressable
                            style={styles.memberTop}
                            onPress={() => setSelectedMember(member)}
                          >
                            <UserAvatar
                              uri={member.avatarUrl}
                              name={member.fullName}
                              fallbackText={member.email}
                              size={38}
                              backgroundColor={colors.surfaceMuted}
                              textColor={colors.textPrimary}
                              borderColor={colors.border}
                              borderWidth={1}
                              fontSize={13}
                            />
                            <View style={styles.memberNameWrap}>
                              <Text style={styles.memberName}>{member.fullName}</Text>
                              <Text style={styles.memberPlan} numberOfLines={1}>
                                {member.activePlanTitle
                                  ? member.usesFreeReading
                                    ? `${member.activePlanTitle} · + lectura libre`
                                    : member.activePlanTitle
                                  : 'Lectura libre (ritmo propio)'}
                              </Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
                              <Text style={[styles.statusBadgeText, { color: statusInfo.text }]}>
                                {statusInfo.label}
                              </Text>
                            </View>
                          </Pressable>

                          <View style={styles.memberStatsRow}>
                            <Text style={styles.memberStat}>
                              <Text style={styles.memberStatBold}>{member.chaptersLast7Days}</Text>{' '}
                              cap. (7d)
                            </Text>
                            <Text style={styles.memberDot}>·</Text>
                            <Text style={styles.memberStat}>
                              <Text style={styles.memberStatBold}>{member.chaptersLast30Days}</Text>{' '}
                              cap. (30d)
                            </Text>
                            <Text style={styles.memberDot}>·</Text>
                            <Text style={styles.memberStat}>
                              <Text style={styles.memberStatBold}>
                                {member.activeDaysLast7Days}/7
                              </Text>{' '}
                              días
                            </Text>
                            <Text style={styles.memberDot}>·</Text>
                            <Text style={styles.memberStat}>
                              {formatLastReadingLabel(
                                member.lastReadingDate,
                                member.daysSinceLastReading
                              )}
                            </Text>
                          </View>

                          <View style={styles.memberActionsRow}>
                            <Pressable
                              style={styles.calendarBtn}
                              onPress={() => setSelectedMember(member)}
                            >
                              <Ionicons
                                name="calendar-outline"
                                size={15}
                                color={colors.primaryText}
                              />
                              <Text style={styles.calendarBtnText}>Ver calendario</Text>
                            </Pressable>

                            <Pressable
                              style={[
                                styles.encourageBtn,
                                member.needsFollowUp && styles.encourageBtnAlert,
                              ]}
                              onPress={() => void handleSendEncouragement(member)}
                            >
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={15}
                                color={
                                  member.needsFollowUp ? colors.onPrimary : colors.primaryText
                                }
                              />
                              <Text
                                style={[
                                  styles.encourageBtnText,
                                  member.needsFollowUp && styles.encourageBtnTextAlert,
                                ]}
                              >
                                Ánimo
                              </Text>
                            </Pressable>

                            <Pressable
                              style={styles.removeMemberBtn}
                              onPress={() => handleConfirmRemoveMember(member)}
                              disabled={removingUserId === member.userId}
                            >
                              {removingUserId === member.userId ? (
                                <ActivityIndicator size="small" color={colors.danger} />
                              ) : (
                                <Ionicons
                                  name="person-remove-outline"
                                  size={16}
                                  color={colors.danger}
                                />
                              )}
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {/* Nota de privacidad */}
                <View style={styles.privacyFooter}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={16}
                    color={colors.primaryText}
                  />
                  <Text style={styles.privacyFooterText}>
                    Solo se muestran indicadores cuantitativos de lectura. Las notas devocionales
                    y peticiones de oración de cada miembro son estrictamente privadas.
                  </Text>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function getMemberStatusStyle(
  member: MemberPastoralSummary,
  colors: ThemeColors
): {
  label: string;
  bg: string;
  text: string;
} {
  switch (member.status) {
    case 'active':
      return { label: 'Constante', bg: colors.successSoft, text: colors.success };
    case 'moderate':
      return { label: 'En ritmo', bg: colors.graceLight, text: colors.graceText };
    case 'new_member':
      return { label: 'Nuevo', bg: colors.surfaceMuted, text: colors.textSecondary };
    case 'inactive':
      return {
        label:
          member.daysSinceLastReading !== null
            ? `+${member.daysSinceLastReading}d sin leer`
            : 'Sin iniciar',
        bg: colors.dangerSoft,
        text: colors.danger,
      };
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      maxHeight: '92%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 10,
    },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleWrap: { flex: 1, gap: 2 },
    title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
    subtitle: { fontSize: 12, color: colors.textSecondary },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    content: { padding: 16, gap: 14, paddingBottom: 32 },
    inviteCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    inviteLeft: { gap: 2 },
    inviteLabel: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
    inviteCode: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.primaryText,
      letterSpacing: 2.5,
    },
    inviteBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    smallBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderColor: colors.primaryText,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    smallBtnText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    smallBtnPrimary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    smallBtnPrimaryText: { fontSize: 12, fontWeight: '700', color: colors.onPrimary },
    smallIconOnlyBtn: {
      width: 32,
      height: 32,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      alignItems: 'center',
      gap: 4,
    },
    kpiCardAlert: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
    },
    kpiValue: { fontSize: 19, fontWeight: '800', color: colors.primaryText },
    kpiValueAlert: { color: colors.danger },
    kpiLabel: { fontSize: 11, color: colors.textSecondary, textAlign: 'center' },
    filterRow: { flexDirection: 'row', gap: 8 },
    filterPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    filterPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    filterPillAlertActive: {
      backgroundColor: colors.dangerSolid,
      borderColor: colors.dangerSolid,
    },
    filterPillText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    filterPillTextActive: { color: colors.onPrimary },
    filterPillAlertTextActive: { color: colors.onDanger },
    centerBox: { paddingVertical: 28, alignItems: 'center', gap: 10 },
    mutedText: { fontSize: 14, color: colors.textSecondary },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 12,
      padding: 12,
    },
    errorText: { flex: 1, fontSize: 13, color: colors.danger },
    emptyBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 24,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
    emptyHint: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },
    membersList: { gap: 10 },
    memberCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    memberCardAlert: {
      borderColor: colors.dangerBorder,
      backgroundColor: colors.dangerSoft,
    },
    memberTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    memberNameWrap: { flex: 1, gap: 2 },
    memberName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    memberPlan: { fontSize: 12, color: colors.textSecondary },
    statusBadge: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusBadgeText: { fontSize: 11, fontWeight: '700' },
    memberStatsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    memberStat: { fontSize: 12, color: colors.textSecondary },
    memberStatBold: { fontWeight: '700', color: colors.textPrimary },
    memberDot: { color: colors.border, fontWeight: '700' },
    memberActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.surfaceMuted,
    },
    calendarBtn: {
      flex: 1.25,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderRadius: 10,
      paddingVertical: 8,
    },
    calendarBtnText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    encourageBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      borderWidth: 1,
      borderColor: colors.primaryText,
      borderRadius: 10,
      paddingVertical: 8,
    },
    encourageBtnAlert: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    encourageBtnText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
    encourageBtnTextAlert: { color: colors.onPrimary },
    removeMemberBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    privacyFooter: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderRadius: 12,
      padding: 12,
    },
    privacyFooterText: {
      flex: 1,
      fontSize: 12,
      color: colors.primaryText,
      lineHeight: 17,
    },
  });
}
