import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  normalizeSearchText,
  type BibleBook,
  type DevotionalNote,
} from '@reading-devo/shared';
import { PrayingHandsMiniIcon } from '@/components/home/HomeSectionIcons';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { SUGGESTED_SOAP_TAGS } from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export interface SoapFeedback {
  type: 'success' | 'error';
  text: string;
}

export type SoapStepKey = 'S' | 'O' | 'A' | 'P';

interface SoapGuidedModalProps {
  visible: boolean;
  initialStep?: SoapStepKey;
  editingNote: DevotionalNote | null;
  linkedBook: BibleBook | null;
  linkedChapter: string;
  currentReadingBook: BibleBook;
  currentReadingChapter: number;
  scripture: string;
  observation: string;
  application: string;
  prayer: string;
  tags: string[];
  isFavorite: boolean;
  saving: boolean;
  feedback: SoapFeedback | null;
  onClose: () => void;
  onOpenPassageBookPicker: () => void;
  onChangeLinkedChapter: (value: string) => void;
  onLinkCurrentReading: () => void;
  onClearLinkedPassage: () => void;
  onChangeScripture: (value: string) => void;
  onChangeObservation: (value: string) => void;
  onChangeApplication: (value: string) => void;
  onChangePrayer: (value: string) => void;
  onChangeTags: (tags: string[]) => void;
  onToggleFavorite: () => void;
  onCancelEdit: () => void;
  onSubmit: () => void;
  onCreatePrayerFromSoap?: () => void;
}

const STEP_META: Record<
  SoapStepKey,
  {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    placeholder: string;
  }
> = {
  S: {
    icon: 'book-outline',
    label: 'Escritura',
    placeholder: '¿Qué versículo tocó tu corazón hoy?',
  },
  O: {
    icon: 'eye-outline',
    label: 'Observación',
    placeholder: '¿Qué enseña este pasaje sobre Dios o sobre las personas?',
  },
  A: {
    icon: 'compass-outline',
    label: 'Aplicación',
    placeholder: '¿Cómo puedes vivir esta verdad hoy de manera práctica?',
  },
  P: {
    icon: 'heart-outline',
    label: 'Oración',
    placeholder: 'Responde a Dios en oración personal...',
  },
};

const STEP_ORDER: SoapStepKey[] = ['S', 'O', 'A', 'P'];

