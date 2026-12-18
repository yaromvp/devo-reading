import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  filterExportDataset,
  formatMonthYearLabel,
  getLocalDateString,
  parseIsoDateParts,
  type DevotionalNote,
  type ExportPeriodPreset,
  type JournalExportOptions,
  type PrayerFilterStatus,
  type PrayerRequest,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  copyJournalMarkdownToClipboard,
  exportJournalAsMarkdown,
  exportJournalAsPdf,
  fetchExportSourceData,
} from '@/services/exportService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface JournalExportModalProps {
  visible: boolean;
  userId: string | null;
  userName?: string | null;
  defaultIncludeSoap?: boolean;
  defaultIncludePrayers?: boolean;
  onClose: () => void;
}

const PERIOD_PRESETS: Array<{ key: ExportPeriodPreset; label: string }> = [
  { key: 'this_month', label: 'Este mes' },
  { key: 'previous_month', label: 'Mes anterior' },
  { key: 'last_30_days', label: 'Últimos 30 días' },
  { key: 'this_year', label: 'Este año' },
  { key: 'all', label: 'Todo' },
  { key: 'custom_month', label: 'Elegir mes' },
];

const PRAYER_FILTER_LABELS: Array<{ key: PrayerFilterStatus; label: string }> = [
  { key: 'all', label: 'Todas' },
  { key: 'active', label: 'Activas' },
  { key: 'answered', label: 'Contestadas' },
];

