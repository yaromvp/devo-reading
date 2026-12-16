import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CanonBookFilterStatus } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export type CanonTestamentFilter = 'ALL' | 'AT' | 'NT';

interface CanonFilterBarProps {
  testament: CanonTestamentFilter;
  statusFilter: CanonBookFilterStatus;
  searchQuery: string;
  counts: {
    total: number;
    inProgress: number;
    completed: number;
    notStarted: number;
  };
  onChangeTestament: (next: CanonTestamentFilter) => void;
  onChangeStatus: (next: CanonBookFilterStatus) => void;
  onChangeSearch: (next: string) => void;
}

const TESTAMENT_OPTIONS: Array<{ value: CanonTestamentFilter; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'AT', label: 'Antiguo (39)' },
  { value: 'NT', label: 'Nuevo (27)' },
];

export function CanonFilterBar({
  testament,
  statusFilter,
  searchQuery,
  onChangeTestament,
  onChangeStatus,
  onChangeSearch,
}: CanonFilterBarProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const statusOptions: Array<{
    value: CanonBookFilterStatus;
    label: string;
  }> = [
    { value: 'all', label: 'Todos' },
    { value: 'completed', label: 'Completados' },
    { value: 'in_progress', label: 'En progreso' },
    { value: 'not_started', label: 'Pendientes' },
  ];

  return (
    <View style={styles.container}>
      {/* Buscador redondeado */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar libro (ej. Salmos, Juan...)"
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={onChangeSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        {searchQuery.length > 0 ? (
          <Pressable
            onPress={() => onChangeSearch('')}
            hitSlop={8}
            accessibilityLabel="Limpiar búsqueda"
          >
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {/* Segmento AT / NT */}
      <View style={styles.segment}>
        {TESTAMENT_OPTIONS.map((option) => {
          const active = testament === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              onPress={() => onChangeTestament(option.value)}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Chips de estado */}
      <View style={styles.chipsRow}>
        {statusOptions.map((option) => {
          const active = statusFilter === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChangeStatus(option.value)}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      gap: 10,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    searchInput: {
      flex: 1,
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 0,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 999,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    chipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 2,
    },
    chip: {
      flexShrink: 1,
      paddingHorizontal: 9,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    chipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.primaryText,
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
    },
  });
}
