import { useMemo, useState } from 'react';
import {
  BIBLE_BOOKS,
  BIBLE_BOOK_MAP,
  PLAN_GENERATOR_PRESETS,
  buildChapterSequenceFromSelection,
  formatPlanPortionLabel,
  generatePlanDaysFromSelection,
  type PlanDayDraft,
  type PlanGeneratorApplyMode,
  type PlanGeneratorDistributionMode,
  type PlanGeneratorPresetId,
  type PlanGeneratorScope,
} from '@reading-devo/shared';

interface PlanGeneratorModalProps {
  open: boolean;
  existingDaysCount: number;
  enrolledUsersCount: number;
  onClose: () => void;
  onApply: (generatedDays: PlanDayDraft[], applyMode: PlanGeneratorApplyMode) => void;
}

type ScopeTab = 'preset' | 'single_book' | 'book_range';

export function PlanGeneratorModal({
  open,
  existingDaysCount,
  enrolledUsersCount,
  onClose,
  onApply,
}: PlanGeneratorModalProps) {
  const [scopeTab, setScopeTab] = useState<ScopeTab>('preset');
  const [presetId, setPresetId] = useState<PlanGeneratorPresetId>('proverbs');

  const [singleBookCode, setSingleBookCode] = useState('PSA');
  const [startChapter, setStartChapter] = useState(1);
  const [endChapter, setEndChapter] = useState(30);

  const [startBookCode, setStartBookCode] = useState('MAT');
  const [endBookCode, setEndBookCode] = useState('JHN');

  const [distributionMode, setDistributionMode] =
    useState<PlanGeneratorDistributionMode>('by_days');
  const [targetDays, setTargetDays] = useState(31);
  const [chaptersPerDay, setChaptersPerDay] = useState(2);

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

  const totalChapters = useMemo(
    () => buildChapterSequenceFromSelection(scope).length,
    [scope]
  );

  const previewDays = useMemo(
    () =>
      generatePlanDaysFromSelection({
        scope,
        distributionMode,
        targetDays,
        chaptersPerDay,
        devotionalTitleTemplate: autoDevotionalTitle ? titleTemplate : '',
      }),
    [autoDevotionalTitle, chaptersPerDay, distributionMode, scope, targetDays, titleTemplate]
  );

  if (!open) return null;

  function handleSelectPreset(nextId: PlanGeneratorPresetId) {
    setPresetId(nextId);
    const preset = PLAN_GENERATOR_PRESETS.find((item) => item.id === nextId);
    if (preset) {
      setTargetDays(preset.suggestedDays);
    }
  }

  function handleSelectSingleBook(nextCode: string) {
    setSingleBookCode(nextCode);
    const book = BIBLE_BOOK_MAP.get(nextCode);
    if (book) {
      setStartChapter(1);
      setEndChapter(book.chapters);
      setTargetDays(Math.min(book.chapters, 30));
    }
  }

  function handleConfirmApply() {
    if (previewDays.length === 0) return;
    onApply(previewDays, existingDaysCount > 0 ? applyMode : 'replace');
    onClose();
  }

  const avgChapters =
    previewDays.length > 0 ? (totalChapters / previewDays.length).toFixed(1) : '0';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Generador asistido de porciones</h2>
            <p className="muted">
              Selecciona un libro, rango canónico o sección bíblica y repártelo automáticamente en
              días equilibrados.
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="member-detail-scroll">
          {/* Paso 1: Alcance bíblico */}
          <div className="cms-gen-section">
            <div className="detail-section-label">1. Selecciona el alcance bíblico</div>

            <div className="segmented" style={{ marginTop: 8 }}>
              <button
                type="button"
                className={`seg-btn ${scopeTab === 'preset' ? 'active' : ''}`}
                onClick={() => setScopeTab('preset')}
              >
                Atajos rápidos
              </button>
              <button
                type="button"
                className={`seg-btn ${scopeTab === 'single_book' ? 'active' : ''}`}
                onClick={() => setScopeTab('single_book')}
              >
                Un libro / rango de capítulos
              </button>
              <button
                type="button"
                className={`seg-btn ${scopeTab === 'book_range' ? 'active' : ''}`}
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
                    onClick={() => handleSelectPreset(preset.id)}
                  >
                    <strong>{preset.label}</strong>
                    <span>{preset.description}</span>
                  </button>
                ))}
              </div>
            ) : scopeTab === 'single_book' ? (
              <div className="cms-form-row" style={{ marginTop: 12 }}>
                <div className="field" style={{ flex: 2 }}>
                  <label htmlFor="gen-single-book">Libro</label>
                  <select
                    id="gen-single-book"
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

                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="gen-start-ch">Desde capítulo</label>
                  <select
                    id="gen-start-ch"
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

                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="gen-end-ch">Hasta capítulo</label>
                  <select
                    id="gen-end-ch"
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
              <div className="cms-form-row" style={{ marginTop: 12 }}>
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="gen-from-book">Desde el libro</label>
                  <select
                    id="gen-from-book"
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

                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="gen-to-book">Hasta el libro</label>
                  <select
                    id="gen-to-book"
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
          </div>

          {/* Paso 2: Estrategia de reparto */}
          <div className="cms-gen-section">
            <div className="detail-section-label">2. Estrategia de distribución</div>

            <div className="cms-form-row" style={{ marginTop: 10, alignItems: 'flex-end' }}>
              <div className="field" style={{ flex: 1 }}>
                <label>Modo de reparto</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${distributionMode === 'by_days' ? 'active' : ''}`}
                    onClick={() => setDistributionMode('by_days')}
                  >
                    Repartir en N días
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${
                      distributionMode === 'by_chapters_per_day' ? 'active' : ''
                    }`}
                    onClick={() => setDistributionMode('by_chapters_per_day')}
                  >
                    K capítulos por día
                  </button>
                </div>
              </div>

              {distributionMode === 'by_days' ? (
                <div className="field" style={{ width: 200 }}>
                  <label htmlFor="gen-target-days">Duración objetivo (días)</label>
                  <input
                    id="gen-target-days"
                    type="number"
                    min={1}
                    max={Math.max(1, totalChapters)}
                    value={targetDays}
                    onChange={(e) =>
                      setTargetDays(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                    }
                  />
                </div>
              ) : (
                <div className="field" style={{ width: 200 }}>
                  <label htmlFor="gen-ch-per-day">Capítulos por día</label>
                  <input
                    id="gen-ch-per-day"
                    type="number"
                    min={1}
                    max={30}
                    value={chaptersPerDay}
                    onChange={(e) =>
                      setChaptersPerDay(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                    }
                  />
                </div>
              )}
            </div>

            <div className="cms-form-row" style={{ marginTop: 12, alignItems: 'center' }}>
              <label className="cms-checkbox-label">
                <input
                  type="checkbox"
                  checked={autoDevotionalTitle}
                  onChange={(e) => setAutoDevotionalTitle(e.target.checked)}
                />
                <span>Autocompletar título devocional de cada día</span>
              </label>

              {autoDevotionalTitle ? (
                <div className="field" style={{ flex: 1 }}>
                  <input
                    type="text"
                    value={titleTemplate}
                    onChange={(e) => setTitleTemplate(e.target.value)}
                    placeholder="Ej. Día {day} — {portions}"
                  />
                  <span className="field-hint">
                    Variables disponibles: <code>{'{day}'}</code> y <code>{'{portions}'}</code>
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Paso 3: Modo de aplicación (solo si ya hay días) */}
          {existingDaysCount > 0 ? (
            <div className="cms-gen-section">
              <div className="detail-section-label">
                3. Cómo aplicar sobre los {existingDaysCount} días actuales
              </div>
              <div className="cms-radio-row">
                <label className={`cms-radio-card ${applyMode === 'replace' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="gen-apply-mode"
                    checked={applyMode === 'replace'}
                    onChange={() => setApplyMode('replace')}
                  />
                  <div>
                    <strong>Reemplazar días existentes</strong>
                    <div className="table-sub">Sustituye toda la programación actual</div>
                  </div>
                </label>

                <label className={`cms-radio-card ${applyMode === 'append' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="gen-apply-mode"
                    checked={applyMode === 'append'}
                    onChange={() => setApplyMode('append')}
                  />
                  <div>
                    <strong>Agregar al final</strong>
                    <div className="table-sub">Continúa desde el Día {existingDaysCount + 1}</div>
                  </div>
                </label>

                <label
                  className={`cms-radio-card ${applyMode === 'combine_parallel' ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="gen-apply-mode"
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
                <div className="cms-warning-box" style={{ marginTop: 10 }}>
                  <strong>Aviso:</strong> Este plan tiene {enrolledUsersCount}{' '}
                  {enrolledUsersCount === 1 ? 'usuario inscrito' : 'usuarios inscritos'}. Reemplazar
                  todos los días creará nuevos identificadores de porción al guardar.
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Vista previa */}
          <div className="cms-gen-section">
            <div className="detail-section-label">Vista previa del resultado</div>

            <div className="mini-kpi-row" style={{ marginTop: 8 }}>
              <div className="mini-kpi">
                <span className="muted">Capítulos totales</span>
                <strong>{totalChapters}</strong>
              </div>
              <div className="mini-kpi">
                <span className="muted">Días generados</span>
                <strong>{previewDays.length}</strong>
              </div>
              <div className="mini-kpi">
                <span className="muted">Promedio diario</span>
                <strong>{avgChapters} cap./día</strong>
              </div>
            </div>

            {previewDays.length > 0 ? (
              <div className="cms-preview-list">
                {previewDays.slice(0, 5).map((day) => (
                  <div key={day.tempId} className="cms-preview-item">
                    <span className="cms-day-badge">Día {day.day_number}</span>
                    <span>{day.portions.map((p) => formatPlanPortionLabel(p)).join(' • ')}</span>
                    {day.devotional_title ? (
                      <span className="muted" style={{ fontSize: 12 }}>
                        — {day.devotional_title}
                      </span>
                    ) : null}
                  </div>
                ))}
                {previewDays.length > 6 ? (
                  <div className="muted" style={{ fontSize: 12, paddingLeft: 6 }}>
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
          </div>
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
      </div>
    </div>
  );
}
