import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ENCOURAGEMENT_MAX_LENGTH,
  getPeerEncouragementPresets,
  type GroupFriendActivity,
  type GroupWithMeta,
} from '@reading-devo/shared';
import {
  fetchGroupFriendsActivity,
  sendGroupEncouragement,
} from '@/services/groupService';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { shareOrCopyMessage, showAlertMessage } from '@/utils/confirmDialog';

interface GroupFriendsModalProps {
  visible: boolean;
  group: GroupWithMeta | null;
  onClose: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] ?? 'A').slice(0, 2).toUpperCase();
}

export function GroupFriendsModal({ visible, group, onClose }: GroupFriendsModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [friends, setFriends] = useState<GroupFriendActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedFriend, setSelectedFriend] = useState<GroupFriendActivity | null>(null);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [composerFeedback, setComposerFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadFriends = useCallback(async (groupId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchGroupFriendsActivity(groupId);
      if (res.error) {
        setError(res.error);
        setFriends([]);
        return;
      }
      setFriends(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible || !group) return;
    setSelectedFriend(null);
    setMessageText('');
    setComposerFeedback(null);
    void loadFriends(group.id);
  }, [group, loadFriends, visible]);

  const readTodayCount = useMemo(
    () => friends.filter((f) => f.hasReadToday).length,
    [friends]
  );

  const onStreakCount = useMemo(
    () => friends.filter((f) => f.currentStreak >= 2).length,
    [friends]
  );

  const presets = useMemo(() => {
    if (!selectedFriend) return [];
    return getPeerEncouragementPresets({
      friendName: selectedFriend.fullName,
      hasReadToday: selectedFriend.hasReadToday,
      currentStreak: selectedFriend.currentStreak,
    });
  }, [selectedFriend]);

  function openComposer(friend: GroupFriendActivity) {
    const friendPresets = getPeerEncouragementPresets({
      friendName: friend.fullName,
      hasReadToday: friend.hasReadToday,
      currentStreak: friend.currentStreak,
    });
    setSelectedFriend(friend);
    setMessageText(friendPresets[0]?.text ?? '');
    setComposerFeedback(null);
  }

  async function handleSendInApp() {
    if (!group || !selectedFriend || sending) return;
    setSending(true);
    setComposerFeedback(null);
    try {
      const res = await sendGroupEncouragement({
        groupId: group.id,
        recipientId: selectedFriend.userId,
        message: messageText,
      });

      if (res.error) {
        setComposerFeedback({ type: 'error', text: res.error });
        return;
      }

      setFriends((prev) =>
        prev.map((item) =>
          item.userId === selectedFriend.userId
            ? { ...item, encouragedByMeToday: true }
            : item
        )
      );
      setSelectedFriend((prev) =>
        prev ? { ...prev, encouragedByMeToday: true } : null
      );
      setComposerFeedback({
        type: 'success',
        text: `¡Ánimo enviado a ${selectedFriend.fullName}! Lo verá al abrir la app.`,
      });
    } finally {
      setSending(false);
    }
  }

  async function handleShareExternal() {
    if (!selectedFriend) return;
    const text = messageText.trim();
    if (!text) return;
    const outcome = await shareOrCopyMessage(text);
    if (outcome === 'copied') {
      showAlertMessage(
        'Mensaje copiado',
        `Se copió el mensaje de ánimo para ${selectedFriend.fullName}. Ya puedes pegarlo en WhatsApp.`
      );
    }
  }

  if (!group) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <ModalKeyboardView style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            {selectedFriend ? (
              <Pressable
                style={styles.iconBtn}
                onPress={() => {
                  setSelectedFriend(null);
                  setComposerFeedback(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Volver a la lista de amigos"
              >
                <Ionicons name="arrow-back" size={20} color={colors.primaryText} />
              </Pressable>
            ) : null}

            <View style={styles.headerTitleWrap}>
              <Text style={styles.title} numberOfLines={1}>
                {selectedFriend ? `Animar a ${selectedFriend.fullName}` : group.name}
              </Text>
              <Text style={styles.subtitle}>
                {selectedFriend
                  ? 'Envía una palabra cálida de ánimo'
                  : 'Amigos del grupo · lectura de hoy y rachas'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              {!selectedFriend ? (
                <Pressable
                  style={styles.iconBtn}
                  onPress={() => void loadFriends(group.id)}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="Actualizar lista de amigos"
                >
                  <Ionicons name="refresh-outline" size={20} color={colors.primaryText} />
                </Pressable>
              ) : null}
              <Pressable
                style={styles.iconBtn}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {selectedFriend ? (
              <View style={styles.composerWrap}>
                <View style={styles.friendSummaryBar}>
                  <UserAvatar
                    uri={selectedFriend.avatarUrl}
                    name={selectedFriend.fullName}
                    size={42}
                    backgroundColor={colors.surfaceMuted}
                    textColor={colors.textPrimary}
                    borderColor={colors.border}
                    borderWidth={1}
                    fontSize={14}
                  />
                  <View style={styles.friendInfo}>
                    <Text style={styles.friendName}>{selectedFriend.fullName}</Text>
                    <View style={styles.pillsRow}>
                      <View
                        style={[
                          styles.statusPill,
                          selectedFriend.hasReadToday
                            ? styles.statusPillDone
                            : styles.statusPillPending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            selectedFriend.hasReadToday
                              ? styles.statusPillTextDone
                              : styles.statusPillTextPending,
                          ]}
                        >
                          {selectedFriend.hasReadToday ? '✓ Leyó hoy' : 'Pendiente hoy'}
                        </Text>
                      </View>
                      {selectedFriend.currentStreak >= 1 ? (
                        <View style={styles.streakPill}>
                          <Text style={styles.streakPillText}>
                            🔥 {selectedFriend.currentStreak}{' '}
                            {selectedFriend.currentStreak === 1 ? 'día' : 'días'}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>

                <Text style={styles.sectionLabel}>Elige una frase rápida o escríbela</Text>
                <View style={styles.presetRow}>
                  {presets.map((preset) => {
                    const active = messageText.trim() === preset.text.trim();
                    return (
                      <Pressable
                        key={preset.label}
                        style={[styles.presetChip, active && styles.presetChipActive]}
                        onPress={() => {
                          setMessageText(preset.text);
                          if (composerFeedback?.type === 'error') setComposerFeedback(null);
                        }}
                      >
                        <Text
                          style={[styles.presetChipText, active && styles.presetChipTextActive]}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  style={styles.messageInput}
                  multiline
                  maxLength={ENCOURAGEMENT_MAX_LENGTH}
                  value={messageText}
                  onChangeText={(text) => {
                    setMessageText(text);
                    if (composerFeedback?.type === 'error') setComposerFeedback(null);
                  }}
                  placeholder="Escribe un breve mensaje de ánimo..."
                  placeholderTextColor={colors.textSecondary}
                  textAlignVertical="top"
                />
                <Text style={styles.charCounter}>
                  {messageText.trim().length}/{ENCOURAGEMENT_MAX_LENGTH}
                </Text>

                {composerFeedback ? (
                  <View
                    style={[
                      styles.feedbackBox,
                      composerFeedback.type === 'success'
                        ? styles.feedbackSuccess
                        : styles.feedbackError,
                    ]}
                  >
                    <Ionicons
                      name={
                        composerFeedback.type === 'success'
                          ? 'checkmark-circle-outline'
                          : 'alert-circle-outline'
                      }
                      size={16}
                      color={
                        composerFeedback.type === 'success' ? colors.success : colors.danger
                      }
                    />
                    <Text
                      style={[
                        styles.feedbackText,
                        composerFeedback.type === 'success'
                          ? styles.feedbackTextSuccess
                          : styles.feedbackTextError,
                      ]}
                    >
                      {composerFeedback.text}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.composerActions}>
                  <Pressable
                    style={[
                      styles.primaryBtn,
                      (sending ||
                        selectedFriend.encouragedByMeToday ||
                        messageText.trim().length === 0) &&
                        styles.btnDisabled,
                    ]}
                    onPress={() => void handleSendInApp()}
                    disabled={
                      sending ||
                      selectedFriend.encouragedByMeToday ||
                      messageText.trim().length === 0
                    }
                  >
                    {sending ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <>
                        <Ionicons
                          name={
                            selectedFriend.encouragedByMeToday
                              ? 'checkmark-circle'
                              : 'heart-outline'
                          }
                          size={16}
                          color={colors.onPrimary}
                        />
                        <Text style={styles.primaryBtnText}>
                          {selectedFriend.encouragedByMeToday
                            ? 'Animado hoy en la app'
                            : 'Enviar ánimo en la app'}
                        </Text>
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    style={[
                      styles.secondaryBtn,
                      messageText.trim().length === 0 && styles.btnDisabled,
                    ]}
                    onPress={() => void handleShareExternal()}
                    disabled={messageText.trim().length === 0}
                  >
                    <Ionicons name="share-social-outline" size={16} color={colors.primaryText} />
                    <Text style={styles.secondaryBtnText}>Compartir por WhatsApp / Share</Text>
                  </Pressable>
                </View>
              </View>
            ) : loading ? (
              <View style={styles.centeredBox}>
                <ActivityIndicator size="small" color={colors.primaryText} />
                <Text style={styles.mutedText}>Cargando amigos del grupo...</Text>
              </View>
            ) : error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable style={styles.retryBtn} onPress={() => void loadFriends(group.id)}>
                  <Text style={styles.retryBtnText}>Reintentar</Text>
                </Pressable>
              </View>
            ) : friends.length === 0 ? (
              <View style={styles.centeredBox}>
                <Text style={styles.mutedText}>Aún no hay compañeros en este grupo.</Text>
              </View>
            ) : (
              <>
                <View style={styles.kpiRow}>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>
                      {readTodayCount}/{friends.length}
                    </Text>
                    <Text style={styles.kpiLabel}>Leyeron hoy</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>🔥 {onStreakCount}</Text>
                    <Text style={styles.kpiLabel}>En racha (2+ días)</Text>
                  </View>
                </View>

                <View style={styles.list}>
                  {friends.map((friend) => (
                    <View key={friend.userId} style={styles.friendCard}>
                      <View style={styles.friendTopRow}>
                        <UserAvatar
                          uri={friend.avatarUrl}
                          name={friend.fullName}
                          size={42}
                          backgroundColor={
                            friend.hasReadToday ? colors.primaryLight : colors.surfaceMuted
                          }
                          textColor={
                            friend.hasReadToday ? colors.primaryText : colors.textPrimary
                          }
                          borderColor={
                            friend.hasReadToday ? colors.primaryBorder : colors.border
                          }
                          borderWidth={friend.hasReadToday ? 1.5 : 1}
                          fontSize={14}
                        />

                        <View style={styles.friendInfo}>
                          <View style={styles.nameRow}>
                            <Text style={styles.friendName} numberOfLines={1}>
                              {friend.fullName}
                            </Text>
                            {friend.isMe ? (
                              <View style={styles.tagPill}>
                                <Text style={styles.tagPillText}>Tú</Text>
                              </View>
                            ) : null}
                            {friend.isLeader ? (
                              <View style={styles.leaderTagPill}>
                                <Text style={styles.leaderTagText}>Líder</Text>
                              </View>
                            ) : null}
                          </View>

                          <View style={styles.pillsRow}>
                            <View
                              style={[
                                styles.statusPill,
                                friend.hasReadToday
                                  ? styles.statusPillDone
                                  : styles.statusPillPending,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusPillText,
                                  friend.hasReadToday
                                    ? styles.statusPillTextDone
                                    : styles.statusPillTextPending,
                                ]}
                              >
                                {friend.hasReadToday ? '✓ Leyó hoy' : 'Pendiente hoy'}
                              </Text>
                            </View>

                            {friend.currentStreak >= 1 ? (
                              <View style={styles.streakPill}>
                                <Text style={styles.streakPillText}>
                                  🔥 {friend.currentStreak}{' '}
                                  {friend.currentStreak === 1 ? 'día' : 'días'}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>

                        {!friend.isMe ? (
                          <Pressable
                            style={[
                              styles.encourageBtn,
                              friend.encouragedByMeToday && styles.encourageBtnSent,
                            ]}
                            onPress={() => openComposer(friend)}
                            accessibilityRole="button"
                            accessibilityLabel={`Enviar ánimo a ${friend.fullName}`}
                          >
                            <Ionicons
                              name={
                                friend.encouragedByMeToday
                                  ? 'checkmark-circle-outline'
                                  : 'heart-outline'
                              }
                              size={15}
                              color={
                                friend.encouragedByMeToday
                                  ? colors.success
                                  : colors.accentText
                              }
                            />
                            <Text
                              style={[
                                styles.encourageBtnText,
                                friend.encouragedByMeToday && styles.encourageBtnTextSent,
                              ]}
                            >
                              {friend.encouragedByMeToday ? 'Animado' : 'Animar'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>

                <Text style={styles.privacyFoot}>
                  Solo se muestra si cada amigo leyó hoy y su racha activa. Tus reflexiones y oraciones siguen siendo 100% privadas.
                </Text>
              </>
            )}
          </ScrollView>
        </View>
      </ModalKeyboardView>
    </Modal>
  );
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
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '88%',
      borderWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitleWrap: {
      flex: 1,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    content: {
      padding: 16,
      gap: 12,
      paddingBottom: 28,
    },
    centeredBox: {
      alignItems: 'center',
      paddingVertical: 28,
      gap: 10,
    },
    mutedText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    errorBox: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 14,
      padding: 14,
      gap: 10,
      alignItems: 'center',
    },
    errorText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.danger,
      textAlign: 'center',
    },
    retryBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    retryBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      color: colors.danger,
    },
    kpiRow: {
      flexDirection: 'row',
      gap: 10,
    },
    kpiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 12,
      alignItems: 'center',
    },
    kpiValue: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    kpiLabel: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    list: {
      gap: 10,
    },
    friendCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 12,
    },
    friendTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    avatarText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    avatarTextActive: {
      color: colors.primaryText,
    },
    friendInfo: {
      flex: 1,
      gap: 5,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    friendName: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    tagPill: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 999,
    },
    tagPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 10,
      color: colors.textSecondary,
    },
    leaderTagPill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
    },
    leaderTagText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 10,
      color: colors.primaryText,
    },
    pillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    statusPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
    },
    statusPillDone: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    statusPillPending: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    statusPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
    },
    statusPillTextDone: {
      color: colors.success,
    },
    statusPillTextPending: {
      color: colors.textSecondary,
    },
    streakPill: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    streakPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
      color: colors.accentText,
    },
    encourageBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
    },
    encourageBtnSent: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    encourageBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.accentText,
    },
    encourageBtnTextSent: {
      color: colors.success,
    },
    privacyFoot: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    composerWrap: {
      gap: 12,
    },
    friendSummaryBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 12,
    },
    sectionLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    presetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    presetChip: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    presetChipActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    presetChipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      color: colors.textSecondary,
    },
    presetChipTextActive: {
      color: colors.accentText,
    },
    messageInput: {
      minHeight: 96,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 12,
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      color: colors.textPrimary,
    },
    charCounter: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11,
      color: colors.textSecondary,
      textAlign: 'right',
      marginTop: -6,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 12,
      borderWidth: 1,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      flex: 1,
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
    },
    feedbackTextSuccess: {
      color: colors.success,
    },
    feedbackTextError: {
      color: colors.danger,
    },
    composerActions: {
      gap: 8,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 12,
    },
    primaryBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '600',
      color: colors.onPrimary,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      paddingVertical: 11,
      borderRadius: 12,
    },
    secondaryBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.primaryText,
    },
    btnDisabled: {
      opacity: 0.55,
    },
  });
}
