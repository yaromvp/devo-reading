import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BookProgress, CanonSectionProgress } from '@reading-devo/shared';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface CanonSectionGroupProps {
  section: CanonSectionProgress;
  onSelectBook: (book: BookProgress) => void;
}

function getSectionIcon(sectionName: string): keyof typeof Ionicons.glyphMap {
  const lower = sectionName.toLowerCase();
  if (lower.includes('pentateuco')) return 'document-text-outline';
  if (lower.includes('histór') || lower.includes('hechos')) return 'compass-outline';
  if (lower.includes('poét') || lower.includes('sabidur')) return 'musical-notes-outline';
  if (lower.includes('profet') || lower.includes('apocalipsis')) return 'flame-outline';
  if (lower.includes('evangel')) return 'book-outline';
  return 'mail-outline';
}

export function CanonSectionGroup({ section, onSelectBook }: CanonSectionGroupProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const isSectionComplete =
    section.completedChapters >= section.totalChapters && section.totalChapters > 0;
  const isSectionStarted = section.completedChapters > 0 && !isSectionComplete;
  const iconName = getSectionIcon(section.section);

  const iconColor = isSectionComplete
    ? colors.primaryText
    : isSectionStarted
      ? colors.accentText
      : colors.textSecondary;

  return (
    <View style={styles.sectionCard}>
      {/* Cabecera de sección literaria estilo Stitch */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name={iconName} size={18} color={iconColor} />
          <Text style={styles.sectionTitle} numberOfLines={1}>
            {section.section}
          </Text>
        </View>

        <View
          style={[
            styles.sectionPill,
            isSectionComplete
              ? styles.sectionPillComplete
              : isSectionStarted
                ? styles.sectionPillStarted
                : styles.sectionPillNeutral,
          ]}
        >
          <Text
            style={[
              styles.sectionPillText,
              isSectionComplete
                ? styles.sectionPillTextComplete
                : isSectionStarted
                  ? styles.sectionPillTextStarted
                  : styles.sectionPillTextNeutral,
            ]}
          >
            {section.completedBooks} / {section.totalBooks} libros
            {isSectionComplete ? ' · 100%' : ''}
          </Text>
        </View>
      </View>

      {/* Cuadrícula de libros (3 columnas estilo Stitch) */}
      <View style={styles.grid}>
        {section.books.map((book) => {
          const isComplete =
            book.completedChapters >= book.totalChapters && book.totalChapters > 0;
          const isInProgress = book.completedChapters > 0 && !isComplete;
          const fillPct = Math.min(100, Math.max(0, book.percentage));

          return (
            <Pressable
              key={book.code}
              style={({ pressed }) => [
                styles.bookTile,
                isComplete
                  ? styles.tileComplete
                  : isInProgress
                    ? styles.tileInProgress
                    : styles.tileEmpty,
                pressed && styles.tilePressed,
              ]}
              onPress={() => onSelectBook(book)}
              accessibilityRole="button"
              accessibilityLabel={`${book.name}, ${book.completedChapters} de ${book.totalChapters} capítulos completados`}
            >
              <View style={styles.tileTopRow}>
                <Text
                  style={[
                    styles.fractionText,
                    isComplete
                      ? styles.fractionComplete
                      : isInProgress
                        ? styles.fractionInProgress
                        : styles.fractionEmpty,
                  ]}
                  numberOfLines={1}
                >
                  {book.completedChapters}/{book.totalChapters}
                </Text>

                {isComplete ? (
                  <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                ) : isInProgress ? (
                  <ProgressRing
                    percentage={fillPct}
                    size={16}
                    strokeWidth={2.5}
                    progressColor={colors.accent}
                    trackColor={colors.accentSoft}
                    centerLabel=""
                  />
                ) : null}
              </View>

              <Text style={styles.bookName} numberOfLines={1}>
                {book.name}
              </Text>

              {isComplete || isInProgress ? (
                <View
                  style={[
                    styles.miniTrack,
                    {
                      backgroundColor: isComplete
                        ? colors.surface
                        : colors.accentSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.miniFill,
                      {
                        width: `${Math.max(8, fillPct)}%`,
                        backgroundColor: isComplete ? colors.primary : colors.accent,
                      },
                    ]}
                  />
                </View>
              ) : null}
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
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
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
    sectionTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    sectionPill: {
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    sectionPillComplete: {
      backgroundColor: colors.primaryLight,
    },
    sectionPillStarted: {
      backgroundColor: colors.accentSoft,
    },
    sectionPillNeutral: {
      backgroundColor: colors.surfaceMuted,
    },
    sectionPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    sectionPillTextComplete: {
      color: colors.primaryText,
    },
    sectionPillTextStarted: {
      color: colors.accentText,
    },
    sectionPillTextNeutral: {
      color: colors.textSecondary,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    bookTile: {
      width: '31.4%',
      minHeight: 74,
      borderRadius: 12,
      borderWidth: 1,
      padding: 9,
      justifyContent: 'space-between',
      gap: 5,
    },
    tileComplete: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    tileInProgress: {
      backgroundColor: colors.surface,
      borderColor: colors.accent,
      borderWidth: 1.5,
    },
    tileEmpty: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    tilePressed: {
      opacity: 0.85,
    },
    tileTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    fractionText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    fractionComplete: {
      color: colors.primaryText,
    },
    fractionInProgress: {
      color: colors.accentText,
    },
    fractionEmpty: {
      color: colors.textSecondary,
    },
    bookName: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    miniTrack: {
      height: 4,
      borderRadius: 999,
      overflow: 'hidden',
    },
    miniFill: {
      height: '100%',
      borderRadius: 999,
    },
  });
}
