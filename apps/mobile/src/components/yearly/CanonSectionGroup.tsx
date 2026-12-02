import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BookProgress, CanonSectionProgress } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { getBookTileVisualStyle } from './canonProgressTheme';

interface CanonSectionGroupProps {
  section: CanonSectionProgress;
  onSelectBook: (book: BookProgress) => void;
}

export function CanonSectionGroup({ section, onSelectBook }: CanonSectionGroupProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);

  const sectionFillWidth = `${Math.min(100, Math.max(0, section.percentage))}%` as const;
  const isSectionComplete =
    section.completedChapters >= section.totalChapters && section.totalChapters > 0;

  return (
    <View style={styles.sectionCard}>
      {/* Cabecera de sección literaria */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.testamentPill,
              section.testament === 'AT' ? styles.atPill : styles.ntPill,
            ]}
          >
            <Text
              style={[
                styles.testamentPillText,
                section.testament === 'AT' ? styles.atPillText : styles.ntPillText,
              ]}
            >
              {section.testament}
            </Text>
          </View>
          <Text style={styles.sectionTitle}>{section.section}</Text>
        </View>

        <View style={styles.headerRight}>
          <Text style={[styles.sectionStat, isSectionComplete && styles.sectionStatComplete]}>
            {section.completedBooks}/{section.totalBooks} lib. · {section.percentage}%
          </Text>
        </View>
      </View>

      {/* Mini barra de progreso de la sección */}
      <View style={styles.sectionTrack}>
        <View
          style={[
            styles.sectionFill,
            {
              width: sectionFillWidth,
              backgroundColor: section.testament === 'AT' ? colors.primary : colors.accent,
            },
          ]}
        />
      </View>

      {/* Cuadrícula de libros (4 columnas) */}
      <View style={styles.grid}>
        {section.books.map((book) => {
          const visual = getBookTileVisualStyle(
            book.completedChapters,
            book.totalChapters,
            isDark
          );
          const bookFillWidth = `${Math.min(100, Math.max(0, book.percentage))}%` as const;

          return (
            <Pressable
              key={book.code}
              style={({ pressed }) => [
                styles.bookTile,
                {
                  backgroundColor: visual.backgroundColor,
                  borderColor: visual.borderColor,
                },
                pressed && styles.bookTilePressed,
              ]}
              onPress={() => onSelectBook(book)}
              accessibilityRole="button"
              accessibilityLabel={`${book.name}, ${book.completedChapters} de ${book.totalChapters} capítulos completados`}
            >
              <View style={styles.tileTopRow}>
                <Text
                  style={[styles.bookShort, { color: visual.titleColor }]}
                  numberOfLines={1}
                >
                  {book.shortName}
                </Text>
                {visual.isComplete ? (
                  <Ionicons name="checkmark-circle" size={14} color={visual.badgeColor} />
                ) : null}
              </View>

              <Text style={[styles.bookChapters, { color: visual.subtitleColor }]}>
                {book.completedChapters}/{book.totalChapters}
              </Text>

              <View style={[styles.tileTrack, { backgroundColor: visual.barTrackColor }]}>
                <View
                  style={[
                    styles.tileFill,
                    {
                      width: bookFillWidth,
                      backgroundColor: visual.barFillColor,
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    sectionCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    testamentPill: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    atPill: {
      backgroundColor: colors.primaryLight,
    },
    ntPill: {
      backgroundColor: colors.accentSoft,
    },
    testamentPillText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    atPillText: {
      color: colors.primaryText,
    },
    ntPillText: {
      color: colors.accentText,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    headerRight: {
      alignItems: 'flex-end',
    },
    sectionStat: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    sectionStatComplete: {
      color: colors.success,
      fontWeight: '700',
    },
    sectionTrack: {
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    sectionFill: {
      height: '100%',
      borderRadius: 999,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginHorizontal: -4,
    },
    bookTile: {
      width: '23%',
      marginHorizontal: '1%',
      marginBottom: 8,
      borderRadius: 11,
      paddingHorizontal: 7,
      paddingTop: 9,
      paddingBottom: 8,
      borderWidth: 1,
      alignItems: 'center',
      gap: 4,
    },
    bookTilePressed: {
      opacity: 0.78,
      transform: [{ scale: 0.97 }],
    },
    tileTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      width: '100%',
    },
    bookShort: {
      fontSize: 13,
      fontWeight: '700',
      textAlign: 'center',
    },
    bookChapters: {
      fontSize: 11,
      fontWeight: '600',
    },
    tileTrack: {
      width: '100%',
      height: 4,
      borderRadius: 999,
      overflow: 'hidden',
      marginTop: 2,
    },
    tileFill: {
      height: '100%',
      borderRadius: 999,
    },
  });
}
