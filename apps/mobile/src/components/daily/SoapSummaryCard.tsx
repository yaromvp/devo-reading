import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface SoapSummaryCardProps {
  hasScripture: boolean;
  hasObservation: boolean;
  hasApplication: boolean;
  hasPrayer: boolean;
  isEditing: boolean;
  passageHint: string;
  recentNotesCount: number;
  onOpenEditor: (initialStep?: 'S' | 'O' | 'A' | 'P') => void;
  onOpenRecentNotes: () => void;
}

export function SoapSummaryCard({
  hasScripture,
  hasObservation,
  hasApplication,
  hasPrayer,
  isEditing,
  passageHint,
  recentNotesCount,
  onOpenEditor,
  onOpenRecentNotes,
}: SoapSummaryCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const steps: Array<{
    key: 'S' | 'O' | 'A' | 'P';
    label: string;
    done: boolean;
  }> = [
    { key: 'S', label: 'S Escritura', done: hasScripture },
    { key: 'O', label: 'O Observación', done: hasObservation },
    { key: 'A', label: 'A Aplicación', done: hasApplication },
    { key: 'P', label: 'P Oración', done: hasPrayer },
  ];

  const anyFilled = hasScripture || hasObservation || hasApplication || hasPrayer;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="create-outline" size={19} color={colors.accentText} />
          <Text style={styles.title}>Diario Devocional SOAP</Text>
        </View>
        <View style={styles.privateBadge}>
          <Ionicons name="lock-closed" size={11} color={colors.accentText} />
          <Text style={styles.privateBadgeText}>Privado</Text>
        </View>
      </View>

      <View style={styles.stepsGrid}>
        {steps.map((step) => (
          <Pressable
            key={step.key}
            style={[styles.stepPill, step.done && styles.stepPillDone]}
            onPress={() => onOpenEditor(step.key)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir paso ${step.label}`}
          >
            <Text style={[styles.stepPillText, step.done && styles.stepPillTextDone]}>
              {step.label}
            </Text>
            {step.done ? (
              <Ionicons name="checkmark" size={13} color={colors.primaryText} />
            ) : null}
          </Pressable>
        ))}
      </View>

      <Text style={styles.promptText}>
        Guarda lo que Dios te habló hoy en {passageHint}.
      </Text>

      <Pressable
        style={({ pressed }) => [styles.writeBtn, pressed && styles.pressed]}
        onPress={() => onOpenEditor('S')}
        accessibilityRole="button"
      >
        <Text style={styles.writeBtnText}>
          {isEditing
            ? 'Continuar editando reflexión'
            : anyFilled
              ? 'Continuar reflexión de hoy'
              : 'Escribir reflexión de hoy'}
        </Text>
      </Pressable>

      <Pressable
        style={styles.recentLink}
        onPress={onOpenRecentNotes}
        hitSlop={8}
        accessibilityRole="button"
      >
        <Text style={styles.recentLinkText}>
          Ver notas recientes ({recentNotesCount})
        </Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.accentSoft,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      padding: 18,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flexShrink: 1,
    },
    title: {
      fontFamily: Fonts.headingSemiBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    privateBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    privateBadgeText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      fontWeight: '600',
      color: colors.accentText,
    },
    stepsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    stepPill: {
      width: '48.5%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepPillDone: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    stepPillText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    stepPillTextDone: {
      color: colors.primaryText,
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
    },
    promptText: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: colors.accentText,
    },
    writeBtn: {
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.accent,
      borderRadius: 14,
      paddingVertical: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.88,
    },
    writeBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      fontWeight: '700',
      color: colors.accentText,
    },
    recentLink: {
      alignSelf: 'center',
      paddingVertical: 2,
    },
    recentLinkText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
    },
  });
}
