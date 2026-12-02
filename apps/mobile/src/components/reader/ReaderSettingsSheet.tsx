import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  ACTIVE_BIBLE_TRANSLATIONS,
  type ActiveBibleTranslationCode,
} from '@reading-devo/shared';
import {
  READER_FONT_FAMILIES,
  READER_FONT_METRICS,
  READER_THEMES,
  type BibleReaderPreferences,
  type ReaderFontFamily,
  type ReaderFontSize,
  type ReaderThemeId,
} from '@/services/bibleReaderService';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

interface ReaderSettingsSheetProps {
  visible: boolean;
  preferences: BibleReaderPreferences;
  currentTranslation: ActiveBibleTranslationCode;
  cachedChaptersCount: number;
  onClose: () => void;
  onApply: (
    nextPreferences: BibleReaderPreferences,
    nextTranslation: ActiveBibleTranslationCode
  ) => void;
  onClearCache: () => void;
}

const FONT_SIZE_ORDER: ReaderFontSize[] = ['sm', 'md', 'lg', 'xl'];
const FONT_FAMILY_ORDER: ReaderFontFamily[] = ['sans', 'serif', 'humanist', 'mono'];
const THEME_ORDER: ReaderThemeId[] = ['paper', 'light', 'sepia', 'dark'];

