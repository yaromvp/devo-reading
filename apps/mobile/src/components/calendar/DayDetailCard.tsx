import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BIBLE_BOOK_MAP,
  formatLongDateLabel,
  formatPassageLabel,
  isGraceCatchUpLog,
  type CalendarDaySummary,
  type DailyLog,
  type DevotionalNote,
  type GraceCatchUpPlanState,
} from '@reading-devo/shared';
import { Colors } from '@/theme/colors';
import { CALENDAR_STATUS_THEME } from './calendarStatusTheme';

interface DayDetailCardProps {
  selectedDate: string;
  todayIso: string;
  summary?: CalendarDaySummary;
  logs: DailyLog[];
  notes: DevotionalNote[];
  planTitlesById: Record<string, string>;
  behindPlans: GraceCatchUpPlanState[];
  onGoToToday: () => void;
  onOpenCatchUp: (planId?: string) => void;
}

export function DayDetailCard({
  selectedDate,
  todayIso,
  summary,
  logs,
  notes,
  planTitlesById,
  behindPlans,
  onGoToToday,
  onOpenCatchUp,
}: DayDetailCardProps) {
  const isToday = selectedDate === todayIso;
  const isFuture = selectedDate > todayIso;
  const status = summary?.status ?? (isFuture ? 'upcoming' : 'missed');
  const visual = CALENDAR_STATUS_THEME[status];

  // Detecta si la fecha seleccionada corresponde a un día atrasado de algún plan activo
  const matchingOverdue = useMemo(() => {
    for (const planState of behindPlans) {
      const match = planState.overdueDays.find((day) => day.scheduledDate === selectedDate);
      if (match) {
        return {
          planId: planState.plan.id,
          planTitle: planState.plan.title,
          dayNumber: match.dayData.day_number,
        };
      }
    }
    return null;
  }, [behindPlans, selectedDate]);

  return (
    <View style={styles.card}>
      {/* Cabecera */}
      <View style={styles.headerRow}>
        <View style={styles.dateTitleBlock}>
          <View style={styles.dateLine}>
            <Text style={styles.dateTitle}>{formatLongDateLabel(selectedDate)}</Text>
            {isToday ? (
              <View style={styles.todayBadge}>
                <Text style={styles.todayBadgeText}>Hoy</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.dateSubtitle}>
            {logs.length === 0
              ? isFuture
                ? 'Día futuro'
                : 'Sin capítulos registrados'
              : `${logs.length} ${logs.length === 1 ? 'capítulo registrado' : 'capítulos registrados'}`}
            {notes.length > 0
              ? ` · ${notes.length} ${notes.length === 1 ? 'nota SOAP' : 'notas SOAP'}`
              : ''}
          </Text>
        </View>

        <View
          style={[
            styles.statusBadge,
            { backgroundColor: visual.badgeBackground },
          ]}
        >
          <View style={[styles.statusBadgeDot, { backgroundColor: visual.dotColor }]} />
          <Text style={[styles.statusBadgeText, { color: visual.badgeText }]}>
            {visual.label}
          </Text>
        </View>
      </View>

      {/* Aviso si el día corresponde a un día pendiente de un plan activo */}
      {matchingOverdue ? (
        <View style={styles.overdueBanner}>
          <View style={styles.overdueTextBlock}>
            <Text style={styles.overdueTitle}>
              Día {matchingOverdue.dayNumber} pendiente en "{matchingOverdue.planTitle}"
            </Text>
            <Text style={styles.overdueHint}>
              Puedes completarlo o reajustar tu calendario sin culpa usando Modo Gracia.
            </Text>
          </View>
          <Pressable
            style={styles.overdueBtn}
            onPress={() => onOpenCatchUp(matchingOverdue.planId)}
          >
            <Text style={styles.overdueBtnText}>Ponerse al día</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Sección: Capítulos leídos */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="book-outline" size={16} color={Colors.primary} />
          <Text style={styles.sectionTitle}>Capítulos leídos</Text>
        </View>

        {logs.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {isFuture
                ? 'Aún no llega esta fecha. Sigue cultivando tu hábito un día a la vez.'
                : isToday
                  ? 'Aún no has registrado lecturas hoy.'
                  : 'No hubo capítulos registrados este día.'}
            </Text>
            {isToday ? (
              <Pressable style={styles.goTodayBtn} onPress={onGoToToday}>
                <Ionicons name="sunny-outline" size={16} color="#FFFFFF" />
                <Text style={styles.goTodayBtnText}>Registrar lectura en Hoy</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.logsList}>
            {logs.map((log) => {
              const bookName = BIBLE_BOOK_MAP.get(log.book_code)?.name ?? log.book_code;
              const isGrace = isGraceCatchUpLog(log);
              const planTitle =
                !log.is_free_reading && log.plan_id ? planTitlesById[log.plan_id] : null;

              return (
                <View key={log.id} style={styles.logRow}>
                  <View style={styles.logLeft}>
                    <Ionicons
                      name={isGrace ? 'heart' : 'checkmark-circle'}
                      size={18}
                      color={
                        isGrace
                          ? Colors.grace
                          : log.is_free_reading
                            ? Colors.accent
                            : Colors.success
                      }
                    />
                    <View style={styles.logInfo}>
                      <Text style={styles.logPassage}>
                        {bookName} {log.chapter}
                      </Text>
                      {planTitle ? (
                        <Text style={styles.logPlanTitle} numberOfLines={1}>
                          {planTitle}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.logBadges}>
                    {isGrace ? (
                      <View style={styles.graceChip}>
                        <Text style={styles.graceChipText}>Grace Catch-up</Text>
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.sourceChip,
                        log.is_free_reading ? styles.freeChip : styles.planChip,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sourceChipText,
                          log.is_free_reading ? styles.freeChipText : styles.planChipText,
                        ]}
                      >
                        {log.is_free_reading ? 'Libre' : 'Plan'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Sección: Notas SOAP privadas del día */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="journal-outline" size={16} color={Colors.primary} />
          <Text style={styles.sectionTitle}>Diario devocional (SOAP)</Text>
          <View style={styles.privatePill}>
            <Ionicons name="lock-closed-outline" size={11} color={Colors.textSecondary} />
            <Text style={styles.privatePillText}>Privado</Text>
          </View>
        </View>

        {notes.length === 0 ? (
          <Text style={styles.emptyNotesText}>
            {isToday
              ? 'Todavía no has guardado una reflexión SOAP hoy.'
              : 'No hay reflexiones SOAP guardadas para esta fecha.'}
          </Text>
        ) : (
          <View style={styles.notesList}>
            {notes.map((note) => {
              const passage = formatPassageLabel(note.book_code, note.chapter);
              return (
                <View key={note.id} style={styles.noteCard}>
                  <View style={styles.noteTopRow}>
                    {passage ? (
                      <View style={styles.passagePill}>
                        <Text style={styles.passagePillText}>{passage}</Text>
                      </View>
                    ) : (
                      <Text style={styles.noteFallbackTitle}>Reflexión personal</Text>
                    )}

                    {note.is_favorite ? (
                      <Ionicons name="star" size={15} color={Colors.accent} />
                    ) : null}
                  </View>

                  {note.scripture ? (
                    <SoapLine letter="S" label="Escritura" text={note.scripture} />
                  ) : null}
                  {note.observation ? (
                    <SoapLine letter="O" label="Observación" text={note.observation} />
                  ) : null}
                  {note.application ? (
                    <SoapLine letter="A" label="Aplicación" text={note.application} />
                  ) : null}
                  {note.prayer ? (
                    <SoapLine letter="P" label="Oración" text={note.prayer} />
                  ) : null}

                  {note.tags && note.tags.length > 0 ? (
                    <View style={styles.tagsRow}>
                      {note.tags.map((tag) => (
                        <View key={`${note.id}-${tag}`} style={styles.tagChip}>
                          <Text style={styles.tagChipText}>#{tag}</Text>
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
    </View>
  );
}

function SoapLine({
  letter,
  label,
  text,
}: {
  letter: string;
  label: string;
  text: string;
}) {
  return (
    <View style={styles.soapLine}>
      <View style={styles.soapLetterBadge}>
        <Text style={styles.soapLetterText}>{letter}</Text>
      </View>
      <View style={styles.soapContent}>
        <Text style={styles.soapLabel}>{label}</Text>
        <Text style={styles.soapBody}>{text}</Text>
      </View>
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
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  dateTitleBlock: {
    flex: 1,
    gap: 3,
  },
  dateLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  dateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  todayBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  todayBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  dateSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusBadgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  overdueBanner: {
    backgroundColor: Colors.graceLight,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BCDCE3',
    gap: 10,
  },
  overdueTextBlock: {
    gap: 2,
  },
  overdueTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.grace,
  },
  overdueHint: {
    fontSize: 12,
    color: '#254C56',
    lineHeight: 17,
  },
  overdueBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.grace,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  overdueBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  privatePill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  privatePillText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  goTodayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  goTodayBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  logsList: {
    gap: 8,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Colors.background,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  logLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  logInfo: {
    flex: 1,
    gap: 1,
  },
  logPassage: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  logPlanTitle: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  logBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  graceChip: {
    backgroundColor: Colors.graceLight,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  graceChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.grace,
  },
  sourceChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  planChip: {
    backgroundColor: Colors.primaryLight,
  },
  freeChip: {
    backgroundColor: '#F7E6D5',
  },
  sourceChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  planChipText: {
    color: Colors.primary,
  },
  freeChipText: {
    color: '#8B5A2B',
  },
  emptyNotesText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  notesList: {
    gap: 10,
  },
  noteCard: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  noteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  passagePill: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  passagePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  noteFallbackTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  soapLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  soapLetterBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  soapLetterText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  soapContent: {
    flex: 1,
    gap: 1,
  },
  soapLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  soapBody: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  tagChip: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  tagChipText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
});
