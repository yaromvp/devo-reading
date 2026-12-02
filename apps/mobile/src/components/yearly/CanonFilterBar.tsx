import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CanonBookFilterStatus } from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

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
  { value: 'ALL', label: 'Todos (66)' },
  { value: 'AT', label: 'Antiguo (39)' },
  { value: 'NT', label: 'Nuevo (27)' },
];

export function CanonFilterBar({
  testament,
  statusFilter,
  searchQuery,
  counts,
  onChangeTestament,
  onChangeStatus,
  onChangeSearch,
}: CanonFilterBarProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const statusOptions: Array<{
    value: CanonBookFilterStatus;
    label: string;
    count: number;
  }> = [
    { value: 'all', label: 'Todos', count: counts.total },
    { value: 'in_progress', label: 'En progreso', count: counts.inProgress },
    { value: 'completed', label: 'Completados', count: counts.completed },
    { value: 'not_started', label: 'Pendientes', count: counts.notStarted },
  ];

  return (
    <View style={styles.container}>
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

      {/* Buscador compacto */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={17} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar libro o sección (ej. Salmos, Evangelios)..."
          placeholderTextColor={colors.textSecondary}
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

      {/* Chips de estado */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {statusOptions.map((option) => {
          const active = statusFilter === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChangeStatus(option.value)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {option.label} ({option.count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      gap: 10,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 12,
      padding: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 9,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.onPrimary,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 0,
    },
    chipsRow: {
      flexDirection: 'row',
      gap: 8,
      paddingVertical: 2,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryText,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
    },
  });
}