export function JournalExportModal({
  visible,
  userId,
  userName,
  defaultIncludeSoap = true,
  defaultIncludePrayers = true,
  onClose,
}: JournalExportModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const todayIso = useMemo(() => getLocalDateString(), [visible]);
  const initialDateParts = useMemo(
    () =>
      parseIsoDateParts(todayIso) ?? {
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1,
        day: new Date().getDate(),
      },
    [todayIso]
  );

  const [periodPreset, setPeriodPreset] = useState<ExportPeriodPreset>('this_month');
  const [customYear, setCustomYear] = useState<number>(initialDateParts.year);
  const [customMonthIndex, setCustomMonthIndex] = useState<number>(initialDateParts.month - 1);
  const [includeSoapNotes, setIncludeSoapNotes] = useState<boolean>(defaultIncludeSoap);
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(false);
  const [includePrayers, setIncludePrayers] = useState<boolean>(defaultIncludePrayers);
  const [prayerStatusFilter, setPrayerStatusFilter] = useState<PrayerFilterStatus>('all');

  const [notes, setNotes] = useState<DevotionalNote[]>([]);
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<'md' | 'pdf'>('md');
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'md' | 'copy' | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setIncludeSoapNotes(defaultIncludeSoap);
    setIncludePrayers(defaultIncludePrayers);
    setFeedback(null);

    if (!userId) return;

    let active = true;
    setLoadingSource(true);
    void (async () => {
      const res = await fetchExportSourceData(userId);
      if (!active) return;
      setLoadingSource(false);
      setNotes(res.notes);
      setPrayers(res.prayers);
      setFromCache(res.fromCache);
      if (res.error) {
        setFeedback({
          type: 'error',
          text: `Aviso al cargar datos: ${res.error}`,
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [defaultIncludePrayers, defaultIncludeSoap, userId, visible]);

  const options = useMemo<JournalExportOptions>(
    () => ({
      periodPreset,
      customYear,
      customMonthIndex,
      includeSoapNotes,
      favoritesOnly,
      includePrayers,
      prayerStatusFilter,
    }),
    [
      customMonthIndex,
      customYear,
      favoritesOnly,
      includePrayers,
      includeSoapNotes,
      periodPreset,
      prayerStatusFilter,
    ]
  );

  const dataset = useMemo(
    () =>
      filterExportDataset({
        notes,
        prayers,
        options,
        userName,
        todayIso,
      }),
    [notes, options, prayers, todayIso, userName]
  );

  const totalItems = dataset.notes.length + dataset.prayers.length;
  const nothingSelected = !includeSoapNotes && !includePrayers;
  const canExport = !loadingSource && exportingFormat === null && !nothingSelected && totalItems > 0;

  function stepCustomMonth(delta: number) {
    let nextMonth = customMonthIndex + delta;
    let nextYear = customYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setCustomYear(nextYear);
    setCustomMonthIndex(nextMonth);
  }

  async function handleExport(format: 'pdf' | 'md' | 'copy') {
    if (!canExport) return;
    setExportingFormat(format);
    setFeedback(null);

    try {
      const result =
        format === 'pdf'
          ? await exportJournalAsPdf(dataset)
          : format === 'md'
            ? await exportJournalAsMarkdown(dataset)
            : await copyJournalMarkdownToClipboard(dataset);

      if (!result.success) {
        setFeedback({
          type: 'error',
          text: result.error ?? 'No se pudo completar la exportación.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: result.message,
      });
    } finally {
      setExportingFormat(null);
    }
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
          <View style={styles.headerLeft}>
            <View style={styles.bookIconCircle}>
              <Ionicons name="book" size={20} color={colors.accentText} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>Respalda tu caminar espiritual</Text>
              <Text style={styles.subtitle}>
                Elige qué incluir y el formato de descarga
              </Text>
            </View>
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Período */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Período a respaldar</Text>
            <View style={styles.chipsWrap}>
              {PERIOD_PRESETS.map((preset) => {
                const selected = periodPreset === preset.key;
                return (
                  <Pressable
                    key={preset.key}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => {
                      setPeriodPreset(preset.key);
                      setFeedback(null);
                    }}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {periodPreset === 'custom_month' ? (
              <View style={styles.monthStepper}>
                <Pressable
                  style={styles.monthStepBtn}
                  onPress={() => stepCustomMonth(-1)}
                  hitSlop={6}
                >
                  <Ionicons name="chevron-back" size={18} color={colors.primaryText} />
                </Pressable>
                <Text style={styles.monthStepperText}>
                  {formatMonthYearLabel(customYear, customMonthIndex)}
                </Text>
                <Pressable
                  style={styles.monthStepBtn}
                  onPress={() => stepCustomMonth(1)}
                  hitSlop={6}
                >
                  <Ionicons name="chevron-forward" size={18} color={colors.primaryText} />
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Contenido incluido */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contenido incluido</Text>

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Diario Devocional</Text>
                <Text style={styles.toggleHint}>
                  Escritura, observación, aplicación, oración y etiquetas.
                </Text>
              </View>
              <Switch
                value={includeSoapNotes}
                onValueChange={setIncludeSoapNotes}
                trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
                thumbColor={includeSoapNotes ? colors.primaryText : colors.switchThumbInactive}
              />
            </View>

            {includeSoapNotes ? (
              <View style={styles.subToggleRow}>
                <Text style={styles.subToggleLabel}>Solo notas marcadas como favoritas (★)</Text>
                <Switch
                  value={favoritesOnly}
                  onValueChange={setFavoritesOnly}
                  trackColor={{ false: colors.switchTrackFalse, true: colors.accentBorder }}
                  thumbColor={favoritesOnly ? colors.accent : colors.switchThumbInactive}
                />
              </View>
            ) : null}

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Cuaderno de Oración</Text>
                <Text style={styles.toggleHint}>
                  Peticiones personales, pasajes vinculados y testimonios.
                </Text>
              </View>
              <Switch
                value={includePrayers}
                onValueChange={setIncludePrayers}
                trackColor={{ false: colors.switchTrackFalse, true: colors.switchTrackTrue }}
                thumbColor={includePrayers ? colors.primaryText : colors.switchThumbInactive}
              />
            </View>

            {includePrayers ? (
              <View style={styles.subFilterRow}>
                {PRAYER_FILTER_LABELS.map((item) => {
                  const selected = prayerStatusFilter === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.miniPill, selected && styles.miniPillSelected]}
                      onPress={() => setPrayerStatusFilter(item.key)}
                    >
                      <Text
                        style={[styles.miniPillText, selected && styles.miniPillTextSelected]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Resumen en vivo */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <View style={styles.summaryTitleRow}>
                <Ionicons name="document-text-outline" size={18} color={colors.primaryText} />
                <Text style={styles.summaryTitle}>Vista previa del respaldo</Text>
              </View>
              {fromCache ? (
                <View style={styles.cachePill}>
                  <Ionicons name="cloud-offline-outline" size={12} color={colors.warningText} />
                  <Text style={styles.cachePillText}>Desde caché local</Text>
                </View>
              ) : null}
            </View>

            {loadingSource ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primaryText} />
                <Text style={styles.loadingText}>Preparando tus notas y oraciones...</Text>
              </View>
            ) : (
              <>
                <Text style={styles.summaryPeriod}>{dataset.periodLabel}</Text>
                <View style={styles.metricsRow}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricNumber}>{dataset.notes.length}</Text>
                    <Text style={styles.metricLabel}>
                      {dataset.notes.length === 1 ? 'Nota devocional' : 'Notas devocionales'}
                    </Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricNumber}>{dataset.prayers.length}</Text>
                    <Text style={styles.metricLabel}>
                      {dataset.prayers.length === 1 ? 'Oración' : 'Oraciones'}
                    </Text>
                  </View>
                </View>

                {nothingSelected ? (
                  <Text style={styles.emptyWarning}>
                    Activa al menos una sección (Diario Devocional o Cuaderno de Oración) para exportar.
                  </Text>
                ) : totalItems === 0 ? (
                  <Text style={styles.emptyWarning}>
                    No se encontraron registros en este período. Prueba elegir otro mes o «Todo».
                  </Text>
                ) : null}
              </>
            )}
          </View>

          {/* Feedback */}
          {feedback ? (
            <View
              style={[
                styles.feedbackBox,
                feedback.type === 'error'
                  ? styles.feedbackError
                  : feedback.type === 'info'
                    ? styles.feedbackInfo
                    : styles.feedbackSuccess,
              ]}
            >
              <Ionicons
                name={
                  feedback.type === 'error'
                    ? 'alert-circle-outline'
                    : 'checkmark-circle-outline'
                }
                size={18}
                color={
                  feedback.type === 'error'
                    ? colors.danger
                    : feedback.type === 'info'
                      ? colors.primaryText
                      : colors.success
                }
              />
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'error'
                    ? styles.feedbackTextError
                    : feedback.type === 'info'
                      ? styles.feedbackTextInfo
                      : null,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          {/* Selector visual de formato + CTA principal estilo Stitch */}
          <View style={styles.actionsBlock}>
            <View style={styles.formatCardsRow}>
              <Pressable
                style={[
                  styles.formatCard,
                  selectedFormat === 'md' && styles.formatCardActive,
                ]}
                onPress={() => setSelectedFormat('md')}
                accessibilityRole="radio"
                accessibilityState={{ selected: selectedFormat === 'md' }}
              >
                <Ionicons
                  name="document-text-outline"
                  size={22}
                  color={selectedFormat === 'md' ? colors.primaryText : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.formatCardText,
                    selectedFormat === 'md' && styles.formatCardTextActive,
                  ]}
                >
                  Documento Markdown
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.formatCard,
                  selectedFormat === 'pdf' && styles.formatCardActive,
                ]}
                onPress={() => setSelectedFormat('pdf')}
                accessibilityRole="radio"
                accessibilityState={{ selected: selectedFormat === 'pdf' }}
              >
                <Ionicons
                  name="print-outline"
                  size={22}
                  color={selectedFormat === 'pdf' ? colors.primaryText : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.formatCardText,
                    selectedFormat === 'pdf' && styles.formatCardTextActive,
                  ]}
                >
                  Imprimir / PDF
                </Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.primaryBtn, !canExport && styles.btnDisabled]}
              disabled={!canExport}
              onPress={() => void handleExport(selectedFormat)}
            >
              {exportingFormat === selectedFormat ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons name="download-outline" size={18} color={colors.onPrimary} />
                  <Text style={styles.primaryBtnText}>Generar exportación</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[styles.ghostBtn, !canExport && styles.btnDisabled]}
              disabled={!canExport}
              onPress={() => void handleExport('copy')}
            >
              {exportingFormat === 'copy' ? (
                <ActivityIndicator color={colors.textSecondary} />
              ) : (
                <>
                  <Ionicons name="copy-outline" size={16} color={colors.textSecondary} />
                  <Text style={styles.ghostBtnText}>Copiar texto Markdown</Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.privacyNote}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.privacyText}>
              Tus reflexiones devocionales y peticiones de oración son estrictamente privadas. Este respaldo
              se genera únicamente en tu dispositivo.
            </Text>
          </View>
        </ScrollView>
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
    headerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    bookIconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formatCardsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    formatCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingVertical: 16,
      paddingHorizontal: 10,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    formatCardActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    formatCardText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      textAlign: 'center',
    },
    formatCardTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.primaryText,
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
      lineHeight: 18,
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
      paddingBottom: 34,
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
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    chipTextSelected: {
      color: colors.onPrimary,
    },
    monthStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    monthStepBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthStepperText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    toggleCopy: {
      flex: 1,
      gap: 2,
    },
    toggleTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    toggleHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    subToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 10,
    },
    subToggleLabel: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
    subFilterRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      padding: 3,
      gap: 4,
    },
    miniPill: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 8,
      alignItems: 'center',
    },
    miniPillSelected: {
      backgroundColor: colors.surface,
    },
    miniPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    miniPillTextSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    summaryCard: {
      backgroundColor: colors.primaryLight,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      padding: 15,
      gap: 10,
    },
    summaryHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    summaryTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    summaryTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
    cachePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.warningSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    cachePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.warningText,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 6,
    },
    loadingText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    summaryPeriod: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    metricsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    metricBox: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
    },
    metricNumber: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.primaryText,
    },
    metricLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    emptyWarning: {
      fontSize: 12,
      color: colors.warningText,
      lineHeight: 17,
      fontWeight: '600',
    },
    feedbackBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
    },
    feedbackSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    feedbackInfo: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    feedbackError: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    feedbackText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.success,
      lineHeight: 18,
    },
    feedbackTextInfo: {
      color: colors.primaryText,
    },
    feedbackTextError: {
      color: colors.danger,
    },
    actionsBlock: {
      gap: 10,
    },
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
      fontSize: 15,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryText,
      paddingVertical: 13,
      borderRadius: 12,
      minHeight: 48,
    },
    secondaryBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.primaryText,
    },
    ghostBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.surfaceMuted,
      paddingVertical: 12,
      borderRadius: 12,
    },
    ghostBtnText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    btnDisabled: {
      opacity: 0.5,
    },
    privacyNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      paddingHorizontal: 4,
    },
    privacyText: {
      flex: 1,
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
  });
}
