import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GroupEncouragementItem } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface ReceivedEncouragementsBannerProps {
  items: GroupEncouragementItem[];
  onDismissOne: (id: string) => void;
  onDismissAll: () => void;
}

export function ReceivedEncouragementsBanner({
  items,
  onDismissOne,
  onDismissAll,
}: ReceivedEncouragementsBannerProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) return null;

  const latest = items[0];
  const visibleItems = expanded ? items : [latest];

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Ionicons name="heart" size={13} color={colors.accentText} />
          <Text style={styles.badgeText}>
            {items.length === 1
              ? 'Recibiste un ánimo'
              : `Recibiste ${items.length} ánimos`}
          </Text>
        </View>
        {items.length > 1 ? (
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Contraer lista de ánimos' : `Ver todos los ${items.length} ánimos`}
          >
            <Text style={styles.toggleLink}>
              {expanded ? 'Ver solo 1' : `Ver todos (${items.length})`}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.groupName} numberOfLines={1}>
            {latest.groupName}
          </Text>
        )}
      </View>

      {visibleItems.map((item, idx) => (
        <View key={item.id} style={idx > 0 ? styles.extraItem : undefined}>
          {items.length > 1 ? (
            <Text style={styles.groupName} numberOfLines={1}>
              {item.groupName}
            </Text>
          ) : null}
          <Text style={styles.message}>“{item.message}”</Text>
          <View style={styles.footer}>
            <Text style={styles.sender} numberOfLines={1}>
              — {item.senderName}
            </Text>
            <View style={styles.actions}>
              {idx === 0 && items.length > 1 ? (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={onDismissAll}
                  accessibilityRole="button"
                  accessibilityLabel="Marcar todos los ánimos como leídos"
                >
                  <Text style={styles.secondaryBtnText}>Marcar todos ✓</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={styles.ackBtn}
                onPress={() => onDismissOne(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Agradecer y ocultar ánimo de ${item.senderName}`}
              >
                <Text style={styles.ackBtnText}>Gracias ✓</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 16,
      padding: 14,
      gap: 8,
    },
    extraItem: {
      borderTopWidth: 1,
      borderTopColor: colors.accentBorder,
      paddingTop: 10,
      gap: 6,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    badgeText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.accentText,
    },
    toggleLink: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.accentText,
      textDecorationLine: 'underline',
    },
    groupName: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11,
      color: colors.accentText,
      opacity: 0.85,
      flexShrink: 1,
    },
    message: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: colors.textPrimary,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 2,
    },
    sender: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.accentText,
      flex: 1,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    secondaryBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.accentBorder,
    },
    secondaryBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
      color: colors.accentText,
    },
    ackBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    ackBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.onPrimary,
    },
  });
}
