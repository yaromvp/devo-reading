import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  addDaysToDateString,
  getLocalDateString,
  getMonthGrid,
  parseIsoDateParts,
  type PrayerRequest,
} from '@reading-devo/shared';
import { Colors } from '@/theme/colors';

interface AnswerPrayerModalProps {
  visible: boolean;
  prayer: PrayerRequest | null;
  saving: boolean;
  onClose: () => void;
  onConfirm: (params: { answeredAtIso: string; testimony: string }) => Promise<void>;
}

const WEEKDAY_HEADERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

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
];

const WEEKDAYS_LONG_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function formatSelectedDateLong(dateIso: string): string {
  const parts = parseIsoDateParts(dateIso);
  if (!parts) return dateIso;
  const localDate = new Date(parts.year, parts.month - 1, parts.day);
  const weekday = WEEKDAYS_LONG_ES[localDate.getDay()] ?? '';
  const monthName = (MONTHS_ES[parts.month - 1] ?? '').toLowerCase();
  return `${weekday}, ${parts.day} de ${monthName} de ${parts.year}`;
}

export function AnswerPrayerModal({
  visible,
  prayer,
  saving,
  onClose,
  onConfirm,
}: AnswerPrayerModalProps) {
  const todayIso = getLocalDateString();
  const yesterdayIso = addDaysToDateString(todayIso, -1);
  const todayParts = useMemo(
    () =>
      parseIsoDateParts(todayIso) ?? {
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1,
        day: new Date().getDate(),
      },
    [todayIso]
  );

  const [answeredDate, setAnsweredDate] = useState<string>(todayIso);
  const [calendarYear, setCalendarYear] = useState<number>(todayParts.year);
  const [calendarMonth, setCalendarMonth] = useState<number>(todayParts.month - 1);
  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const [testimony, setTestimony] = useState<string>('');

  useEffect(() => {
    if (!visible || !prayer) return;
    const rawDate = prayer.answered_at ? prayer.answered_at.slice(0, 10) : todayIso;
    const clampedDate = rawDate > todayIso ? todayIso : rawDate;
    const parsed = parseIsoDateParts(clampedDate) ?? todayParts;

    setAnsweredDate(clampedDate);
    setCalendarYear(parsed.year);
    setCalendarMonth(parsed.month - 1);
    setCalendarOpen(false);
    setTestimony(prayer.testimony ?? '');
  }, [prayer, todayIso, todayParts, visible]);

  const monthCells = useMemo(
    () => getMonthGrid(calendarYear, calendarMonth),
    [calendarMonth, calendarYear]
  );

  const isViewingCurrentMonth =
    calendarYear === todayParts.year && calendarMonth === todayParts.month - 1;

  function handleSelectQuickDate(targetIso: string) {
    setAnsweredDate(targetIso);
    const parsed = parseIsoDateParts(targetIso);
    if (parsed) {
      setCalendarYear(parsed.year);
      setCalendarMonth(parsed.month - 1);
    }
  }

  function handlePrevMonth() {
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (isViewingCurrentMonth) return;
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  }

  function handlePickCalendarCell(dateIso: string) {
    if (dateIso > todayIso) return;
    setAnsweredDate(dateIso);
    const parsed = parseIsoDateParts(dateIso);
    if (parsed) {
      setCalendarYear(parsed.year);
      setCalendarMonth(parsed.month - 1);
    }
  }

  async function handleSubmit() {
    // Mediodía UTC para evitar corrimientos de día por huso horario
    const answeredAtIso = `${answeredDate}T12:00:00.000Z`;
    await onConfirm({
      answeredAtIso,
      testimony: testimony.trim(),
    });
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Ionicons name="sparkles" size={20} color={Colors.success} />
              <Text style={styles.heading}>
                {prayer?.is_answered ? 'Editar testimonio' : '¡Oración contestada!'}
              </Text>
            </View>
            <Pressable onPress={onClose} disabled={saving} hitSlop={8}>
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {prayer ? (
              <View style={styles.prayerPreview}>
                <Text style={styles.prayerPreviewTitle}>{prayer.title}</Text>
                {prayer.linked_passage ? (
                  <Text style={styles.prayerPreviewPassage}>{prayer.linked_passage}</Text>
                ) : null}
              </View>
            ) : null}

            {/* Selector estricto de fecha (sin escritura libre) */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Fecha de respuesta</Text>
                <View style={styles.quickDatesRow}>
                  <Pressable
                    style={[
                      styles.quickDateChip,
                      answeredDate === todayIso && styles.quickDateChipActive,
                    ]}
                    onPress={() => handleSelectQuickDate(todayIso)}
                    disabled={saving}
                  >
                    <Text
                      style={[
                        styles.quickDateText,
                        answeredDate === todayIso && styles.quickDateTextActive,
                      ]}
                    >
                      Hoy
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.quickDateChip,
                      answeredDate === yesterdayIso && styles.quickDateChipActive,
                    ]}
                    onPress={() => handleSelectQuickDate(yesterdayIso)}
                    disabled={saving}
                  >
                    <Text
                      style={[
                        styles.quickDateText,
                        answeredDate === yesterdayIso && styles.quickDateTextActive,
                      ]}
                    >
                      Ayer
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                style={styles.dateDisplayBtn}
                onPress={() => setCalendarOpen((prev) => !prev)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Seleccionar fecha de respuesta en calendario"
              >
                <Ionicons name="calendar-outline" size={18} color={Colors.success} />
                <Text style={styles.dateDisplayText}>
                  {formatSelectedDateLong(answeredDate)}
                </Text>
                <Ionicons
                  name={calendarOpen ? 'chevron-up' : 'chevron-down'}
                  size={17}
                  color={Colors.textSecondary}
                />
              </Pressable>

              {calendarOpen ? (
                <View style={styles.calendarBox}>
                  <View style={styles.calendarHeader}>
                    <Pressable
                      style={styles.monthNavBtn}
                      onPress={handlePrevMonth}
                      hitSlop={8}
                    >
                      <Ionicons name="chevron-back" size={18} color={Colors.primary} />
                    </Pressable>

                    <Text style={styles.calendarMonthTitle}>
                      {MONTHS_ES[calendarMonth]} {calendarYear}
                    </Text>

                    <Pressable
                      style={[
                        styles.monthNavBtn,
                        isViewingCurrentMonth && styles.monthNavBtnDisabled,
                      ]}
                      onPress={handleNextMonth}
                      disabled={isViewingCurrentMonth}
                      hitSlop={8}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={isViewingCurrentMonth ? Colors.border : Colors.primary}
                      />
                    </Pressable>
                  </View>

                  <View style={styles.weekdaysRow}>
                    {WEEKDAY_HEADERS.map((letter) => (
                      <Text key={letter} style={styles.weekdayLabel}>
                        {letter}
                      </Text>
                    ))}
                  </View>

                  <View style={styles.daysGrid}>
                    {monthCells.map((cell) => {
                      const isFuture = cell.date > todayIso;
                      const isSelected = cell.date === answeredDate;
                      const isToday = cell.date === todayIso;

                      return (
                        <Pressable
                          key={cell.date}
                          style={[
                            styles.dayCell,
                            isToday && !isSelected && styles.dayCellToday,
                            isSelected && styles.dayCellSelected,
                          ]}
                          onPress={() => handlePickCalendarCell(cell.date)}
                          disabled={isFuture || saving}
                        >
                          <Text
                            style={[
                              styles.dayCellText,
                              !cell.inCurrentMonth && styles.dayCellTextOutside,
                              isFuture && styles.dayCellTextDisabled,
                              isSelected && styles.dayCellTextSelected,
                            ]}
                          >
                            {cell.dayNumber}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Testimonio de gratitud (opcional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                multiline
                value={testimony}
                onChangeText={setTestimony}
                placeholder="¿Cómo viste la fidelidad y respuesta de Dios en esta petición?"
                placeholderTextColor={Colors.textSecondary}
                editable={!saving}
              />
            </View>
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>

            <Pressable
              style={[styles.confirmBtn, saving && styles.btnDisabled]}
              onPress={() => void handleSubmit()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.confirmBtnText}>Guardar testimonio</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 26, 23, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
    maxHeight: '90%',
    gap: 12,
  },
  scrollContent: {
    gap: 14,
    paddingVertical: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  prayerPreview: {
    backgroundColor: '#EDF7F2',
    borderWidth: 1,
    borderColor: '#C5E6D6',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  prayerPreviewTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  prayerPreviewPassage: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.success,
  },
  fieldGroup: {
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  quickDatesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  quickDateChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  quickDateChipActive: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  quickDateText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  quickDateTextActive: {
    color: '#FFFFFF',
  },
  dateDisplayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: Colors.background,
  },
  dateDisplayText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  calendarBox: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthNavBtnDisabled: {
    opacity: 0.45,
  },
  calendarMonthTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  weekdaysRow: {
    flexDirection: 'row',
  },
  weekdayLabel: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: Colors.success,
  },
  dayCellSelected: {
    backgroundColor: Colors.success,
  },
  dayCellText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  dayCellTextOutside: {
    color: '#B5B2AA',
    fontWeight: '500',
  },
  dayCellTextDisabled: {
    color: '#D4D0C8',
    fontWeight: '400',
  },
  dayCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.background,
    color: Colors.textPrimary,
    fontSize: 14,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
    lineHeight: 20,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: Colors.success,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
