import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DevotionalNote } from '@reading-devo/shared';
import { RecentNotesList } from '@/components/daily/RecentNotesList';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface RecentNotesModalProps {
  visible: boolean;
  notes: DevotionalNote[];
  loading: boolean;
  editingNoteId: string | null;
  busyNoteId: string | null;
  pendingIds: ReadonlySet<string>;
  onClose: () => void;
  onEditNote: (note: DevotionalNote) => void;
  onToggleFavorite: (note: DevotionalNote) => void;
  onDeleteNote: (note: DevotionalNote) => void;
  onOpenExport: () => void;
}

export function RecentNotesModal({
  visible,
  notes,
  loading,
  editingNoteId,
  busyNoteId,
  pendingIds,
  onClose,
  onEditNote,
  onToggleFavorite,
  onDeleteNote,
  onOpenExport,
}: RecentNotesModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <Text style={styles.title}>Notas recientes ({notes.length})</Text>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar notas recientes"
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            <RecentNotesList
              notes={notes}
              loading={loading}
              editingNoteId={editingNoteId}
              busyNoteId={busyNoteId}
              pendingIds={pendingIds}
              onEditNote={(note) => {
                onClose();
                onEditNote(note);
              }}
              onToggleFavorite={onToggleFavorite}
              onDeleteNote={onDeleteNote}
              onOpenExport={() => {
                onClose();
                onOpenExport();
              }}
            />
          </ScrollView>
        </View>
      </View>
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
      backgroundColor: colors.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      maxHeight: '84%',
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    },
    handleBar: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.border,
      marginBottom: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 19,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingBottom: 12,
    },
  });
}
