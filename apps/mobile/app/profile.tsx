import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import {
  ACTIVE_BIBLE_TRANSLATIONS,
  ACTIVE_BIBLE_TRANSLATION_CODES,
  getBibleTranslationOption,
  type ThemePreference,
  type UserRole,
} from '@reading-devo/shared';
import { JournalExportModal } from '@/components/export/JournalExportModal';
import { DiscipleshipGroupsSection } from '@/components/groups/DiscipleshipGroupsSection';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { OfflineSyncCard } from '@/components/offline/OfflineSyncCard';
import { DailyReminderCard } from '@/components/profile/DailyReminderCard';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction, showAlertMessage } from '@/utils/confirmDialog';

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
};

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: 'phone-portrait-outline' | 'sunny-outline' | 'moon-outline';
}> = [
  { value: 'system', label: 'Sistema', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Claro', icon: 'sunny-outline' },
  { value: 'dark', label: 'Oscuro', icon: 'moon-outline' },
];

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function ProfileScreen() {
  const { user, profile, profileLoading, refreshProfile, updateProfile, signOut } = useAuth();
  const { pendingCount, failedCount } = useOffline();
  const { preference, resolvedTheme, colors, setPreference } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [fullName, setFullName] = useState('');
  const [preferredTranslation, setPreferredTranslation] = useState<string>('RVR1960');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [groupsRefreshSignal, setGroupsRefreshSignal] = useState(0);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setGroupsRefreshSignal((prev) => prev + 1);
    await refreshProfile();
    setRefreshing(false);
  }, [refreshProfile]);

  // Refrescar el perfil al enfocar la pantalla para reflejar de inmediato un cambio de rol (ej. Miembro → Líder)
  useFocusEffect(
    useCallback(() => {
      void refreshProfile();
      setGroupsRefreshSignal((prev) => prev + 1);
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

  async function handleSaveProfile() {
    if (!profile) return;

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFeedback({ type: 'error', text: 'Ingresa tu nombre (al menos 2 caracteres).' });
      return;
    }

    setFeedback(null);
    setSaving(true);
    const { error, queuedOffline } = await updateProfile({
      full_name: trimmedName,
      preferred_translation: preferredTranslation,
    });
    setSaving(false);

    if (error) {
      setFeedback({ type: 'error', text: `No se pudo actualizar el perfil: ${error}` });
      return;
    }

    setFeedback({
      type: 'success',
      text: queuedOffline
        ? 'Cambios guardados sin conexión. Se sincronizarán al reconectar.'
        : 'Tus cambios se guardaron correctamente.',
    });
  }

  function handleConfirmSignOut() {
    const unsyncedTotal = pendingCount + failedCount;
    const message =
      unsyncedTotal > 0
        ? `Tienes ${unsyncedTotal} ${unsyncedTotal === 1 ? 'cambio pendiente' : 'cambios pendientes'} sin sincronizar en este dispositivo. Si cierras sesión ahora se perderán esos datos locales. ¿Deseas cerrar sesión de todas formas?`
        : '¿Deseas cerrar tu sesión en este dispositivo?';

    confirmAction({
      title: 'Cerrar sesión',
      message,
      confirmLabel: 'Cerrar sesión',
      destructive: true,
      onConfirm: async () => {
        setSigningOut(true);
        const { error } = await signOut();
        setSigningOut(false);
        if (error) {
          showAlertMessage('Error', error);
        }
      },
    });
  }

  const displayEmail = profile?.email || user?.email || '';
  const displayName = profile?.full_name?.trim() || 'Sin nombre configurado';
  const role: UserRole = profile?.role ?? 'user';
  const themeDescription =
    preference === 'system'
      ? `Se adapta automáticamente al tema del dispositivo (actualmente ${resolvedTheme === 'dark' ? 'oscuro' : 'claro'}).`
      : preference === 'dark'
        ? 'Modo oscuro activo en toda la aplicación.'
        : 'Modo claro activo en toda la aplicación.';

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

      {/* Resumen del Usuario */}
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{getInitials(profile?.full_name, displayEmail)}</Text>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.userName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.userEmail} numberOfLines={1}>
            {displayEmail}
          </Text>
          <View
            style={[
              styles.roleBadge,
              role === 'admin'
                ? styles.roleBadgeAdmin
                : role === 'leader'
                  ? styles.roleBadgeLeader
                  : styles.roleBadgeUser,
            ]}
          >
            <Text
              style={[
                styles.roleBadgeText,
                role === 'admin'
                  ? styles.roleBadgeTextAdmin
                  : role === 'leader'
                    ? styles.roleBadgeTextLeader
                    : styles.roleBadgeTextUser,
              ]}
            >
              {ROLE_LABELS[role]}
            </Text>
          </View>
        </View>
      </View>

      {/* Edición de Perfil */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.cardTitle}>Mi Perfil y Preferencias</Text>
          {profileLoading ? <ActivityIndicator size="small" color={colors.primaryText} /> : null}
        </View>

        {!profile && !profileLoading ? (
          <View style={styles.missingProfileBox}>
            <Text style={styles.hint}>
              No pudimos cargar tu perfil en este momento. Verifica tu conexión e inténtalo nuevamente.
            </Text>
            <Pressable style={styles.secondaryBtn} onPress={() => void refreshProfile()}>
              <Text style={styles.secondaryBtnText}>Reintentar carga</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Nombre completo</Text>
              <TextInput
                style={styles.input}
                autoCapitalize="words"
                placeholder="Tu nombre"
                placeholderTextColor={colors.textSecondary}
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
                      Tu traducción guardada ({preferredTranslation}) no está disponible en el
                      lector actual. Elige una de las {ACTIVE_BIBLE_TRANSLATIONS.length}{' '}
                      traducciones activas y guarda cambios.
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
                <Ionicons
                  name={
                    feedback.type === 'success'
                      ? 'checkmark-circle-outline'
                      : 'alert-circle-outline'
                  }
                  size={18}
                  color={feedback.type === 'success' ? colors.success : colors.danger}
                />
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
              style={[styles.primaryBtn, (!hasChanges || saving) && styles.btnDisabled]}
              onPress={handleSaveProfile}
              disabled={!hasChanges || saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar cambios</Text>
              )}
            </Pressable>
          </>
        )}
      </View>

      {/* Apariencia: Modo Claro / Oscuro */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="contrast-outline" size={20} color={colors.primaryText} />
            <Text style={styles.cardTitle}>Apariencia</Text>
          </View>
        </View>
        <Text style={styles.hint}>{themeDescription}</Text>
        <View style={styles.themeSegmentRow} accessibilityRole="radiogroup">
          {THEME_OPTIONS.map((option) => {
            const selected = preference === option.value;
            return (
              <Pressable
                key={option.value}
                style={[styles.themeOptionBtn, selected && styles.themeOptionBtnSelected]}
                onPress={() => setPreference(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`Tema ${option.label}`}
              >
                <Ionicons
                  name={option.icon}
                  size={18}
                  color={selected ? colors.onPrimary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.themeOptionText,
                    selected && styles.themeOptionTextSelected,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Recordatorio Diario con expo-notifications (M08) */}
      <DailyReminderCard
        savedReminderTime={profile?.daily_reminder_time}
        disabled={!profile}
        onSaveReminderTime={(nextTime) => updateProfile({ daily_reminder_time: nextTime })}
      />

      {/* Grupos de Discipulado (M06) */}
      {user ? (
        <DiscipleshipGroupsSection
          userId={user.id}
          role={role}
          refreshSignal={groupsRefreshSignal}
        />
      ) : null}

      {/* Estado de Sincronización y Modo Offline (M08) */}
      <OfflineSyncCard />

      {/* Respaldo y Exportación del Diario Espiritual (M09) */}
      {user ? (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="document-text-outline" size={20} color={colors.primaryText} />
              <Text style={styles.cardTitle}>Respaldo y Exportación</Text>
            </View>
          </View>
          <Text style={styles.hint}>
            Exporta tu diario devocional SOAP y tu cuaderno de oración del mes o de todo el año a
            PDF o Markdown de forma 100% privada.
          </Text>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => setExportModalVisible(true)}
          >
            <View style={styles.exportBtnInner}>
              <Ionicons name="share-outline" size={16} color={colors.primaryText} />
              <Text style={styles.secondaryBtnText}>Exportar diario (PDF / Markdown)</Text>
            </View>
          </Pressable>
        </View>
      ) : null}

      {/* Cerrar Sesión */}
      <Pressable
        style={[styles.signOutBtn, signingOut && styles.btnDisabled]}
        onPress={handleConfirmSignOut}
        disabled={signingOut}
      >
        {signingOut ? (
          <ActivityIndicator color={colors.danger} />
        ) : (
          <>
            <Ionicons name="log-out-outline" size={20} color={colors.danger} />
            <Text style={styles.signOutText}>Cerrar sesión</Text>
          </>
        )}
      </Pressable>
      <JournalExportModal
        visible={exportModalVisible}
        userId={user?.id ?? null}
        userName={profile?.full_name || displayEmail}
        onClose={() => setExportModalVisible(false)}
      />
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 16, paddingBottom: 36 },
    headerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: colors.onPrimary, fontSize: 20, fontWeight: '700' },
    headerInfo: { flex: 1, gap: 4 },
    userName: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
    userEmail: { fontSize: 14, color: colors.textSecondary },
    roleBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
      marginTop: 2,
    },
    roleBadgeUser: { backgroundColor: colors.surfaceMuted },
    roleBadgeLeader: { backgroundColor: colors.primaryLight },
    roleBadgeAdmin: { backgroundColor: colors.accentSoft },
    roleBadgeText: { fontSize: 12, fontWeight: '700' },
    roleBadgeTextUser: { color: colors.textSecondary },
    roleBadgeTextLeader: { color: colors.primaryText },
    roleBadgeTextAdmin: { color: colors.accent },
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
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    cardTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    hint: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
    missingProfileBox: { gap: 12 },
    fieldGroup: { gap: 6 },
    label: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 15,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    chipTextSelected: { color: colors.onPrimary },
    translationHelper: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    legacyTranslationNote: {
      fontSize: 12,
      color: colors.warningText,
      lineHeight: 17,
      marginTop: 2,
    },
    themeSegmentRow: {
      flexDirection: 'row',
      gap: 8,
    },
    themeOptionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      paddingHorizontal: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    themeOptionBtnSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    themeOptionText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    themeOptionTextSelected: {
      color: colors.onPrimary,
    },
    exportBtnInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 12,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextError: { color: colors.danger },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    secondaryBtn: {
      borderWidth: 1,
      borderColor: colors.primaryText,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
    },
    secondaryBtnText: { color: colors.primaryText, fontWeight: '700', fontSize: 14 },
    btnDisabled: { opacity: 0.55 },
    signOutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      paddingVertical: 14,
      borderRadius: 14,
      minHeight: 48,
    },
    signOutText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  });
}
