import { useEffect, useId, useMemo, useState } from 'react';
import {
  BIBLE_BOOKS,
  BIBLE_BOOK_MAP,
  PLAN_GENERATOR_PRESETS,
  formatPlanPortionLabel,
  generatePlanDaysFromSelection,
  type PlanDayDraft,
  type PlanGeneratorApplyMode,
  type PlanGeneratorDistributionMode,
  type PlanGeneratorPresetId,
  type PlanGeneratorScope,
} from '@reading-devo/shared';
import { ModalDialog } from '../ui/ModalDialog';

interface PlanGeneratorModalProps {
  open: boolean;
  existingDaysCount: number;
  enrolledUsersCount: number;
  onClose: () => void;
  onApply: (generatedDays: PlanDayDraft[], applyMode: PlanGeneratorApplyMode) => void;
}

type ScopeTab = 'preset' | 'single_book' | 'book_range';

function clampInt(raw: string, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}

function countChaptersInSelection(scope: PlanGeneratorScope): number {
  if (scope.kind === 'single_book') {
    const book = BIBLE_BOOK_MAP.get(scope.bookCode);
    if (!book) return 0;
    const rawStart = Math.floor(scope.startChapter);
    const rawEnd = Math.floor(scope.endChapter);
    const from = Math.max(1, Math.min(book.chapters, Math.min(rawStart, rawEnd)));
    const to = Math.max(from, Math.min(book.chapters, Math.max(rawStart, rawEnd)));
    return to - from + 1;
  }

  let startBookCode: string;
  let endBookCode: string;

  if (scope.kind === 'preset') {
    const preset = PLAN_GENERATOR_PRESETS.find((item) => item.id === scope.presetId);
    if (!preset) return 0;
    startBookCode = preset.startBookCode;
    endBookCode = preset.endBookCode;
  } else {
    startBookCode = scope.startBookCode;
    endBookCode = scope.endBookCode;
  }

  const startBook = BIBLE_BOOK_MAP.get(startBookCode);
  const endBook = BIBLE_BOOK_MAP.get(endBookCode);
  if (!startBook || !endBook) return 0;

  const fromIdx = Math.min(startBook.order - 1, endBook.order - 1);
  const toIdx = Math.max(startBook.order - 1, endBook.order - 1);
  let sum = 0;
  for (let i = fromIdx; i <= toIdx; i++) {
    sum += BIBLE_BOOKS[i].chapters;
  }
  return sum;
}

