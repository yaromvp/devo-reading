import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PLAN_CATEGORY_LABELS,
  mergeGeneratedDays,
  serializePlanToCsv,
  serializePlanToJson,
  summarizePlanDraft,
  validatePlanDraft,
  type PlanCategory,
  type PlanDayDraft,
  type PlanDayWithPortions,
  type PlanGeneratorApplyMode,
  type PlanImportMeta,
  type PlanMetadataDraft,
} from '@reading-devo/shared';
import {
  fetchAdminPlanDetail,
  savePlanWithSchedule,
  togglePlanPublished,
} from '../../services/planCmsService';
import { PlanDaysEditor } from './PlanDaysEditor';
import { PlanGeneratorModal } from './PlanGeneratorModal';
import { PlanImportModal } from './PlanImportModal';
import { PlanMobilePreviewModal } from './PlanMobilePreviewModal';

interface PlanEditorViewProps {
  planId: string | null;
  authorId: string;
  openImportOnMount?: boolean;
  onBack: () => void;
  onSaved: (info: { planId: string; title: string; isPublished: boolean; isNew: boolean }) => void;
}

const DEFAULT_METADATA: PlanMetadataDraft = {
  title: '',
  description: '',
  category: 'thematic',
  cover_image_url: '',
  is_published: false,
  is_official: true,
};

const CATEGORY_ENTRIES = Object.entries(PLAN_CATEGORY_LABELS) as Array<[PlanCategory, string]>;

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function slugifyFileName(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'plan-lectura';
}

