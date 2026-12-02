import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

/**
 * Banner compacto de conectividad y cola de sincronización.
 * Permanece oculto cuando el dispositivo está en línea sin cambios pendientes ni avisos recientes.
 */
export function OfflineStatusBanner() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncMessage,
    triggerSync,
    retryFailedItems,
  } = useOffline();

  if (isOnline && !isSyncing && pendingCount === 0 && failedCount === 0 && !lastSyncMessage) {
    return null;
  }

  // 1. Modo sin conexión
  if (!isOnline) {
    return (
      <View style={[styles.banner, styles.bannerOffline]}>
        <Ionicons name="cloud-offline-outline" size={18} color={colors.warningText} />
        <Text style={[styles.text, styles.textOffline]}>
          {pendingCount > 0
            ? `Modo sin conexión · ${pendingCount} ${pendingCount === 1 ? 'cambio pendiente' : 'cambios pendientes'} de sincronizar.`
            : 'Modo sin conexión · Puedes seguir registrando lecturas, notas y oraciones.'}
        </Text>
      </View>
    );
  }

  // 2. Sincronizando activamente
  if (isSyncing) {
    return (
      <View style={[styles.banner, styles.bannerSyncing]}>
        <ActivityIndicator size="small" color={colors.primaryText} />
        <Text style={[styles.text, styles.textSyncing]}>
          Sincronizando cambios guardados sin conexión...
        </Text>
      </View>
    );
  }

  // 3. Ítems fallidos tras reintentos
  if (failedCount > 0) {
    return (
      <View style={[styles.banner, styles.bannerError]}>
        <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
        <Text style={[styles.text, styles.textError]}>
          {failedCount === 1
            ? '1 cambio no pudo sincronizarse.'
            : `${failedCount} cambios no pudieron sincronizarse.`}
        </Text>
        <Pressable
          style={[styles.actionBtn, styles.actionBtnError]}
          onPress={() => void retryFailedItems()}
        >
          <Text style={[styles.actionBtnText, styles.actionBtnTextError]}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  // 4. En línea con pendientes
  if (pendingCount > 0) {
    return (
      <View style={[styles.banner, styles.bannerPending]}>
        <Ionicons name="cloud-upload-outline" size={18} color={colors.graceText} />
        <Text style={[styles.text, styles.textPending]}>
          {pendingCount === 1
            ? '1 cambio listo para sincronizar.'
            : `${pendingCount} cambios listos para sincronizar.`}
        </Text>
        <Pressable
          style={[styles.actionBtn, styles.actionBtnPending]}
          onPress={() => void triggerSync({ silent: false })}
        >
          <Text style={[styles.actionBtnText, styles.actionBtnTextPending]}>Sincronizar</Text>
        </Pressable>
      </View>
    );
  }

  // 5. Confirmación breve tras sincronización exitosa
  if (lastSyncMessage) {
    return (
      <View style={[styles.banner, styles.bannerSuccess]}>
        <Ionicons name="cloud-done-outline" size={18} color={colors.success} />
        <Text style={[styles.text, styles.textSuccess]}>{lastSyncMessage}</Text>
      </View>
    );
  }

  return null;
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
    },
    bannerOffline: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warningBorder,
    },
    bannerSyncing: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    bannerPending: {
      backgroundColor: colors.graceLight,
      borderColor: colors.graceBorder,
    },
    bannerError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    bannerSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    text: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      lineHeight: 17,
    },
    textOffline: {
      color: colors.warningText,
    },
    textSyncing: {
      color: colors.primaryText,
    },
    textPending: {
      color: colors.graceText,
    },
    textError: {
      color: colors.danger,
    },
    textSuccess: {
      color: colors.success,
    },
    actionBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
    },
    actionBtnPending: {
      backgroundColor: colors.surface,
      borderColor: colors.graceBorder,
    },
    actionBtnError: {
      backgroundColor: colors.surface,
      borderColor: colors.dangerBorder,
    },
    actionBtnText: {
      fontSize: 12,
      fontWeight: '700',
    },
    actionBtnTextPending: {
      color: colors.graceText,
    },
    actionBtnTextError: {
      color: colors.danger,
    },
  });
}
