import { useEffect, useId, useMemo, useState } from 'react';
import {
  addDaysToDateString,
  BIBLE_BOOK_MAP,
  buildCalendarDaySummaries,
  calculateActiveStreakStatus,
  calculateCanonProgress,
  calculateMonthlySummary,
  formatChapterNumbersSummary,
  formatDailyLogLabel,
  formatLongDateLabel,
  formatMonthYearLabel,
  formatShortDateLabel,
  formatWeekRangeLabel,
  getLocalDateString,
  getMonthDateBounds,
  getMonthGrid,
  getWeekDates,
  getWeekStartMonday,
  isGraceCatchUpLog,
  parseIsoDateParts,
  TOTAL_BIBLE_CHAPTERS,
  WEEKDAY_SHORT_MON_ES,
  type DailyLog,
  type DayCompletionStatus,
  type MemberPastoralSummary,
} from '@reading-devo/shared';
import {
  fetchMemberReadingDetail,
  type MemberReadingDetailData,
} from '../services/pastoralService';
import { ModalDialog } from './ui/ModalDialog';

interface MemberDetailModalProps {
  member: MemberPastoralSummary | null;
  groupName: string;
  onClose: () => void;
  onEncourage: (member: MemberPastoralSummary) => void;
}

type CalendarViewMode = 'weekly' | 'monthly';

interface BookReadingBreakdown {
  bookCode: string;
  bookName: string;
  chaptersSummary: string;
  uniqueChaptersCount: number;
  planLogsCount: number;
  freeLogsCount: number;
}

