import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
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
import { SUGGESTED_SOAP_TAGS } from '@/services/readingService';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface SoapFeedback {
  type: 'success' | 'error';
  text: string;
}

interface SoapJournalCardProps {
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

function formatShortDate(dateIso: string): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function SoapJournalCard({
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
}: SoapJournalCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [customTagInput, setCustomTagInput] = useState('');

  const hasTag = (candidate: string) => {
    const normalized = normalizeSearchText(candidate);
    return tags.some((existing) => normalizeSearchText(existing) === normalized);
  };

  function toggleTag(tag: string) {
    if (hasTag(tag)) {
      const normalized = normalizeSearchText(tag);
      onChangeTags(tags.filter((existing) => normalizeSearchText(existing) !== normalized));
    } else {
      onChangeTags([...tags, tag]);
    }
  }

  function addCustomTag() {
    const cleaned = customTagInput.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (!hasTag(cleaned)) {
      onChangeTags([...tags, cleaned]);
    }
    setCustomTagInput('');
  }

  const customSelectedTags = tags.filter(
    (tag) =>
      !SUGGESTED_SOAP_TAGS.some(
        (suggested) => normalizeSearchText(suggested) === normalizeSearchText(tag)
      )
  );

  return (
    <View style={styles.card}>
      {/* Cabecera */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.cardTitle}>Diario Devocional (SOAP)</Text>
          <View style={styles.privacyRow}>
            <Ionicons name="lock-closed-outline" size={13} color={colors.textSecondary} />
            <Text style={styles.privacyHint}>
              100% privado — solo tú puedes ver tus notas.
            </Text>
          </View>
        </View>
        <Pressable
          style={[styles.favoriteBtn, isFavorite && styles.favoriteBtnActive]}
          onPress={onToggleFavorite}
          disabled={saving}
          hitSlop={6}
          accessibilityLabel="Marcar reflexión como favorita"
        >
          <Ionicons
            name={isFavorite ? 'star' : 'star-outline'}
            size={20}
            color={isFavorite ? colors.accent : colors.textSecondary}
          />
        </Pressable>
      </View>

      {/* Banner modo edición */}
      {editingNote ? (
        <View style={styles.editingBanner}>
          <View style={styles.editingBannerLeft}>
            <Ionicons name="create-outline" size={16} color={colors.accent} />
            <Text style={styles.editingBannerText}>
              Editando nota del {formatShortDate(editingNote.note_date)}
            </Text>
          </View>
          <Pressable onPress={onCancelEdit} disabled={saving} hitSlop={8}>
            <Text style={styles.cancelEditText}>Nueva nota</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Pasaje vinculado (opcional) */}
      <View style={styles.passageBox}>
        <View style={styles.passageHeaderRow}>
          <Text style={styles.label}>Pasaje vinculado (opcional)</Text>
          {linkedBook ? (
            <Pressable onPress={onClearLinkedPassage} disabled={saving} hitSlop={8}>
              <Text style={styles.clearLink}>Quitar</Text>
            </Pressable>
          ) : (
            <Pressable onPress={onLinkCurrentReading} disabled={saving} hitSlop={8}>
              <Text style={styles.quickLink}>
                Usar {currentReadingBook.shortName} {currentReadingChapter}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.passageControlsRow}>
          <Pressable
            style={styles.passageBookBtn}
            onPress={onOpenPassageBookPicker}
            disabled={saving}
          >
            <Ionicons name="book-outline" size={16} color={colors.primaryText} />
            <Text
              style={[
                styles.passageBookText,
                !linkedBook && styles.passageBookPlaceholder,
              ]}
              numberOfLines={1}
            >
              {linkedBook ? linkedBook.name : 'Elegir libro...'}
            </Text>
            <Ionicons name="chevron-down" size={15} color={colors.textSecondary} />
          </Pressable>

          {linkedBook ? (
            <TextInput
              style={styles.passageChapterInput}
              keyboardType="number-pad"
              maxLength={3}
              value={linkedChapter}
              onChangeText={(text) => onChangeLinkedChapter(text.replace(/[^0-9]/g, ''))}
              placeholder={`Cap (1-${linkedBook.chapters})`}
              placeholderTextColor={colors.textSecondary}
              editable={!saving}
            />
          ) : null}
        </View>
      </View>

      {/* S - Scripture (Obligatorio) */}
      <View style={styles.soapField}>
        <View style={styles.soapLabelRow}>
          <View style={[styles.soapBadge, styles.badgeS]}>
            <Text style={styles.soapBadgeText}>S</Text>
          </View>
          <Text style={styles.soapFieldTitle}>Escritura</Text>
          <Text style={styles.requiredBadge}>Obligatorio *</Text>
        </View>
        <TextInput
          style={[styles.input, styles.textAreaSmall]}
          multiline
          value={scripture}
          onChangeText={onChangeScripture}
          placeholder="Escribe el versículo o frase bíblica que te habló hoy..."
          placeholderTextColor={colors.textSecondary}
          editable={!saving}
        />
      </View>

      {/* O - Observation (Obligatorio) */}
      <View style={styles.soapField}>
        <View style={styles.soapLabelRow}>
          <View style={[styles.soapBadge, styles.badgeO]}>
            <Text style={styles.soapBadgeText}>O</Text>
          </View>
          <Text style={styles.soapFieldTitle}>Observación</Text>
          <Text style={styles.requiredBadge}>Obligatorio *</Text>
        </View>
        <TextInput
          style={[styles.input, styles.textArea]}
          multiline
          value={observation}
          onChangeText={onChangeObservation}
          placeholder="¿Qué dice el pasaje? ¿Qué enseña sobre Dios o sobre el ser humano?"
          placeholderTextColor={colors.textSecondary}
          editable={!saving}
        />
      </View>

      {/* A - Application (Opcional) */}
      <View style={styles.soapField}>
        <View style={styles.soapLabelRow}>
          <View style={[styles.soapBadge, styles.badgeA]}>
            <Text style={[styles.soapBadgeText, styles.soapBadgeTextAccent]}>A</Text>
          </View>
          <Text style={styles.soapFieldTitle}>Aplicación</Text>
          <Text style={styles.optionalBadge}>Opcional</Text>
        </View>
        <TextInput
          style={[styles.input, styles.textAreaSmall]}
          multiline
          value={application}
          onChangeText={onChangeApplication}
          placeholder="¿Cómo puedes aplicar esta verdad en tu vida hoy?"
          placeholderTextColor={colors.textSecondary}
          editable={!saving}
        />
      </View>

      {/* P - Prayer (Opcional) */}
      <View style={styles.soapField}>
        <View style={styles.soapLabelRow}>
          <View style={[styles.soapBadge, styles.badgeP]}>
            <Text style={styles.soapBadgeText}>P</Text>
          </View>
          <Text style={styles.soapFieldTitle}>Oración</Text>
          <Text style={styles.optionalBadge}>Opcional</Text>
        </View>
        <TextInput
          style={[styles.input, styles.textAreaSmall]}
          multiline
          value={prayer}
          onChangeText={onChangePrayer}
          placeholder="Escribe una breve oración en respuesta a la Palabra..."
          placeholderTextColor={colors.textSecondary}
          editable={!saving}
        />
        {onCreatePrayerFromSoap ? (
          <Pressable
            style={styles.prayerShortcutBtn}
            onPress={onCreatePrayerFromSoap}
            disabled={saving}
            hitSlop={6}
          >
            <Ionicons name="heart-outline" size={14} color={colors.primaryText} />
            <Text style={styles.prayerShortcutText}>
              Llevar al Cuaderno de Oración
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Etiquetas temáticas */}
      <View style={styles.tagsSection}>
        <Text style={styles.label}>Etiquetas temáticas</Text>
        <View style={styles.chipsRow}>
          {SUGGESTED_SOAP_TAGS.map((tag) => {
            const active = hasTag(tag);
            return (
              <Pressable
                key={tag}
                style={[styles.tagChip, active && styles.tagChipActive]}
                onPress={() => toggleTag(tag)}
                disabled={saving}
              >
                <Text style={[styles.tagChipText, active && styles.tagChipTextActive]}>
                  {tag}
                </Text>
              </Pressable>
            );
          })}

          {customSelectedTags.map((tag) => (
            <Pressable
              key={tag}
              style={[styles.tagChip, styles.tagChipActive, styles.customTagChip]}
              onPress={() => toggleTag(tag)}
              disabled={saving}
            >
              <Text style={[styles.tagChipText, styles.tagChipTextActive]}>{tag}</Text>
              <Ionicons name="close" size={13} color={colors.onPrimary} />
            </Pressable>
          ))}
        </View>

        <View style={styles.customTagRow}>
          <TextInput
            style={styles.customTagInput}
            placeholder="Agregar etiqueta personalizada..."
            placeholderTextColor={colors.textSecondary}
            value={customTagInput}
            onChangeText={setCustomTagInput}
            onSubmitEditing={addCustomTag}
            returnKeyType="done"
            maxLength={28}
            editable={!saving}
          />
          <Pressable
            style={[styles.addTagBtn, !customTagInput.trim() && styles.btnDisabled]}
            onPress={addCustomTag}
            disabled={saving || !customTagInput.trim()}
          >
            <Ionicons name="add" size={18} color={colors.primaryText} />
            <Text style={styles.addTagBtnText}>Añadir</Text>
          </Pressable>
        </View>
      </View>

      {/* Feedback */}
      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={
              feedback.type === 'success'
                ? 'checkmark-circle-outline'
                : 'alert-circle-outline'
            }
            size={18}
            color={feedback.type === 'success' ? colors.success : colors.danger}
          />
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

      {/* Botón guardar / actualizar */}
      <Pressable
        style={[styles.primaryBtn, saving && styles.btnDisabled]}
        onPress={onSubmit}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons
              name={editingNote ? 'save-outline' : 'journal-outline'}
              size={18}
              color={colors.onPrimary}
            />
            <Text style={styles.primaryBtnText}>
              {editingNote ? 'Actualizar reflexión SOAP' : 'Guardar reflexión SOAP'}
            </Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerLeft: {
      flex: 1,
      gap: 4,
    },
    cardTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    privacyHint: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    favoriteBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    favoriteBtnActive: {
      backgroundColor: colors.accentSoft,
    },
    editingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    editingBannerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    editingBannerText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    cancelEditText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    passageBox: {
      gap: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
    },
    passageHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    quickLink: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    clearLink: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    passageControlsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    passageBookBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 10,
      backgroundColor: colors.surface,
    },
    passageBookText: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    passageBookPlaceholder: {
      color: colors.textSecondary,
      fontWeight: '400',
    },
    passageChapterInput: {
      width: 104,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
      textAlign: 'center',
    },
    soapField: {
      gap: 6,
    },
    soapLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    soapBadge: {
      width: 24,
      height: 24,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeS: { backgroundColor: colors.primary },
    badgeO: { backgroundColor: '#3E6B5C' },
    badgeA: { backgroundColor: colors.accent },
    badgeP: { backgroundColor: '#6D5D7A' },
    soapBadgeText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: '800',
    },
    soapBadgeTextAccent: {
      color: isDark ? colors.background : colors.onPrimary,
    },
    soapFieldTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      flex: 1,
    },
    requiredBadge: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accent,
    },
    optionalBadge: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
    },
    textAreaSmall: {
      minHeight: 72,
      textAlignVertical: 'top',
    },
    textArea: {
      minHeight: 92,
      textAlignVertical: 'top',
    },
    prayerShortcutBtn: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      marginTop: 2,
    },
    prayerShortcutText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    tagsSection: {
      gap: 10,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    tagChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    tagChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    customTagChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    tagChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    tagChipTextActive: {
      color: colors.onPrimary,
    },
    customTagRow: {
      flexDirection: 'row',
      gap: 8,
    },
    customTagInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
    },
    addTagBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
    addTagBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
    },
    feedbackSuccess: { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
    feedbackError: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    feedbackText: { flex: 1, fontSize: 13, lineHeight: 18 },
    feedbackTextSuccess: { color: colors.success },
    feedbackTextError: { color: colors.danger },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 12,
      minHeight: 48,
    },
    primaryBtnText: {
      color: colors.onPrimary,
      fontWeight: '700',
      fontSize: 15,
    },
    btnDisabled: {
      opacity: 0.5,
    },
  });
}
