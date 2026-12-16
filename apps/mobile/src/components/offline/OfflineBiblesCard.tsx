import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ActiveBibleTranslationCode } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  deleteOfflineBible,
  downloadOfflineBible,
  formatOfflineBytes,
  getOfflineBibleStatuses,
  type OfflineBibleDownloadProgress,
  type OfflineBibleStatus,
} from '@/services/offlineBibleService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { confirmAction } from '@/utils/confirmDialog';

function getPhaseLabel(progress: OfflineBibleDownloadProgress): string {
  if (progress.phase === 'downloading') return `Descargando (${progress.percent}%)`;
  if (progress.phase === 'processing') return `Procesando (${progress.percent}%)`;
  return `Guardando (${progress.percent}%)`;
}

/**
 * Tarjeta en Perfil para gestionar las Biblias disponibles 100% sin conexión:
 * RVR1960 incluida de fábrica y descarga/eliminación bajo demanda para las otras 6 versiones.
 */
export function OfflineBiblesCard() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [expanded, setExpanded] = useState(false);
  const [statuses, setStatuses] = useState<OfflineBibleStatus[]>([]);
  const [busyCode, setBusyCode] = useState<ActiveBibleTranslationCode | null>(null);
  const [progress, setProgress] = useState<OfflineBibleDownloadProgress | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadStatuses = useCallback(async () => {
    const next = await getOfflineBibleStatuses();
    setStatuses(next);
  }, []);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  const readyCount = statuses.filter((s) => s.availability !== 'not_downloaded').length;
  const totalCount = statuses.length || 7;

  async function handleDownload(code: ActiveBibleTranslationCode) {
    if (busyCode) return;
    setFeedback(null);
    setBusyCode(code);
    setProgress({ phase: 'downloading', percent: 10 });

    try {
      const result = await downloadOfflineBible(code, (p) => setProgress(p));
      if (result.error) {
        setFeedback({ type: 'error', text: result.error });
      } else {
        await loadStatuses();
        const sizeLabel = formatOfflineBytes(result.sizeBytes);
        setFeedback({
          type: 'success',
          text: `${code} descargada para lectura sin conexión${sizeLabel ? ` (${sizeLabel})` : ''}.`,
        });
      }
    } finally {
      setBusyCode(null);
      setProgress(null);
    }
  }

  function handleConfirmDelete(code: ActiveBibleTranslationCode, fullName: string) {
    if (busyCode) return;
    confirmAction({
      title: `Eliminar ${code} offline`,
      message: `¿Deseas eliminar la copia sin conexión de "${fullName}" para liberar espacio? Podrás volver a descargarla cuando quieras.`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        setFeedback(null);
        setBusyCode(code);
        try {
          const { error } = await deleteOfflineBible(code);
          if (error) {
            setFeedback({ type: 'error', text: error });
          } else {
            await loadStatuses();
            setFeedback({ type: 'success', text: `Se eliminó la copia offline de ${code}.` });
          }
        } finally {
          setBusyCode(null);
        }
      },
    });
  }

  return (
    <View style={styles.card}>
      <Pressable
        style={({ pressed }) => [styles.headerRow, pressed && styles.pressed]}
        onPress={() => setExpanded((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <View style={[styles.iconBox, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="cloud-download-outline" size={19} color={colors.primaryText} />
        </View>
        <View style={styles.headerTextBlock}>
          <Text style={styles.title}>Biblias sin conexión</Text>
          <Text style={styles.subtitle}>
            {readyCount} de {totalCount} versiones listas offline · RVR1960 incluida
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.body}>
          {Platform.OS === 'web' ? (
            <View style={styles.infoBanner}>
              <Ionicons name="information-circle-outline" size={16} color={colors.primaryText} />
              <Text style={styles.infoBannerText}>
                RVR1960 funciona sin conexión en web. La descarga de versiones adicionales está
                disponible en la app móvil (Android/iOS).
              </Text>
            </View>
          ) : null}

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

          <View style={styles.list}>
            {statuses.map((item) => {
              const { translation, availability, sizeBytes } = item;
              const isBusy = busyCode === translation.code;
              const isAnyBusy = busyCode !== null;

              return (
                <View key={translation.code} style={styles.itemRow}>
                  <View style={styles.itemInfo}>
                    <View style={styles.itemTitleRow}>
                      <Text style={styles.itemCode}>{translation.shortName}</Text>
                      {availability === 'bundled' ? (
                        <View style={styles.badgeIncluded}>
                          <Text style={styles.badgeIncludedText}>Incluida · Offline</Text>
                        </View>
                      ) : availability === 'downloaded' ? (
                        <View style={styles.badgeDownloaded}>
                          <Text style={styles.badgeDownloadedText}>
                            Offline{sizeBytes ? ` · ${formatOfflineBytes(sizeBytes)}` : ''}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {translation.fullName}
                    </Text>
                    {isBusy && progress ? (
                      <View style={styles.progressWrap}>
                        <View style={styles.progressTrack}>
                          <View
                            style={[styles.progressFill, { width: `${progress.percent}%` }]}
                          />
                        </View>
                        <Text style={styles.progressLabel}>{getPhaseLabel(progress)}</Text>
                      </View>
                    ) : null}
                  </View>

                  {availability === 'bundled' ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors.primary}
                    />
                  ) : availability === 'downloaded' ? (
                    <Pressable
                      style={[styles.deleteBtn, isAnyBusy && styles.btnDisabled]}
                      onPress={() => handleConfirmDelete(translation.code, translation.fullName)}
                      disabled={isAnyBusy}
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar ${translation.shortName} offline`}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      )}
                    </Pressable>
                  ) : (
                    <Pressable
                      style={[
                        styles.downloadBtn,
                        (isAnyBusy || Platform.OS === 'web') && styles.btnDisabled,
                      ]}
                      onPress={() => void handleDownload(translation.code)}
                      disabled={isAnyBusy || Platform.OS === 'web'}
                      accessibilityRole="button"
                      accessibilityLabel={`Descargar ${translation.shortName} para leer sin conexión`}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.primaryText} />
                      ) : (
                        <>
                          <Ionicons
                            name="download-outline"
                            size={15}
                            color={colors.primaryText}
                          />
                          <Text style={styles.downloadBtnText}>Descargar</Text>
                        </>
                      )}
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
    },
    pressed: {
      opacity: 0.85,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTextBlock: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontFamily: Fonts.bodyBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    body: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      padding: 14,
      gap: 10,
    },
    infoBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.primaryLight,
      borderRadius: 12,
      padding: 10,
    },
    infoBannerText: {
      flex: 1,
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      lineHeight: 17,
      color: colors.primaryText,
    },
    feedbackBox: {
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
    },
    feedbackSuccess: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
    },
    feedbackTextSuccess: {
      color: colors.primaryText,
    },
    feedbackTextError: {
      color: colors.danger,
    },
    list: {
      gap: 8,
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.background,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    itemInfo: {
      flex: 1,
      gap: 2,
    },
    itemTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    itemCode: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    itemName: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      color: colors.textSecondary,
    },
    badgeIncluded: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeIncludedText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 10.5,
      fontWeight: '700',
      color: colors.primaryText,
    },
    badgeDownloaded: {
      backgroundColor: colors.accentSoft,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeDownloadedText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 10.5,
      fontWeight: '700',
      color: colors.accentText,
    },
    progressWrap: {
      marginTop: 6,
      gap: 3,
    },
    progressTrack: {
      height: 5,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    progressLabel: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11,
      color: colors.primaryText,
    },
    downloadBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 7,
    },
    downloadBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    deleteBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnDisabled: {
      opacity: 0.5,
    },
  });
}
