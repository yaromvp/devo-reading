import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  SAMPLE_PLAN_CSV,
  SAMPLE_PLAN_JSON,
  formatPlanPortionLabel,
  parsePlanImportCsv,
  parsePlanImportJson,
  type PlanDayDraft,
  type PlanGeneratorApplyMode,
  type PlanImportMeta,
} from '@reading-devo/shared';
import { downloadTextFile } from '../../lib/files';
import { ModalDialog } from '../ui/ModalDialog';

const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

interface PlanImportModalProps {
  open: boolean;
  existingDaysCount: number;
  enrolledUsersCount?: number;
  onClose: () => void;
  onApply: (params: {
    days: PlanDayDraft[];
    applyMode: PlanGeneratorApplyMode;
    planMeta?: PlanImportMeta;
    applyMeta: boolean;
  }) => void;
}

type ImportFormat = 'csv' | 'json';

export function PlanImportModal({
  open,
  existingDaysCount,
  enrolledUsersCount = 0,
  onClose,
  onApply,
}: PlanImportModalProps) {
  const titleId = useId();
  const fileInputId = useId();
  const textAreaId = useId();
  const applyMetaId = useId();

  const [format, setFormat] = useState<ImportFormat>('csv');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileReadError, setFileReadError] = useState<string | null>(null);
  const [applyMode, setApplyMode] = useState<PlanGeneratorApplyMode>('replace');
  const [applyMeta, setApplyMeta] = useState(true);

  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  const deferredRawText = useDeferredValue(rawText);

  useEffect(() => {
    if (!open) {
      setRawText('');
      setFileName(null);
      setFileReadError(null);
    }
  }, [open]);

  const parseResult = useMemo(() => {
    if (!open || !deferredRawText.trim()) return null;
    return format === 'csv'
      ? parsePlanImportCsv(deferredRawText)
      : parsePlanImportJson(deferredRawText);
  }, [deferredRawText, format, open]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setFileName(null);
      setFileReadError(
        'El archivo supera el límite máximo permitido de 2 MB. Reduce su tamaño o divídelo en partes.'
      );
      input.value = '';
      return;
    }

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json')) {
      setFormat('json');
    } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
      setFormat('csv');
    } else {
      setFileName(null);
      setFileReadError('Solo se admiten archivos .csv, .txt o .json.');
      input.value = '';
      return;
    }

    setFileName(file.name);
    setFileReadError(null);
    try {
      const content = await file.text();
      if (!isOpenRef.current) return;
      if (content.includes('\0')) {
        setFileName(null);
        setFileReadError('El archivo parece binario y no contiene texto CSV/JSON válido.');
        return;
      }
      setRawText(content);
    } catch {
      if (!isOpenRef.current) return;
      setFileReadError(
        'No se pudo leer el archivo seleccionado. Verifica los permisos o pega el contenido.'
      );
    } finally {
      // Permite volver a seleccionar el mismo archivo tras editarlo localmente
      input.value = '';
    }
  }

  function handleLoadSample() {
    setFileName(null);
    setFileReadError(null);
    setRawText(format === 'csv' ? SAMPLE_PLAN_CSV : SAMPLE_PLAN_JSON);
  }

  function handleDownloadTemplate() {
    if (format === 'csv') {
      downloadTextFile(
        'plantilla-plan-lumbrera.csv',
        SAMPLE_PLAN_CSV,
        'text/csv;charset=utf-8'
      );
    } else {
      downloadTextFile(
        'plantilla-plan-lumbrera.json',
        SAMPLE_PLAN_JSON,
        'application/json;charset=utf-8'
      );
    }
  }

  const canApply = Boolean(
    parseResult && parseResult.errors.length === 0 && parseResult.days.length > 0
  );

  function handleConfirm() {
    if (!parseResult || !canApply) return;
    onApply({
      days: parseResult.days,
      applyMode: existingDaysCount > 0 ? applyMode : 'replace',
      planMeta: parseResult.planMeta,
      applyMeta,
    });
    setRawText('');
    setFileName(null);
    setFileReadError(null);
    onClose();
  }

  return (
    <ModalDialog open={open} titleId={titleId} onClose={onClose} size="wide">
      <div className="modal-header">
        <div>
          <h2 id={titleId}>Importar plan desde CSV o JSON</h2>
          <p className="muted">
            Sube un archivo o pega directamente los datos. Acepta códigos canónicos (
            <code>PRO</code>, <code>JHN</code>) o nombres en español (<code>Proverbios</code>,{' '}
            <code>1 Corintios</code>).
          </p>
        </div>
        <button
          type="button"
          className="icon-close"
          onClick={onClose}
          aria-label="Cerrar diálogo de importación"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div className="member-detail-scroll">
        <div className="toolbar mt-2xs">
          <div className="segmented" role="group" aria-label="Formato de importación">
            <button
              type="button"
              className={`seg-btn ${format === 'csv' ? 'active' : ''}`}
              aria-pressed={format === 'csv'}
              onClick={() => setFormat('csv')}
            >
              Formato CSV (Excel / Sheets)
            </button>
            <button
              type="button"
              className={`seg-btn ${format === 'json' ? 'active' : ''}`}
              aria-pressed={format === 'json'}
              onClick={() => setFormat('json')}
            >
              Formato JSON
            </button>
          </div>

          <div className="row-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLoadSample}
            >
              Cargar ejemplo
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDownloadTemplate}
            >
              Descargar plantilla .{format}
            </button>
          </div>
        </div>

        {/* Carga de archivo accesible (.visually-hidden en vez de display: none) */}
        <div className="cms-upload-bar">
          <span className="file-upload-trigger">
            <input
              id={fileInputId}
              type="file"
              className="sr-only-input file-upload-input"
              accept=".csv,.json,.txt,text/csv,application/json"
              onChange={(e) => void handleFileChange(e)}
            />
            <label className="btn btn-secondary btn-sm file-upload-label" htmlFor={fileInputId}>
              Seleccionar archivo .{format}
            </label>
          </span>
          <span className="muted text-sm">
            {fileName
              ? `Archivo cargado: ${fileName}`
              : format === 'csv'
                ? 'Columnas mínimas: day_number (o dia), book_code (o libro), start_chapter (o capitulo). Acepta comas o punto y coma.'
                : 'Objeto con { title?, description?, category?, days: [{ day_number, portions: [...] }] } o arreglo de días.'}
          </span>
        </div>

        {fileReadError ? (
          <div className="alert-error mt-sm" role="alert">
            {fileReadError}
          </div>
        ) : null}

        <div className="field mt-sm">
          <label htmlFor={textAreaId}>Contenido {format.toUpperCase()}</label>
          <textarea
            id={textAreaId}
            name="importRawText"
            className="mono"
            rows={8}
            spellCheck={false}
            placeholder={
              format === 'csv'
                ? 'day_number,book_code,start_chapter,end_chapter,devotional_title\n1,PHP,1,1,Día 1 — Gozo en Cristo'
                : '{"title": "Mi Plan", "days": [{"day_number": 1, "portions": [{"book_code": "PHP", "start_chapter": 1, "end_chapter": 1}]}]}'
            }
            value={rawText}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (nextVal.length > MAX_IMPORT_FILE_BYTES) {
                setFileReadError('El contenido pegado supera el límite máximo de 2 MB.');
                setRawText(nextVal.slice(0, MAX_IMPORT_FILE_BYTES));
                return;
              }
              setFileReadError(null);
              setRawText(nextVal);
            }}
          />
        </div>

        {/* Opciones de aplicación */}
        {parseResult ? (
          <div className="mt-md">
            {parseResult.planMeta ? (
              <label htmlFor={applyMetaId} className="cms-checkbox-label mb-xs">
                <input
                  id={applyMetaId}
                  type="checkbox"
                  checked={applyMeta}
                  onChange={(e) => setApplyMeta(e.target.checked)}
                />
                <span>
                  Aplicar también los metadatos del JSON (
                  <strong>{parseResult.planMeta.title ?? 'categoría/descripción'}</strong>)
                </span>
              </label>
            ) : null}

            {existingDaysCount > 0 ? (
              <fieldset className="fieldset-reset mb-sm">
                <legend className="visually-hidden">Modo de aplicación de días importados</legend>
                <div className="cms-radio-row">
                  <label className="cms-radio-card">
                    <input
                      type="radio"
                      name="import-apply-mode"
                      value="replace"
                      checked={applyMode === 'replace'}
                      onChange={() => setApplyMode('replace')}
                    />
                    <div>
                      <strong>Reemplazar días actuales</strong>
                      <div className="table-sub">Sustituye los {existingDaysCount} días actuales</div>
                    </div>
                  </label>
                  <label className="cms-radio-card">
                    <input
                      type="radio"
                      name="import-apply-mode"
                      value="append"
                      checked={applyMode === 'append'}
                      onChange={() => setApplyMode('append')}
                    />
                    <div>
                      <strong>Agregar al final</strong>
                      <div className="table-sub">Anexa a partir del Día {existingDaysCount + 1}</div>
                    </div>
                  </label>
                </div>
                {applyMode === 'replace' && enrolledUsersCount > 0 ? (
                  <div className="cms-warning-box mt-xs" role="status">
                    Este plan tiene {enrolledUsersCount}{' '}
                    {enrolledUsersCount === 1 ? 'usuario inscrito' : 'usuarios inscritos'}. Al
                    reemplazar días y guardar, los identificadores de porciones cambian y el
                    progreso actual podría reajustarse al total de días resultante.
                  </div>
                ) : null}
              </fieldset>
            ) : null}

            {/* Errores y advertencias */}
            {parseResult.errors.length > 0 ? (
              <div className="alert-error" role="alert">
                <strong>
                  Se encontraron {parseResult.errors.length}{' '}
                  {parseResult.errors.length === 1 ? 'error' : 'errores'}:
                </strong>
                <ul className="cms-issue-list">
                  {parseResult.errors.slice(0, 8).map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                  {parseResult.errors.length > 8 ? (
                    <li>… y {parseResult.errors.length - 8} errores adicionales.</li>
                  ) : null}
                </ul>
              </div>
            ) : null}

            {parseResult.warnings.length > 0 ? (
              <div className="cms-warning-box mt-xs" role="status">
                <strong>Avisos:</strong>
                <ul className="cms-issue-list">
                  {parseResult.warnings.map((warn, idx) => (
                    <li key={idx}>{warn}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Resumen y vista previa */}
            {parseResult.days.length > 0 ? (
              <div className="cms-gen-section mt-sm">
                <div className="detail-section-label">
                  Vista previa ({parseResult.stats.totalDays} días ·{' '}
                  {parseResult.stats.totalPortions} porciones · {parseResult.stats.totalChapters}{' '}
                  capítulos)
                </div>

                <div className="cms-preview-list">
                  {parseResult.days.slice(0, 6).map((day) => (
                    <div key={day.tempId} className="cms-preview-item">
                      <span className="cms-day-badge">Día {day.day_number}</span>
                      <span>
                        {day.portions.map((p) => formatPlanPortionLabel(p)).join(' • ')}
                      </span>
                      {day.devotional_title ? (
                        <span className="muted text-xs">— {day.devotional_title}</span>
                      ) : null}
                    </div>
                  ))}
                  {parseResult.days.length > 6 ? (
                    <div className="muted text-xs preview-ellipsis">
                      … y {parseResult.days.length - 6} días más.
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canApply}
          onClick={handleConfirm}
        >
          Importar {parseResult?.stats.totalDays ?? 0}{' '}
          {parseResult?.stats.totalDays === 1 ? 'día' : 'días'}
        </button>
      </div>
    </ModalDialog>
  );
}
