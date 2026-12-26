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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  calculatePrayerStats,
  filterAndSortPrayers,
  type PrayerFilterStatus,
  type PrayerRequest,
} from '@reading-devo/shared';
import { JournalExportModal } from '@/components/export/JournalExportModal';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { PrayingHandsMiniIcon } from '@/components/home/HomeSectionIcons';
import { HomeBackButton } from '@/components/ui/HomeBackButton';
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
import { Fonts } from '@/theme/typography';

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
  const insets = useSafeAreaInsets();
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
    if (!userId || savingForm) return;
    setSavingForm(true);
    setFeedback(null);

    try {
      if (editingPrayer) {
        const res = await updatePrayerRequest(userId, editingPrayer.id, {
          title: values.title,
          details: values.details || null,
          linked_passage: values.linkedPassage || null,
        });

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
    } finally {
      setSavingForm(false);
    }
  }

  async function handleConfirmAnswered(params: { answeredAtIso: string; testimony: string }) {
    if (!userId || !answeringPrayer || savingAnswer) return;
    setSavingAnswer(true);
    setFeedback(null);

    try {
      const res = await markPrayerAnswered(userId, answeringPrayer.id, {
        answeredAtIso: params.answeredAtIso,
        testimony: params.testimony || null,
      });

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
    } finally {
      setSavingAnswer(false);
    }
  }

  async function handleReopenPrayer(prayer: PrayerRequest) {
    if (!userId || busyPrayerId) return;
    setBusyPrayerId(prayer.id);
    setFeedback(null);

    try {
      const res = await reopenPrayerRequest(userId, prayer.id);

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
    } finally {
      setBusyPrayerId(null);
    }
  }

  async function handleDeletePrayer(prayer: PrayerRequest) {
    if (!userId || busyPrayerId) return;
    setBusyPrayerId(prayer.id);
    setFeedback(null);

    try {
      const res = await deletePrayerRequest(userId, prayer.id);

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
    } finally {
      setBusyPrayerId(null);
    }
  }

  const listHeader = (
    <View style={styles.listGap}>
      <OfflineStatusBanner />

      {/* Cabecera estilo Stitch: Inicio + Oración + 100% Privado + Exportar */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <HomeBackButton />
          <Text style={styles.screenTitle}>Oración</Text>
          <View style={styles.privatePill}>
            <Ionicons name="lock-closed" size={11} color={colors.textSecondary} />
            <Text style={styles.privatePillText}>100% Privado</Text>
          </View>
        </View>

        <Pressable
          style={styles.exportCircleBtn}
          onPress={() => setExportModalVisible(true)}
          accessibilityLabel="Exportar peticiones de oración"
        >
          <Ionicons name="share-outline" size={19} color={colors.textPrimary} />
        </Pressable>
      </View>

      {/* 2 Tarjetas de resumen ultra-compactas (1 fila): Teal (Activas) y Dorado (Contestadas) */}
      <View style={styles.statsCardsRow}>
        <View style={styles.activeStatCard}>
          <PrayingHandsMiniIcon size={16} color={colors.prayerText} />
          <Text
            style={styles.activeStatText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            <Text style={styles.statNumberStrong}>{stats.active}</Text>{' '}
            {stats.active === 1 ? 'Activa' : 'Activas'}
          </Text>
        </View>

        <View style={styles.answeredStatCard}>
          <Ionicons name="trophy" size={15} color={colors.accentText} />
          <Text
            style={styles.answeredStatText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            <Text style={styles.statNumberStrong}>{stats.answered}</Text>{' '}
            {stats.answered === 1 ? 'Contestada' : 'Contestadas'}
          </Text>
        </View>
      </View>

      {/* Búsqueda y Chips de filtro */}
      <View style={styles.controlsBlock}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar petición o pasaje..."
            placeholderTextColor={colors.textMuted}
          />
          {searchQuery.trim() !== '' ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterChipsRow}>
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'active', label: 'Activas' },
              { id: 'answered', label: 'Contestadas' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <Pressable
                key={tab.id}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(tab.id)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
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
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={loading && !hasLoadedOnceRef.current ? [] : visiblePrayers}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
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

      {/* FAB flotante "+ Nueva petición" */}
      <Pressable
        style={({ pressed }) => [
          styles.fab,
          { bottom: Math.max(18, insets.bottom + 8) },
          pressed && styles.fabPressed,
        ]}
        onPress={handleOpenNew}
        accessibilityRole="button"
        accessibilityLabel="Nueva petición de oración"
      >
        <Ionicons name="add" size={20} color={colors.onPrimary} />
        <Text style={styles.fabText}>Nueva petición</Text>
      </Pressable>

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
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 92,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
      flexWrap: 'wrap',
    },
    screenTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    privatePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    privatePillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    exportCircleBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statsCardsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    activeStatCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.prayerSoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.prayerBorder,
      paddingHorizontal: 10,
      paddingVertical: 9,
      gap: 6,
    },
    answeredStatCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 10,
      paddingVertical: 9,
      gap: 6,
    },
    activeStatText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.prayerText,
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    answeredStatText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.accentText,
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    statNumberStrong: {
      fontFamily: Fonts.headingBold,
      fontSize: 14.5,
      fontWeight: '700',
    },
    filterChipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    filterChip: {
      paddingHorizontal: 15,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterChipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    fab: {
      position: 'absolute',
      right: 16,
      bottom: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 999,
      paddingHorizontal: 18,
      paddingVertical: 13,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.18,
      shadowRadius: 6,
    },
    fabPressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    fabText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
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
