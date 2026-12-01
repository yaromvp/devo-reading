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
  getLocalDateString,
  parseIsoDateParts,
  type DevotionalNote,
  type ExportPeriodPreset,
  type JournalExportOptions,
  type PrayerFilterStatus,
  type PrayerRequest,
} from '@reading-devo/shared';
import {
  copyJournalMarkdownToClipboard,
  exportJournalAsMarkdown,
  exportJournalAsPdf,
  fetchExportSourceData,
} from '@/services/exportService';
import { Colors } from '@/theme/colors';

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

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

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

    const result =
      format === 'pdf'
        ? await exportJournalAsPdf(dataset)
        : format === 'md'
          ? await exportJournalAsMarkdown(dataset)
          : await copyJournalMarkdownToClipboard(dataset);

    setExportingFormat(null);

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
            <Text style={styles.title}>Exportar Diario Espiritual</Text>
            <Text style={styles.subtitle}>
              Genera un respaldo privado de tus reflexiones SOAP y peticiones en PDF o Markdown.
            </Text>
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={22} color={Colors.textPrimary} />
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
                  <Ionicons name="chevron-back" size={18} color={Colors.primary} />
                </Pressable>
                <Text style={styles.monthStepperText}>
                  {MONTHS_ES[customMonthIndex]} {customYear}
                </Text>
                <Pressable
                  style={styles.monthStepBtn}
                  onPress={() => stepCustomMonth(1)}
                  hitSlop={6}
                >
                  <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Contenido incluido */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contenido incluido</Text>

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Diario Devocional SOAP</Text>
                <Text style={styles.toggleHint}>
                  Escritura, observación, aplicación, oración y etiquetas.
                </Text>
              </View>
              <Switch
                value={includeSoapNotes}
                onValueChange={setIncludeSoapNotes}
                trackColor={{ false: Colors.border, true: '#9FC2B4' }}
                thumbColor={includeSoapNotes ? Colors.primary : '#F4F4F4'}
              />
            </View>

            {includeSoapNotes ? (
              <View style={styles.subToggleRow}>
                <Text style={styles.subToggleLabel}>Solo notas marcadas como favoritas (★)</Text>
                <Switch
                  value={favoritesOnly}
                  onValueChange={setFavoritesOnly}
                  trackColor={{ false: Colors.border, true: '#DFC197' }}
                  thumbColor={favoritesOnly ? Colors.accent : '#F4F4F4'}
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
                trackColor={{ false: Colors.border, true: '#9FC2B4' }}
                thumbColor={includePrayers ? Colors.primary : '#F4F4F4'}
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
                <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                <Text style={styles.summaryTitle}>Vista previa del respaldo</Text>
              </View>
              {fromCache ? (
                <View style={styles.cachePill}>
                  <Ionicons name="cloud-offline-outline" size={12} color="#8A5A12" />
                  <Text style={styles.cachePillText}>Desde caché local</Text>
                </View>
              ) : null}
            </View>

            {loadingSource ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.loadingText}>Preparando tus notas y oraciones...</Text>
              </View>
            ) : (
              <>
                <Text style={styles.summaryPeriod}>{dataset.periodLabel}</Text>
                <View style={styles.metricsRow}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricNumber}>{dataset.notes.length}</Text>
                    <Text style={styles.metricLabel}>
                      {dataset.notes.length === 1 ? 'Nota SOAP' : 'Notas SOAP'}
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
                    Activa al menos una sección (Diario SOAP o Cuaderno de Oración) para exportar.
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
                color={feedback.type === 'error' ? Colors.danger : Colors.success}
              />
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'error' && styles.feedbackTextError,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          {/* Botones de exportación */}
          <View style={styles.actionsBlock}>
            <Pressable
              style={[styles.primaryBtn, !canExport && styles.btnDisabled]}
              disabled={!canExport}
              onPress={() => void handleExport('pdf')}
            >
              {exportingFormat === 'pdf' ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="document-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Exportar como PDF</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[styles.secondaryBtn, !canExport && styles.btnDisabled]}
              disabled={!canExport}
              onPress={() => void handleExport('md')}
            >
              {exportingFormat === 'md' ? (
                <ActivityIndicator color={Colors.primary} />
              ) : (
                <>
                  <Ionicons name="download-outline" size={18} color={Colors.primary} />
                  <Text style={styles.secondaryBtnText}>Exportar Markdown (.md)</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[styles.ghostBtn, !canExport && styles.btnDisabled]}
              disabled={!canExport}
              onPress={() => void handleExport('copy')}
            >
              {exportingFormat === 'copy' ? (
                <ActivityIndicator color={Colors.textSecondary} />
              ) : (
                <>
                  <Ionicons name="copy-outline" size={16} color={Colors.textSecondary} />
                  <Text style={styles.ghostBtnText}>Copiar texto Markdown</Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.privacyNote}>
            <Ionicons name="lock-closed-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.privacyText}>
              Tus reflexiones SOAP y peticiones de oración son estrictamente privadas. Este respaldo
              se genera únicamente en tu dispositivo.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 34,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 15,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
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
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  monthStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  monthStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthStepperText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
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
    color: Colors.textPrimary,
  },
  toggleHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  subToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  subToggleLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  subFilterRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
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
    backgroundColor: Colors.surface,
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  miniPillTextSelected: {
    color: Colors.primary,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C5DCD2',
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
    color: Colors.primary,
  },
  cachePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDF5E7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  cachePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8A5A12',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  summaryPeriod: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#D4E4DC',
    alignItems: 'center',
  },
  metricNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.primary,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  emptyWarning: {
    fontSize: 12,
    color: '#8A5A12',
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
    backgroundColor: '#EDF7F2',
    borderColor: '#C5E6D6',
  },
  feedbackInfo: {
    backgroundColor: Colors.primaryLight,
    borderColor: '#C5DCD2',
  },
  feedbackError: {
    backgroundColor: '#FDF2F2',
    borderColor: '#F3D0D0',
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.success,
    lineHeight: 18,
  },
  feedbackTextError: {
    color: Colors.danger,
  },
  actionsBlock: {
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    minHeight: 48,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.surfaceMuted,
    paddingVertical: 12,
    borderRadius: 12,
  },
  ghostBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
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
    color: Colors.textSecondary,
    lineHeight: 17,
  },
});