export function SoapGuidedModal({
  visible,
  initialStep = 'S',
  editingNote,
  linkedBook,
  linkedChapter,
  currentReadingBook,
  currentReadingChapter,
  scripture,
  observation,
  application,
  prayer,
  tags,
  isFavorite,
  saving,
  feedback,
  onClose,
  onOpenPassageBookPicker,
  onChangeLinkedChapter,
  onLinkCurrentReading,
  onClearLinkedPassage,
  onChangeScripture,
  onChangeObservation,
  onChangeApplication,
  onChangePrayer,
  onChangeTags,
  onToggleFavorite,
  onCancelEdit,
  onSubmit,
  onCreatePrayerFromSoap,
}: SoapGuidedModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [activeStep, setActiveStep] = useState<SoapStepKey>(initialStep);
  const [customTagInput, setCustomTagInput] = useState('');

  useEffect(() => {
    if (visible) {
      setActiveStep(initialStep);
    }
  }, [visible, initialStep]);

  const stepValues: Record<SoapStepKey, string> = {
    S: scripture,
    O: observation,
    A: application,
    P: prayer,
  };

  const handleChangeStepText = (text: string) => {
    if (activeStep === 'S') onChangeScripture(text);
    else if (activeStep === 'O') onChangeObservation(text);
    else if (activeStep === 'A') onChangeApplication(text);
    else onChangePrayer(text);
  };

  const toggleTag = (tag: string) => {
    const normalized = normalizeSearchText(tag);
    const exists = tags.some((item) => normalizeSearchText(item) === normalized);
    if (exists) {
      onChangeTags(tags.filter((item) => normalizeSearchText(item) !== normalized));
    } else if (tags.length < 6) {
      onChangeTags([...tags, tag]);
    }
  };

  const addCustomTag = () => {
    const cleaned = customTagInput.trim();
    if (!cleaned) return;
    toggleTag(cleaned);
    setCustomTagInput('');
  };

  const passageLabel = linkedBook
    ? `${linkedBook.name}${linkedChapter.trim() ? ` ${linkedChapter.trim()}` : ''}`
    : 'Sin pasaje vinculado';

  const currentMeta = STEP_META[activeStep];
  const currentValue = stepValues[activeStep];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!saving) onClose();
      }}
    >
      <ModalKeyboardView style={styles.backdrop}>
        <Pressable
          style={styles.dismissArea}
          onPress={() => {
            if (!saving) onClose();
          }}
        />

        <View style={styles.sheet}>
          <View style={styles.handleBar} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={styles.title}>
                {editingNote ? 'Editar reflexión' : 'Diario Devocional'}
              </Text>

              <Pressable
                style={styles.passagePill}
                onPress={onOpenPassageBookPicker}
                accessibilityRole="button"
                accessibilityLabel="Cambiar pasaje vinculado"
              >
                <Ionicons name="book-outline" size={13} color={colors.primaryText} />
                <Text style={styles.passagePillText} numberOfLines={1}>
                  {passageLabel}
                </Text>
              </Pressable>
            </View>

            <View style={styles.headerRight}>
              <Pressable
                style={[styles.favBtn, isFavorite && styles.favBtnActive]}
                onPress={onToggleFavorite}
                accessibilityRole="button"
                accessibilityLabel="Marcar reflexión como favorita"
              >
                <Ionicons
                  name={isFavorite ? 'star' : 'star-outline'}
                  size={18}
                  color={isFavorite ? colors.accent : colors.textSecondary}
                />
              </Pressable>

              <Pressable
                style={styles.closeBtn}
                onPress={() => {
                  if (!saving) onClose();
                }}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetBody}
          >
            {/* Paso de capítulo vinculado rápido */}
            <View style={styles.passageBar}>
              <TextInput
                value={linkedChapter}
                onChangeText={onChangeLinkedChapter}
                placeholder={`Cap. (${currentReadingChapter})`}
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                style={styles.chapterInput}
              />
              {!linkedBook ? (
                <Pressable style={styles.linkQuickBtn} onPress={onLinkCurrentReading}>
                  <Text style={styles.linkQuickBtnText}>
                    Vincular {currentReadingBook.shortName} {currentReadingChapter}
                  </Text>
                </Pressable>
              ) : (
                <Pressable style={styles.clearQuickBtn} onPress={onClearLinkedPassage}>
                  <Text style={styles.clearQuickBtnText}>Quitar vínculo</Text>
                </Pressable>
              )}
            </View>

            {/* 4 Step Tabs */}
            <View style={styles.stepTabsRow}>
              {STEP_ORDER.map((key) => {
                const meta = STEP_META[key];
                const isActive = activeStep === key;
                const isFilled = stepValues[key].trim().length > 0;
                const iconColor = isActive
                  ? colors.accentText
                  : isFilled
                    ? colors.primaryText
                    : colors.textSecondary;
                return (
                  <Pressable
                    key={key}
                    style={[
                      styles.stepTab,
                      isActive && styles.stepTabActive,
                      !isActive && isFilled && styles.stepTabFilled,
                    ]}
                    onPress={() => setActiveStep(key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                  >
                    <View style={styles.stepTabLetterRow}>
                      <Ionicons name={meta.icon} size={16} color={iconColor} />
                      {isFilled ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={12}
                          color={isActive ? colors.accentText : colors.primaryText}
                        />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        styles.stepTabLabel,
                        isActive && styles.stepTabLabelActive,
                      ]}
                      numberOfLines={1}
                      allowFontScaling={false}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Focused writing area */}
            <TextInput
              value={currentValue}
              onChangeText={handleChangeStepText}
              placeholder={currentMeta.placeholder}
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              style={styles.textArea}
            />

            {/* Optional create prayer shortcut on step P */}
            {activeStep === 'P' && onCreatePrayerFromSoap && prayer.trim().length > 0 ? (
              <Pressable style={styles.prayerShortcutBtn} onPress={onCreatePrayerFromSoap}>
                <PrayingHandsMiniIcon size={16} color={colors.prayerText} />
                <Text style={styles.prayerShortcutText}>
                  Convertir esta oración en petición en mi cuaderno
                </Text>
              </Pressable>
            ) : null}

            {/* Suggested Tags */}
            <View style={styles.tagsWrap}>
              {SUGGESTED_SOAP_TAGS.slice(0, 6).map((tag) => {
                const selected = tags.some(
                  (t) => normalizeSearchText(t) === normalizeSearchText(tag)
                );
                return (
                  <Pressable
                    key={tag}
                    style={[styles.tagChip, selected && styles.tagChipSelected]}
                    onPress={() => toggleTag(tag)}
                  >
                    <Text
                      style={[
                        styles.tagChipText,
                        selected && styles.tagChipTextSelected,
                      ]}
                    >
                      {selected ? '✓ ' : '+ '}
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Custom tag input */}
            <View style={styles.customTagRow}>
              <TextInput
                value={customTagInput}
                onChangeText={setCustomTagInput}
                placeholder="Añadir etiqueta propia..."
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={addCustomTag}
                returnKeyType="done"
                style={styles.customTagInput}
              />
              {customTagInput.trim().length > 0 ? (
                <Pressable style={styles.customTagAddBtn} onPress={addCustomTag}>
                  <Text style={styles.customTagAddText}>Añadir</Text>
                </Pressable>
              ) : null}
            </View>

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.type === 'error'
                      ? styles.feedbackErrorText
                      : styles.feedbackSuccessText,
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {/* Primary Save CTA */}
            <View style={styles.footerActions}>
              {editingNote ? (
                <Pressable style={styles.cancelEditBtn} onPress={onCancelEdit}>
                  <Text style={styles.cancelEditText}>Cancelar edición</Text>
                </Pressable>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.saveBtn,
                  saving && styles.saveBtnDisabled,
                  pressed && !saving && styles.saveBtnPressed,
                ]}
                onPress={onSubmit}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.saveBtnText}>
                      {editingNote ? 'Guardar cambios' : 'Guardar reflexión'}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </ModalKeyboardView>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    dismissArea: {
      flex: 1,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      maxHeight: '88%',
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.border,
      marginBottom: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 12,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    passagePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
      maxWidth: 165,
    },
    passagePillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    favBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    favBtnActive: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetBody: {
      gap: 12,
      paddingBottom: 6,
    },
    passageBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    chapterInput: {
      width: 96,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 7,
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    linkQuickBtn: {
      backgroundColor: colors.primaryLight,
      borderRadius: 10,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    linkQuickBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.primaryText,
    },
    clearQuickBtn: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    clearQuickBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      color: colors.textSecondary,
    },
    stepTabsRow: {
      flexDirection: 'row',
      gap: 6,
    },
    stepTab: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingVertical: 9,
      paddingHorizontal: 4,
      alignItems: 'center',
      gap: 2,
    },
    stepTabActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    stepTabFilled: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    stepTabLetterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    stepTabLetter: {
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    stepTabLetterActive: {
      color: colors.accentText,
    },
    stepTabLetterFilled: {
      color: colors.primaryText,
    },
    stepTabLabel: {
      width: '100%',
      fontFamily: Fonts.bodySemiBold,
      fontSize: 10.5,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    stepTabLabelActive: {
      color: colors.accentText,
      fontFamily: Fonts.bodyBold,
    },
    textArea: {
      minHeight: 126,
      backgroundColor: colors.background,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      fontFamily: Fonts.bodyMedium,
      fontSize: 15,
      lineHeight: 22,
      color: colors.textPrimary,
    },
    prayerShortcutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: colors.prayerSoft,
      borderWidth: 1,
      borderColor: colors.prayerBorder,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    prayerShortcutText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      color: colors.prayerText,
      flex: 1,
    },
    tagsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    tagChip: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tagChipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    tagChipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      color: colors.textSecondary,
    },
    tagChipTextSelected: {
      color: colors.primaryText,
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
    },
    customTagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    customTagInput: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontFamily: Fonts.bodyMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    customTagAddBtn: {
      backgroundColor: colors.primaryLight,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    customTagAddText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 12.5,
      color: colors.primaryText,
    },
    feedbackBox: {
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
    },
    feedbackSuccessText: {
      color: colors.primaryText,
    },
    feedbackErrorText: {
      color: colors.danger,
    },
    footerActions: {
      gap: 8,
      marginTop: 4,
    },
    cancelEditBtn: {
      alignSelf: 'center',
      paddingVertical: 6,
    },
    cancelEditText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      color: colors.textSecondary,
    },
    saveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderBottomWidth: 2,
      borderBottomColor: colors.primaryDark,
      borderRadius: 14,
      paddingVertical: 14,
    },
    saveBtnDisabled: {
      opacity: 0.6,
    },
    saveBtnPressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    saveBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
