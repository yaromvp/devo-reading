import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  toLocalDateStringFromIsoOrTimestamp,
  type PrayerRequest,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction } from '@/utils/confirmDialog';

interface PrayerCardProps {
  prayer: PrayerRequest;
  isPendingSync?: boolean;
  busy?: boolean;
  onEdit: (prayer: PrayerRequest) => void;
  onMarkAnswered: (prayer: PrayerRequest) => void;
  onReopen: (prayer: PrayerRequest) => void;
  onDelete: (prayer: PrayerRequest) => void;
}

function formatReadableDate(isoString?: string | null): string {
  const datePart = toLocalDateStringFromIsoOrTimestamp(isoString);
  if (!datePart) return '';
  const parts = datePart.split('-');
  if (parts.length !== 3) return datePart;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const PrayerCard = memo(function PrayerCard({
  prayer,
  isPendingSync = false,
  busy = false,
  onEdit,
  onMarkAnswered,
  onReopen,
  onDelete,
}: PrayerCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  function handleConfirmDelete() {
    confirmAction({
      title: 'Eliminar petición',
      message: `¿Seguro que deseas eliminar "${prayer.title}" de tu cuaderno de oración?`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: () => onDelete(prayer),
    });
  }

  function handleConfirmReopen() {
    confirmAction({
      title: 'Reabrir petición',
      message:
        'Esta petición volverá al listado de peticiones activas (En oración). Tu testimonio escrito se conservará si vuelves a marcarla contestada.',
      confirmLabel: 'Volver a activas',
      onConfirm: () => onReopen(prayer),
    });
  }

  return (
    <View style={[styles.card, prayer.is_answered && styles.cardAnswered]}>
      {/* Fila superior: badges de estado + fecha */}
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View
            style={[
              styles.statusBadge,
              prayer.is_answered ? styles.statusAnswered : styles.statusActive,
            ]}
          >
            <Ionicons
              name={prayer.is_answered ? 'checkmark-circle' : 'heart-outline'}
              size={13}
              color={prayer.is_answered ? colors.success : colors.primaryText}
            />
            <Text
              style={[
                styles.statusText,
                prayer.is_answered ? styles.statusTextAnswered : styles.statusTextActive,
              ]}
            >
              {prayer.is_answered ? 'Contestada' : 'En oración'}
            </Text>
          </View>

          {isPendingSync ? (
            <View style={styles.pendingPill}>
              <Ionicons name="cloud-offline-outline" size={12} color={colors.warningText} />
              <Text style={styles.pendingPillText}>Pendiente</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.dateText}>{formatReadableDate(prayer.created_at)}</Text>
      </View>

      {/* Título */}
      <Text style={styles.title}>{prayer.title}</Text>

      {/* Pasaje bíblico vinculado */}
      {prayer.linked_passage ? (
        <View style={styles.passageChip}>
          <Ionicons name="book-outline" size={13} color={colors.accentText} />
          <Text style={styles.passageText}>{prayer.linked_passage}</Text>
        </View>
      ) : null}

      {/* Detalles */}
      {prayer.details ? <Text style={styles.details}>{prayer.details}</Text> : null}

      {/* Testimonio cuando fue contestada */}
      {prayer.is_answered ? (
        <View style={styles.testimonyBox}>
          <View style={styles.testimonyHeader}>
            <Ionicons name="sparkles-outline" size={15} color={colors.success} />
            <Text style={styles.testimonyLabel}>
              {prayer.answered_at
                ? `Contestada el ${formatReadableDate(prayer.answered_at)}`
                : 'Oración contestada'}
            </Text>
          </View>
          {prayer.testimony ? (
            <Text style={styles.testimonyText}>{prayer.testimony}</Text>
          ) : (
            <Text style={styles.testimonyEmpty}>
              Sin testimonio escrito aún. Toca “Editar testimonio” para recordar cómo respondió Dios.
            </Text>
          )}
        </View>
      ) : null}

      {/* Acciones */}
      <View style={styles.actionsRow}>
        {prayer.is_answered ? (
          <>
            <Pressable
              style={[styles.primaryActionBtn, styles.editTestimonyBtn]}
              onPress={() => onMarkAnswered(prayer)}
              disabled={busy}
            >
              <Ionicons name="create-outline" size={15} color={colors.success} />
              <Text style={[styles.primaryActionText, styles.editTestimonyText]}>
                Editar testimonio
              </Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={handleConfirmReopen}
              disabled={busy}
              hitSlop={6}
              accessibilityLabel="Volver a marcar en oración"
            >
              <Ionicons name="refresh-outline" size={18} color={colors.textSecondary} />
            </Pressable>
          </>
        ) : (
          <Pressable
            style={styles.primaryActionBtn}
            onPress={() => onMarkAnswered(prayer)}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <>
                <Ionicons name="checkmark-done-outline" size={16} color={colors.primaryText} />
                <Text style={styles.primaryActionText}>Marcar contestada</Text>
              </>
            )}
          </Pressable>
        )}

        <View style={styles.rightActions}>
          <Pressable
            style={styles.iconBtn}
            onPress={() => onEdit(prayer)}
            disabled={busy}
            hitSlop={6}
            accessibilityLabel="Editar petición"
          >
            <Ionicons name="pencil-outline" size={17} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            style={styles.iconBtn}
            onPress={handleConfirmDelete}
            disabled={busy}
            hitSlop={6}
            accessibilityLabel="Eliminar petición"
          >
            <Ionicons name="trash-outline" size={17} color={colors.danger} />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      gap: 10,
    },
    cardAnswered: {
      borderColor: colors.successBorder,
      backgroundColor: colors.surface,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    badgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusActive: {
      backgroundColor: colors.primaryLight,
    },
    statusAnswered: {
      backgroundColor: colors.successSoft,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    statusTextActive: {
      color: colors.primaryText,
    },
    statusTextAnswered: {
      color: colors.success,
    },
    pendingPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
    },
    pendingPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.warningText,
    },
    dateText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 22,
    },
    passageChip: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    passageText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.accentText,
    },
    details: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    testimonyBox: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    testimonyHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    testimonyLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.success,
    },
    testimonyText: {
      fontSize: 13,
      color: colors.textPrimary,
      lineHeight: 19,
    },
    testimonyEmpty: {
      fontSize: 12,
      color: colors.textSecondary,
      fontStyle: 'italic',
      lineHeight: 17,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.surfaceMuted,
    },
    primaryActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    editTestimonyBtn: {
      backgroundColor: colors.successSoft,
    },
    primaryActionText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    editTestimonyText: {
      color: colors.success,
    },
    rightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
