import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  PLAN_CATEGORY_OPTIONS,
  TOTAL_BIBLE_CHAPTERS,
  getPlanCategoryLabel,
  normalizeSearchText,
  serializePlanToJson,
  type PlanCategory,
  type PlanCmsSummary,
} from '@reading-devo/shared';
import { PlanEditorView } from '../components/plans/PlanEditorView';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PlanCoverSvg } from '../components/ui/PastoralCharts';
import { useAdminAuth } from '../context/AuthContext';
import { downloadTextFile, slugifyFileName } from '../lib/files';
import {
  deletePlan,
  duplicatePlan,
  fetchAdminPlanDetail,
  fetchAdminPlans,
  togglePlanPublished,
} from '../services/planCmsService';

type StatusFilter = 'all' | 'published' | 'draft';

type EditorMode =
  | { kind: 'catalog' }
  | { kind: 'editor'; planId: string | null; openImportOnMount?: boolean };

interface BannerFeedback {
  type: 'success' | 'error';
  text: string;
}

export function PlansCmsPage() {
  const { profile } = useAdminAuth();

  const searchId = useId();
  const categorySelectId = useId();
  const plansTableCaptionId = useId();

  const [view, setView] = useState<EditorMode>({ kind: 'catalog' });
  const [plans, setPlans] = useState<PlanCmsSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<BannerFeedback | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<PlanCategory | 'all'>('all');

  const [busyActions, setBusyActions] = useState<Record<string, string>>({});
  const [planToDelete, setPlanToDelete] = useState<PlanCmsSummary | null>(null);
  const [previewPlanId, setPreviewPlanId] = useState<string | null>(null);

  const loadRequestIdRef = useRef(0);

  function setPlanBusy(planId: string, action: string | null) {
    setBusyActions((prev) => {
      const next = { ...prev };
      if (action === null) {
        delete next[planId];
      } else {
        next[planId] = action;
      }
      return next;
    });
  }

  const loadPlans = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminPlans();
      if (loadRequestIdRef.current !== requestId) return;

      if (res.error) {
        setLoadError(res.error);
        setPlans([]);
        return;
      }

      setPlans(res.data);
    } catch (err) {
      if (loadRequestIdRef.current !== requestId) return;
      setLoadError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo de planes.');
      setPlans([]);
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const kpis = useMemo(() => {
    const total = plans.length;
    const published = plans.filter((p) => p.is_published).length;
    const drafts = total - published;
    const enrollments = plans.reduce((acc, p) => acc + p.enrolled_users_count, 0);
    return { total, published, drafts, enrollments };
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const query = normalizeSearchText(searchTerm);
    return plans.filter((plan) => {
      if (statusFilter === 'published' && !plan.is_published) return false;
      if (statusFilter === 'draft' && plan.is_published) return false;
      if (categoryFilter !== 'all' && plan.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        normalizeSearchText(plan.title).includes(query) ||
        normalizeSearchText(plan.description).includes(query) ||
        normalizeSearchText(getPlanCategoryLabel(plan.category)).includes(query)
      );
    });
  }, [categoryFilter, plans, searchTerm, statusFilter]);

  async function handleTogglePublished(plan: PlanCmsSummary) {
    const nextPublished = !plan.is_published;
    setPlanBusy(plan.id, 'publish');
    setFeedback(null);

    try {
      const res = await togglePlanPublished(plan.id, nextPublished);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
        return;
      }

      setPlans((prev) =>
        prev.map((item) =>
          item.id === plan.id
            ? {
                ...item,
                is_published: nextPublished,
                updated_at: new Date().toISOString(),
              }
            : item
        )
      );
      setFeedback({
        type: 'success',
        text: nextPublished
          ? `"${plan.title}" fue publicado y ya aparece en la pestaña Planes de la app móvil.`
          : `"${plan.title}" pasó a Borrador y se ocultó del catálogo móvil.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el estado del plan.',
      });
    } finally {
      setPlanBusy(plan.id, null);
    }
  }

  async function handleDuplicate(plan: PlanCmsSummary) {
    if (!profile) return;
    setPlanBusy(plan.id, 'duplicate');
    setFeedback(null);

    try {
      const res = await duplicatePlan(plan.id);
      if (res.error || !res.planId) {
        setFeedback({ type: 'error', text: res.error ?? 'No se pudo duplicar el plan.' });
        return;
      }

      await loadPlans();
      setFeedback({
        type: 'success',
        text: `Se creó el borrador "${plan.title} (Copia)". Puedes editarlo antes de publicarlo.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo duplicar el plan.',
      });
    } finally {
      setPlanBusy(plan.id, null);
    }
  }

  async function handleExportJson(plan: PlanCmsSummary) {
    setPlanBusy(plan.id, 'export');
    setFeedback(null);
    try {
      const res = await fetchAdminPlanDetail(plan.id);
      if (res.error || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'No se pudo exportar el plan.' });
        return;
      }

      const slug = slugifyFileName(plan.title, 'plan');

      downloadTextFile(
        `${slug}.json`,
        serializePlanToJson(res.data.metadata, res.data.days),
        'application/json;charset=utf-8'
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar el plan.',
      });
    } finally {
      setPlanBusy(plan.id, null);
    }
  }

  async function executeDeletePlan(plan: PlanCmsSummary) {
    setPlanToDelete(null);
    setPlanBusy(plan.id, 'delete');
    setFeedback(null);

    try {
      const res = await deletePlan(plan.id);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
        return;
      }

      setPlans((prev) => prev.filter((item) => item.id !== plan.id));
      setFeedback({
        type: 'success',
        text: `El plan "${plan.title}" fue eliminado del catálogo.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el plan.',
      });
    } finally {
      setPlanBusy(plan.id, null);
    }
  }

  if (view.kind === 'editor' && profile) {
    return (
      <PlanEditorView
        planId={view.planId}
        openImportOnMount={view.openImportOnMount}
        onBack={() => {
          setView({ kind: 'catalog' });
          void loadPlans();
        }}
        onSaved={(info) => {
          setFeedback({
            type: 'success',
            text: info.isPublished
              ? `"${info.title}" guardado y publicado en el catálogo móvil.`
              : `Borrador "${info.title}" guardado correctamente.`,
          });
          void loadPlans();
        }}
        onPublishStateChanged={(info) => {
          setFeedback({
            type: 'success',
            text: info.isPublished
              ? `"${info.title}" fue publicado y ya aparece en la pestaña Planes de la app móvil.`
              : `"${info.title}" pasó a Borrador y se ocultó del catálogo móvil.`,
          });
          void loadPlans();
        }}
      />
    );
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Catálogo de Planes (CMS)</h1>
          <p className="muted">
            Crea, edita, importa y publica planes de lectura. Base canónica sincronizada: 66 libros
            ({TOTAL_BIBLE_CHAPTERS} capítulos).
          </p>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadPlans()}
            disabled={loading}
          >
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setFeedback(null);
              setView({ kind: 'editor', planId: null, openImportOnMount: true });
            }}
          >
            Importar CSV / JSON
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFeedback(null);
              setView({ kind: 'editor', planId: null });
            }}
          >
            + Nuevo plan
          </button>
        </div>
      </header>

      {loadError ? (
        <div className="alert-error mt-md" role="alert">
          {loadError}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`${
            feedback.type === 'error' ? 'alert-error' : 'empty-state empty-state-success'
          } alert-dismissible mt-md`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback(null)}
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {/* Pills KPI compactas estilo Stitch */}
      <div className="cms-kpi-pills">
        <span className="cms-kpi-pill tabular-nums">
          📚 {loading && plans.length === 0 ? '—' : kpis.total} Planes totales
        </span>
        <span className="cms-kpi-pill cms-kpi-pill--emerald tabular-nums">
          ✓ {loading && plans.length === 0 ? '—' : kpis.published} Publicados
        </span>
        <span className="cms-kpi-pill cms-kpi-pill--amber tabular-nums">
          ✎ {loading && plans.length === 0 ? '—' : kpis.drafts} Borradores
        </span>
        <span className="cms-kpi-pill cms-kpi-pill--teal tabular-nums">
          👥 {loading && plans.length === 0 ? '—' : kpis.enrollments} Inscripciones activas
        </span>
      </div>

      {/* Filtros + Catálogo visual con Vista Previa Móvil */}
      <section className="stitch-panel-card">
        <search className="toolbar" aria-label="Buscar y filtrar planes de lectura">
          <label htmlFor={searchId} className="visually-hidden">
            Buscar plan por título o descripción
          </label>
          <input
            id={searchId}
            type="search"
            className="search-input"
            enterKeyHint="search"
            placeholder="Buscar plan por título o descripción..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <div className="cms-catalog-filters">
            <div className="filter-pills" role="group" aria-label="Filtrar por estado de publicación">
              {(
                [
                  ['all', `Todos (${kpis.total})`],
                  ['published', `Publicados (${kpis.published})`],
                  ['draft', `Borradores (${kpis.drafts})`],
                ] as Array<[StatusFilter, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`pill-btn ${statusFilter === value ? 'active' : ''}`}
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label htmlFor={categorySelectId} className="visually-hidden">
              Filtrar por categoría
            </label>
            <select
              id={categorySelectId}
              className="cms-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as PlanCategory | 'all')}
            >
              {PLAN_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value === 'all' ? 'Todas las categorías' : opt.label}
                </option>
              ))}
            </select>
          </div>
        </search>

        {loading && plans.length === 0 ? (
          <p className="muted mt-md" role="status">
            Cargando planes del catálogo...
          </p>
        ) : plans.length === 0 ? (
          <div className="empty-hero">
            <h3>Aún no hay planes registrados</h3>
            <p className="muted empty-hero-desc">
              Crea tu primer plan usando el generador asistido o importa una programación desde CSV
              / JSON para publicarlo en la app móvil.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setView({ kind: 'editor', planId: null })}
            >
              + Crear primer plan
            </button>
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="empty-state">
            No se encontraron planes con los filtros seleccionados.
          </div>
        ) : (() => {
          const previewPlan =
            filteredPlans.find((p) => p.id === previewPlanId) ?? filteredPlans[0];

          return (
            <section className="cms-split-layout mt-md" aria-labelledby={plansTableCaptionId}>
              <h2 id={plansTableCaptionId} className="visually-hidden">
                Catálogo visual de planes de lectura bíblica del CMS
              </h2>

              <div className="cms-plan-cards-list">
                {filteredPlans.map((plan) => {
                  const busyAction = busyActions[plan.id] ?? null;
                  const isBusy = busyAction !== null;
                  const isSelected = previewPlan?.id === plan.id;
                  const displayDays = plan.configured_days_count;

                  return (
                    <article
                      key={plan.id}
                      className={`cms-plan-card ${isSelected ? 'selected' : ''}`}
                    >
                      <PlanCoverSvg
                        category={plan.category}
                        coverImageUrl={plan.cover_image_url}
                      />

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', minInlineSize: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span className="badge badge-neutral">
                              {getPlanCategoryLabel(plan.category)}
                            </span>
                            <span className="muted tabular-nums" style={{ fontSize: '0.78rem' }}>
                              ·{' '}
                              {displayDays === 0
                                ? 'Sin días configurados'
                                : `${displayDays} ${displayDays === 1 ? 'día' : 'días'}`}
                            </span>
                            {plan.is_official ? (
                              <span className="badge badge-info">Oficial</span>
                            ) : null}
                          </div>

                          <span className={`badge ${plan.is_published ? 'badge-success' : 'badge-neutral'}`}>
                            {plan.is_published ? 'Publicado' : 'Borrador'}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="cms-plan-title-btn"
                          aria-pressed={isSelected}
                          onClick={() => setPreviewPlanId(plan.id)}
                        >
                          {plan.title}
                        </button>

                        {plan.description ? (
                          <p className="muted" style={{ fontSize: '0.84rem', lineHeight: 1.45 }}>
                            {plan.description}
                          </p>
                        ) : null}

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.5rem',
                            flexWrap: 'wrap',
                            marginTop: 'auto',
                            paddingTop: '0.35rem',
                          }}
                        >
                          <span className="muted tabular-nums" style={{ fontSize: '0.8rem' }}>
                            👥 {plan.enrolled_users_count}{' '}
                            {plan.enrolled_users_count === 1 ? 'inscrito' : 'inscritos'}
                          </span>

                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setFeedback(null);
                                setView({ kind: 'editor', planId: plan.id });
                              }}
                              disabled={isBusy}
                            >
                              Editar días
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleDuplicate(plan)}
                              disabled={isBusy}
                            >
                              {busyAction === 'duplicate' ? '...' : 'Duplicar'}
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${plan.is_published ? 'btn-secondary' : 'btn-primary'}`}
                              onClick={() => void handleTogglePublished(plan)}
                              disabled={isBusy}
                            >
                              {busyAction === 'publish'
                                ? '...'
                                : plan.is_published
                                  ? 'Ocultar'
                                  : 'Publicar'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void handleExportJson(plan)}
                              disabled={isBusy}
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost-danger btn-sm"
                              onClick={() => setPlanToDelete(plan)}
                              disabled={isBusy}
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Marco de Vista Previa Móvil en vivo */}
              {previewPlan ? (
                <aside className="cms-preview-dock" aria-label="Vista previa en app móvil">
                  <div className="stitch-panel-header" style={{ marginBlockEnd: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem' }}>📱 Vista Previa en App Móvil</strong>
                    <span className="group-bar-pill group-bar-pill--emerald">En vivo</span>
                  </div>

                  <div className="phone-frame-mock">
                    <div className="phone-frame-hero">
                      <PlanCoverSvg
                        category={previewPlan.category}
                        coverImageUrl={previewPlan.cover_image_url}
                      />
                      <div className="phone-frame-scrim">
                        <span
                          style={{
                            alignSelf: 'flex-start',
                            background: 'var(--warning-bg)',
                            color: 'var(--warning-text)',
                            borderRadius: '999px',
                            padding: '0.12rem 0.55rem',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                          }}
                        >
                          {getPlanCategoryLabel(previewPlan.category)} ·{' '}
                          {previewPlan.configured_days_count === 0
                            ? 'Sin días'
                            : `${previewPlan.configured_days_count} ${
                                previewPlan.configured_days_count === 1 ? 'día' : 'días'
                              }`}
                        </span>
                        <strong style={{ fontSize: '0.98rem', lineHeight: 1.2 }}>
                          {previewPlan.title}
                        </strong>
                      </div>
                    </div>

                    <div className="phone-frame-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem' }}>
                        <span className="muted">Avance del plan</span>
                        <strong style={{ color: 'var(--primary-text)' }}>
                          {previewPlan.configured_days_count > 0
                            ? `Día 1 de ${previewPlan.configured_days_count}`
                            : 'Sin días configurados'}
                        </strong>
                      </div>
                      <div className="group-bar-track" style={{ blockSize: '6px' }}>
                        <div
                          className="group-bar-fill group-bar-fill--emerald"
                          style={{ width: previewPlan.configured_days_count > 0 ? '10%' : '0%' }}
                        />
                      </div>

                      <div
                        style={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: '14px',
                          padding: '0.75rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="group-bar-pill group-bar-pill--emerald" style={{ fontSize: '0.68rem' }}>
                            Día 1
                          </span>
                          <span className="muted" style={{ fontSize: '0.68rem' }}>
                            Lectura de hoy
                          </span>
                        </div>
                        <p className="muted" style={{ fontSize: '0.75rem', lineHeight: 1.4 }}>
                          {previewPlan.description ||
                            'Comienza tu recorrido diario con porciones claras y reflexiones devocionales.'}
                        </p>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm btn-full"
                          onClick={() => {
                            setFeedback(null);
                            setView({ kind: 'editor', planId: previewPlan.id });
                          }}
                        >
                          Editar contenido del plan
                        </button>
                      </div>
                    </div>
                  </div>

                  <p className="muted text-center" style={{ fontSize: '0.76rem' }}>
                    Así verán este plan los miembros en iOS y Android al inscribirse.
                  </p>
                </aside>
              ) : null}
            </section>
          );
        })()}
      </section>

      <ConfirmDialog
        open={Boolean(planToDelete)}
        title="Eliminar plan permanentemente"
        message={
          planToDelete
            ? `¿Seguro que deseas eliminar permanentemente el plan "${planToDelete.title}"?`
            : ''
        }
        detail={
          planToDelete && planToDelete.enrolled_users_count > 0
            ? `ATENCIÓN: Este plan tiene ${planToDelete.enrolled_users_count} ${
                planToDelete.enrolled_users_count === 1
                  ? 'usuario inscrito'
                  : 'usuarios inscritos'
              }. Sus inscripciones se eliminarán (aunque su historial de capítulos leídos y Biblia se mantienen intactos). Si solo quieres ocultarlo del catálogo, te recomendamos cambiarlo a Borrador.`
            : 'Se eliminarán todos sus días y porciones configuradas.'
        }
        confirmLabel="Eliminar plan"
        destructive
        onConfirm={() => {
          if (planToDelete) {
            void executeDeletePlan(planToDelete);
          }
        }}
        onCancel={() => setPlanToDelete(null)}
      />
    </div>
  );
}
