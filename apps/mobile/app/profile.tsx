import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ACTIVE_BIBLE_TRANSLATIONS,
  ACTIVE_BIBLE_TRANSLATION_CODES,
  getBibleTranslationOption,
  type UserRole,
} from '@reading-devo/shared';
import { JournalExportModal } from '@/components/export/JournalExportModal';
import { OfflineBiblesCard } from '@/components/offline/OfflineBiblesCard';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { OfflineSyncCard } from '@/components/offline/OfflineSyncCard';
import { DailyReminderCard } from '@/components/profile/DailyReminderCard';
import { DonationCard } from '@/components/profile/DonationCard';
import { DonationModal } from '@/components/profile/DonationModal';
import { FosiIconSettingsCard } from '@/components/profile/FosiIconSettingsCard';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { requestOnboardingTourReplay } from '@/services/onboardingTourService';
import { removeUserAvatar, uploadUserAvatar } from '@/services/profileService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { confirmAction, showAlertMessage } from '@/utils/confirmDialog';

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
};

export default function ProfileScreen() {
  const { user, profile, profileLoading, refreshProfile, updateProfile, signOut } = useAuth();
  const { pendingCount, failedCount } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [preferredTranslation, setPreferredTranslation] = useState<string>('RVR1960');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [donationModalVisible, setDonationModalVisible] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const openEditModal = useCallback(() => {
    setFullName(profile?.full_name ?? '');
    setPreferredTranslation(profile?.preferred_translation || 'RVR1960');
    setFeedback(null);
    setEditModalVisible(true);
  }, [profile]);

  const closeEditModal = useCallback(() => {
    if (saving || uploadingAvatar) return;
    setEditModalVisible(false);
    setFullName(profile?.full_name ?? '');
    setPreferredTranslation(profile?.preferred_translation || 'RVR1960');
    setFeedback(null);
  }, [profile, saving, uploadingAvatar]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshProfile();
    } finally {
      setRefreshing(false);
    }
  }, [refreshProfile]);

  useFocusEffect(
    useCallback(() => {
      void refreshProfile();
    }, [refreshProfile])
  );

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setPreferredTranslation(profile.preferred_translation || 'RVR1960');
  }, [profile]);

  const hasChanges = useMemo(() => {
    if (!profile) return false;
    return (
      fullName.trim() !== (profile.full_name ?? '').trim() ||
      preferredTranslation !== (profile.preferred_translation || 'RVR1960')
    );
  }, [fullName, preferredTranslation, profile]);

  async function handlePickAvatar() {
    if (!user?.id || uploadingAvatar) return;

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setFeedback({
          type: 'error',
          text: 'Permite el acceso a tu galería para poder elegir una foto de perfil.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const asset = result.assets[0];
      setFeedback(null);
      setUploadingAvatar(true);
      try {
        const { error } = await uploadUserAvatar(
          user.id,
          asset.uri,
          asset.mimeType,
          asset.base64
        );
        if (error) {
          setFeedback({ type: 'error', text: error });
        } else {
          await refreshProfile();
          setFeedback({ type: 'success', text: 'Foto de perfil actualizada.' });
        }
      } finally {
        setUploadingAvatar(false);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo abrir la galería de imágenes.',
      });
    }
  }

  async function handleRemoveAvatar() {
    if (!user?.id || uploadingAvatar) return;

    setFeedback(null);
    setUploadingAvatar(true);
    try {
      const { error } = await removeUserAvatar(user.id);
      if (error) {
        setFeedback({ type: 'error', text: error });
      } else {
        await refreshProfile();
        setFeedback({ type: 'success', text: 'Se quitó tu foto de perfil.' });
      }
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile() {
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFeedback({ type: 'error', text: 'El nombre debe tener al menos 2 caracteres.' });
      return;
    }

    setFeedback(null);
    setSaving(true);
    try {
      const { error } = await updateProfile({
        full_name: trimmedName,
        preferred_translation: preferredTranslation,
      });

      if (error) {
        setFeedback({ type: 'error', text: error });
      } else {
        setSavedNotice('Cambios guardados correctamente.');
        setEditModalVisible(false);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleConfirmSignOut() {
    const pendingWarning =
      pendingCount > 0 || failedCount > 0
        ? `\n\nTienes ${pendingCount + failedCount} ${
            pendingCount + failedCount === 1 ? 'cambio pendiente' : 'cambios pendientes'
          } de sincronizar en este dispositivo. Si cierras sesión ahora, esos cambios no subidos se perderán.`
        : '';

    confirmAction({
      title: 'Cerrar sesión',
      message: `¿Deseas cerrar tu sesión en Lumbrera?${pendingWarning}`,
      confirmLabel: 'Cerrar sesión',
      destructive: true,
      onConfirm: async () => {
        setSigningOut(true);
        try {
          const { error } = await signOut();
          if (error) {
            showAlertMessage('Error', error);
          }
        } finally {
          setSigningOut(false);
        }
      },
    });
  }

  const displayEmail = profile?.email || user?.email || '';
  const displayName = profile?.full_name?.trim() || 'Sin nombre configurado';
  const role: UserRole = profile?.role ?? 'user';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          tintColor={colors.primaryText}
          colors={[colors.primary]}
        />
      }
    >
      <OfflineStatusBanner />

      {/* Tarjeta Hero de Perfil estilo Stitch */}
      <View style={styles.heroCard}>
        <View style={styles.heroBanner}>
          <View style={styles.heroSunCircle} />
        </View>

        <View style={styles.heroBody}>
          <Pressable
            style={styles.avatarWrap}
            onPress={() => {
              setFeedback(null);
              setEditModalVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Editar perfil y traducción"
          >
            <UserAvatar
              uri={profile?.avatar_url}
              name={profile?.full_name}
              fallbackText={displayEmail}
              size={72}
              backgroundColor={colors.primary}
              textColor={colors.onPrimary}
              borderColor={colors.surface}
              borderWidth={4}
              fontSize={24}
            />
            <View style={styles.editBadge}>
              <Ionicons name="pencil" size={12} color={colors.textPrimary} />
            </View>
          </Pressable>

          <Text style={styles.userName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.userEmail} numberOfLines={1}>
            {displayEmail}
          </Text>

          <View style={styles.heroPillsRow}>
            <View
              style={[
                styles.rolePill,
                role === 'admin'
                  ? styles.rolePillAdmin
                  : role === 'leader'
                    ? styles.rolePillLeader
                    : styles.rolePillUser,
              ]}
            >
              <Ionicons
                name="shield-checkmark"
                size={12}
                color={
                  role === 'admin'
                    ? colors.primaryText
                    : role === 'leader'
                      ? colors.accentText
                      : colors.accentText
                }
              />
              <Text
                style={[
                  styles.rolePillText,
                  role === 'admin' ? { color: colors.primaryText } : { color: colors.accentText },
                ]}
              >
                {ROLE_LABELS[role]}
              </Text>
            </View>

            <Pressable
              style={styles.translationPill}
              onPress={openEditModal}
              accessibilityRole="button"
            >
              <Ionicons name="book-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.translationPillText}>
                Traducción: {profile?.preferred_translation || 'RVR1960'}
              </Text>
            </Pressable>
          </View>

          {savedNotice ? (
            <Pressable
              style={[styles.feedbackBox, styles.feedbackSuccess]}
              onPress={() => setSavedNotice(null)}
              accessibilityRole="button"
            >
              <Text style={[styles.feedbackText, { color: colors.success }]}>{savedNotice}</Text>
            </Pressable>
          ) : null}

          {!profile && !profileLoading ? (
            <Pressable style={styles.retryProfileBtn} onPress={() => void refreshProfile()}>
              <Text style={styles.retryProfileText}>Reintentar cargar perfil</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Sección Hábito y Preferencias */}
      <Text style={styles.sectionHeading}>Hábito y Preferencias</Text>

      {/* Recordatorio Diario */}
      <DailyReminderCard
        savedReminderTime={profile?.daily_reminder_time}
        disabled={!profile}
        onSaveReminderTime={(nextTime) => updateProfile({ daily_reminder_time: nextTime })}
      />

      {/* Sincronización offline */}
      <OfflineSyncCard />

      {/* Biblias disponibles sin conexión */}
      <OfflineBiblesCard />

      {/* Exportar mi diario */}
      {user ? (
        <Pressable
          style={({ pressed }) => [styles.exportRowCard, pressed && styles.cardPressed]}
          onPress={() => setExportModalVisible(true)}
          accessibilityRole="button"
        >
          <View style={[styles.prefIconBox, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="book-outline" size={19} color={colors.primaryText} />
          </View>
          <View style={styles.exportTextBlock}>
            <Text style={styles.prefTitle}>Exportar mi diario</Text>
            <Text style={styles.prefSub}>
              Descarga tus notas devocionales y oraciones (PDF / Markdown)
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}

      {/* Recorrido de bienvenida */}
      {user ? (
        <Pressable
          style={({ pressed }) => [styles.exportRowCard, pressed && styles.cardPressed]}
          onPress={() => {
            requestOnboardingTourReplay();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/');
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Volver a ver el recorrido de bienvenida"
        >
          <View style={[styles.prefIconBox, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="compass-outline" size={20} color={colors.primaryText} />
          </View>
          <View style={styles.exportTextBlock}>
            <Text style={styles.prefTitle}>Recorrido de bienvenida</Text>
            <Text style={styles.prefSub}>
              Vuelve a ver el tour guiado por las secciones de Lumbrera
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}

      {/* Fósi · Ícono dinámico de la app */}
      <FosiIconSettingsCard />

      {/* Apoya este ministerio (Donación manual por Yape) */}
      <DonationCard onPress={() => setDonationModalVisible(true)} />

      {/* Cerrar Sesión */}
      <Pressable
        style={({ pressed }) => [
          styles.signOutBtn,
          signingOut && styles.btnDisabled,
          pressed && !signingOut && styles.cardPressed,
        ]}
        onPress={handleConfirmSignOut}
        disabled={signingOut}
      >
        {signingOut ? (
          <ActivityIndicator color={colors.danger} />
        ) : (
          <>
            <Ionicons name="log-out-outline" size={19} color={colors.danger} />
            <Text style={styles.signOutText}>Cerrar sesión</Text>
          </>
        )}
      </Pressable>

      {/* Modal limpio de edición de Perfil y Traducción */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeEditModal}
      >
        <ModalKeyboardView style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalDismiss}
            onPress={closeEditModal}
          />
          <View style={styles.modalSheet}>
            <View style={styles.handleBar} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar perfil</Text>
              <Pressable
                style={styles.closeBtn}
                onPress={closeEditModal}
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollBody}
            >
            <View style={styles.avatarEditorRow}>
              <UserAvatar
                uri={profile?.avatar_url}
                name={fullName || profile?.full_name}
                fallbackText={displayEmail}
                size={64}
                backgroundColor={colors.primary}
                textColor={colors.onPrimary}
                borderColor={colors.border}
                borderWidth={2}
                fontSize={22}
              />
              <View style={styles.avatarEditorActions}>
                <Pressable
                  style={[styles.avatarPickBtn, uploadingAvatar && styles.btnDisabled]}
                  onPress={() => void handlePickAvatar()}
                  disabled={uploadingAvatar || saving}
                >
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color={colors.primaryText} />
                  ) : (
                    <>
                      <Ionicons name="image-outline" size={16} color={colors.primaryText} />
                      <Text style={styles.avatarPickBtnText}>
                        {profile?.avatar_url ? 'Cambiar foto' : 'Subir foto'}
                      </Text>
                    </>
                  )}
                </Pressable>
                {profile?.avatar_url ? (
                  <Pressable
                    style={[styles.avatarRemoveBtn, uploadingAvatar && styles.btnDisabled]}
                    onPress={() => void handleRemoveAvatar()}
                    disabled={uploadingAvatar || saving}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                    <Text style={styles.avatarRemoveBtnText}>Quitar</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Nombre completo</Text>
              <TextInput
                style={styles.input}
                autoCapitalize="words"
                placeholder="Tu nombre"
                placeholderTextColor={colors.textMuted}
                value={fullName}
                onChangeText={(text) => {
                  setFullName(text);
                  if (feedback) setFeedback(null);
                }}
                editable={!saving && Boolean(profile)}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Traducción bíblica preferida</Text>
              <View style={styles.chipsRow}>
                {ACTIVE_BIBLE_TRANSLATION_CODES.map((translation) => {
                  const selected = preferredTranslation === translation;
                  return (
                    <Pressable
                      key={translation}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => {
                        setPreferredTranslation(translation);
                        if (feedback) setFeedback(null);
                      }}
                      disabled={saving || !profile}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {translation}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {(() => {
                const matched = getBibleTranslationOption(preferredTranslation);
                if (matched) {
                  return (
                    <Text style={styles.translationHelper}>
                      {matched.fullName}
                      {matched.isOpenLicense ? ' · Licencia abierta' : ''}
                    </Text>
                  );
                }
                if (preferredTranslation) {
                  return (
                    <Text style={styles.legacyTranslationNote}>
                      Elige una de las {ACTIVE_BIBLE_TRANSLATIONS.length} traducciones activas y
                      guarda cambios.
                    </Text>
                  );
                }
                return null;
              })()}
            </View>

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.type === 'success'
                      ? styles.feedbackTextSuccess
                      : styles.feedbackTextError,
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            <Pressable
              style={[styles.saveBtn, (!hasChanges || saving) && styles.btnDisabled]}
              onPress={handleSaveProfile}
              disabled={!hasChanges || saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.saveBtnText}>Guardar cambios</Text>
              )}
            </Pressable>
            </ScrollView>
          </View>
        </ModalKeyboardView>
      </Modal>

      <JournalExportModal
        visible={exportModalVisible}
        userId={user?.id ?? null}
        userName={profile?.full_name || displayEmail}
        onClose={() => setExportModalVisible(false)}
      />
      <DonationModal
        visible={donationModalVisible}
        onClose={() => setDonationModalVisible(false)}
      />
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 16,
      gap: 16,
      paddingBottom: 36,
    },
    cardPressed: {
      opacity: 0.9,
    },
    heroCard: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    heroBanner: {
      height: 68,
      backgroundColor: colors.primaryLight,
      position: 'relative',
      overflow: 'hidden',
    },
    heroSunCircle: {
      position: 'absolute',
      right: -12,
      top: -22,
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: colors.accentSoft,
      opacity: 0.9,
    },
    heroBody: {
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingBottom: 18,
      gap: 4,
    },
    avatarWrap: {
      marginTop: -36,
      marginBottom: 4,
      position: 'relative',
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.primary,
      borderWidth: 4,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontFamily: Fonts.headingBold,
      color: colors.onPrimary,
      fontSize: 24,
      fontWeight: '700',
    },
    editBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    userName: {
      fontFamily: Fonts.headingBold,
      fontSize: 21,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    userEmail: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.textSecondary,
    },
    heroPillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
      marginTop: 8,
    },
    rolePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 5,
    },
    rolePillUser: {
      backgroundColor: colors.accentSoft,
    },
    rolePillLeader: {
      backgroundColor: colors.accentSoft,
    },
    rolePillAdmin: {
      backgroundColor: colors.primaryLight,
    },
    rolePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
    },
    translationPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 5,
    },
    translationPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    retryProfileBtn: {
      marginTop: 8,
      backgroundColor: colors.primaryLight,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    retryProfileText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12.5,
      color: colors.primaryText,
    },
    sectionHeading: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 4,
    },
    prefCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
    },
    prefHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    prefIconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    prefTitle: {
      fontFamily: Fonts.headingSemiBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    prefSub: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 17.5,
    },
    exportRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    exportTextBlock: {
      flex: 1,
      gap: 2,
    },
    signOutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.dangerBorder,
      borderRadius: 14,
      paddingVertical: 14,
      marginTop: 4,
    },
    signOutText: {
      fontFamily: Fonts.bodyBold,
      color: colors.danger,
      fontWeight: '700',
      fontSize: 15,
    },
    btnDisabled: {
      opacity: 0.55,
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
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: Platform.OS === 'ios' ? 30 : 20,
      gap: 14,
      maxHeight: '90%',
    },
    modalScrollBody: {
      gap: 14,
      paddingBottom: 8,
    },
    avatarEditorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.background,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
    },
    avatarEditorActions: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    avatarPickBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    avatarPickBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    avatarRemoveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    avatarRemoveBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.danger,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.border,
      marginBottom: 4,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    modalTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fieldGroup: {
      gap: 7,
    },
    label: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    input: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontFamily: Fonts.bodyMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    chipTextSelected: {
      color: colors.onPrimary,
    },
    translationHelper: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
    },
    legacyTranslationNote: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.warningText,
    },
    feedbackBox: {
      borderRadius: 12,
      padding: 11,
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
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
    },
    feedbackTextSuccess: {
      color: colors.primaryText,
    },
    feedbackTextError: {
      color: colors.danger,
    },
    saveBtn: {
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    saveBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