export function PlanGeneratorModal({
  open,
  existingDaysCount,
  enrolledUsersCount,
  onClose,
  onApply,
}: PlanGeneratorModalProps) {
  const titleId = useId();
  const singleBookId = useId();
  const startChId = useId();
  const endChId = useId();
  const fromBookId = useId();
  const toBookId = useId();
  const targetDaysId = useId();
  const chPerDayId = useId();
  const autoTitleCheckboxId = useId();
  const titleTemplateId = useId();
  const titleTemplateHintId = useId();

  const [scopeTab, setScopeTab] = useState<ScopeTab>('preset');
  const [presetId, setPresetId] = useState<PlanGeneratorPresetId>('proverbs');

  const [singleBookCode, setSingleBookCode] = useState('PSA');
  const [startChapter, setStartChapter] = useState(1);
  const [endChapter, setEndChapter] = useState(30);

  const [startBookCode, setStartBookCode] = useState('MAT');
  const [endBookCode, setEndBookCode] = useState('JHN');

  const [distributionMode, setDistributionMode] =
    useState<PlanGeneratorDistributionMode>('by_days');
  const [targetDaysInput, setTargetDaysInput] = useState('31');
  const [chaptersPerDayInput, setChaptersPerDayInput] = useState('2');

  const [autoDevotionalTitle, setAutoDevotionalTitle] = useState(true);
  const [titleTemplate, setTitleTemplate] = useState('Día {day} — {portions}');
  const [applyMode, setApplyMode] = useState<PlanGeneratorApplyMode>('replace');

  const selectedSingleBook = BIBLE_BOOK_MAP.get(singleBookCode) ?? BIBLE_BOOKS[0];

  const scope = useMemo<PlanGeneratorScope>(() => {
    if (scopeTab === 'preset') {
      return { kind: 'preset', presetId };
    }
    if (scopeTab === 'single_book') {
      return {
        kind: 'single_book',
        bookCode: singleBookCode,
        startChapter,
        endChapter,
      };
    }
    return {
      kind: 'book_range',
      startBookCode,
      endBookCode,
    };
  }, [endBookCode, endChapter, presetId, scopeTab, singleBookCode, startBookCode, startChapter]);

  const totalChapters = useMemo(() => {
    if (!open) return 0;
    return countChaptersInSelection(scope);
  }, [open, scope]);

  const maxTargetDays = Math.max(1, totalChapters);
  const targetDays = clampInt(targetDaysInput, 1, maxTargetDays);
  const chaptersPerDay = clampInt(chaptersPerDayInput, 1, 30);

  // Ajusta `targetDays` si el alcance elegido ahora tiene menos capítulos
  useEffect(() => {
    if (!open || totalChapters <= 0) return;
    setTargetDaysInput((prev) => {
      if (prev.trim() === '') return prev;
      const parsed = Number.parseInt(prev, 10);
      if (Number.isFinite(parsed) && parsed > totalChapters) {
        return String(totalChapters);
      }
      return prev;
    });
  }, [open, totalChapters]);

  const previewDays = useMemo(() => {
    if (!open) return [];
    return generatePlanDaysFromSelection({
      scope,
      distributionMode,
      targetDays,
      chaptersPerDay,
      devotionalTitleTemplate: autoDevotionalTitle ? titleTemplate : '',
    });
  }, [autoDevotionalTitle, chaptersPerDay, distributionMode, open, scope, targetDays, titleTemplate]);

  function handleSelectPreset(nextId: PlanGeneratorPresetId) {
    setPresetId(nextId);
    const preset = PLAN_GENERATOR_PRESETS.find((item) => item.id === nextId);
    if (preset) {
      setTargetDaysInput(String(preset.suggestedDays));
    }
  }

  function handleSelectSingleBook(nextCode: string) {
    setSingleBookCode(nextCode);
    const book = BIBLE_BOOK_MAP.get(nextCode);
    if (book) {
      setStartChapter(1);
      setEndChapter(book.chapters);
      setTargetDaysInput(String(Math.min(book.chapters, 30)));
    }
  }

  function handleConfirmApply() {
    setTargetDaysInput(String(targetDays));
    setChaptersPerDayInput(String(chaptersPerDay));
    if (previewDays.length === 0) return;
    onApply(previewDays, existingDaysCount > 0 ? applyMode : 'replace');
    onClose();
  }

  const avgChapters =
    previewDays.length > 0 ? (totalChapters / previewDays.length).toFixed(1) : '0';

  return (
    <ModalDialog open={open} titleId={titleId} onClose={onClose} size="wide">
      <div className="modal-header">
        <div>
          <h2 id={titleId}>Generador asistido de porciones</h2>
          <p className="muted">
            Selecciona un libro, rango canónico o sección bíblica y repártelo automáticamente en
            días equilibrados.
          </p>
        </div>
        <button
          type="button"
          className="icon-close"
          onClick={onClose}
          aria-label="Cerrar generador asistido"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div className="member-detail-scroll">
        {/* Paso 1: Alcance bíblico */}
        <fieldset className="cms-gen-section fieldset-reset">
          <legend className="detail-section-label">1. Selecciona el alcance bíblico</legend>

          <div className="segmented mt-xs" role="group" aria-label="Tipo de alcance bíblico">
            <button
              type="button"
              className={`seg-btn ${scopeTab === 'preset' ? 'active' : ''}`}
              aria-pressed={scopeTab === 'preset'}
              onClick={() => setScopeTab('preset')}
            >
              Atajos rápidos
            </button>
            <button
              type="button"
              className={`seg-btn ${scopeTab === 'single_book' ? 'active' : ''}`}
              aria-pressed={scopeTab === 'single_book'}
              onClick={() => setScopeTab('single_book')}
            >
              Un libro / rango de capítulos
            </button>
            <button
              type="button"
              className={`seg-btn ${scopeTab === 'book_range' ? 'active' : ''}`}
              aria-pressed={scopeTab === 'book_range'}
              onClick={() => setScopeTab('book_range')}
            >
              Rango de libros
            </button>
          </div>

          {scopeTab === 'preset' ? (
            <div className="cms-preset-grid">
              {PLAN_GENERATOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`cms-preset-card ${presetId === preset.id ? 'active' : ''}`}
                  aria-pressed={presetId === preset.id}
                  onClick={() => handleSelectPreset(preset.id)}
                >
                  <strong>{preset.label}</strong>
                  <span>{preset.description}</span>
                </button>
              ))}
            </div>
          ) : scopeTab === 'single_book' ? (
            <div className="cms-form-row mt-sm">
              <div className="field flex-2">
                <label htmlFor={singleBookId}>Libro</label>
                <select
                  id={singleBookId}
                  name="singleBookCode"
                  value={singleBookCode}
                  onChange={(e) => handleSelectSingleBook(e.target.value)}
                >
                  {BIBLE_BOOKS.map((book) => (
                    <option key={book.code} value={book.code}>
                      {book.name} ({book.chapters} capítulos)
                    </option>
                  ))}
                </select>
              </div>

              <div className="field flex-1">
                <label htmlFor={startChId}>Desde capítulo</label>
                <select
                  id={startChId}
                  name="startChapter"
                  value={startChapter}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10) || 1;
                    setStartChapter(val);
                    if (endChapter < val) setEndChapter(val);
                  }}
                >
                  {Array.from({ length: selectedSingleBook.chapters }, (_, i) => i + 1).map(
                    (ch) => (
                      <option key={ch} value={ch}>
                        Capítulo {ch}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="field flex-1">
                <label htmlFor={endChId}>Hasta capítulo</label>
                <select
                  id={endChId}
                  name="endChapter"
                  value={endChapter}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10) || startChapter;
                    setEndChapter(val);
                  }}
                >
                  {Array.from(
                    { length: selectedSingleBook.chapters - startChapter + 1 },
                    (_, i) => startChapter + i
                  ).map((ch) => (
                    <option key={ch} value={ch}>
                      Capítulo {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="cms-form-row mt-sm">
              <div className="field flex-1">
                <label htmlFor={fromBookId}>Desde el libro</label>
                <select
                  id={fromBookId}
                  name="startBookCode"
                  value={startBookCode}
                  onChange={(e) => setStartBookCode(e.target.value)}
                >
                  {BIBLE_BOOKS.map((book) => (
                    <option key={book.code} value={book.code}>
                      {book.order}. {book.name} ({book.chapters} cap.)
                    </option>
                  ))}
                </select>
              </div>

              <div className="field flex-1">
                <label htmlFor={toBookId}>Hasta el libro</label>
                <select
                  id={toBookId}
                  name="endBookCode"
                  value={endBookCode}
                  onChange={(e) => setEndBookCode(e.target.value)}
                >
                  {BIBLE_BOOKS.map((book) => (
                    <option key={book.code} value={book.code}>
                      {book.order}. {book.name} ({book.chapters} cap.)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </fieldset>

        {/* Paso 2: Estrategia de reparto */}
        <fieldset className="cms-gen-section fieldset-reset">
          <legend className="detail-section-label">2. Estrategia de distribución</legend>

          <div className="cms-form-row mt-xs align-end">
            <div className="field flex-1">
              <span className="field-label-text">Modo de reparto</span>
              <div className="segmented" role="group" aria-label="Modo de reparto">
                <button
                  type="button"
                  className={`seg-btn ${distributionMode === 'by_days' ? 'active' : ''}`}
                  aria-pressed={distributionMode === 'by_days'}
                  onClick={() => setDistributionMode('by_days')}
                >
                  Repartir en N días
                </button>
                <button
                  type="button"
                  className={`seg-btn ${
                    distributionMode === 'by_chapters_per_day' ? 'active' : ''
                  }`}
                  aria-pressed={distributionMode === 'by_chapters_per_day'}
                  onClick={() => setDistributionMode('by_chapters_per_day')}
                >
                  K capítulos por día
                </button>
              </div>
            </div>

            {distributionMode === 'by_days' ? (
              <div className="field field-w-200">
                <label htmlFor={targetDaysId}>Duración objetivo (días)</label>
                <input
                  id={targetDaysId}
                  name="targetDays"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={maxTargetDays}
                  value={targetDaysInput}
                  onChange={(e) => setTargetDaysInput(e.target.value)}
                  onBlur={() => setTargetDaysInput(String(targetDays))}
                />
              </div>
            ) : (
              <div className="field field-w-200">
                <label htmlFor={chPerDayId}>Capítulos por día</label>
                <input
                  id={chPerDayId}
                  name="chaptersPerDay"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={30}
                  value={chaptersPerDayInput}
                  onChange={(e) => setChaptersPerDayInput(e.target.value)}
                  onBlur={() => setChaptersPerDayInput(String(chaptersPerDay))}
                />
              </div>
            )}
          </div>

          <div className="cms-form-row mt-sm align-center">
            <label htmlFor={autoTitleCheckboxId} className="cms-checkbox-label">
              <input
                id={autoTitleCheckboxId}
                type="checkbox"
                checked={autoDevotionalTitle}
                onChange={(e) => setAutoDevotionalTitle(e.target.checked)}
              />
              <span>Autocompletar título devocional de cada día</span>
            </label>

            {autoDevotionalTitle ? (
              <div className="field flex-1">
                <label htmlFor={titleTemplateId} className="visually-hidden">
                  Plantilla de título devocional
                </label>
                <span id={titleTemplateHintId} className="field-hint">
                  Variables disponibles: <code>{'{day}'}</code> y <code>{'{portions}'}</code>
                </span>
                <input
                  id={titleTemplateId}
                  name="titleTemplate"
                  type="text"
                  value={titleTemplate}
                  aria-describedby={titleTemplateHintId}
                  onChange={(e) => setTitleTemplate(e.target.value)}
                  placeholder="Ej. Día {day} — {portions}"
                />
              </div>
            ) : null}
          </div>
        </fieldset>

        {/* Paso 3: Modo de aplicación (solo si ya hay días) */}
        {existingDaysCount > 0 ? (
          <fieldset className="cms-gen-section fieldset-reset">
            <legend className="detail-section-label">
              3. Cómo aplicar sobre los {existingDaysCount} días actuales
            </legend>
            <div className="cms-radio-row">
              <label className="cms-radio-card">
                <input
                  type="radio"
                  name="gen-apply-mode"
                  value="replace"
                  checked={applyMode === 'replace'}
                  onChange={() => setApplyMode('replace')}
                />
                <div>
                  <strong>Reemplazar días existentes</strong>
                  <div className="table-sub">Sustituye toda la programación actual</div>
                </div>
              </label>

              <label className="cms-radio-card">
                <input
                  type="radio"
                  name="gen-apply-mode"
                  value="append"
                  checked={applyMode === 'append'}
                  onChange={() => setApplyMode('append')}
                />
                <div>
                  <strong>Agregar al final</strong>
                  <div className="table-sub">Continúa desde el Día {existingDaysCount + 1}</div>
                </div>
              </label>

              <label className="cms-radio-card">
                <input
                  type="radio"
                  name="gen-apply-mode"
                  value="combine_parallel"
                  checked={applyMode === 'combine_parallel'}
                  onChange={() => setApplyMode('combine_parallel')}
                />
                <div>
                  <strong>Combinar en paralelo</strong>
                  <div className="table-sub">Añade como lectura paralela en Día 1..N</div>
                </div>
              </label>
            </div>

            {applyMode === 'replace' && enrolledUsersCount > 0 ? (
              <div className="cms-warning-box mt-xs" role="status">
                <strong>Aviso:</strong> Este plan tiene {enrolledUsersCount}{' '}
                {enrolledUsersCount === 1 ? 'usuario inscrito' : 'usuarios inscritos'}. Reemplazar
                todos los días creará nuevos identificadores de porción al guardar.
              </div>
            ) : null}
          </fieldset>
        ) : null}

        {/* Vista previa */}
        <section className="cms-gen-section" aria-label="Vista previa del resultado">
          <div className="detail-section-label">Vista previa del resultado</div>

          <div className="mini-kpi-row mt-xs">
            <div className="mini-kpi">
              <span className="muted">Capítulos totales</span>
              <strong className="tabular-nums">{totalChapters}</strong>
            </div>
            <div className="mini-kpi">
              <span className="muted">Días generados</span>
              <strong className="tabular-nums">{previewDays.length}</strong>
            </div>
            <div className="mini-kpi">
              <span className="muted">Promedio diario</span>
              <strong className="tabular-nums">{avgChapters} cap./día</strong>
            </div>
          </div>

          {previewDays.length > 0 ? (
            <div className="cms-preview-list">
              {previewDays.slice(0, 5).map((day) => (
                <div key={day.tempId} className="cms-preview-item">
                  <span className="cms-day-badge">Día {day.day_number}</span>
                  <span>{day.portions.map((p) => formatPlanPortionLabel(p)).join(' • ')}</span>
                  {day.devotional_title ? (
                    <span className="muted text-xs">— {day.devotional_title}</span>
                  ) : null}
                </div>
              ))}
              {previewDays.length > 6 ? (
                <div className="muted text-xs preview-ellipsis">
                  … {previewDays.length - 6} días intermedios …
                </div>
              ) : null}
              {previewDays.length > 5 ? (
                <div className="cms-preview-item">
                  <span className="cms-day-badge">
                    Día {previewDays[previewDays.length - 1].day_number}
                  </span>
                  <span>
                    {previewDays[previewDays.length - 1].portions
                      .map((p) => formatPlanPortionLabel(p))
                      .join(' • ')}
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="empty-state">Selecciona un rango válido para ver la vista previa.</div>
          )}
        </section>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={previewDays.length === 0}
          onClick={handleConfirmApply}
        >
          Aplicar {previewDays.length} {previewDays.length === 1 ? 'día' : 'días'} al plan
        </button>
      </div>
    </ModalDialog>
  );
}
