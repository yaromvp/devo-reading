import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatPassageLabel, type DevotionalNote } from '@reading-devo/shared';
import { Colors } from '@/theme/colors';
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
          <Ionicons name="time-outline" size={20} color={Colors.primary} />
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
              <Ionicons name="share-outline" size={14} color={Colors.primary} />
              <Text style={styles.exportBtnText}>Exportar</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingText}>Cargando tu diario devocional...</Text>
        </View>
      ) : notes.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Tu diario SOAP está listo</Text>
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
                        <Ionicons name="cloud-offline-outline" size={11} color="#8A5A12" />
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
                        color={note.is_favorite ? Colors.accent : Colors.textSecondary}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => onEditNote(note)}
                      disabled={isBusy}
                      hitSlop={8}
                      accessibilityLabel="Editar nota"
                    >
                      <Ionicons name="create-outline" size={18} color={Colors.primary} />
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(note)}
                      disabled={isBusy}
                      hitSlop={8}
                      accessibilityLabel="Eliminar nota"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={Colors.danger} />
                      ) : (
                        <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {note.scripture ? (
                  <View style={styles.excerptRow}>
                    <Text style={styles.excerptLetter}>S</Text>
                    <Text style={styles.excerptScripture} numberOfLines={2}>
                      “{note.scripture}”
                    </Text>
                  </View>
                ) : null}

                {note.observation ? (
                  <View style={styles.excerptRow}>
                    <Text style={styles.excerptLetter}>O</Text>
                    <Text style={styles.excerptBody} numberOfLines={2}>
                      {note.observation}
                    </Text>
                  </View>
                ) : null}

                {note.application ? (
                  <View style={styles.excerptRow}>
                    <Text style={styles.excerptLetter}>A</Text>
                    <Text style={styles.excerptBody} numberOfLines={1}>
                      {note.application}
                    </Text>
                  </View>
                ) : null}

                {note.prayer ? (
                  <View style={styles.excerptRow}>
                    <Text style={styles.excerptLetter}>P</Text>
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

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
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
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  exportBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  notesList: {
    gap: 10,
  },
  noteItem: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  noteItemEditing: {
    borderColor: Colors.accent,
    backgroundColor: '#FFFBF6',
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
    color: Colors.textSecondary,
  },
  passagePill: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  passagePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF6E7',
    borderWidth: 1,
    borderColor: '#F0D5A8',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pendingPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8A5A12',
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
    color: Colors.primary,
    marginTop: 2,
  },
  excerptScripture: {
    flex: 1,
    fontSize: 13,
    fontStyle: 'italic',
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  excerptBody: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  tagBadge: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
