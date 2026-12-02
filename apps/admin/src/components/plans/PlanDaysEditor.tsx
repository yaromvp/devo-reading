import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BIBLE_BOOKS,
  BIBLE_BOOK_MAP,
  MAX_BIBLE_CHAPTER_VERSES,
  createPlanTempId,
  formatPlanPortionLabel,
  getChapterVerseCount,
  normalizeSearchText,
  renumberPlanDays,
  type PlanDayDraft,
  type PlanPortionDraft,
} from '@reading-devo/shared';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const DAYS_PER_PAGE = 25;

const AT_BOOKS = BIBLE_BOOKS.filter((book) => book.testament === 'AT');
const NT_BOOKS = BIBLE_BOOKS.filter((book) => book.testament === 'NT');

// Memoizado a nivel de módulo para evitar recrear 66 <option> × N porciones en cada tecla
const STATIC_BOOK_OPTGROUPS = (
  <>
    <optgroup label="Antiguo Testamento (39)">
      {AT_BOOKS.map((b) => (
        <option key={b.code} value={b.code}>
          {b.name} ({b.chapters} cap.)
        </option>
      ))}
    </optgroup>
    <optgroup label="Nuevo Testamento (27)">
      {NT_BOOKS.map((b) => (
        <option key={b.code} value={b.code}>
          {b.name} ({b.chapters} cap.)
        </option>
      ))}
    </optgroup>
  </>
);

function buildNumberRange(from: number, to: number): number[] {
  const list: number[] = [];
  for (let n = from; n <= to; n++) {
    list.push(n);
  }
  return list;
}

interface PlanDaysEditorProps {
  days: PlanDayDraft[];
  highlightedDayNumber: number | null;
  onClearHighlight?: () => void;
  disabled?: boolean;
  onChangeDays: (nextDays: PlanDayDraft[]) => void;
  onOpenGenerator: () => void;
  onOpenImport: () => void;
}

function createDefaultPortion(previousDay?: PlanDayDraft): PlanPortionDraft {
  const lastPortion = previousDay?.portions[previousDay.portions.length - 1];
  if (lastPortion) {
    const book = BIBLE_BOOK_MAP.get(lastPortion.book_code);
    if (book && lastPortion.end_chapter < book.chapters) {
      const nextChapter = lastPortion.end_chapter + 1;
      return {
        tempId: createPlanTempId('por'),
        book_code: book.code,
        start_chapter: nextChapter,
        end_chapter: nextChapter,
        start_verse: null,
        end_verse: null,
      };
    }

    if (book) {
      const nextBook = BIBLE_BOOKS.find((b) => b.order === book.order + 1);
      if (nextBook) {
        return {
          tempId: createPlanTempId('por'),
          book_code: nextBook.code,
          start_chapter: 1,
          end_chapter: 1,
          start_verse: null,
          end_verse: null,
        };
      }
    }
  }

  return {
    tempId: createPlanTempId('por'),
    book_code: 'GEN',
    start_chapter: 1,
    end_chapter: 1,
    start_verse: null,
    end_verse: null,
  };
}

