import { useMemo, useState, type ChangeEvent } from 'react';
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

interface PlanImportModalProps {
  open: boolean;
  existingDaysCount: number;
  onClose: () => void;
  onApply: (params: {
    days: PlanDayDraft[];
    applyMode: PlanGeneratorApplyMode;
    planMeta?: PlanImportMeta;
    applyMeta: boolean;
  }) => void;
}

type ImportFormat = 'csv' | 'json';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function PlanImportModal({
  open,
  existingDaysCount,
  onClose,
  onApply,
}: PlanImportModalProps) {
  const [format, setFormat] = useState<ImportFormat>('csv');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [applyMode, setApplyMode] = useState<PlanGeneratorApplyMode>('replace');
  const [applyMeta, setApplyMeta] = useState(true);

  const parseResult = useMemo(() => {
    if (!rawText.trim()) return null;
    return format === 'csv' ? parsePlanImportCsv(rawText) : parsePlanImportJson(rawText);
  }, [format, rawText]);

  if (!open) return null;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json')) {
      setFormat('json');
    } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
      setFormat('csv');
    }

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsText(file, 'utf-8');
  }

  function handleLoadSample() {
    setFileName(null);
    setRawText(format === 'csv' ? SAMPLE_PLAN_CSV : SAMPLE_PLAN_JSON);
  }

  function handleDownloadTemplate() {
    if (format === 'csv') {
      downloadTextFile('plantilla-plan-reading-devo.csv', SAMPLE_PLAN_CSV, 'text/csv;charset=utf-8');
    } else {
      downloadTextFile(
        'plantilla-plan-reading-devo.json',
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
    onClose();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Importar plan desde CSV o JSON</h2>
            <p className="muted">
              Sube un archivo o pega directamente los datos. Acepta códigos canónicos (<code>PRO</code>,{' '}
              <code>JHN</code>) o nombres en español (<code>Proverbios</code>, <code>1 Corintios</code>).
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="member-detail-scroll">
          <div className="toolbar" style={{ marginTop: 4 }}>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${format === 'csv' ? 'active' : ''}`}
                onClick={() => setFormat('csv')}
              >
                Formato CSV (Excel / Sheets)
              </button>
              <button
                type="button"
                className={`seg-btn ${format === 'json' ? 'active' : ''}`}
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

          {/* Carga de archivo */}
          <div className="cms-upload-bar">
            <label className="btn btn-secondary btn-sm" htmlFor="plan-import-file">
              Seleccionar archivo .{format}
            </label>
            <input
              id="plan-import-file"
              type="file"
              accept=".csv,.json,.txt,text/csv,application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <span className="muted" style={{ fontSize: 13 }}>
              {fileName
                ? `Archivo cargado: ${fileName}`
                : format === 'csv'
                  ? 'Columnas mínimas: day_number (o dia), book_code (o libro), start_chapter (o capitulo). Acepta comas o punto y coma.'
                  : 'Objeto con { title?, description?, category?, days: [{ day_number, portions: [...] }] } o arreglo de días.'}
            </span>
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="plan-import-text">Contenido {format.toUpperCase()}</label>
            <textarea
              id="plan-import-text"
              className="mono"
              rows={8}
              placeholder={
                format === 'csv'
                  ? 'day_number,book_code,start_chapter,end_chapter,devotional_title\n1,PHP,1,1,Día 1 — Gozo en Cristo'
                  : '{"title": "Mi Plan", "days": [{"day_number": 1, "portions": [{"book_code": "PHP", "start_chapter": 1, "end_chapter": 1}]}]}'
              }
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />
          </div>

          {/* Opciones de aplicación */}
          {parseResult ? (
            <div style={{ marginTop: 14 }}>
              {parseResult.planMeta ? (
                <label className="cms-checkbox-label" style={{ marginBottom: 10 }}>
                  <input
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
                <div className="cms-radio-row" style={{ marginBottom: 12 }}>
                  <label className={`cms-radio-card ${applyMode === 'replace' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="import-apply-mode"
                      checked={applyMode === 'replace'}
                      onChange={() => setApplyMode('replace')}
                    />
                    <div>
                      <strong>Reemplazar días actuales</strong>
                      <div className="table-sub">Sustituye los {existingDaysCount} días actuales</div>
                    </div>
                  </label>
                  <label className={`cms-radio-card ${applyMode === 'append' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="import-apply-mode"
                      checked={applyMode === 'append'}
                      onChange={() => setApplyMode('append')}
                    />
                    <div>
                      <strong>Agregar al final</strong>
                      <div className="table-sub">Anexa a partir del Día {existingDaysCount + 1}</div>
                    </div>
                  </label>
                </div>
              ) : null}

              {/* Errores y advertencias */}
              {parseResult.errors.length > 0 ? (
                <div className="alert-error">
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
                <div className="cms-warning-box" style={{ marginTop: 10 }}>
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
                <div className="cms-gen-section" style={{ marginTop: 12 }}>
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
                          <span className="muted" style={{ fontSize: 12 }}>
                            — {day.devotional_title}
                          </span>
                        ) : null}
                      </div>
                    ))}
                    {parseResult.days.length > 6 ? (
                      <div className="muted" style={{ fontSize: 12, paddingLeft: 6 }}>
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
      </div>
    </div>
  );
}
