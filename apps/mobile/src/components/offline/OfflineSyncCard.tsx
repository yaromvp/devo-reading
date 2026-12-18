import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction } from '@/utils/confirmDialog';

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return 'Aún sin sincronizaciones recientes';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month} a las ${hours}:${minutes}`;
  } catch {
    return iso;
  }
}

export function OfflineSyncCard() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncedAt,
    syncError,
    triggerSync,
    retryFailedItems,
    discardFailedItems,
  } = useOffline();

  function handleConfirmDiscardFailed() {
    confirmAction({
      title: 'Descartar cambios con error',
      message:
        'Se eliminarán de la cola únicamente los cambios que fallaron tras varios intentos. ¿Deseas continuar?',
      confirmLabel: 'Descartar',
      destructive: true,
      onConfirm: async () => {
        await discardFailedItems();
      },
    });
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Ionicons
            name={isOnline ? 'cloud-done-outline' : 'cloud-offline-outline'}
            size={20}
            color={isOnline ? colors.primaryText : colors.warning}
          />
          <Text style={styles.cardTitle}>Sincronización y Modo Offline</Text>
        </View>
        <View style={[styles.statusBadge, isOnline ? styles.badgeOnline : styles.badgeOffline]}>
          <Text
            style={[
              styles.statusBadgeText,
              isOnline ? styles.badgeOnlineText : styles.badgeOfflineText,
            ]}
          >
            {isOnline ? 'En línea' : 'Sin conexión'}
          </Text>
        </View>
      </View>

      <Text style={styles.description}>
        Tus lecturas, reflexiones devocionales y peticiones de oración se guardan en este dispositivo si no
        tienes internet y se sincronizan automáticamente al reconectar.
      </Text>

      <View style={styles.metricsRow}>
        <View style={styles.metricBox}>
          <Text style={styles.metricValue}>{pendingCount}</Text>
          <Text style={styles.metricLabel}>Pendientes</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={[styles.metricValue, failedCount > 0 && styles.metricValueDanger]}>
            {failedCount}
          </Text>
          <Text style={styles.metricLabel}>Con error</Text>
        </View>
      </View>

      <Text style={styles.lastSyncText}>Última sincronización: {formatSyncTimestamp(lastSyncedAt)}</Text>

      {syncError ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
          <Text style={styles.errorText}>{syncError}</Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <Pressable
          style={[
            styles.syncBtn,
            (!isOnline || isSyncing) && styles.btnDisabled,
          ]}
          onPress={() => void triggerSync({ silent: false })}
          disabled={!isOnline || isSyncing}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color={colors.primaryText} />
          ) : (
            <>
              <Ionicons name="sync-outline" size={16} color={colors.primaryText} />
              <Text style={styles.syncBtnText}>Sincronizar ahora</Text>
            </>
          )}
        </Pressable>

        {failedCount > 0 ? (
          <>
            <Pressable
              style={[styles.retryBtn, (!isOnline || isSyncing) && styles.btnDisabled]}
              onPress={() => void retryFailedItems()}
              disabled={!isOnline || isSyncing}
            >
              <Text style={styles.retryBtnText}>Reintentar</Text>
            </Pressable>
            <Pressable
              style={styles.discardBtn}
              onPress={handleConfirmDiscardFailed}
              disabled={isSyncing}
            >
              <Text style={styles.discardBtnText}>Descartar</Text>
            </Pressable>
          </>
        ) : null}
      </View>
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
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    titleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    badgeOnline: {
      backgroundColor: colors.primaryLight,
    },
    badgeOffline: {
      backgroundColor: colors.warningSoft,
    },
    statusBadgeText: {
      fontSize: 12,
      fontWeight: '700',
    },
    badgeOnlineText: {
      color: colors.primaryText,
    },
    badgeOfflineText: {
      color: colors.warningText,
    },
    description: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    metricsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    metricBox: {
      flex: 1,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
      alignItems: 'center',
      gap: 2,
    },
    metricValue: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    metricValueDanger: {
      color: colors.danger,
    },
    metricLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    lastSyncText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 10,
      padding: 10,
    },
    errorText: {
      flex: 1,
      fontSize: 12,
      color: colors.danger,
    },
    actionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    syncBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
      minHeight: 40,
    },
    syncBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    retryBtn: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.graceLight,
      minHeight: 40,
      justifyContent: 'center',
    },
    retryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.graceText,
    },
    discardBtn: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.dangerSoft,
      minHeight: 40,
      justifyContent: 'center',
    },
    discardBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    btnDisabled: {
      opacity: 0.55,
    },
  });
}