export function MemberDetailModal({
  member,
  groupName,
  onClose,
  onEncourage,
}: MemberDetailModalProps) {
  const titleId = useId();
  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const todayParts = useMemo(
    () => parseIsoDateParts(todayIso) ?? { year: 2026, month: 1, day: 1 },
    [todayIso]
  );

  const [detail, setDetail] = useState<MemberReadingDetailData>({
    logs: [],
    enrollments: [],
    planTitlesById: {},
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [calendarMode, setCalendarMode] = useState<CalendarViewMode>('monthly');
  const [weekStart, setWeekStart] = useState<string>(() => getWeekStartMonday(todayIso));
  const [monthCursor, setMonthCursor] = useState<{ year: number; monthIndex: number }>({
    year: todayParts.year,
    monthIndex: todayParts.month - 1,
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  useEffect(() => {
    if (!member) return;

    const freshToday = getLocalDateString();
    const freshTodayParts = parseIsoDateParts(freshToday) ?? { year: 2026, month: 1, day: 1 };
    setTodayIso(freshToday);

    const initialDate = member.lastReadingDate ?? freshToday;
    const initParts = parseIsoDateParts(initialDate) ?? freshTodayParts;
    setSelectedDate(initialDate);
    setWeekStart(getWeekStartMonday(initialDate));
    setMonthCursor({ year: initParts.year, monthIndex: initParts.month - 1 });
    setCalendarMode('monthly');

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMemberReadingDetail(member.userId)
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error);
        }
        setDetail(res.data);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar el detalle de lectura del miembro.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [member]);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);

  const monthBounds = useMemo(
    () => getMonthDateBounds(monthCursor.year, monthCursor.monthIndex),
    [monthCursor.monthIndex, monthCursor.year]
  );

  const monthGrid = useMemo(
    () => getMonthGrid(monthCursor.year, monthCursor.monthIndex),
    [monthCursor.monthIndex, monthCursor.year]
  );

  const allRelevantDates = useMemo(() => {
    const set = new Set<string>([...weekDates, ...monthGrid.map((c) => c.date), selectedDate]);
    return Array.from(set);
  }, [monthGrid, selectedDate, weekDates]);

  const summariesByDate = useMemo(
    () =>
      buildCalendarDaySummaries({
        dates: allRelevantDates,
        todayIso,
        logs: detail.logs,
        notes: [], // Privacidad: nunca se cargan notas devocionales
      }),
    [allRelevantDates, detail.logs, todayIso]
  );

  const monthlySummary = useMemo(
    () =>
      calculateMonthlySummary(
        monthCursor.year,
        monthCursor.monthIndex,
        monthBounds.monthDates,
        summariesByDate,
        todayIso
      ),
    [monthBounds.monthDates, monthCursor.monthIndex, monthCursor.year, summariesByDate, todayIso]
  );

  const weeklyStats = useMemo(() => {
    let activeDays = 0;
    let totalChapters = 0;
    let planChapters = 0;
    let freeChapters = 0;
    for (const date of weekDates) {
      const s = summariesByDate[date];
      if (!s) continue;
      if (s.chaptersRead > 0) activeDays += 1;
      totalChapters += s.chaptersRead;
      planChapters += s.planChaptersRead;
      freeChapters += s.freeChaptersRead;
    }
    return { activeDays, totalChapters, planChapters, freeChapters };
  }, [summariesByDate, weekDates]);

  const streakStatus = useMemo(
    () =>
      calculateActiveStreakStatus(
        detail.logs.map((log) => log.log_date),
        todayIso
      ),
    [detail.logs, todayIso]
  );

  const canonProgress = useMemo(() => calculateCanonProgress(detail.logs), [detail.logs]);

  const completedBooksCount = useMemo(
    () => canonProgress.books.filter((b) => b.completedChapters >= b.totalChapters).length,
    [canonProgress.books]
  );

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog[]>();
    for (const log of detail.logs) {
      const bucket = map.get(log.log_date);
      if (bucket) {
        bucket.push(log);
      } else {
        map.set(log.log_date, [log]);
      }
    }
    return map;
  }, [detail.logs]);

  const selectedDayLogs = useMemo(
    () => logsByDate.get(selectedDate) ?? [],
    [logsByDate, selectedDate]
  );

  const bookBreakdowns = useMemo<BookReadingBreakdown[]>(() => {
    const byBook = new Map<
      string,
      { chapters: number[]; planLogsCount: number; freeLogsCount: number }
    >();

    for (const log of detail.logs) {
      let entry = byBook.get(log.book_code);
      if (!entry) {
        entry = { chapters: [], planLogsCount: 0, freeLogsCount: 0 };
        byBook.set(log.book_code, entry);
      }
      entry.chapters.push(log.chapter);
      if (log.is_free_reading) {
        entry.freeLogsCount += 1;
      } else {
        entry.planLogsCount += 1;
      }
    }

    const result: BookReadingBreakdown[] = [];
    for (const [bookCode, entry] of byBook.entries()) {
      const uniqueCount = new Set(entry.chapters).size;
      result.push({
        bookCode,
        bookName: BIBLE_BOOK_MAP.get(bookCode)?.name ?? bookCode,
        chaptersSummary: formatChapterNumbersSummary(entry.chapters),
        uniqueChaptersCount: uniqueCount,
        planLogsCount: entry.planLogsCount,
        freeLogsCount: entry.freeLogsCount,
      });
    }

    return result.sort((a, b) => b.uniqueChaptersCount - a.uniqueChaptersCount);
  }, [detail.logs]);

  const recentReadingDays = useMemo(() => {
    const dates = Array.from(logsByDate.keys()).sort().reverse().slice(0, 8);
    return dates.map((date) => ({
      date,
      logs: logsByDate.get(date) ?? [],
    }));
  }, [logsByDate]);

  function handleSelectDate(dateIso: string) {
    setSelectedDate(dateIso);
    setWeekStart(getWeekStartMonday(dateIso));
    const parts = parseIsoDateParts(dateIso);
    if (parts) {
      setMonthCursor({ year: parts.year, monthIndex: parts.month - 1 });
    }
  }

  function handlePrevPeriod() {
    if (calendarMode === 'weekly') {
      setWeekStart((prev) => addDaysToDateString(prev, -7));
    } else {
      setMonthCursor((prev) =>
        prev.monthIndex === 0
          ? { year: prev.year - 1, monthIndex: 11 }
          : { year: prev.year, monthIndex: prev.monthIndex - 1 }
      );
    }
  }

  function handleNextPeriod() {
    if (calendarMode === 'weekly') {
      setWeekStart((prev) => addDaysToDateString(prev, 7));
    } else {
      setMonthCursor((prev) =>
        prev.monthIndex === 11
          ? { year: prev.year + 1, monthIndex: 0 }
          : { year: prev.year, monthIndex: prev.monthIndex + 1 }
      );
    }
  }

  function handleGoToday() {
    handleSelectDate(todayIso);
  }

  return (
    <ModalDialog open={Boolean(member)} titleId={titleId} onClose={onClose} size="wide">
      {member ? (
        <>
          {/* Encabezado */}
          <div className="modal-header">
            <div>
              <div className="group-title-row">
                <h2 id={titleId}>{member.fullName}</h2>
                <span
                  className={`badge ${
                    member.needsFollowUp
                      ? 'badge-danger'
                      : member.status === 'active'
                        ? 'badge-success'
                        : 'badge-info'
                  }`}
                >
                  {member.needsFollowUp
                    ? member.daysSinceLastReading !== null
                      ? `Inactivo (+${member.daysSinceLastReading}d)`
                      : 'Sin lecturas (+5d)'
                    : member.status === 'active'
                      ? 'Constante'
                      : member.status === 'new_member'
                        ? 'Nuevo ingreso'
                        : 'En ritmo'}
                </span>
              </div>
              <p className="muted mt-2xs">
                Grupo <strong>{groupName}</strong>
                {member.email ? ` · ${member.email}` : ''}
                {member.joinedAt
                  ? ` · Ingreso: ${new Date(member.joinedAt).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}`
                  : ''}
              </p>
            </div>

            <div className="row-actions">
              <button
                type="button"
                className={`btn btn-sm ${member.needsFollowUp ? 'btn-accent' : 'btn-primary'}`}
                onClick={() => onEncourage(member)}
              >
                Enviar ánimo
              </button>
              <button
                type="button"
                className="icon-close"
                onClick={onClose}
                aria-label="Cerrar detalle del miembro"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </div>

          <div className="member-detail-scroll">
            {error ? (
              <div className="alert-error mt-sm" role="alert">
                {error}
              </div>
            ) : null}

            {loading ? (
              <div className="empty-state" role="status">
                Cargando calendario y lecturas de {member.fullName}...
              </div>
            ) : (
              <>
                {/* Indicadores Cuantitativos Detallados */}
                <div className="detail-kpi-grid">
                  <div className="detail-kpi">
                    <span className="detail-kpi-label">Racha actual</span>
                    <strong className="detail-kpi-value tabular-nums">
                      {streakStatus.currentStreak} días
                    </strong>
                    <span className="detail-kpi-sub">Mejor racha: {streakStatus.bestStreak}d</span>
                  </div>

                  <div className="detail-kpi">
                    <span className="detail-kpi-label">Constancia del mes</span>
                    <strong className="detail-kpi-value tabular-nums">
                      {monthlySummary.consistencyPercentage}%
                    </strong>
                    <span className="detail-kpi-sub">
                      {monthlySummary.activeDays} / {monthlySummary.elapsedDays} días transcurridos
                    </span>
                  </div>

                  <div className="detail-kpi">
                    <span className="detail-kpi-label">Capítulos (7d / 30d)</span>
                    <strong className="detail-kpi-value tabular-nums">
                      {member.chaptersLast7Days} / {member.chaptersLast30Days}
                    </strong>
                    <span className="detail-kpi-sub">
                      Total histórico: {detail.logs.length} registros
                    </span>
                  </div>

                  <div className="detail-kpi">
                    <span className="detail-kpi-label">Mes: Plan vs Libre</span>
                    <strong className="detail-kpi-value tabular-nums">
                      {monthlySummary.planChapters} / {monthlySummary.freeChapters}
                    </strong>
                    <span className="detail-kpi-sub">
                      {monthlySummary.totalChapters} cap. en{' '}
                      {formatMonthYearLabel(monthCursor.year, monthCursor.monthIndex)}
                    </span>
                  </div>

                  <div className="detail-kpi">
                    <span className="detail-kpi-label">Biblia (únicos)</span>
                    <strong className="detail-kpi-value tabular-nums">
                      {canonProgress.overallPercentage}%
                    </strong>
                    <span className="detail-kpi-sub">
                      {canonProgress.totalChaptersCompleted} / {TOTAL_BIBLE_CHAPTERS} cap. ·{' '}
                      {completedBooksCount} libros
                    </span>
                  </div>
                </div>

                {/* Planes inscritos */}
                <div className="detail-plans-strip">
                  <span className="detail-section-label">Planes inscritos:</span>
                  {detail.enrollments.length === 0 ? (
                    <span className="badge badge-neutral">
                      Sin plan afiliado (solo lectura libre)
                    </span>
                  ) : (
                    detail.enrollments.map((enrollment) => (
                      <span
                        key={enrollment.id}
                        className={`badge ${enrollment.is_active ? 'badge-success' : 'badge-neutral'}`}
                      >
                        {enrollment.reading_plans.title} · Día{' '}
                        {Math.min(enrollment.current_day, enrollment.reading_plans.total_days)}/
                        {enrollment.reading_plans.total_days}
                        {enrollment.completed_at ? ' ✓' : enrollment.is_active ? '' : ' (Pausado)'}
                      </span>
                    ))
                  )}
                </div>

                {/* Calendario Semanal y Mensual */}
                <div className="detail-calendar-box">
                  <div className="detail-calendar-toolbar">
                    <div className="segmented" role="group" aria-label="Vista de calendario">
                      <button
                        type="button"
                        className={`seg-btn ${calendarMode === 'weekly' ? 'active' : ''}`}
                        aria-pressed={calendarMode === 'weekly'}
                        onClick={() => setCalendarMode('weekly')}
                      >
                        Calendario Semanal
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${calendarMode === 'monthly' ? 'active' : ''}`}
                        aria-pressed={calendarMode === 'monthly'}
                        onClick={() => setCalendarMode('monthly')}
                      >
                        Calendario Mensual
                      </button>
                    </div>

                    <div className="calendar-nav">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handlePrevPeriod}
                      >
                        <span aria-hidden="true">←</span> Anterior
                      </button>
                      <strong className="calendar-period-title">
                        {calendarMode === 'weekly'
                          ? formatWeekRangeLabel(weekStart)
                          : formatMonthYearLabel(monthCursor.year, monthCursor.monthIndex)}
                      </strong>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleNextPeriod}
                      >
                        Siguiente <span aria-hidden="true">→</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handleGoToday}
                      >
                        Hoy
                      </button>
                    </div>
                  </div>

                  {calendarMode === 'weekly' ? (
                    <>
                      <div className="calendar-period-meta">
                        <span>
                          <strong>{weeklyStats.activeDays} / 7</strong> días activos esta semana
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          <strong>{weeklyStats.totalChapters}</strong> capítulos (Plan:{' '}
                          {weeklyStats.planChapters} · Libre: {weeklyStats.freeChapters})
                        </span>
                      </div>

                      <div className="weekly-grid">
                        {weekDates.map((dateIso, idx) => {
                          const summary = summariesByDate[dateIso];
                          const status =
                            summary?.status ?? (dateIso > todayIso ? 'upcoming' : 'missed');
                          const parts = parseIsoDateParts(dateIso);
                          const isSelected = dateIso === selectedDate;
                          const isToday = dateIso === todayIso;
                          const chaptersCount = summary?.chaptersRead ?? 0;

                          return (
                            <button
                              key={dateIso}
                              type="button"
                              className={`week-day-card cal-status-${status} ${
                                isSelected ? 'selected' : ''
                              } ${isToday ? 'is-today' : ''}`}
                              aria-pressed={isSelected}
                              aria-label={`${formatLongDateLabel(dateIso)}, ${chaptersCount} capítulos${isToday ? ', hoy' : ''}`}
                              onClick={() => handleSelectDate(dateIso)}
                            >
                              <span className="week-day-name">{WEEKDAY_SHORT_MON_ES[idx]}</span>
                              <span className="week-day-num tabular-nums">{parts?.day ?? ''}</span>
                              <span className="week-day-cap">
                                {chaptersCount > 0
                                  ? `${chaptersCount} cap.`
                                  : status === 'upcoming'
                                    ? '—'
                                    : 'Sin lectura'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="calendar-period-meta">
                        <span>
                          <strong>{monthlySummary.activeDays}</strong> días con lectura de{' '}
                          <strong>{monthlySummary.elapsedDays}</strong> transcurridos (
                          <strong>{monthlySummary.consistencyPercentage}%</strong>)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Plan: <strong>{monthlySummary.completedDays}d</strong> · Libre:{' '}
                          <strong>{monthlySummary.freeOnlyDays}d</strong>
                          {monthlySummary.graceCatchUpDays > 0
                            ? ` · Modo Gracia: ${monthlySummary.graceCatchUpDays}d`
                            : ''}
                        </span>
                      </div>

                      <div className="month-weekdays-header" aria-hidden="true">
                        {WEEKDAY_SHORT_MON_ES.map((label) => (
                          <div key={label} className="month-weekday-label">
                            {label}
                          </div>
                        ))}
                      </div>

                      <div className="month-grid">
                        {monthGrid.map((cell) => {
                          const summary = summariesByDate[cell.date];
                          const status: DayCompletionStatus =
                            summary?.status ?? (cell.date > todayIso ? 'upcoming' : 'missed');
                          const isSelected = cell.date === selectedDate;
                          const isToday = cell.date === todayIso;
                          const chaptersCount = summary?.chaptersRead ?? 0;

                          return (
                            <button
                              key={cell.date}
                              type="button"
                              className={`month-cell cal-status-${status} ${
                                !cell.inCurrentMonth ? 'out-month' : ''
                              } ${isSelected ? 'selected' : ''} ${isToday ? 'is-today' : ''}`}
                              aria-pressed={isSelected}
                              aria-label={`${formatLongDateLabel(cell.date)}, ${chaptersCount} capítulos${isToday ? ', hoy' : ''}`}
                              onClick={() => handleSelectDate(cell.date)}
                            >
                              <span className="month-cell-num tabular-nums">{cell.dayNumber}</span>
                              {chaptersCount > 0 ? (
                                <span className="month-cell-count tabular-nums">
                                  {chaptersCount}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* Leyenda de colores */}
                  <div className="calendar-legend">
                    <span className="legend-item">
                      <span className="legend-dot cal-status-completed" aria-hidden="true" /> Plan
                      completado
                    </span>
                    <span className="legend-item">
                      <span className="legend-dot cal-status-free_only" aria-hidden="true" />{' '}
                      Lectura libre
                    </span>
                    <span className="legend-item">
                      <span className="legend-dot cal-status-grace_catchup" aria-hidden="true" />{' '}
                      Modo Gracia
                    </span>
                    <span className="legend-item">
                      <span className="legend-dot cal-status-missed" aria-hidden="true" /> Sin
                      lectura
                    </span>
                  </div>
                </div>

                {/* Detalle de lo leído en la fecha seleccionada + Resumen por libros */}
                <div className="detail-two-col">
                  <div className="detail-subcard">
                    <h3>Qué leyó el {formatLongDateLabel(selectedDate)}</h3>
                    {selectedDayLogs.length === 0 ? (
                      <p className="muted mt-xs">
                        No hay registros de lectura en esta fecha. Haz clic en cualquier día con
                        color del calendario para ver los capítulos leídos.
                      </p>
                    ) : (
                      <ul className="reading-log-list" role="list">
                        {selectedDayLogs.map((log) => {
                          const isGrace = isGraceCatchUpLog(log);
                          const planTitle = log.plan_id ? detail.planTitlesById[log.plan_id] : null;
                          return (
                            <li key={log.id} className="reading-log-item">
                              <strong>{formatDailyLogLabel(log)}</strong>
                              <div className="reading-log-tags">
                                <span
                                  className={`badge ${
                                    log.is_free_reading ? 'badge-info' : 'badge-success'
                                  }`}
                                >
                                  {log.is_free_reading
                                    ? 'Lectura libre'
                                    : planTitle
                                      ? `Plan: ${planTitle}`
                                      : 'Plan'}
                                </span>
                                {isGrace ? (
                                  <span className="badge badge-neutral">Modo Gracia</span>
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {recentReadingDays.length > 0 ? (
                      <div className="mt-md">
                        <div className="detail-section-label">Últimos días con lectura</div>
                        <div className="recent-days-list">
                          {recentReadingDays.map((item) => (
                            <button
                              key={item.date}
                              type="button"
                              className={`recent-day-row ${
                                item.date === selectedDate ? 'active' : ''
                              }`}
                              aria-pressed={item.date === selectedDate}
                              onClick={() => handleSelectDate(item.date)}
                            >
                              <span className="recent-day-date">
                                {formatShortDateLabel(item.date)}
                              </span>
                              <span className="recent-day-passages">
                                {item.logs.map((l) => formatDailyLogLabel(l)).join(', ')}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="detail-subcard">
                    <h3>Libros y capítulos leídos ({bookBreakdowns.length} libros)</h3>
                    {bookBreakdowns.length === 0 ? (
                      <p className="muted mt-xs">
                        Este miembro aún no ha registrado capítulos leídos.
                      </p>
                    ) : (
                      <ul className="book-breakdown-list" role="list">
                        {bookBreakdowns.map((book) => (
                          <li key={book.bookCode} className="book-breakdown-item">
                            <div className="book-breakdown-top">
                              <strong>{book.bookName}</strong>
                              <span className="badge badge-neutral">
                                {book.uniqueChaptersCount} cap.
                              </span>
                            </div>
                            <div className="table-sub">Capítulos: {book.chaptersSummary}</div>
                            <div className="table-sub">
                              {book.planLogsCount > 0 ? `Plan (${book.planLogsCount})` : ''}
                              {book.planLogsCount > 0 && book.freeLogsCount > 0 ? ' · ' : ''}
                              {book.freeLogsCount > 0 ? `Libre (${book.freeLogsCount})` : ''}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="privacy-box mt-md">
                  <strong>Privacidad espiritual respetada:</strong> Esta vista muestra
                  exclusivamente fechas y pasajes registrados en <code>daily_logs</code>. Las
                  reflexiones del diario SOAP y peticiones de oración nunca son accesibles desde el
                  panel pastoral.
                </div>
              </>
            )}
          </div>
        </>
      ) : null}
    </ModalDialog>
  );
}
