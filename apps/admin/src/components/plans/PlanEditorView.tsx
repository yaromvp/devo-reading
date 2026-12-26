import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  PLAN_CATEGORY_LABELS,
  mergeGeneratedDays,
  serializePlanToCsv,
  serializePlanToJson,
  summarizePlanDraft,
  validatePlanDraft,
  type PlanCategory,
  type PlanDayDraft,
  type PlanGeneratorApplyMode,
  type PlanImportMeta,
  type PlanMetadataDraft,
} from '@reading-devo/shared';
import { downloadTextFile, isSafeHttpUrl, slugifyFileName } from '../../lib/files';
import {
  fetchAdminPlanDetail,
  savePlanWithSchedule,
  togglePlanPublished,
} from '../../services/planCmsService';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PlanDaysEditor } from './PlanDaysEditor';
import { PlanGeneratorModal } from './PlanGeneratorModal';
import { PlanImportModal } from './PlanImportModal';
import { PlanMobilePreviewModal } from './PlanMobilePreviewModal';

interface PlanEditorViewProps {
  planId: string | null;
  openImportOnMount?: boolean;
  onBack: () => void;
  onSaved: (info: { planId: string; title: string; isPublished: boolean }) => void;
  onPublishStateChanged?: (info: { planId: string; title: string; isPublished: boolean }) => void;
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

export function PlanEditorView({
  planId,
  openImportOnMount = false,
  onBack,
  onSaved,
  onPublishStateChanged,
}: PlanEditorViewProps) {
  const titleInputId = useId();
  const titleErrorId = useId();
  const categoryInputId = useId();
  const descInputId = useId();
  const coverInputId = useId();
  const coverErrorId = useId();
  const officialCheckboxId = useId();

  const [currentPlanId, setCurrentPlanId] = useState<string | null>(planId);
  const [metadata, setMetadata] = useState<PlanMetadataDraft>(DEFAULT_METADATA);
  const [days, setDays] = useState<PlanDayDraft[]>([]);
  const [enrolledUsersCount, setEnrolledUsersCount] = useState(0);

  const [loading, setLoading] = useState(Boolean(planId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const [highlightedDayNumber, setHighlightedDayNumber] = useState<number | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(openImportOnMount);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadRequestIdRef = useRef(0);

  const loadPlan = useCallback(
    async (
      targetId: string,
      options?: { silent?: boolean }
    ): Promise<{ ok: boolean; error?: string }> => {
      const requestId = ++loadRequestIdRef.current;
      if (!options?.silent) {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const res = await fetchAdminPlanDetail(targetId);
        if (loadRequestIdRef.current !== requestId) return { ok: false };

        if (res.error || !res.data) {
          const message = res.error ?? 'No se pudo cargar el plan.';
          if (!options?.silent) {
            setLoadError(message);
          }
          return { ok: false, error: message };
        }

        setCurrentPlanId(res.data.plan.id);
        setMetadata(res.data.metadata);
        setDays(res.data.days);
        setEnrolledUsersCount(res.data.enrolledUsersCount);
        setIsDirty(false);
        return { ok: true };
      } catch (err) {
        if (loadRequestIdRef.current !== requestId) return { ok: false };
        const message = err instanceof Error ? err.message : 'No se pudo cargar el plan.';
        if (!options?.silent) {
          setLoadError(message);
        }
        return { ok: false, error: message };
      } finally {
        if (loadRequestIdRef.current === requestId && !options?.silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    const titleInvalid = metadata.title.length > 0 && metadata.title.trim().length < 3;
  const coverUrlInvalid =
    metadata.cover_image_url.trim().length > 0 && !isSafeHttpUrl(metadata.cover_image_url);

  function jumpToDay(dayNumber: number) {
    if (highlightedDayNumber === dayNumber) {
      setHighlightedDayNumber(null);
      window.requestAnimationFrame(() => setHighlightedDayNumber(dayNumber));
      return;
    }
    setHighlightedDayNumber(dayNumber);
  }

  return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  useEffect(() => {
    if (planId) {
      void loadPlan(planId);
    } else {
      setCurrentPlanId(null);
      setMetadata(DEFAULT_METADATA);
      setDays([]);
      setEnrolledUsersCount(0);
      setIsDirty(false);
      setLoading(false);
    }
  }, [loadPlan, planId]);

  const deferredDays = useDeferredValue(days);

  const stats = useMemo(() => summarizePlanDraft(deferredDays), [deferredDays]);

  const validationIssues = useMemo(
    () => validatePlanDraft(metadata, deferredDays, { forPublish: metadata.is_published }),
    [deferredDays, metadata]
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
    setSaveWarning(null);
    setSaveSuccess(null);
  }

  const handleChangeDays = useCallback((nextDays: PlanDayDraft[]) => {
    setDays(nextDays);
    setIsDirty(true);
    setSaveError(null);
    setSaveWarning(null);
    setSaveSuccess(null);
  }, []);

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
    setSaveWarning(null);
    setSaveSuccess(null);
  }

  function handleBackClick() {
    if (isDirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    onBack();
  }

  async function handleTogglePublishSwitch() {
    if (saving || togglingPublish) return;
    const nextPublished = !metadata.is_published;
    setSaveError(null);
    setSaveWarning(null);
    setSaveSuccess(null);

    if (!currentPlanId) {
      updateMeta('is_published', nextPublished);
      return;
    }

    if (nextPublished && isDirty) {
      await handleSave(true);
      return;
    }

    setTogglingPublish(true);
    try {
      const res = await togglePlanPublished(currentPlanId, nextPublished);
      if (res.error) {
        setSaveError(res.error);
        return;
      }

      setMetadata((prev) => ({ ...prev, is_published: nextPublished }));
      setSaveSuccess(
        nextPublished
          ? 'Plan publicado. Ya está disponible en la pestaña Planes de la app móvil.'
          : isDirty
            ? 'Plan cambiado a Borrador. Aún tienes cambios sin guardar en el editor.'
            : 'Plan cambiado a Borrador. Se ocultó del catálogo de la app móvil.'
      );
      (onPublishStateChanged ?? onSaved)({
        planId: currentPlanId,
        title: metadata.title.trim(),
        isPublished: nextPublished,
      });
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado de publicación.'
      );
    } finally {
      setTogglingPublish(false);
    }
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

    setSaving(true);
    setSaveError(null);
    setSaveWarning(null);
    setSaveSuccess(null);

    try {
      const res = await savePlanWithSchedule({
        planId: currentPlanId,
        metadata: effectiveMeta,
        days,
      });

      if (res.error || !res.planId) {
        if (res.planId && !currentPlanId) {
          setCurrentPlanId(res.planId);
        }
        setSaveError(res.error ?? 'No se pudo guardar el plan.');
        return;
      }

      // Recarga silenciosa para sincronizar IDs reales sin desmontar el editor ni perder el scroll
      const reloadRes = await loadPlan(res.planId, { silent: true });
      if (!reloadRes.ok) {
        setCurrentPlanId(res.planId);
        setSaveWarning(
          `El plan se guardó correctamente, pero no se pudieron recargar los identificadores desde el servidor${
            reloadRes.error ? ` (${reloadRes.error})` : ''
          }. Recarga el plan antes de continuar editando.`
        );
      } else {
        setSaveSuccess(
          effectiveMeta.is_published
            ? 'Plan guardado y publicado. Ya está disponible en la pestaña Planes de la app móvil.'
            : 'Borrador guardado correctamente (oculto en la app móvil hasta publicarlo).'
        );
      }

      onSaved({
        planId: res.planId,
        title: effectiveMeta.title.trim(),
        isPublished: effectiveMeta.is_published,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No se pudo guardar el plan.');
    } finally {
      setSaving(false);
    }
  }

  function handleExport(kind: 'json' | 'csv') {
    const slug = slugifyFileName(metadata.title);
    if (kind === 'json') {
      downloadTextFile(
        `${slug}.json`,
        serializePlanToJson(metadata, days),
        'application/json;charset=utf-8'
      );
    } else {
      downloadTextFile(`${slug}.csv`, serializePlanToCsv(days), 'text/csv;charset=utf-8');
    }
  }

  if (loading) {
    const titleInvalid = metadata.title.length > 0 && metadata.title.trim().length < 3;
  const coverUrlInvalid =
    metadata.cover_image_url.trim().length > 0 && !isSafeHttpUrl(metadata.cover_image_url);

  function jumpToDay(dayNumber: number) {
    if (highlightedDayNumber === dayNumber) {
      setHighlightedDayNumber(null);
      window.requestAnimationFrame(() => setHighlightedDayNumber(dayNumber));
      return;
    }
    setHighlightedDayNumber(dayNumber);
  }

  return (
      <div className="card" role="status">
        <p className="muted">Cargando editor del plan...</p>
      </div>
    );
  }

  if (loadError) {
    const titleInvalid = metadata.title.length > 0 && metadata.title.trim().length < 3;
  const coverUrlInvalid =
    metadata.cover_image_url.trim().length > 0 && !isSafeHttpUrl(metadata.cover_image_url);

  function jumpToDay(dayNumber: number) {
    if (highlightedDayNumber === dayNumber) {
      setHighlightedDayNumber(null);
      window.requestAnimationFrame(() => setHighlightedDayNumber(dayNumber));
      return;
    }
    setHighlightedDayNumber(dayNumber);
  }

  return (
      <div className="card">
        <div className="alert-error" role="alert">
          {loadError}
        </div>
        <div className="mt-md">
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            <span aria-hidden="true">←</span> Volver al catálogo
          </button>
        </div>
      </div>
    );
  }

  const titleInvalid = metadata.title.length > 0 && metadata.title.trim().length < 3;
  const coverUrlInvalid =
    metadata.cover_image_url.trim().length > 0 && !isSafeHttpUrl(metadata.cover_image_url);

  function jumpToDay(dayNumber: number) {
    if (highlightedDayNumber === dayNumber) {
      setHighlightedDayNumber(null);
      window.requestAnimationFrame(() => setHighlightedDayNumber(dayNumber));
      return;
    }
    setHighlightedDayNumber(dayNumber);
  }

  return (
    <div>
      {/* Barra superior del editor */}
      <header className="cms-editor-topbar">
        <div className="cms-editor-title-block">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackClick}>
            <span aria-hidden="true">←</span> Volver al catálogo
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
      </header>

      {saveError ? (
        <div className="alert-error mt-md" role="alert">
          {saveError}
        </div>
      ) : null}

      {saveWarning ? (
        <div className="cms-warning-box mt-md" role="alert">
          {saveWarning}
        </div>
      ) : null}

      {saveSuccess ? (
        <div className="empty-state empty-state-success mt-md" role="status">
          {saveSuccess}
        </div>
      ) : null}

      {enrolledUsersCount > 0 ? (
        <div className="privacy-banner mt-md">
          <strong>Plan con {enrolledUsersCount} inscritos:</strong> al guardar cambios, se preservan
          los identificadores de días y porciones existentes para no perder el avance registrado por
          los usuarios en sus dispositivos.
        </div>
      ) : null}

      {/* Tarjeta 1: Metadatos del Plan */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Información del Plan</h2>
            <p className="muted">
              Datos visibles en el catálogo móvil y en el selector de plan sugerido para grupos.
            </p>
          </div>
          <label className="cms-publish-toggle">
            <input
              type="checkbox"
              role="switch"
              className="native-switch"
              checked={metadata.is_published}
              onChange={() => void handleTogglePublishSwitch()}
              disabled={saving || togglingPublish}
              {...({ switch: '' } as Record<string, string>)}
            />
            <span className="cms-switch-label">
              {togglingPublish
                ? 'Actualizando estado...'
                : metadata.is_published
                  ? 'Publicado (visible en móvil)'
                  : 'Borrador (oculto en móvil)'}
            </span>
          </label>
        </div>

        <div className="cms-meta-grid">
          <div className="field">
            <label htmlFor={titleInputId}>
              Título del plan <span aria-hidden="true">*</span>
            </label>
            <input
              id={titleInputId}
              name="planTitle"
              type="text"
              autoComplete="off"
              placeholder="Ej. Evangelio de Marcos en 16 Días"
              value={metadata.title}
              onChange={(e) => updateMeta('title', e.target.value)}
              minLength={3}
              maxLength={120}
              aria-invalid={titleInvalid ? 'true' : undefined}
              aria-describedby={titleInvalid ? titleErrorId : undefined}
              disabled={saving}
              required
            />
            <span id={titleErrorId} className="field-error-msg">
              El título debe tener al menos 3 caracteres.
            </span>
          </div>

          <div className="field">
            <label htmlFor={categoryInputId}>
              Categoría <span aria-hidden="true">*</span>
            </label>
            <select
              id={categoryInputId}
              name="planCategory"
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
            <label htmlFor={descInputId}>Descripción</label>
            <textarea
              id={descInputId}
              name="planDescription"
              rows={3}
              placeholder="Describe el propósito espiritual del plan, el ritmo diario y a quién está dirigido..."
              value={metadata.description}
              onChange={(e) => updateMeta('description', e.target.value)}
              maxLength={600}
              disabled={saving}
            />
          </div>

          <div className="field">
            <label htmlFor={coverInputId}>URL de imagen de portada (opcional)</label>
            <input
              id={coverInputId}
              name="coverImageUrl"
              type="url"
              inputMode="url"
              spellCheck={false}
              placeholder="https://..."
              value={metadata.cover_image_url}
              onChange={(e) => updateMeta('cover_image_url', e.target.value)}
              aria-invalid={coverUrlInvalid ? 'true' : undefined}
              aria-describedby={coverUrlInvalid ? coverErrorId : undefined}
              disabled={saving}
            />
            <span id={coverErrorId} className="field-error-msg">
              Ingresa una URL válida con https:// o http://.
            </span>
          </div>

          <div className="field field-align-end">
            <label htmlFor={officialCheckboxId} className="cms-checkbox-label pb-xs">
              <input
                id={officialCheckboxId}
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
            <strong className="tabular-nums">{stats.totalDays}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Porciones</span>
            <strong className="tabular-nums">{stats.totalPortions}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Capítulos totales</span>
            <strong className="tabular-nums">{stats.totalChapters}</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Promedio diario</span>
            <strong className="tabular-nums">{stats.averageChaptersPerDay} cap./día</strong>
          </div>
          <div className="mini-kpi">
            <span className="muted">Libros cubiertos</span>
            <strong className="tabular-nums">{stats.uniqueBooksCount} / 66</strong>
          </div>
        </div>
      </section>

      {/* Panel de validación (si hay errores o advertencias) */}
      {errorIssues.length > 0 || warningIssues.length > 0 ? (
        <div
          className={`card ${errorIssues.length > 0 ? 'cms-validation-error' : 'cms-validation-warn'}`}
          role={errorIssues.length > 0 ? 'alert' : 'status'}
        >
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
                    onClick={() => jumpToDay(issue.dayNumber!)}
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
        onClearHighlight={() => setHighlightedDayNumber(null)}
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
        enrolledUsersCount={enrolledUsersCount}
        onClose={() => setImportOpen(false)}
        onApply={handleApplyImport}
      />

      <PlanMobilePreviewModal
        open={previewOpen}
        metadata={metadata}
        days={days}
        onClose={() => setPreviewOpen(false)}
      />

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Cambios sin guardar"
        message="Tienes cambios sin guardar en este plan. ¿Seguro que deseas volver al catálogo?"
        detail="Los cambios que no hayas guardado se perderán."
        confirmLabel="Salir sin guardar"
        cancelLabel="Seguir editando"
        destructive
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          onBack();
        }}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </div>
  );
}
