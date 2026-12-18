import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatPassageLabel, type DevotionalNote } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { confirmAction } from '@/utils/confirmDialog';

interface RecentNotesListProps {
  notes: DevotionalNote[];
  loading: boolean;
  editingNoteId: string | null;
  busyNoteId: string | null;
  pendingIds?: ReadonlySet<string>;
  onEditNote: (note: DevotionalNote) => void;
  onToggleFavorite: (note: DevotionalNote) => void;
  onDeleteNote: (note: DevotionalNote) => void;
  onOpenExport?: () => void;
}

const MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function formatReadableDate(dateIso: string): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const year = parts[0];
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  const monthName = MONTHS_ES[monthIdx] ?? parts[1];
  return `${day} ${monthName} ${year}`;
}

export function RecentNotesList({
  notes,
  loading,
  editingNoteId,
  busyNoteId,
  pendingIds,
  onEditNote,
  onToggleFavorite,
  onDeleteNote,
  onOpenExport,
}: RecentNotesListProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  function confirmDelete(note: DevotionalNote) {
    confirmAction({
      title: 'Eliminar reflexión',
      message: 'Esta acción eliminará tu nota devocional de forma permanente. ¿Deseas continuar?',
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: () => onDeleteNote(note),
    });
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="time-outline" size={20} color={colors.primaryText} />
          <Text style={styles.title}>Notas recientes</Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.countText}>
            {notes.length} {notes.length === 1 ? 'nota' : 'notas'}
          </Text>
          {onOpenExport ? (
            <Pressable
              style={styles.exportBtn}
              onPress={onOpenExport}
              hitSlop={6}
              accessibilityLabel="Exportar diario devocional"
            >
              <Ionicons name="share-outline" size={14} color={colors.primaryText} />
              <Text style={styles.exportBtnText}>Exportar</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={styles.loadingText}>Cargando tu diario devocional...</Text>
        </View>
      ) : notes.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Tu Diario Devocional está listo</Text>
          <Text style={styles.emptySubtitle}>
            Cuando guardes tu primera reflexión aparecerá aquí para consultarla o editarla fácilmente.
          </Text>
        </View>
      ) : (
        <View style={styles.notesList}>
          {notes.map((note) => {
            const passage = formatPassageLabel(note.book_code, note.chapter);
            const isEditing = editingNoteId === note.id;
            const isBusy = busyNoteId === note.id;

            return (
              <View
                key={note.id}
                style={[styles.noteItem, isEditing && styles.noteItemEditing]}
              >
                <View style={styles.noteTopRow}>
                  <View style={styles.noteMetaRow}>
                    <Text style={styles.noteDate}>{formatReadableDate(note.note_date)}</Text>
                    {passage ? (
                      <View style={styles.passagePill}>
                        <Text style={styles.passagePillText}>{passage}</Text>
                      </View>
                    ) : null}
                    {pendingIds?.has(note.id) ? (
                      <View style={styles.pendingPill}>
                        <Ionicons name="cloud-offline-outline" size={11} color={colors.warningText} />
                        <Text style={styles.pendingPillText}>Pendiente</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.noteActions}>
                    <Pressable
                      onPress={() => onToggleFavorite(note)}
                      disabled={isBusy}
                      hitSlop={8}
                      accessibilityLabel="Alternar favorita"
                    >
                      <Ionicons
                        name={note.is_favorite ? 'star' : 'star-outline'}
                        size={18}
                        color={note.is_favorite ? colors.accent : colors.textSecondary}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => onEditNote(note)}
                      disabled={isBusy}
                      hitSlop={8}
                      accessibilityLabel="Editar nota"
                    >
                      <Ionicons name="create-outline" size={18} color={colors.primaryText} />
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(note)}
                      disabled={isBusy}
                      hitSlop={8}
                      accessibilityLabel="Eliminar nota"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {note.scripture ? (
                  <View style={styles.excerptRow}>
                    <Ionicons name="book-outline" size={14} color={colors.primaryText} style={{ marginTop: 2 }} />
                    <Text style={styles.excerptScripture} numberOfLines={2}>
                      “{note.scripture}”
                    </Text>
                  </View>
                ) : null}

                {note.observation ? (
                  <View style={styles.excerptRow}>
                    <Ionicons name="eye-outline" size={14} color={colors.primaryText} style={{ marginTop: 2 }} />
                    <Text style={styles.excerptBody} numberOfLines={2}>
                      {note.observation}
                    </Text>
                  </View>
                ) : null}

                {note.application ? (
                  <View style={styles.excerptRow}>
                    <Ionicons name="compass-outline" size={14} color={colors.primaryText} style={{ marginTop: 2 }} />
                    <Text style={styles.excerptBody} numberOfLines={1}>
                      {note.application}
                    </Text>
                  </View>
                ) : null}

                {note.prayer ? (
                  <View style={styles.excerptRow}>
                    <Ionicons name="heart-outline" size={14} color={colors.primaryText} style={{ marginTop: 2 }} />
                    <Text style={styles.excerptBody} numberOfLines={1}>
                      {note.prayer}
                    </Text>
                  </View>
                ) : null}

                {note.tags && note.tags.length > 0 ? (
                  <View style={styles.tagsWrap}>
                    {note.tags.map((tag) => (
                      <View key={tag} style={styles.tagBadge}>
                        <Text style={styles.tagBadgeText}>#{tag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    countText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    exportBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 8,
    },
    exportBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    loadingBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    emptyBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 14,
      gap: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    notesList: {
      gap: 10,
    },
    noteItem: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 8,
    },
    noteItemEditing: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
    },
    noteTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    noteMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      flex: 1,
    },
    noteDate: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    passagePill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
    },
    passagePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    pendingPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
    },
    pendingPillText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.warningText,
    },
    noteActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    excerptRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    excerptLetter: {
      width: 18,
      fontSize: 11,
      fontWeight: '800',
      color: colors.primaryText,
      marginTop: 2,
    },
    excerptScripture: {
      flex: 1,
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.textPrimary,
      lineHeight: 18,
    },
    excerptBody: {
      flex: 1,
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    tagsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 2,
    },
    tagBadge: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    tagBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });
}
