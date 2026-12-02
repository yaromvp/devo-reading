import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  calculatePrayerStats,
  filterAndSortPrayers,
  type PrayerFilterStatus,
  type PrayerRequest,
} from '@reading-devo/shared';
import { JournalExportModal } from '@/components/export/JournalExportModal';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { AnswerPrayerModal } from '@/components/prayer/AnswerPrayerModal';
import { PrayerCard } from '@/components/prayer/PrayerCard';
import {
  PrayerFormModal,
  type PrayerFormSubmitValues,
} from '@/components/prayer/PrayerFormModal';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  createPrayerRequest,
  deletePrayerRequest,
  fetchPrayerRequests,
  markPrayerAnswered,
  reopenPrayerRequest,
  updatePrayerRequest,
} from '@/services/prayerService';
import type { ThemeColors } from '@/theme/colors';

interface PrayerFeedback {
  type: 'success' | 'info' | 'error';
  text: string;
}

/**
 * Pestaña Oración (M08):
 * Cuaderno de peticiones de oración 100% privado (`prayer_requests`) con soporte offline,
 * vinculación a pasajes bíblicos y registro de oraciones contestadas con fecha y testimonio.
 */
export default function PrayersTabScreen() {
  const { user, profile } = useAuth();
  const { pendingEntityIds, syncVersion } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{
    openNew?: string;
    prefillTitle?: string;
    prefillDetails?: string;
    prefillPassage?: string;
  }>();

  const userId = user?.id ?? null;

  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [filter, setFilter] = useState<PrayerFilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [busyPrayerId, setBusyPrayerId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PrayerFeedback | null>(null);

  // Modales
  const [formVisible, setFormVisible] = useState(false);
  const [editingPrayer, setEditingPrayer] = useState<PrayerRequest | null>(null);
  const [prefillData, setPrefillData] = useState<{
    title?: string;
    details?: string;
    linkedPassage?: string;
  } | null>(null);
  const [answeringPrayer, setAnsweringPrayer] = useState<PrayerRequest | null>(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);

  const hasLoadedOnceRef = useRef(false);
  const consumedPrefillKeyRef = useRef<string | null>(null);

  const loadPrayers = useCallback(
    async (isRefresh = false, silent = false) => {
      if (!userId) {
        setPrayers([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      try {
        const res = await fetchPrayerRequests(userId);
        if (res.error) {
          setFeedback({
            type: 'error',
            text: `No se pudo cargar tu cuaderno de oración: ${res.error}`,
          });
        } else {
          setPrayers(res.data);
        }
      } finally {
        hasLoadedOnceRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadPrayers(false, hasLoadedOnceRef.current);
    }, [loadPrayers])
  );

  // Refrescar silenciosamente tras una sincronización offline
  useEffect(() => {
    if (syncVersion > 0) {
      void loadPrayers(false, true);
    }
  }, [loadPrayers, syncVersion]);

  // Abrir modal precargado si se llegó desde "Llevar al Cuaderno de Oración" en SOAP
  useEffect(() => {
    const openNew = Array.isArray(params.openNew) ? params.openNew[0] : params.openNew;
    if (!openNew) return;

    const prefillTitle = Array.isArray(params.prefillTitle)
      ? params.prefillTitle[0]
      : params.prefillTitle;
    const prefillDetails = Array.isArray(params.prefillDetails)
      ? params.prefillDetails[0]
      : params.prefillDetails;
    const prefillPassage = Array.isArray(params.prefillPassage)
      ? params.prefillPassage[0]
      : params.prefillPassage;

    const key = `${openNew}|${prefillTitle ?? ''}|${prefillDetails ?? ''}|${prefillPassage ?? ''}`;
    if (consumedPrefillKeyRef.current === key) return;
    consumedPrefillKeyRef.current = key;

    setEditingPrayer(null);
    setPrefillData({
      title: prefillTitle ?? '',
      details: prefillDetails ?? '',
      linkedPassage: prefillPassage ?? '',
    });
    setFormVisible(true);
  }, [params.openNew, params.prefillDetails, params.prefillPassage, params.prefillTitle]);

  const stats = useMemo(() => calculatePrayerStats(prayers), [prayers]);
  const visiblePrayers = useMemo(
    () => filterAndSortPrayers(prayers, filter, searchQuery),
    [filter, prayers, searchQuery]
  );

  function handleOpenNew() {
    setEditingPrayer(null);
    setPrefillData(null);
    setFeedback(null);
    setFormVisible(true);
  }

  function handleOpenEdit(prayer: PrayerRequest) {
    setEditingPrayer(prayer);
    setPrefillData(null);
    setFeedback(null);
    setFormVisible(true);
  }

  async function handleSubmitForm(values: PrayerFormSubmitValues) {
    if (!userId) return;
    setSavingForm(true);
    setFeedback(null);

    if (editingPrayer) {
      const res = await updatePrayerRequest(userId, editingPrayer.id, {
        title: values.title,
        details: values.details || null,
        linked_passage: values.linkedPassage || null,
      });
      setSavingForm(false);

      if (res.error || !res.data) {
        setFeedback({
          type: 'error',
          text: `No se pudo actualizar la petición: ${res.error ?? 'Error desconocido'}`,
        });
        return;
      }

      const updated = res.data;
      setPrayers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setFormVisible(false);
      setEditingPrayer(null);
      setFeedback({
        type: 'success',
        text: res.queuedOffline
          ? 'Petición actualizada sin conexión. Se sincronizará al reconectar.'
          : 'Petición actualizada correctamente.',
      });
      return;
    }

    const res = await createPrayerRequest({
      userId,
      title: values.title,
      details: values.details || null,
      linkedPassage: values.linkedPassage || null,
    });
    setSavingForm(false);

    if (res.error || !res.data) {
      setFeedback({
        type: 'error',
        text: `No se pudo guardar la petición: ${res.error ?? 'Error desconocido'}`,
      });
      return;
    }

    const created = res.data;
    setPrayers((prev) => [created, ...prev]);
    setFormVisible(false);
    setPrefillData(null);
    setFeedback({
      type: 'success',
      text: res.queuedOffline
        ? 'Petición guardada sin conexión. Se sincronizará automáticamente al volver a tener internet.'
        : 'Tu petición quedó guardada en tu cuaderno privado.',
    });
  }

  async function handleConfirmAnswered(params: { answeredAtIso: string; testimony: string }) {
    if (!userId || !answeringPrayer) return;
    setSavingAnswer(true);
    setFeedback(null);

    const res = await markPrayerAnswered(userId, answeringPrayer.id, {
      answeredAtIso: params.answeredAtIso,
      testimony: params.testimony || null,
    });
    setSavingAnswer(false);

    if (res.error || !res.data) {
      setFeedback({
        type: 'error',
        text: `No se pudo guardar el testimonio: ${res.error ?? 'Error desconocido'}`,
      });
      return;
    }

    const updated = res.data;
    setPrayers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setAnsweringPrayer(null);
    setFeedback({
      type: 'success',
      text: res.queuedOffline
        ? '¡Testimonio guardado sin conexión! Se sincronizará al reconectar.'
        : '¡Gloria a Dios! Tu oración contestada y testimonio quedaron guardados.',
    });
  }

  async function handleReopenPrayer(prayer: PrayerRequest) {
    if (!userId) return;
    setBusyPrayerId(prayer.id);
    setFeedback(null);

    const res = await reopenPrayerRequest(userId, prayer.id);
    setBusyPrayerId(null);

    if (res.error || !res.data) {
      setFeedback({
        type: 'error',
        text: `No se pudo reabrir la petición: ${res.error ?? 'Error desconocido'}`,
      });
      return;
    }

    const updated = res.data;
    setPrayers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setFeedback({
      type: 'info',
      text: res.queuedOffline
        ? 'Petición movida a activas (pendiente de sincronizar).'
        : 'Petición devuelta a tus peticiones activas.',
    });
  }

  async function handleDeletePrayer(prayer: PrayerRequest) {
    if (!userId) return;
    setBusyPrayerId(prayer.id);
    setFeedback(null);

    const res = await deletePrayerRequest(userId, prayer.id);
    setBusyPrayerId(null);

    if (res.error) {
      setFeedback({
        type: 'error',
        text: `No se pudo eliminar la petición: ${res.error}`,
      });
      return;
    }

    setPrayers((prev) => prev.filter((item) => item.id !== prayer.id));
    setFeedback({
      type: 'info',
      text: res.queuedOffline
        ? 'Petición eliminada localmente (se sincronizará al reconectar).'
        : 'Petición eliminada de tu cuaderno.',
    });
  }

  const listHeader = (
    <View style={styles.listGap}>
      <OfflineStatusBanner />

      {/* Cabecera + Estadísticas rápidas */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleBlock}>
            <Text style={styles.heroTitle}>Cuaderno de Oración</Text>
            <View style={styles.privacyRow}>
              <Ionicons name="lock-closed-outline" size={13} color={colors.textSecondary} />
              <Text style={styles.privacyHint}>
                100% privado — solo tú ves tus peticiones y testimonios.
              </Text>
            </View>
          </View>
          <View style={styles.heroActions}>
            <Pressable
              style={styles.exportIconBtn}
              onPress={() => setExportModalVisible(true)}
              accessibilityLabel="Exportar peticiones de oración"
            >
              <Ionicons name="share-outline" size={18} color={colors.primaryText} />
            </Pressable>
            <Pressable style={styles.newBtn} onPress={handleOpenNew}>
              <Ionicons name="add" size={18} color={colors.onPrimary} />
              <Text style={styles.newBtnText}>Nueva</Text>
            </Pressable>
          </View>
        </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{stats.active}</Text>
              <Text style={styles.statLabel}>En oración</Text>
            </View>
            <View style={[styles.statBox, styles.statBoxAnswered]}>
              <Text style={[styles.statNumber, styles.statNumberAnswered]}>{stats.answered}</Text>
              <Text style={styles.statLabel}>Contestadas</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{stats.total}</Text>
              <Text style={styles.statLabel}>Total</Text>
            </View>
          </View>
        </View>

        {/* Búsqueda y Filtros */}
        <View style={styles.controlsBlock}>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar por motivo, pasaje o testimonio..."
              placeholderTextColor={colors.textSecondary}
            />
            {searchQuery.trim() !== '' ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.segment}>
            {(
              [
                { id: 'all', label: `Todas (${stats.total})` },
                { id: 'active', label: `Activas (${stats.active})` },
                { id: 'answered', label: `Contestadas (${stats.answered})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setFilter(tab.id)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Feedback */}
        {feedback ? (
          <View
            style={[
              styles.feedbackBox,
              feedback.type === 'success'
                ? styles.feedbackSuccess
                : feedback.type === 'info'
                  ? styles.feedbackInfo
                  : styles.feedbackError,
            ]}
          >
            <Ionicons
              name={
                feedback.type === 'success'
                  ? 'checkmark-circle-outline'
                  : feedback.type === 'info'
                    ? 'information-circle-outline'
                    : 'alert-circle-outline'
              }
              size={18}
              color={
                feedback.type === 'success'
                  ? colors.success
                  : feedback.type === 'info'
                    ? colors.graceText
                    : colors.danger
              }
            />
            <Text
              style={[
                styles.feedbackText,
                feedback.type === 'success'
                  ? styles.feedbackTextSuccess
                  : feedback.type === 'info'
                    ? styles.feedbackTextInfo
                    : styles.feedbackTextError,
              ]}
            >
              {feedback.text}
            </Text>
            <Pressable onPress={() => setFeedback(null)} hitSlop={8}>
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

    </View>
  );

  const listEmpty =
    loading && !hasLoadedOnceRef.current ? (
      <View style={styles.stateCard}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.stateText}>Cargando tu cuaderno de oración...</Text>
      </View>
    ) : (
      <View style={styles.stateCard}>
        <Ionicons
          name={filter === 'answered' ? 'sparkles-outline' : 'heart-outline'}
          size={30}
          color={colors.primaryText}
        />
        <Text style={styles.emptyTitle}>
          {searchQuery.trim()
            ? 'Sin coincidencias en tu búsqueda'
            : filter === 'answered'
              ? 'Aún no has marcado oraciones contestadas'
              : filter === 'active'
                ? 'No tienes peticiones activas'
                : 'Tu cuaderno de oración está listo'}
        </Text>
        <Text style={styles.stateText}>
          {searchQuery.trim()
            ? 'Prueba con otra palabra clave o limpia el filtro de búsqueda.'
            : filter === 'answered'
              ? 'Cuando Dios responda una petición, márcala como contestada para guardar tu testimonio.'
              : 'Anota tus motivos de oración, vincúlalos a promesas bíblicas y registra cómo Dios responde con el tiempo.'}
        </Text>
        {searchQuery.trim() ? (
          <Pressable style={styles.emptyActionBtn} onPress={() => setSearchQuery('')}>
            <Text style={styles.emptyActionBtnText}>Limpiar búsqueda</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.emptyActionBtn} onPress={handleOpenNew}>
            <Ionicons name="add" size={16} color={colors.primaryText} />
            <Text style={styles.emptyActionBtnText}>Agregar primera petición</Text>
          </Pressable>
        )}
      </View>
    );

  return (
    <>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={loading && !hasLoadedOnceRef.current ? [] : visiblePrayers}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadPrayers(true, false)}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
          />
        }
        renderItem={({ item: prayer }) => (
          <PrayerCard
            prayer={prayer}
            isPendingSync={pendingEntityIds.has(prayer.id)}
            busy={busyPrayerId === prayer.id}
            onEdit={handleOpenEdit}
            onMarkAnswered={setAnsweringPrayer}
            onReopen={(p) => void handleReopenPrayer(p)}
            onDelete={(p) => void handleDeletePrayer(p)}
          />
        )}
      />

      <PrayerFormModal
        visible={formVisible}
        editingPrayer={editingPrayer}
        initialPrefill={prefillData}
        saving={savingForm}
        onClose={() => {
          if (savingForm) return;
          setFormVisible(false);
          setEditingPrayer(null);
        }}
        onSubmit={handleSubmitForm}
      />

      <AnswerPrayerModal
        visible={answeringPrayer !== null}
        prayer={answeringPrayer}
        saving={savingAnswer}
        onClose={() => {
          if (savingAnswer) return;
          setAnsweringPrayer(null);
        }}
        onConfirm={handleConfirmAnswered}
      />

      <JournalExportModal
        visible={exportModalVisible}
        userId={userId}
        userName={profile?.full_name || user?.email}
        defaultIncludeSoap={false}
        defaultIncludePrayers={true}
        onClose={() => setExportModalVisible(false)}
      />
    </>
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
      paddingBottom: 36,
      gap: 14,
    },
    heroCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    heroTitleBlock: {
      flex: 1,
      gap: 4,
    },
    heroTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    privacyHint: {
      fontSize: 12,
      color: colors.textSecondary,
      flex: 1,
    },
    heroActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    exportIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 11,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 11,
    },
    newBtnText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    statBox: {
      flex: 1,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingVertical: 10,
      alignItems: 'center',
      gap: 2,
    },
    statBoxAnswered: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    statNumber: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.primaryText,
    },
    statNumberAnswered: {
      color: colors.success,
    },
    statLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    controlsBlock: {
      gap: 10,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 12,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 9,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.onPrimary,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
    },
    feedbackSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
    feedbackInfo: { backgroundColor: colors.graceLight, borderColor: colors.graceBorder },
    feedbackError: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextInfo: { color: colors.graceText },
    feedbackTextError: { color: colors.danger },
    listGap: {
      gap: 12,
    },
    stateCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 26,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    stateText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    emptyActionBtn: {
      marginTop: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
    emptyActionBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
