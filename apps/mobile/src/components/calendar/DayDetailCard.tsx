import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatDailyLogLabel,
  formatLongDateLabel,
  formatPassageLabel,
  isGraceCatchUpLog,
  type CalendarDaySummary,
  type DailyLog,
  type DevotionalNote,
  type GraceCatchUpPlanState,
} from '@reading-devo/shared';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';
import { getCalendarStatusTheme } from './calendarStatusTheme';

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
  onOpenFreeGraceCatchUp?: (dateIso: string) => void;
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
  onOpenFreeGraceCatchUp,
}: DayDetailCardProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const statusTheme = getCalendarStatusTheme(isDark);

  const isToday = selectedDate === todayIso;
  const isFuture = selectedDate > todayIso;
  const isPast = selectedDate < todayIso;
  const status = summary?.status ?? (isFuture ? 'upcoming' : 'missed');
  const visual = statusTheme[status];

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
          <Ionicons name="book-outline" size={16} color={colors.primaryText} />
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
                <Ionicons name="sunny-outline" size={16} color={colors.onPrimary} />
                <Text style={styles.goTodayBtnText}>Registrar lectura en Hoy</Text>
              </Pressable>
            ) : isPast && onOpenFreeGraceCatchUp ? (
              <Pressable
                style={styles.freeGraceBtn}
                onPress={() => onOpenFreeGraceCatchUp(selectedDate)}
              >
                <Ionicons name="heart-outline" size={16} color={colors.onPrimary} />
                <Text style={styles.goTodayBtnText}>Registrar lectura (Modo Gracia)</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.logsList}>
            {logs.map((log) => {
              const passageLabel = formatDailyLogLabel(log);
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
                          ? colors.graceText
                          : log.is_free_reading
                            ? colors.accent
                            : colors.success
                      }
                    />
                    <View style={styles.logInfo}>
                      <Text style={styles.logPassage}>{passageLabel}</Text>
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
                        <Text style={styles.graceChipText}>Modo Gracia</Text>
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
            {isPast && onOpenFreeGraceCatchUp ? (
              <Pressable
                style={styles.addFreeGraceBtn}
                onPress={() => onOpenFreeGraceCatchUp(selectedDate)}
              >
                <Ionicons name="add-circle-outline" size={16} color={colors.graceText} />
                <Text style={styles.addFreeGraceBtnText}>
                  Agregar lectura libre (Modo Gracia)
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>

      {/* Sección: Notas SOAP privadas del día */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="journal-outline" size={16} color={colors.primaryText} />
          <Text style={styles.sectionTitle}>Diario devocional (SOAP)</Text>
          <View style={styles.privatePill}>
            <Ionicons name="lock-closed-outline" size={11} color={colors.textSecondary} />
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
                      <Ionicons name="star" size={15} color={colors.accent} />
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
  const styles = useThemedStyles(createStyles);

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

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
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
      fontFamily: Fonts.headingBold,
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    todayBadge: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
    },
    todayBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    dateSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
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
      backgroundColor: colors.graceLight,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      gap: 10,
    },
    overdueTextBlock: {
      gap: 2,
    },
    overdueTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.graceText,
    },
    overdueHint: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    overdueBtn: {
      alignSelf: 'flex-start',
      backgroundColor: colors.grace,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
    },
    overdueBtnText: {
      color: colors.onPrimary,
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
      color: colors.textPrimary,
    },
    privatePill: {
      marginLeft: 'auto',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    privatePillText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    emptyBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
    },
    goTodayBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 10,
    },
    freeGraceBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.grace,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 10,
    },
    addFreeGraceBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.graceLight,
      borderWidth: 1,
      borderColor: colors.graceBorder,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: 10,
      marginTop: 2,
    },
    addFreeGraceBtnText: {
      color: colors.graceText,
      fontSize: 12,
      fontWeight: '700',
    },
    goTodayBtnText: {
      color: colors.onPrimary,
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
      backgroundColor: colors.background,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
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
      color: colors.textPrimary,
    },
    logPlanTitle: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    logBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    graceChip: {
      backgroundColor: colors.graceLight,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 999,
    },
    graceChipText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.graceText,
    },
    sourceChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    planChip: {
      backgroundColor: colors.primaryLight,
    },
    freeChip: {
      backgroundColor: colors.accentSoft,
    },
    sourceChipText: {
      fontSize: 10,
      fontWeight: '700',
    },
    planChipText: {
      color: colors.primaryText,
    },
    freeChipText: {
      color: colors.accentText,
    },
    emptyNotesText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontStyle: 'italic',
    },
    notesList: {
      gap: 10,
    },
    noteCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    noteTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    passagePill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    passagePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    noteFallbackTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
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
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    soapLetterText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primaryText,
    },
    soapContent: {
      flex: 1,
      gap: 1,
    },
    soapLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    soapBody: {
      fontSize: 13,
      color: colors.textPrimary,
      lineHeight: 18,
    },
    tagsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      paddingTop: 4,
    },
    tagChip: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
    },
    tagChipText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontWeight: '600',
    },
  });
}
