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
    { key: 'S', label: 'Escritura', done: hasScripture },
    { key: 'O', label: 'Observación', done: hasObservation },
    { key: 'A', label: 'Aplicación', done: hasApplication },
    { key: 'P', label: 'Oración', done: hasPrayer },
  ];

  const anyFilled = hasScripture || hasObservation || hasApplication || hasPrayer;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="create-outline" size={19} color={colors.accentText} />
          <Text style={styles.title}>Diario Devocional</Text>
        </View>
        <View style={styles.privateBadge}>
          <Ionicons name="lock-closed" size={11} color={colors.accentText} />
          <Text style={styles.privateBadgeText} numberOfLines={1} allowFontScaling={false}>
            Privado
          </Text>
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
            <Text
              style={[styles.stepPillText, step.done && styles.stepPillTextDone]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {step.label}
            </Text>
            {step.done ? (
              <Ionicons
                name="checkmark"
                size={13}
                color={colors.primaryText}
                style={styles.stepCheckIcon}
              />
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
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    title: {
      flex: 1,
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      lineHeight: 22,
      color: colors.textPrimary,
    },
    privateBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      flexShrink: 0,
      minWidth: 88,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    privateBadgeText: {
      minWidth: 52,
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11,
      color: colors.accentText,
      textAlign: 'center',
    },
    stepsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    stepPill: {
      width: '48.5%',
      position: 'relative',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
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
      width: '100%',
      textAlign: 'center',
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      lineHeight: 16,
      color: colors.textSecondary,
      paddingHorizontal: 12,
    },
    stepPillTextDone: {
      color: colors.primaryText,
      fontFamily: Fonts.bodyBold,
    },
    stepCheckIcon: {
      position: 'absolute',
      right: 10,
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
      width: '100%',
      textAlign: 'center',
      paddingHorizontal: 8,
      fontFamily: Fonts.bodyBold,
      fontSize: 14,
      color: colors.accentText,
    },
    recentLink: {
      width: '100%',
      paddingVertical: 2,
    },
    recentLinkText: {
      width: '100%',
      textAlign: 'center',
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      color: colors.accentText,
    },
  });
}
