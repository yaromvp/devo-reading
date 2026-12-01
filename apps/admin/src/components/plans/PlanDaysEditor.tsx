import { useEffect, useMemo, useState } from 'react';
import {
  BIBLE_BOOKS,
  BIBLE_BOOK_MAP,
  createPlanTempId,
  formatPlanPortionLabel,
  getChapterVerseCount,
  normalizeSearchText,
  renumberPlanDays,
  type PlanDayDraft,
  type PlanPortionDraft,
} from '@reading-devo/shared';

const DAYS_PER_PAGE = 25;

const AT_BOOKS = BIBLE_BOOKS.filter((book) => book.testament === 'AT');
const NT_BOOKS = BIBLE_BOOKS.filter((book) => book.testament === 'NT');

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
  disabled = false,
  onChangeDays,
  onOpenGenerator,
  onOpenImport,
}: PlanDaysEditorProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [expandedDevotionalIds, setExpandedDevotionalIds] = useState<Set<string>>(() => new Set());
  const [verseEnabledPortionIds, setVerseEnabledPortionIds] = useState<Set<string>>(() => new Set());

  const filteredDays = useMemo(() => {
    const query = normalizeSearchText(searchTerm);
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
  }, [days, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredDays.length / DAYS_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  // Al saltar a un día desde el panel de validación, ir a su página
  useEffect(() => {
    if (highlightedDayNumber === null) return;
    setSearchTerm('');
    const targetIdx = days.findIndex((d) => d.day_number === highlightedDayNumber);
    if (targetIdx >= 0) {
      setPage(Math.floor(targetIdx / DAYS_PER_PAGE) + 1);
    }
  }, [days, highlightedDayNumber]);

  const visibleDays = useMemo(() => {
    const start = (safePage - 1) * DAYS_PER_PAGE;
    return filteredDays.slice(start, start + DAYS_PER_PAGE);
  }, [filteredDays, safePage]);

  function toggleDevotional(tempId: string) {
    setExpandedDevotionalIds((prev) => {
      const next = new Set(prev);
      if (next.has(tempId)) {
        next.delete(tempId);
      } else {
        next.add(tempId);
      }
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

  function handleClearAllDays() {
    if (days.length === 0) return;
    const confirmed = window.confirm(
      `¿Vaciar los ${days.length} días configurados actualmente? Podrás generar o importar nuevos días antes de guardar.`
    );
    if (!confirmed) return;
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
    <div className="card">
      <div className="card-header">
        <div>
          <h3>Programación de Días y Porciones ({days.length})</h3>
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
              onClick={handleClearAllDays}
              disabled={disabled}
            >
              Vaciar
            </button>
          ) : null}
        </div>
      </div>

      {days.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 16 }}>
          <strong>Este plan todavía no tiene días configurados.</strong> Usa el{' '}
          <strong>Generador asistido</strong> para repartir automáticamente un libro o rango
          bíblico, importa desde <strong>CSV / JSON</strong> o pulsa{' '}
          <strong>+ Agregar día</strong> para construirlo manualmente.
        </div>
      ) : (
        <>
          {/* Barra de búsqueda y paginación */}
          <div className="toolbar">
            <input
              type="search"
              className="search-input"
              placeholder="Filtrar por número de día, libro o título..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />

            {totalPages > 1 ? (
              <div className="cms-pagination">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                >
                  ← Anterior
                </button>
                <span className="muted" style={{ fontSize: 13 }}>
                  Página <strong>{safePage}</strong> de {totalPages} ({filteredDays.length} días)
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                >
                  Siguiente →
                </button>
              </div>
            ) : null}
          </div>

          {filteredDays.length === 0 ? (
            <div className="empty-state">
              No se encontraron días que coincidan con “{searchTerm}”.
            </div>
          ) : (
            <div className="cms-days-list">
              {visibleDays.map((day) => {
                const realIdx = days.findIndex((d) => d.tempId === day.tempId);
                const hasDevotionalContent = Boolean(
                  day.devotional_title.trim() ||
                    day.devotional_text.trim() ||
                    day.memory_verse.trim()
                );
                const isDevotionalOpen =
                  expandedDevotionalIds.has(day.tempId) || hasDevotionalContent;
                const isHighlighted = highlightedDayNumber === day.day_number;

                const daySummaryText =
                  day.portions.length > 0
                    ? day.portions.map((p) => formatPlanPortionLabel(p)).join(' • ')
                    : 'Sin porciones asignadas';

                return (
                  <div
                    key={day.tempId}
                    className={`cms-day-card ${isHighlighted ? 'highlighted' : ''} ${
                      day.portions.length === 0 ? 'has-warning' : ''
                    }`}
                  >
                    <div className="cms-day-header">
                      <div className="cms-day-title-group">
                        <span className="cms-day-badge">Día {day.day_number}</span>
                        <span className="cms-day-summary">{daySummaryText}</span>
                      </div>

                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => toggleDevotional(day.tempId)}
                          disabled={disabled}
                        >
                          {isDevotionalOpen ? 'Ocultar devocional' : '+ Devocional'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleMoveDay(day.tempId, -1)}
                          disabled={disabled || realIdx <= 0}
                          title="Mover día arriba"
                          aria-label={`Mover Día ${day.day_number} arriba`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleMoveDay(day.tempId, 1)}
                          disabled={disabled || realIdx >= days.length - 1}
                          title="Mover día abajo"
                          aria-label={`Mover Día ${day.day_number} abajo`}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleDuplicateDay(day.tempId)}
                          disabled={disabled}
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost-danger btn-sm"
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
                        day.portions.map((portion) => {
                          const book = BIBLE_BOOK_MAP.get(portion.book_code);
                          const maxChapters = book?.chapters ?? 150;
                          const isSingleChapter = portion.start_chapter === portion.end_chapter;
                          const showVerses =
                            isSingleChapter &&
                            (portion.start_verse !== null ||
                              portion.end_verse !== null ||
                              verseEnabledPortionIds.has(portion.tempId));
                          const maxVerses =
                            getChapterVerseCount(portion.book_code, portion.start_chapter) ?? 176;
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

                          return (
                            <div key={portion.tempId} className="cms-portion-row">
                              <div className="cms-portion-field cms-portion-book">
                                <label>Libro</label>
                                <select
                                  value={portion.book_code}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    const nextCode = e.target.value;
                                    const nextBook = BIBLE_BOOK_MAP.get(nextCode);
                                    const nextMax = nextBook?.chapters ?? 1;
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
                                </select>
                              </div>

                              <div className="cms-portion-field cms-portion-select-sm">
                                <label>Cap. inicio</label>
                                <select
                                  aria-label="Capítulo inicial"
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
                                <label>Cap. fin</label>
                                <select
                                  aria-label="Capítulo final"
                                  value={portion.end_chapter}
                                  disabled={disabled}
                                  onChange={(e) => {
                                    const val =
                                      Number.parseInt(e.target.value, 10) || portion.start_chapter;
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
                                    <label>v. inicio</label>
                                    <select
                                      aria-label="Versículo inicial"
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
                                    <label>v. fin (opc.)</label>
                                    <select
                                      aria-label="Versículo final"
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
                                    onClick={() => handleToggleVerseInputs(day.tempId, portion)}
                                    disabled={disabled}
                                    title="Especificar rango de versículos opcional"
                                  >
                                    {showVerses ? 'Cap. completo' : ':Versículos'}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="btn btn-ghost-danger btn-sm"
                                  onClick={() => handleRemovePortion(day.tempId, portion.tempId)}
                                  disabled={disabled}
                                  title="Quitar porción"
                                >
                                  ✕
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
                      <div className="cms-devotional-grid">
                        <div className="field">
                          <label>Título devocional (opcional)</label>
                          <input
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
                          <label>Versículo clave / para memorizar (opcional)</label>
                          <input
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
                          <label>Reflexión o guía pastoral del día (opcional)</label>
                          <textarea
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
                  </div>
                );
              })}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="cms-pagination" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                ← Anterior
              </button>
              <span className="muted" style={{ fontSize: 13 }}>
                Página <strong>{safePage}</strong> de {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                Siguiente →
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