export function ReaderSettingsSheet({
  visible,
  preferences,
  currentTranslation,
  cachedChaptersCount,
  onClose,
  onApply,
  onClearCache,
}: ReaderSettingsSheetProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [draftPreferences, setDraftPreferences] = useState<BibleReaderPreferences>(preferences);
  const [draftTranslation, setDraftTranslation] =
    useState<ActiveBibleTranslationCode>(currentTranslation);

  // Reiniciar el borrador cada vez que se abre el panel
  useEffect(() => {
    if (!visible) return;
    setDraftPreferences(preferences);
    setDraftTranslation(currentTranslation);
  }, [currentTranslation, preferences, visible]);

  const hasChanges = useMemo(
    () =>
      draftTranslation !== currentTranslation ||
      draftPreferences.fontSize !== preferences.fontSize ||
      draftPreferences.fontFamily !== preferences.fontFamily ||
      draftPreferences.theme !== preferences.theme ||
      draftPreferences.showVerseNumbers !== preferences.showVerseNumbers,
    [currentTranslation, draftPreferences, draftTranslation, preferences]
  );

  const previewTheme = READER_THEMES[draftPreferences.theme];
  const previewFontMetrics = READER_FONT_METRICS[draftPreferences.fontSize];
  const previewFontFamily = READER_FONT_FAMILIES[draftPreferences.fontFamily].fontFamily;

  function handleConfirmApply() {
    onApply(draftPreferences, draftTranslation);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Ajustes de lectura</Text>
            <Text style={styles.subtitle}>
              Elige tus preferencias y pulsa «Aplicar cambios» para confirmar.
            </Text>
          </View>
          <Pressable
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={8}
            accessibilityLabel="Cerrar sin guardar"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Vista previa en vivo */}
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: previewTheme.background,
                borderColor: previewTheme.border,
              },
            ]}
          >
            <View style={styles.previewHeaderRow}>
              <Text style={[styles.previewBadge, { color: previewTheme.textSecondary }]}>
                Vista previa · Salmos 23:1 ({draftTranslation})
              </Text>
              <Text style={[styles.previewBadge, { color: previewTheme.accent }]}>
                {READER_FONT_FAMILIES[draftPreferences.fontFamily].label} ·{' '}
                {previewFontMetrics.label}
              </Text>
            </View>
            <Text
              style={{
                color: previewTheme.textPrimary,
                fontSize: previewFontMetrics.verseSize,
                lineHeight: previewFontMetrics.lineHeight,
                fontFamily: previewFontFamily,
              }}
            >
              {draftPreferences.showVerseNumbers ? (
                <Text
                  style={{
                    color: previewTheme.verseNumber,
                    fontWeight: '800',
                    fontSize: Math.max(12, previewFontMetrics.verseSize - 4),
                  }}
                >
                  1{' '}
                </Text>
              ) : null}
              Jehová es mi pastor; nada me faltará. En lugares de delicados pastos me hará
              descansar.
            </Text>
          </View>

          {/* Tipo de fuente */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tipo de fuente</Text>
            <View style={styles.fontFamilyGrid}>
              {FONT_FAMILY_ORDER.map((familyKey) => {
                const option = READER_FONT_FAMILIES[familyKey];
                const selected = draftPreferences.fontFamily === familyKey;
                return (
                  <Pressable
                    key={familyKey}
                    style={[
                      styles.fontFamilyCard,
                      selected && styles.fontFamilyCardSelected,
                    ]}
                    onPress={() =>
                      setDraftPreferences((prev) => ({ ...prev, fontFamily: familyKey }))
                    }
                  >
                    <Text
                      style={[
                        styles.fontFamilySample,
                        { fontFamily: option.fontFamily },
                        selected && styles.fontTextSelected,
                      ]}
                    >
                      Aa Bb
                    </Text>
                    <Text
                      style={[
                        styles.fontFamilyLabel,
                        selected && styles.fontTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text
                      style={[
                        styles.fontFamilyDesc,
                        selected && styles.fontFamilyDescSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {option.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Tamaño de letra */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tamaño de texto</Text>
            <View style={styles.fontRow}>
              {FONT_SIZE_ORDER.map((sizeKey) => {
                const selected = draftPreferences.fontSize === sizeKey;
                const metrics = READER_FONT_METRICS[sizeKey];
                return (
                  <Pressable
                    key={sizeKey}
                    style={[styles.fontBtn, selected && styles.fontBtnSelected]}
                    onPress={() =>
                      setDraftPreferences((prev) => ({ ...prev, fontSize: sizeKey }))
                    }
                  >
                    <Text
                      style={[
                        styles.fontPreview,
                        { fontSize: metrics.verseSize - 2, fontFamily: previewFontFamily },
                        selected && styles.fontTextSelected,
                      ]}
                    >
                      Aa
                    </Text>
                    <Text
                      style={[styles.fontLabel, selected && styles.fontTextSelected]}
                      numberOfLines={1}
                    >
                      {metrics.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Tema visual del lector */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tema de lectura</Text>
            <View style={styles.themeRow}>
              {THEME_ORDER.map((themeKey) => {
                const palette = READER_THEMES[themeKey];
                const selected = draftPreferences.theme === themeKey;
                return (
                  <Pressable
                    key={themeKey}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: palette.background,
                        borderColor: selected ? colors.primaryText : palette.border,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                    onPress={() =>
                      setDraftPreferences((prev) => ({ ...prev, theme: themeKey }))
                    }
                  >
                    <Text
                      style={[
                        styles.themeChipSample,
                        { color: palette.textPrimary, fontFamily: previewFontFamily },
                      ]}
                    >
                      Aa
                    </Text>
                    <Text style={[styles.themeChipLabel, { color: palette.textSecondary }]}>
                      {palette.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchCopy}>
                <Text style={styles.switchTitle}>Mostrar números de versículo</Text>
                <Text style={styles.switchHint}>
                  Desactívalo si prefieres una lectura continua tipo libro.
                </Text>
              </View>
              <Switch
                value={draftPreferences.showVerseNumbers}
                onValueChange={(value) =>
                  setDraftPreferences((prev) => ({ ...prev, showVerseNumbers: value }))
                }
                trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
                thumbColor={
                  draftPreferences.showVerseNumbers ? colors.primary : colors.switchThumbInactive
                }
              />
            </View>
          </View>

          {/* Traducciones activas */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Traducción bíblica</Text>
            <View style={styles.translationsList}>
              {ACTIVE_BIBLE_TRANSLATIONS.map((item) => {
                const selected = item.code === draftTranslation;
                return (
                  <Pressable
                    key={item.code}
                    style={[
                      styles.translationRow,
                      selected && styles.translationRowSelected,
                    ]}
                    onPress={() => setDraftTranslation(item.code)}
                  >
                    <View style={styles.translationLeft}>
                      <View style={styles.translationTopLine}>
                        <Text
                          style={[
                            styles.translationCode,
                            selected && styles.translationCodeSelected,
                          ]}
                        >
                          {item.shortName}
                        </Text>
                        {item.isOpenLicense ? (
                          <View style={styles.openBadge}>
                            <Text style={styles.openBadgeText}>Licencia abierta</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.translationName}>{item.fullName}</Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primaryText} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={19} color={colors.border} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Caché offline de lectura */}
          <View style={styles.card}>
            <View style={styles.cacheRow}>
              <View style={styles.switchCopy}>
                <Text style={styles.sectionTitle}>Caché offline del lector</Text>
                <Text style={styles.switchHint}>
                  {cachedChaptersCount === 0
                    ? 'Aún no hay capítulos guardados localmente.'
                    : `${cachedChaptersCount} ${cachedChaptersCount === 1 ? 'capítulo guardado' : 'capítulos guardados'} para lectura sin internet (máx. 60).`}
                </Text>
              </View>
              {cachedChaptersCount > 0 ? (
                <Pressable style={styles.clearBtn} onPress={onClearCache}>
                  <Text style={styles.clearBtnText}>Limpiar</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </ScrollView>

        {/* Barra inferior de confirmación */}
        <View style={styles.footerBar}>
          <Pressable style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelBtnText}>Cancelar</Text>
          </Pressable>
          <Pressable
            style={[styles.applyBtn, !hasChanges && styles.applyBtnMuted]}
            onPress={handleConfirmApply}
          >
            <Ionicons name="checkmark-outline" size={18} color={colors.onPrimary} />
            <Text style={styles.applyBtnText}>
              {hasChanges ? 'Aplicar cambios' : 'Listo'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    headerText: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      padding: 16,
      gap: 14,
      paddingBottom: 24,
    },
    previewCard: {
      borderRadius: 16,
      borderWidth: 1,
      padding: 15,
      gap: 8,
    },
    previewHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    previewBadge: {
      fontSize: 11,
      fontWeight: '700',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      gap: 12,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    fontFamilyGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    fontFamilyCard: {
      width: '48.5%',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      paddingVertical: 11,
      paddingHorizontal: 12,
      gap: 2,
    },
    fontFamilyCardSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    fontFamilySample: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    fontFamilyLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    fontFamilyDesc: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    fontFamilyDescSelected: {
      color: '#D7E8E0',
    },
    fontRow: {
      flexDirection: 'row',
      gap: 8,
    },
    fontBtn: {
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      paddingVertical: 10,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    fontBtnSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    fontPreview: {
      fontWeight: '800',
      color: colors.textPrimary,
    },
    fontLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    fontTextSelected: {
      color: colors.onPrimary,
    },
    themeRow: {
      flexDirection: 'row',
      gap: 8,
    },
    themeChip: {
      flex: 1,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    themeChipSample: {
      fontSize: 16,
      fontWeight: '800',
    },
    themeChipLabel: {
      fontSize: 11,
      fontWeight: '700',
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingTop: 4,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    switchCopy: {
      flex: 1,
      gap: 2,
    },
    switchTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    switchHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    translationsList: {
      gap: 8,
    },
    translationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    translationRowSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryText,
    },
    translationLeft: {
      flex: 1,
      gap: 2,
    },
    translationTopLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    translationCode: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    translationCodeSelected: {
      color: colors.primaryText,
    },
    translationName: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    openBadge: {
      backgroundColor: colors.successSoft,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    openBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.success,
    },
    cacheRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    clearBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.dangerSoft,
    },
    clearBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    footerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 13,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    applyBtn: {
      flex: 1.5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 13,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    applyBtnMuted: {
      opacity: 0.72,
    },
    applyBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });
}
