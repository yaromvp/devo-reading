import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  toLocalDateStringFromIsoOrTimestamp,
  type PrayerRequest,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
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

  if (prayer.is_answered) {
    return (
      <View style={styles.answeredCard}>
        <View style={styles.answeredTopRow}>
          <View style={styles.answeredBadge}>
            <Ionicons name="sparkles" size={12} color={colors.accentText} />
            <Text style={styles.answeredBadgeText}>
              Contestada{prayer.answered_at ? ` · ${formatReadableDate(prayer.answered_at)}` : ''}
            </Text>
          </View>

          {isPendingSync ? (
            <View style={styles.pendingPill}>
              <Ionicons name="cloud-offline-outline" size={12} color={colors.warningText} />
              <Text style={styles.pendingPillText}>Pendiente</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.answeredTitle}>{prayer.title}</Text>

        {prayer.testimony?.trim() ? (
          <View style={styles.testimonyBox}>
            <Text style={styles.testimonyText}>
              <Text style={styles.testimonyLabel}>Testimonio: </Text>
              {prayer.testimony.trim()}
            </Text>
          </View>
        ) : prayer.details?.trim() ? (
          <Text style={styles.answeredDetails} numberOfLines={3}>
            {prayer.details.trim()}
          </Text>
        ) : null}

        <View style={styles.answeredFooter}>
          {prayer.linked_passage?.trim() ? (
            <View style={styles.passagePillWhite}>
              <Ionicons name="book-outline" size={13} color={colors.primaryText} />
              <Text style={styles.passagePillWhiteText} numberOfLines={1}>
                {prayer.linked_passage.trim()}
              </Text>
            </View>
          ) : (
            <View />
          )}

          <View style={styles.iconActions}>
            {busy ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <>
                <Pressable
                  style={styles.iconBtn}
                  onPress={handleConfirmReopen}
                  hitSlop={6}
                  accessibilityLabel="Volver a peticiones activas"
                >
                  <Ionicons name="refresh-outline" size={17} color={colors.accentText} />
                </Pressable>
                <Pressable
                  style={styles.iconBtn}
                  onPress={() => onEdit(prayer)}
                  hitSlop={6}
                  accessibilityLabel="Editar petición"
                >
                  <Ionicons name="create-outline" size={17} color={colors.accentText} />
                </Pressable>
                <Pressable
                  style={styles.iconBtn}
                  onPress={handleConfirmDelete}
                  hitSlop={6}
                  accessibilityLabel="Eliminar petición"
                >
                  <Ionicons name="trash-outline" size={17} color={colors.danger} />
                </Pressable>
              </>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.activeCard}>
      <View style={styles.activeTopRow}>
        <Text style={styles.activeTitle} numberOfLines={2}>
          {prayer.title}
        </Text>
        <Text style={styles.dateText}>{formatReadableDate(prayer.created_at)}</Text>
      </View>

      {isPendingSync ? (
        <View style={styles.pendingPill}>
          <Ionicons name="cloud-offline-outline" size={12} color={colors.warningText} />
          <Text style={styles.pendingPillText}>Pendiente de sincronizar</Text>
        </View>
      ) : null}

      {prayer.details?.trim() ? (
        <Text style={styles.detailsText} numberOfLines={3}>
          {prayer.details.trim()}
        </Text>
      ) : null}

      {prayer.linked_passage?.trim() ? (
        <View style={styles.passagePill}>
          <Ionicons name="book-outline" size={13} color={colors.primaryText} />
          <Text style={styles.passagePillText} numberOfLines={1}>
            {prayer.linked_passage.trim()}
          </Text>
        </View>
      ) : null}

      <View style={styles.divider} />

      <View style={styles.activeFooter}>
        <Pressable
          style={styles.markAnsweredBtn}
          onPress={() => onMarkAnswered(prayer)}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.accentText} />
          ) : (
            <>
              <Ionicons name="sparkles" size={14} color={colors.accentText} />
              <Text style={styles.markAnsweredText}>Marcar contestada</Text>
            </>
          )}
        </Pressable>

        <View style={styles.iconActions}>
          <Pressable
            style={styles.iconBtn}
            onPress={() => onEdit(prayer)}
            disabled={busy}
            hitSlop={6}
            accessibilityLabel="Editar petición"
          >
            <Ionicons name="create-outline" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            onPress={handleConfirmDelete}
            disabled={busy}
            hitSlop={6}
            accessibilityLabel="Eliminar petición"
          >
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    activeCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderLeftColor: colors.prayer,
      padding: 16,
      gap: 10,
    },
    activeTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    activeTitle: {
      flex: 1,
      fontFamily: Fonts.headingBold,
      fontSize: 16.5,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 22,
    },
    dateText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11.5,
      color: colors.textMuted,
      marginTop: 2,
    },
    detailsText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13.5,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    passagePill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    passagePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 2,
    },
    activeFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    markAnsweredBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    markAnsweredText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.accentText,
    },
    iconActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    answeredCard: {
      backgroundColor: colors.accentSoft,
      borderRadius: 20,
      borderWidth: 1.5,
      borderColor: colors.accent,
      padding: 16,
      gap: 10,
    },
    answeredTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    answeredBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    answeredBadgeText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.accentText,
    },
    answeredTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 16.5,
      fontWeight: '700',
      color: colors.accentText,
      lineHeight: 22,
    },
    testimonyBox: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.accentBorder,
    },
    testimonyLabel: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.accentText,
    },
    testimonyText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13.5,
      color: colors.textPrimary,
      lineHeight: 20,
    },
    answeredDetails: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13.5,
      color: colors.accentText,
      lineHeight: 20,
    },
    answeredFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    passagePillWhite: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
      maxWidth: '64%',
    },
    passagePillWhiteText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    pendingPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.warningSoft,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    pendingPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
      color: colors.warningText,
    },
  });
}