export function PlanDaysEditor({
  days,
  highlightedDayNumber,
  onClearHighlight,
  disabled = false,
  onChangeDays,
  onOpenGenerator,
  onOpenImport,
}: PlanDaysEditorProps) {
  const searchInputId = useId();
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [page, setPage] = useState(1);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  // Estado explícito de apertura/cierre por día (permite colapsar incluso días con contenido devocional)
  const [devotionalOpenOverrides, setDevotionalOpenOverrides] = useState<Record<string, boolean>>(
    () => ({})
  );
  const [verseEnabledPortionIds, setVerseEnabledPortionIds] = useState<Set<string>>(
    () => new Set()
  );
  const daysRef = useRef(days);
  daysRef.current = days;
  const onClearHighlightRef = useRef(onClearHighlight);
  onClearHighlightRef.current = onClearHighlight;

  const dayIndexByTempId = useMemo(() => {
    const map = new Map<string, number>();
    days.forEach((d, idx) => map.set(d.tempId, idx));
    return map;
  }, [days]);

  const filteredDays = useMemo(() => {
    const query = normalizeSearchText(deferredSearchTerm);
    if (!query) return days;

    return days.filter((day) => {
      if (`dia ${day.day_number}`.includes(query) || String(day.day_number) === query) {
        return true;
      }
      if (normalizeSearchText(day.devotional_title).includes(query)) {
        return true;
      }
      return day.portions.some((portion) => {
        const book = BIBLE_BOOK_MAP.get(portion.book_code);
        return (
          normalizeSearchText(portion.book_code).includes(query) ||
          normalizeSearchText(book?.name ?? '').includes(query) ||
          normalizeSearchText(formatPlanPortionLabel(portion)).includes(query)
        );
      });
    });
  }, [days, deferredSearchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredDays.length / DAYS_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  // Navega una sola vez al día resaltado y desplaza la tarjeta a la vista sin secuestrar ediciones futuras
  useEffect(() => {
    if (highlightedDayNumber === null) return;
    setSearchTerm('');
    const targetIdx = daysRef.current.findIndex((d) => d.day_number === highlightedDayNumber);
    if (targetIdx >= 0) {
      setPage(Math.floor(targetIdx / DAYS_PER_PAGE) + 1);
      window.requestAnimationFrame(() => {
        const el = document.querySelector(`[data-plan-day-number="${highlightedDayNumber}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
    const timer = window.setTimeout(() => {
      onClearHighlightRef.current?.();
    }, 3500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [highlightedDayNumber]);

  const visibleDays = useMemo(() => {
    const start = (safePage - 1) * DAYS_PER_PAGE;
    return filteredDays.slice(start, start + DAYS_PER_PAGE);
  }, [filteredDays, safePage]);

  function toggleDevotional(tempId: string, currentlyOpen: boolean) {
    setDevotionalOpenOverrides((prev) => ({
      ...prev,
      [tempId]: !currentlyOpen,
    }));
  }

  function disableVerseSelector(portionTempId: string) {
    setVerseEnabledPortionIds((prev) => {
      if (!prev.has(portionTempId)) return prev;
      const next = new Set(prev);
      next.delete(portionTempId);
      return next;
    });
  }

  function handleAddDay() {
    const prevDay = days[days.length - 1];
    const newDay: PlanDayDraft = {
      tempId: createPlanTempId('day'),
      day_number: days.length + 1,
      devotional_title: '',
      devotional_text: '',
      memory_verse: '',
      portions: [createDefaultPortion(prevDay)],
    };
    const nextDays = [...days, newDay];
    onChangeDays(nextDays);
    setSearchTerm('');
    setPage(Math.ceil(nextDays.length / DAYS_PER_PAGE));
  }

  function handleConfirmClearAllDays() {
    setConfirmClearOpen(false);
    onChangeDays([]);
    setPage(1);
  }

  function handleMoveDay(tempId: string, direction: -1 | 1) {
    const index = days.findIndex((d) => d.tempId === tempId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= days.length) return;

    const copy = [...days];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeDays(renumberPlanDays(copy));
  }

  function handleDuplicateDay(tempId: string) {
    const index = days.findIndex((d) => d.tempId === tempId);
    if (index < 0) return;

    const source = days[index];
    const copyDay: PlanDayDraft = {
      tempId: createPlanTempId('day'),
      day_number: source.day_number + 1,
      devotional_title: source.devotional_title,
      devotional_text: source.devotional_text,
      memory_verse: source.memory_verse,
      portions: source.portions.map((portion) => ({
        tempId: createPlanTempId('por'),
        book_code: portion.book_code,
        start_chapter: portion.start_chapter,
        end_chapter: portion.end_chapter,
        start_verse: portion.start_verse,
        end_verse: portion.end_verse,
      })),
    };

    const next = [...days];
    next.splice(index + 1, 0, copyDay);
    onChangeDays(renumberPlanDays(next));
  }

  function handleDeleteDay(tempId: string) {
    const next = days.filter((d) => d.tempId !== tempId);
    onChangeDays(renumberPlanDays(next));
  }

  function handleUpdateDayField(
    tempId: string,
    field: 'devotional_title' | 'devotional_text' | 'memory_verse',
    value: string
  ) {
    onChangeDays(
      days.map((day) => (day.tempId === tempId ? { ...day, [field]: value } : day))
    );
  }

  function handleAddPortion(dayTempId: string) {
    onChangeDays(
      days.map((day) => {
        if (day.tempId !== dayTempId) return day;
        return {
          ...day,
          portions: [...day.portions, createDefaultPortion(day)],
        };
      })
    );
  }

  function handleRemovePortion(dayTempId: string, portionTempId: string) {
    onChangeDays(
      days.map((day) => {
        if (day.tempId !== dayTempId) return day;
        return {
          ...day,
          portions: day.portions.filter((p) => p.tempId !== portionTempId),
        };
      })
    );
  }

  function handleUpdatePortion(
    dayTempId: string,
    portionTempId: string,
    updater: (portion: PlanPortionDraft) => PlanPortionDraft
  ) {
    onChangeDays(
      days.map((day) => {
        if (day.tempId !== dayTempId) return day;
        return {
          ...day,
          portions: day.portions.map((portion) =>
            portion.tempId === portionTempId ? updater(portion) : portion
          ),
        };
      })
    );
  }

  function handleToggleVerseInputs(dayTempId: string, portion: PlanPortionDraft) {
    const hasVerses =
      portion.start_verse !== null ||
      portion.end_verse !== null ||
      verseEnabledPortionIds.has(portion.tempId);

    if (hasVerses) {
      setVerseEnabledPortionIds((prev) => {
        const next = new Set(prev);
        next.delete(portion.tempId);
        return next;
      });
      handleUpdatePortion(dayTempId, portion.tempId, (curr) => ({
        ...curr,
        start_verse: null,
        end_verse: null,
      }));
    } else {
      setVerseEnabledPortionIds((prev) => {
        const next = new Set(prev);
        next.add(portion.tempId);
        return next;
      });
      handleUpdatePortion(dayTempId, portion.tempId, (curr) => ({
        ...curr,
        end_chapter: curr.start_chapter,
        start_verse: 1,
        end_verse: null,
      }));
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Programación de Días y Porciones ({days.length})</h2>
          <p className="muted">
            Cada día puede incluir una o varias porciones bíblicas y un devocional guiado opcional.
          </p>
        </div>

        <div className="row-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenGenerator}
            disabled={disabled}
          >
            Generador asistido
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenImport}
            disabled={disabled}
          >
            Importar CSV / JSON
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleAddDay}
            disabled={disabled}
          >
            + Agregar día
          </button>
          {days.length > 0 ? (
            <button
              type="button"
              className="btn btn-ghost-danger btn-sm"
              onClick={() => setConfirmClearOpen(true)}
              disabled={disabled}
            >
              Vaciar
            </button>
          ) : null}
        </div>
      </div>

      {days.length === 0 ? (
        <div className="empty-state mt-md">
          <strong>Este plan todavía no tiene días configurados.</strong> Usa el{' '}
          <strong>Generador asistido</strong> para repartir automáticamente un libro o rango
          bíblico, importa desde <strong>CSV / JSON</strong> o pulsa{' '}
          <strong>+ Agregar día</strong> para construirlo manualmente.
        </div>
      ) : (
        <>
          {/* Barra de búsqueda y paginación */}
          <search className="toolbar" aria-label="Filtrar días del plan">
            <label htmlFor={searchInputId} className="visually-hidden">
              Filtrar por número de día, libro o título devocional
            </label>
            <input
              id={searchInputId}
              type="search"
              className="search-input"
              enterKeyHint="search"
              placeholder="Filtrar por número de día, libro o título..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />

            {totalPages > 1 ? (
              <nav className="cms-pagination" aria-label="Paginación superior de días">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                >
                  <span aria-hidden="true">←</span> Anterior
                </button>
                <span className="muted text-sm tabular-nums">
                  Página <strong>{safePage}</strong> de {totalPages} ({filteredDays.length} días)
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                >
                  Siguiente <span aria-hidden="true">→</span>
                </button>
              </nav>
            ) : null}
          </search>

          {filteredDays.length === 0 ? (
            <div className="empty-state">
              No se encontraron días que coincidan con “{searchTerm}”.
            </div>
          ) : (
            <div className="cms-days-list">
              {visibleDays.map((day, visibleIdx) => {
                const realIdx = dayIndexByTempId.get(day.tempId) ?? -1;
                const hasDevotionalContent = Boolean(
                  day.devotional_title.trim() ||
                    day.devotional_text.trim() ||
                    day.memory_verse.trim()
                );
                const isDevotionalOpen =
                  devotionalOpenOverrides[day.tempId] ?? hasDevotionalContent;
                const isHighlighted = highlightedDayNumber === day.day_number;

                const daySummaryText =
                  day.portions.length > 0
                    ? day.portions.map((p) => formatPlanPortionLabel(p)).join(' • ')
                    : 'Sin porciones asignadas';

                const devoPanelId = `devo-panel-${day.tempId}`;
                const devoTitleId = `devo-title-${day.tempId}`;
                const devoVerseId = `devo-verse-${day.tempId}`;
                const devoTextId = `devo-text-${day.tempId}`;

                return (
                  <article
                    key={day.tempId}
                    data-plan-day-number={day.day_number}
                    className={`cms-day-card ${visibleIdx >= 4 ? 'cms-day-card-deferred' : ''} ${
                      isHighlighted ? 'highlighted' : ''
                    } ${day.portions.length === 0 ? 'has-warning' : ''}`}
                  >
                    <div className="cms-day-header">
                      <div className="cms-day-title-group">
                        <span className="cms-day-badge tabular-nums">Día {day.day_number}</span>
                        <span className="cms-day-summary">{daySummaryText}</span>
                      </div>

                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-expanded={isDevotionalOpen}
                          aria-controls={devoPanelId}
                          onClick={() => toggleDevotional(day.tempId, isDevotionalOpen)}
                          disabled={disabled}
                        >
                          {isDevotionalOpen ? 'Ocultar devocional' : '+ Devocional'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleMoveDay(day.tempId, -1)}
                          disabled={disabled || realIdx <= 0}
                          aria-label={`Mover Día ${day.day_number} arriba`}
                        >
                          <span aria-hidden="true">↑</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleMoveDay(day.tempId, 1)}
                          disabled={disabled || realIdx >= days.length - 1}
                          aria-label={`Mover Día ${day.day_number} abajo`}
                        >
                          <span aria-hidden="true">↓</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-label={`Duplicar Día ${day.day_number}`}
                          onClick={() => handleDuplicateDay(day.tempId)}
                          disabled={disabled}
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost-danger btn-sm"
                          aria-label={`Quitar Día ${day.day_number}`}
                          onClick={() => handleDeleteDay(day.tempId)}
                          disabled={disabled}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>

                    {/* Lista de porciones del día */}
                    <div className="cms-portions-list">
                      {day.portions.length === 0 ? (
                        <div className="cms-empty-portion">
                          Este día no tiene pasajes. Añade al menos una porción bíblica.
                        </div>
                      ) : (
                        day.portions.map((portion, pIdx) => {
                          const book = BIBLE_BOOK_MAP.get(portion.book_code);
                          const maxChapters = book?.chapters ?? 150;
                          const isSingleChapter = portion.start_chapter === portion.end_chapter;
                          const showVerses =
                            isSingleChapter &&
                            (portion.start_verse !== null ||
                              portion.end_verse !== null ||
                              verseEnabledPortionIds.has(portion.tempId));
                          const maxVerses =
                            getChapterVerseCount(portion.book_code, portion.start_chapter) ??
                            MAX_BIBLE_CHAPTER_VERSES;
                          const startChapterOptions = buildNumberRange(1, maxChapters);
                          const endChapterOptions = buildNumberRange(
                            portion.start_chapter,
                            maxChapters
                          );
                          const startVerseValue = portion.start_verse ?? 1;
                          const startVerseOptions = showVerses
                            ? buildNumberRange(1, maxVerses)
                            : [];
                          const endVerseOptions = showVerses
                            ? buildNumberRange(startVerseValue + 1, maxVerses)
                            : [];

                          const bookFieldId = `book-${portion.tempId}`;
                          const startChFieldId = `start-ch-${portion.tempId}`;
                          const endChFieldId = `end-ch-${portion.tempId}`;
                          const startVFieldId = `start-v-${portion.tempId}`;
                          const endVFieldId = `end-v-${portion.tempId}`;

                          return (
                            <div key={portion.tempId} className="cms-portion-row">
                              <div className="cms-portion-field cms-portion-book">
                                <label htmlFor={bookFieldId}>Libro</label>
                                <select
                                  id={bookFieldId}
                                  value={portion.book_code}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    const nextCode = e.target.value;
                                    const nextBook = BIBLE_BOOK_MAP.get(nextCode);
                                    const nextMax = nextBook?.chapters ?? 1;
                                    disableVerseSelector(portion.tempId);
                                    handleUpdatePortion(day.tempId, portion.tempId, (curr) => {
                                      const clampedStart = Math.min(curr.start_chapter, nextMax);
                                      const clampedEnd = Math.max(
                                        clampedStart,
                                        Math.min(curr.end_chapter, nextMax)
                                      );
                                      return {
                                        ...curr,
                                        book_code: nextCode,
                                        start_chapter: clampedStart,
                                        end_chapter: clampedEnd,
                                        start_verse: null,
                                        end_verse: null,
                                      };
                                    });
                                  }}
                                >
                                  {STATIC_BOOK_OPTGROUPS}
                                </select>
                              </div>

                              <div className="cms-portion-field cms-portion-select-sm">
                                <label htmlFor={startChFieldId}>Cap. inicio</label>
                                <select
                                  id={startChFieldId}
                                  value={portion.start_chapter}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    const val = Number.parseInt(e.target.value, 10) || 1;
                                    const nextMaxV =
                                      getChapterVerseCount(portion.book_code, val) ?? 176;
                                    handleUpdatePortion(day.tempId, portion.tempId, (curr) => {
                                      const nextEnd = Math.max(val, curr.end_chapter);
                                      const single = val === nextEnd;
                                      const nextStartV =
                                        single && curr.start_verse !== null
                                          ? Math.min(curr.start_verse, nextMaxV)
                                          : null;
                                      const nextEndV =
                                        single &&
                                        nextStartV !== null &&
                                        curr.end_verse !== null &&
                                        curr.end_verse > nextStartV
                                          ? Math.min(curr.end_verse, nextMaxV)
                                          : null;
                                      return {
                                        ...curr,
                                        start_chapter: val,
                                        end_chapter: nextEnd,
                                        start_verse: nextStartV,
                                        end_verse: nextEndV === nextStartV ? null : nextEndV,
                                      };
                                    });
                                  }}
                                >
                                  {startChapterOptions.map((ch) => (
                                    <option key={ch} value={ch}>
                                      Cap. {ch}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="cms-portion-field cms-portion-select-sm">
                                <label htmlFor={endChFieldId}>Cap. fin</label>
                                <select
                                  id={endChFieldId}
                                  value={portion.end_chapter}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    const val =
                                      Number.parseInt(e.target.value, 10) || portion.start_chapter;
                                    if (val !== portion.start_chapter) {
                                      disableVerseSelector(portion.tempId);
                                    }
                                    handleUpdatePortion(day.tempId, portion.tempId, (curr) => {
                                      const single = curr.start_chapter === val;
                                      return {
                                        ...curr,
                                        end_chapter: val,
                                        start_verse: single ? curr.start_verse : null,
                                        end_verse: single ? curr.end_verse : null,
                                      };
                                    });
                                  }}
                                >
                                  {endChapterOptions.map((ch) => (
                                    <option key={ch} value={ch}>
                                      Cap. {ch}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {showVerses ? (
                                <>
                                  <div className="cms-portion-field cms-portion-select-sm">
                                    <label htmlFor={startVFieldId}>v. inicio</label>
                                    <select
                                      id={startVFieldId}
                                      value={startVerseValue}
                                      disabled={disabled}
                                      onChange={(e) => {
                                        const val = Number.parseInt(e.target.value, 10) || 1;
                                        handleUpdatePortion(day.tempId, portion.tempId, (curr) => ({
                                          ...curr,
                                          start_verse: val,
                                          end_verse:
                                            curr.end_verse !== null && curr.end_verse > val
                                              ? curr.end_verse
                                              : null,
                                        }));
                                      }}
                                    >
                                      {startVerseOptions.map((v) => (
                                        <option key={v} value={v}>
                                          v. {v}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="cms-portion-field cms-portion-select-md">
                                    <label htmlFor={endVFieldId}>v. fin (opc.)</label>
                                    <select
                                      id={endVFieldId}
                                      value={portion.end_verse ?? ''}
                                      disabled={disabled}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const val = raw ? Number.parseInt(raw, 10) : null;
                                        handleUpdatePortion(day.tempId, portion.tempId, (curr) => ({
                                          ...curr,
                                          end_verse:
                                            val !== null && val > (curr.start_verse ?? 1)
                                              ? val
                                              : null,
                                        }));
                                      }}
                                    >
                                      <option value="">Solo v. {startVerseValue}</option>
                                      {endVerseOptions.map((v) => (
                                        <option key={v} value={v}>
                                          hasta v. {v}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </>
                              ) : null}

                              <div className="cms-portion-actions">
                                {isSingleChapter ? (
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${
                                      showVerses ? 'btn-secondary' : 'btn-ghost'
                                    }`}
                                    aria-pressed={showVerses}
                                    onClick={() => handleToggleVerseInputs(day.tempId, portion)}
                                    disabled={disabled}
                                  >
                                    {showVerses ? 'Cap. completo' : ':Versículos'}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="btn btn-ghost-danger btn-sm"
                                  onClick={() => handleRemovePortion(day.tempId, portion.tempId)}
                                  disabled={disabled}
                                  aria-label={`Quitar porción ${pIdx + 1} del Día ${day.day_number}`}
                                >
                                  <span aria-hidden="true">✕</span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}

                      <div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleAddPortion(day.tempId)}
                          disabled={disabled}
                        >
                          + Añadir porción a Día {day.day_number}
                        </button>
                      </div>
                    </div>

                    {/* Campos devocionales opcionales */}
                    {isDevotionalOpen ? (
                      <div id={devoPanelId} className="cms-devotional-grid">
                        <div className="field">
                          <label htmlFor={devoTitleId}>Título devocional (opcional)</label>
                          <input
                            id={devoTitleId}
                            type="text"
                            placeholder={`Ej. Día ${day.day_number} — ${daySummaryText}`}
                            value={day.devotional_title}
                            onChange={(e) =>
                              handleUpdateDayField(day.tempId, 'devotional_title', e.target.value)
                            }
                            maxLength={140}
                            disabled={disabled}
                          />
                        </div>

                        <div className="field">
                          <label htmlFor={devoVerseId}>
                            Versículo clave / para memorizar (opcional)
                          </label>
                          <input
                            id={devoVerseId}
                            type="text"
                            placeholder="Ej. Proverbios 3:5-6 — Confía en Jehová de todo tu corazón..."
                            value={day.memory_verse}
                            onChange={(e) =>
                              handleUpdateDayField(day.tempId, 'memory_verse', e.target.value)
                            }
                            maxLength={240}
                            disabled={disabled}
                          />
                        </div>

                        <div className="field cms-devotional-full">
                          <label htmlFor={devoTextId}>
                            Reflexión o guía pastoral del día (opcional)
                          </label>
                          <textarea
                            id={devoTextId}
                            rows={2}
                            placeholder="Breve introducción, pregunta de meditación o enfoque de oración para el lector..."
                            value={day.devotional_text}
                            onChange={(e) =>
                              handleUpdateDayField(day.tempId, 'devotional_text', e.target.value)
                            }
                            maxLength={1200}
                            disabled={disabled}
                          />
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 ? (
            <nav
              className="cms-pagination mt-md justify-end"
              aria-label="Paginación inferior de días"
            >
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                <span aria-hidden="true">←</span> Anterior
              </button>
              <span className="muted text-sm tabular-nums">
                Página <strong>{safePage}</strong> de {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                Siguiente <span aria-hidden="true">→</span>
              </button>
            </nav>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title="Vaciar días del plan"
        message={`¿Vaciar los ${days.length} días configurados actualmente?`}
        detail="Podrás generar o importar nuevos días antes de guardar los cambios."
        confirmLabel="Vaciar días"
        destructive
        onConfirm={handleConfirmClearAllDays}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </section>
  );
}
