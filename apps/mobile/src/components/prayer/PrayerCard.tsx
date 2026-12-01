import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PrayerRequest } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';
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
  if (!isoString) return '';
  const datePart = isoString.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return datePart;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function PrayerCard({
  prayer,
  isPendingSync = false,
  busy = false,
  onEdit,
  onMarkAnswered,
  onReopen,
  onDelete,
}: PrayerCardProps) {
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
              color={prayer.is_answered ? Colors.success : Colors.primary}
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
              <Ionicons name="cloud-offline-outline" size={12} color="#8A5A12" />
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
          <Ionicons name="book-outline" size={13} color={Colors.accent} />
          <Text style={styles.passageText}>{prayer.linked_passage}</Text>
        </View>
      ) : null}

      {/* Detalles */}
      {prayer.details ? <Text style={styles.details}>{prayer.details}</Text> : null}

      {/* Testimonio cuando fue contestada */}
      {prayer.is_answered ? (
        <View style={styles.testimonyBox}>
          <View style={styles.testimonyHeader}>
            <Ionicons name="sparkles-outline" size={15} color={Colors.success} />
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
              <Ionicons name="create-outline" size={15} color={Colors.success} />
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
              <Ionicons name="refresh-outline" size={18} color={Colors.textSecondary} />
            </Pressable>
          </>
        ) : (
          <Pressable
            style={styles.primaryActionBtn}
            onPress={() => onMarkAnswered(prayer)}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name="checkmark-done-outline" size={16} color={Colors.primary} />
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
            <Ionicons name="pencil-outline" size={17} color={Colors.textSecondary} />
          </Pressable>

          <Pressable
            style={styles.iconBtn}
            onPress={handleConfirmDelete}
            disabled={busy}
            hitSlop={6}
            accessibilityLabel="Eliminar petición"
          >
            <Ionicons name="trash-outline" size={17} color={Colors.danger} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 15,
    gap: 10,
  },
  cardAnswered: {
    borderColor: '#C5E6D6',
    backgroundColor: '#FCFDFC',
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
    backgroundColor: Colors.primaryLight,
  },
  statusAnswered: {
    backgroundColor: '#E8F5EE',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTextActive: {
    color: Colors.primary,
  },
  statusTextAnswered: {
    color: Colors.success,
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FEF6E7',
    borderWidth: 1,
    borderColor: '#F0D5A8',
  },
  pendingPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8A5A12',
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  passageChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FBF3E8',
    borderWidth: 1,
    borderColor: '#EBD3B4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  passageText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.accent,
  },
  details: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  testimonyBox: {
    backgroundColor: '#EDF7F2',
    borderWidth: 1,
    borderColor: '#C5E6D6',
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
    color: Colors.success,
  },
  testimonyText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  testimonyEmpty: {
    fontSize: 12,
    color: Colors.textSecondary,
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
    borderTopColor: Colors.surfaceMuted,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  editTestimonyBtn: {
    backgroundColor: '#E8F5EE',
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  editTestimonyText: {
    color: Colors.success,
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
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
