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
import type { UserRole } from '@reading-devo/shared';
import { DiscipleshipGroupsSection } from '@/components/groups/DiscipleshipGroupsSection';
import { useAuth } from '@/context/AuthContext';
import {
  BIBLE_TRANSLATIONS,
  isValidReminderTime,
  normalizeReminderTime,
} from '@/services/profileService';
import { Colors } from '@/theme/colors';
import { confirmAction, showAlertMessage } from '@/utils/confirmDialog';

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'Miembro',
  leader: 'Líder',
  admin: 'Administrador',
};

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

  const [fullName, setFullName] = useState('');
  const [preferredTranslation, setPreferredTranslation] = useState<string>('RVR1960');
  const [reminderTime, setReminderTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [groupsRefreshSignal, setGroupsRefreshSignal] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setGroupsRefreshSignal((prev) => prev + 1);
    await refreshProfile();
    setRefreshing(false);
  }, [refreshProfile]);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setPreferredTranslation(profile.preferred_translation || 'RVR1960');
    setReminderTime(normalizeReminderTime(profile.daily_reminder_time));
  }, [profile]);

  const hasChanges = useMemo(() => {
    if (!profile) return false;
    const currentReminder = normalizeReminderTime(profile.daily_reminder_time);
    return (
      fullName.trim() !== (profile.full_name ?? '').trim() ||
      preferredTranslation !== (profile.preferred_translation || 'RVR1960') ||
      reminderTime.trim() !== currentReminder
    );
  }, [fullName, preferredTranslation, profile, reminderTime]);

  async function handleSaveProfile() {
    if (!profile) return;

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFeedback({ type: 'error', text: 'Ingresa tu nombre (al menos 2 caracteres).' });
      return;
    }

    const trimmedTime = reminderTime.trim();
    if (!isValidReminderTime(trimmedTime)) {
      setFeedback({
        type: 'error',
        text: 'Usa el formato 24h HH:MM para el recordatorio (por ejemplo, 07:00).',
      });
      return;
    }

    setFeedback(null);
    setSaving(true);
    const { error } = await updateProfile({
      full_name: trimmedName,
      preferred_translation: preferredTranslation,
      daily_reminder_time: trimmedTime === '' ? null : trimmedTime,
    });
    setSaving(false);

    if (error) {
      setFeedback({ type: 'error', text: `No se pudo actualizar el perfil: ${error}` });
      return;
    }

    setFeedback({ type: 'success', text: 'Tus cambios se guardaron correctamente.' });
  }

  function handleConfirmSignOut() {
    confirmAction({
      title: 'Cerrar sesión',
      message: '¿Deseas cerrar tu sesión en este dispositivo?',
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          tintColor={Colors.primary}
          colors={[Colors.primary]}
        />
      }
    >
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
          {profileLoading ? <ActivityIndicator size="small" color={Colors.primary} /> : null}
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
                placeholderTextColor={Colors.textSecondary}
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
                {BIBLE_TRANSLATIONS.map((translation) => {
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
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Recordatorio diario (opcional)</Text>
                {reminderTime.trim() !== '' ? (
                  <Pressable
                    onPress={() => {
                      setReminderTime('');
                      if (feedback) setFeedback(null);
                    }}
                    disabled={saving}
                    hitSlop={8}
                  >
                    <Text style={styles.clearLink}>Quitar</Text>
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                style={styles.input}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                placeholder="Ej. 07:00"
                placeholderTextColor={Colors.textSecondary}
                value={reminderTime}
                onChangeText={(text) => {
                  setReminderTime(text);
                  if (feedback) setFeedback(null);
                }}
                editable={!saving && Boolean(profile)}
              />
              <Text style={styles.helperText}>
                Formato 24 horas (HH:MM). Tu horario quedará guardado para las notificaciones locales.
              </Text>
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
                  color={feedback.type === 'success' ? Colors.success : Colors.danger}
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
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar cambios</Text>
              )}
            </Pressable>
          </>
        )}
      </View>

      {/* Grupos de Discipulado (M06) */}
      {user ? (
        <DiscipleshipGroupsSection
          userId={user.id}
          role={role}
          refreshSignal={groupsRefreshSignal}
        />
      ) : null}

      {/* Cerrar Sesión */}
      <Pressable
        style={[styles.signOutBtn, signingOut && styles.btnDisabled]}
        onPress={handleConfirmSignOut}
        disabled={signingOut}
      >
        {signingOut ? (
          <ActivityIndicator color={Colors.danger} />
        ) : (
          <>
            <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
            <Text style={styles.signOutText}>Cerrar sesión</Text>
          </>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  headerInfo: { flex: 1, gap: 4 },
  userName: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  userEmail: { fontSize: 14, color: Colors.textSecondary },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 2,
  },
  roleBadgeUser: { backgroundColor: Colors.surfaceMuted },
  roleBadgeLeader: { backgroundColor: Colors.primaryLight },
  roleBadgeAdmin: { backgroundColor: '#F7EBD9' },
  roleBadgeText: { fontSize: 12, fontWeight: '700' },
  roleBadgeTextUser: { color: Colors.textSecondary },
  roleBadgeTextLeader: { color: Colors.primary },
  roleBadgeTextAdmin: { color: Colors.accent },
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  hint: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20 },
  missingProfileBox: { gap: 12 },
  fieldGroup: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  clearLink: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: Colors.background,
    color: Colors.textPrimary,
    fontSize: 15,
  },
  helperText: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17 },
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
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  chipTextSelected: { color: '#FFFFFF' },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  feedbackSuccess: { backgroundColor: '#EDF7F2', borderColor: '#C5E6D6' },
  feedbackError: { backgroundColor: '#FDF2F2', borderColor: '#F3D0D0' },
  feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
  feedbackTextSuccess: { color: Colors.success },
  feedbackTextError: { color: Colors.danger },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
  btnDisabled: { opacity: 0.55 },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: '#EBC8C8',
    paddingVertical: 14,
    borderRadius: 14,
    minHeight: 48,
  },
  signOutText: { color: Colors.danger, fontWeight: '700', fontSize: 15 },
});