export function PlanEditorView({
  planId,
  authorId,
  openImportOnMount = false,
  onBack,
  onSaved,
}: PlanEditorViewProps) {
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(planId);
  const [metadata, setMetadata] = useState<PlanMetadataDraft>(DEFAULT_METADATA);
  const [days, setDays] = useState<PlanDayDraft[]>([]);
  const [originalDays, setOriginalDays] = useState<PlanDayWithPortions[]>([]);
  const [enrolledUsersCount, setEnrolledUsersCount] = useState(0);

  const [loading, setLoading] = useState(Boolean(planId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const [highlightedDayNumber, setHighlightedDayNumber] = useState<number | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(openImportOnMount);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadPlan = useCallback(async (targetId: string) => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchAdminPlanDetail(targetId);
    setLoading(false);

    if (res.error || !res.data) {
      setLoadError(res.error ?? 'No se pudo cargar el plan.');
      return;
    }

    setCurrentPlanId(res.data.plan.id);
    setMetadata(res.data.metadata);
    setDays(res.data.days);
    setOriginalDays(res.data.originalDays);
    setEnrolledUsersCount(res.data.enrolledUsersCount);
    setIsDirty(false);
  }, []);

  useEffect(() => {
    if (planId) {
      void loadPlan(planId);
    } else {
      setCurrentPlanId(null);
      setMetadata(DEFAULT_METADATA);
      setDays([]);
      setOriginalDays([]);
      setEnrolledUsersCount(0);
      setIsDirty(false);
      setLoading(false);
    }
  }, [loadPlan, planId]);

  const stats = useMemo(() => summarizePlanDraft(days), [days]);

  const validationIssues = useMemo(
    () => validatePlanDraft(metadata, days, { forPublish: metadata.is_published }),
    [days, metadata]
  );

  const errorIssues = useMemo(
    () => validationIssues.filter((issue) => issue.level === 'error'),
    [validationIssues]
  );

  const warningIssues = useMemo(
    () => validationIssues.filter((issue) => issue.level === 'warning'),
    [validationIssues]
  );

  function updateMeta<K extends keyof PlanMetadataDraft>(key: K, value: PlanMetadataDraft[K]) {
    setMetadata((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setSaveError(null);
    setSaveSuccess(null);
  }

  function handleChangeDays(nextDays: PlanDayDraft[]) {
    setDays(nextDays);
    setIsDirty(true);
    setSaveError(null);
    setSaveSuccess(null);
  }

  function handleApplyGenerated(
    generatedDays: PlanDayDraft[],
    applyMode: PlanGeneratorApplyMode
  ) {
    const merged = mergeGeneratedDays(days, generatedDays, applyMode);
    handleChangeDays(merged);
  }

  function handleApplyImport(params: {
    days: PlanDayDraft[];
    applyMode: PlanGeneratorApplyMode;
    planMeta?: PlanImportMeta;
    applyMeta: boolean;
  }) {
    const merged = mergeGeneratedDays(days, params.days, params.applyMode);
    setDays(merged);
    if (params.applyMeta && params.planMeta) {
      setMetadata((prev) => ({
        ...prev,
        title: params.planMeta?.title ?? prev.title,
        description: params.planMeta?.description ?? prev.description,
        category: params.planMeta?.category ?? prev.category,
        cover_image_url: params.planMeta?.cover_image_url ?? prev.cover_image_url,
        is_official: params.planMeta?.is_official ?? prev.is_official,
      }));
    }
    setIsDirty(true);
    setSaveError(null);
    setSaveSuccess(null);
  }

  function handleBackClick() {
    if (isDirty) {
      const confirmed = window.confirm(
        'Tienes cambios sin guardar en este plan. ¿Seguro que deseas volver al catálogo?'
      );
      if (!confirmed) return;
    }
    onBack();
  }

  async function handleTogglePublishSwitch() {
    if (saving || togglingPublish) return;
    const nextPublished = !metadata.is_published;
    setSaveError(null);
    setSaveSuccess(null);

    // Si es un plan nuevo aún no guardado en BD, alterna el estado local del formulario
    if (!currentPlanId) {
      updateMeta('is_published', nextPublished);
      return;
    }

    // Si el usuario activa "Publicado" teniendo cambios sin guardar, guarda y publica todo junto
    if (nextPublished && isDirty) {
      await handleSave(true);
      return;
    }

    // Plan existente: persistir inmediatamente el cambio de estado en Supabase
    setTogglingPublish(true);
    const res = await togglePlanPublished(currentPlanId, nextPublished);
    setTogglingPublish(false);

    if (res.error) {
      setSaveError(res.error);
      return;
    }

    setMetadata((prev) => ({ ...prev, is_published: nextPublished }));
    setSaveSuccess(
      nextPublished
        ? 'Plan publicado. Ya está disponible en la pestaña Planes de la app móvil.'
        : 'Plan cambiado a Borrador. Se ocultó del catálogo de la app móvil.'
    );
    onSaved({
      planId: currentPlanId,
      title: metadata.title.trim(),
      isPublished: nextPublished,
      isNew: false,
    });
  }

  async function handleSave(overridePublished?: boolean) {
    const effectiveMeta: PlanMetadataDraft =
      overridePublished !== undefined
        ? { ...metadata, is_published: overridePublished }
        : metadata;

    const checkIssues = validatePlanDraft(effectiveMeta, days, {
      forPublish: effectiveMeta.is_published,
    });
    const firstErr = checkIssues.find((i) => i.level === 'error');
    if (firstErr) {
      setSaveError(firstErr.message);
      if (firstErr.dayNumber !== undefined) {
        setHighlightedDayNumber(firstErr.dayNumber);
      }
      return;
    }

    const wasNew = !currentPlanId;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    const res = await savePlanWithSchedule({
      planId: currentPlanId,
      authorId,
      metadata: effectiveMeta,
      days,
      originalDays,
    });

    setSaving(false);

    if (res.error || !res.planId) {
      setSaveError(res.error ?? 'No se pudo guardar el plan.');
      return;
    }

    // Recargar snapshot fresco para que los UUIDs recién creados queden en memoria si sigue editando
    await loadPlan(res.planId);
    setSaveSuccess(
      effectiveMeta.is_published
        ? 'Plan guardado y publicado. Ya está disponible en la pestaña Planes de la app móvil.'
        : 'Borrador guardado correctamente (oculto en la app móvil hasta publicarlo).'
    );
    onSaved({
      planId: res.planId,
      title: effectiveMeta.title.trim(),
      isPublished: effectiveMeta.is_published,
      isNew: wasNew,
    });
  }

  function handleExport(kind: 'json' | 'csv') {
    const slug = slugifyFileName(metadata.title);
    if (kind === 'json') {
      triggerDownload(
        `${slug}.json`,
        serializePlanToJson(metadata, days),
        'application/json;charset=utf-8'
      );
    } else {
      triggerDownload(`${slug}.csv`, serializePlanToCsv(days), 'text/csv;charset=utf-8');
    }
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted">Cargando editor del plan...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="card">
        <div className="alert-error">{loadError}</div>
        <div style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            ← Volver al catálogo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Barra superior del editor */}
      <div className="cms-editor-topbar">
        <div className="cms-editor-title-block">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackClick}>
            ← Volver al catálogo
          </button>
          <div className="cms-editor-heading-row">
            <h1>{currentPlanId ? metadata.title || 'Editar plan' : 'Nuevo plan de lectura'}</h1>
            <span className={`badge ${metadata.is_published ? 'badge-success' : 'badge-neutral'}`}>
              {metadata.is_published ? 'Publicado' : 'Borrador'}
            </span>
            {isDirty ? <span className="badge badge-info">Cambios sin guardar</span> : null}
          </div>
        </div>

        <div className="row-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPreviewOpen(true)}
            disabled={saving}
          >
            Vista previa móvil
          </button>
          {days.length > 0 ? (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExport('csv')}
                disabled={saving}
              >
                Exportar CSV
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleExport('json')}
                disabled={saving}
              >
                Exportar JSON
              </button>
            </>
          ) : null}
          {currentPlanId ? (
            <>
              {!metadata.is_published ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleSave(true)}
                  disabled={saving || togglingPublish}
                >
                  {saving ? 'Guardando...' : 'Guardar y publicar'}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSave()}
                disabled={saving || togglingPublish}
              >
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleSave(false)}
                disabled={saving || togglingPublish}
              >
                {saving ? 'Guardando...' : 'Guardar borrador'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSave(true)}
                disabled={saving || togglingPublish}
              >
                {saving ? 'Guardando...' : 'Guardar y publicar'}
              </button>
            </>
          )}
        </div>
      </div>

      {saveError ? (
        <div className="alert-error" style={{ marginTop: 14 }}>
          {saveError}
        </div>
      ) : null}

      {saveSuccess ? (
        <div className="empty-state empty-state-success" style={{ marginTop: 14 }}>
          {saveSuccess}
        </div>
      ) : null}

      {enrolledUsersCount > 0 ? (
        <div className="privacy-banner" style={{ marginTop: 14 }}>
          <strong>Plan con {enrolledUsersCount} inscritos:</strong> al guardar cambios, se preservan
          los identificadores de días y porciones existentes para no perder el avance registrado por
          los usuarios en sus dispositivos.
        </div>
      ) : null}

      {/* Tarjeta 1: Metadatos del Plan */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Información del Plan</h3>
            <p className="muted">
              Datos visibles en el catálogo móvil y en el selector de plan sugerido para grupos.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={metadata.is_published}
            className="cms-publish-toggle"
            onClick={() => void handleTogglePublishSwitch()}
            disabled={saving || togglingPublish}
          >
            <span
              className={`cms-switch-track ${metadata.is_published ? 'checked' : ''}`}
              aria-hidden="true"
            />
            <span className="cms-switch-label">
              {togglingPublish
                ? 'Actualizando estado...'
                : metadata.is_published
                  ? 'Publicado (visible en móvil)'
                  : 'Borrador (oculto en móvil)'}
            </span>
          </button>
        </div>

        <div className="cms-meta-grid">
          <div className="field">
            <label htmlFor="plan-title">Título del plan *</label>
            <input
              id="plan-title"
              type="text"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              placeholder="Ej. Evangelio de Marcos en 16 Días"
              value={metadata.title}
              onChange={(e) => updateMeta('title', e.target.value)}
              maxLength={120}
              disabled={saving}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="plan-category">Categoría *</label>
            <select
              id="plan-category"
              value={metadata.category}
              onChange={(e) => updateMeta('category', e.target.value as PlanCategory)}
              disabled={saving}
            >
              {CATEGORY_ENTRIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="field cms-meta-full">
            <label htmlFor="plan-description">Descripción</label>
            <textarea
              id="plan-description"
              rows={3}
              placeholder="Describe el propósito espiritual del plan, el ritmo diario y a quién está dirigido..."
              value={metadata.description}
              onChange={(e) => updateMeta('description', e.target.value)}
              maxLength={600}
              disabled={saving}
            />
          </div>

          <div className="field">
            <label htmlFor="plan-cover">URL de imagen de portada (opcional)</label>
            <input
              id="plan-cover"
              type="url"
              placeholder="https://..."
              value={metadata.cover_image_url}
              onChange={(e) => updateMeta('cover_image_url', e.target.value)}
              disabled={saving}
            />
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="cms-checkbox-label" style={{ paddingBottom: 10 }}>
              <input
                type="checkbox"
                checked={metadata.is_official}
                onChange={(e) => updateMeta('is_official', e.target.checked)}
                disabled={saving}
              />
              <span>Marcar como Plan Oficial de la iglesia (muestra insignia “Oficial”)</span>
            </label>
          </div>
        </div>

        {/* Métricas en vivo del borrador */}
        <div className="mini-kpi-row">
          <div className="mini-kpi">
            <span className="muted">Duración (días)</span>
            <strong>{stats.totalDays}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Porciones</span>
            <strong>{stats.totalPortions}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Capítulos totales</span>
            <strong>{stats.totalChapters}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Promedio diario</span>
            <strong>{stats.averageChaptersPerDay} cap./día</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Libros cubiertos</span>
            <strong>{stats.uniqueBooksCount} / 66</strong>
          </div>
        </div>
      </div>

      {/* Panel de validación (si hay errores o advertencias) */}
      {errorIssues.length > 0 || warningIssues.length > 0 ? (
        <div className={`card ${errorIssues.length > 0 ? 'cms-validation-error' : 'cms-validation-warn'}`}>
          <strong>
            {errorIssues.length > 0
              ? `Validación: ${errorIssues.length} ${
                  errorIssues.length === 1 ? 'problema pendiente' : 'problemas pendientes'
                }`
              : `Avisos del borrador (${warningIssues.length})`}
          </strong>
          <ul className="cms-issue-list">
            {[...errorIssues, ...warningIssues].slice(0, 8).map((issue, idx) => (
              <li key={idx}>
                <span>{issue.message}</span>
                {issue.dayNumber !== undefined ? (
                  <button
                    type="button"
                    className="cms-jump-link"
                    onClick={() => setHighlightedDayNumber(issue.dayNumber!)}
                  >
                    Ir al Día {issue.dayNumber}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Tarjeta 2: Editor de días y porciones */}
      <PlanDaysEditor
        days={days}
        highlightedDayNumber={highlightedDayNumber}
        disabled={saving}
        onChangeDays={handleChangeDays}
        onOpenGenerator={() => setGeneratorOpen(true)}
        onOpenImport={() => setImportOpen(true)}
      />

      {/* Modales */}
      <PlanGeneratorModal
        open={generatorOpen}
        existingDaysCount={days.length}
        enrolledUsersCount={enrolledUsersCount}
        onClose={() => setGeneratorOpen(false)}
        onApply={handleApplyGenerated}
      />

      <PlanImportModal
        open={importOpen}
        existingDaysCount={days.length}
        onClose={() => setImportOpen(false)}
        onApply={handleApplyImport}
      />

      <PlanMobilePreviewModal
        open={previewOpen}
        metadata={metadata}
        days={days}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
