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
import { useAdminAuth } from '../context/AuthContext';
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

function downloadJsonFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [busyActionLabel, setBusyActionLabel] = useState<string | null>(null);
  const [planToDelete, setPlanToDelete] = useState<PlanCmsSummary | null>(null);

  const loadRequestIdRef = useRef(0);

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
    setBusyPlanId(plan.id);
    setBusyActionLabel('publish');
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
      setBusyPlanId(null);
      setBusyActionLabel(null);
    }
  }

  async function handleDuplicate(plan: PlanCmsSummary) {
    if (!profile) return;
    setBusyPlanId(plan.id);
    setBusyActionLabel('duplicate');
    setFeedback(null);

    try {
      const res = await duplicatePlan(plan.id, profile.id);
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
      setBusyPlanId(null);
      setBusyActionLabel(null);
    }
  }

  async function handleExportJson(plan: PlanCmsSummary) {
    setBusyPlanId(plan.id);
    setBusyActionLabel('export');
    try {
      const res = await fetchAdminPlanDetail(plan.id);
      if (res.error || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'No se pudo exportar el plan.' });
        return;
      }

      const slug =
        normalizeSearchText(plan.title)
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'plan';

      downloadJsonFile(
        `${slug}.json`,
        serializePlanToJson(res.data.metadata, res.data.days)
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar el plan.',
      });
    } finally {
      setBusyPlanId(null);
      setBusyActionLabel(null);
    }
  }

  async function executeDeletePlan(plan: PlanCmsSummary) {
    setPlanToDelete(null);
    setBusyPlanId(plan.id);
    setBusyActionLabel('delete');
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
      setBusyPlanId(null);
      setBusyActionLabel(null);
    }
  }

  if (view.kind === 'editor' && profile) {
    return (
      <PlanEditorView
        planId={view.planId}
        authorId={profile.id}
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

      {/* KPIs del Catálogo */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div className="muted">Planes en Catálogo</div>
          <div className="stat-value tabular-nums">
            {loading && plans.length === 0 ? '—' : kpis.total}
          </div>
          <div className="kpi-sub">Total registrados en Supabase</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Publicados (Móvil)</div>
          <div className="stat-value stat-success tabular-nums">
            {loading && plans.length === 0 ? '—' : kpis.published}
          </div>
          <div className="kpi-sub">Visibles en pestaña Planes</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Borradores</div>
          <div className="stat-value tabular-nums">
            {loading && plans.length === 0 ? '—' : kpis.drafts}
          </div>
          <div className="kpi-sub">En preparación (solo admin)</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Inscripciones Totales</div>
          <div className="stat-value tabular-nums">
            {loading && plans.length === 0 ? '—' : kpis.enrollments}
          </div>
          <div className="kpi-sub">Lectores inscritos en planes</div>
        </div>
      </div>

      {/* Tabla principal del CMS */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Planes de Lectura</h2>
            <p className="muted">
              Activa el interruptor <strong>Publicado</strong> para mostrar un plan al instante en
              la app móvil.
            </p>
          </div>
        </div>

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
        ) : (
          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby={plansTableCaptionId}
          >
            <table className="responsive-table">
              <caption id={plansTableCaptionId} className="visually-hidden">
                Catálogo de planes de lectura bíblica del CMS
              </caption>
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Duración</th>
                  <th scope="col">Inscritos</th>
                  <th scope="col">Estado (Móvil)</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlans.map((plan) => {
                  const isBusy = busyPlanId === plan.id;
                  const daysMismatch = plan.configured_days_count !== plan.total_days;

                  return (
                    <tr key={plan.id}>
                      <th scope="row" data-label="Plan">
                        <div className="cms-plan-title-cell">
                          <button
                            type="button"
                            className="member-link-btn"
                            onClick={() => {
                              setFeedback(null);
                              setView({ kind: 'editor', planId: plan.id });
                            }}
                          >
                            {plan.title}
                          </button>
                          {plan.is_official ? (
                            <span className="badge badge-info">Oficial</span>
                          ) : null}
                        </div>
                        {plan.description ? (
                          <div className="table-sub cms-plan-desc-preview">{plan.description}</div>
                        ) : null}
                      </th>

                      <td data-label="Categoría">
                        <span className="badge">{getPlanCategoryLabel(plan.category)}</span>
                      </td>

                      <td data-label="Duración" className="tabular-nums">
                        <strong>
                          {plan.total_days} {plan.total_days === 1 ? 'día' : 'días'}
                        </strong>
                        {daysMismatch ? (
                          <div className="table-sub text-danger">
                            {plan.configured_days_count} días configurados
                          </div>
                        ) : (
                          <div className="table-sub">
                            {plan.configured_days_count} configurados
                          </div>
                        )}
                      </td>

                      <td data-label="Inscritos" className="tabular-nums">
                        <strong>{plan.enrolled_users_count}</strong>{' '}
                        <span className="muted">
                          {plan.enrolled_users_count === 1 ? 'usuario' : 'usuarios'}
                        </span>
                      </td>

                      <td data-label="Estado (Móvil)">
                        <label className="cms-publish-toggle">
                          <input
                            type="checkbox"
                            role="switch"
                            className="native-switch"
                            checked={plan.is_published}
                            disabled={isBusy}
                            aria-label={`Publicar plan ${plan.title}`}
                            onChange={() => void handleTogglePublished(plan)}
                            {...({ switch: '' } as Record<string, string>)}
                          />
                          <span
                            className={`badge ${
                              plan.is_published ? 'badge-success' : 'badge-neutral'
                            }`}
                          >
                            {isBusy && busyActionLabel === 'publish'
                              ? 'Actualizando...'
                              : plan.is_published
                                ? 'Publicado'
                                : 'Borrador'}
                          </span>
                        </label>
                      </td>

                      <td data-label="Acciones">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label={`Editar ${plan.title}`}
                            onClick={() => {
                              setFeedback(null);
                              setView({ kind: 'editor', planId: plan.id });
                            }}
                            disabled={isBusy}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label={`Duplicar ${plan.title}`}
                            onClick={() => void handleDuplicate(plan)}
                            disabled={isBusy}
                          >
                            {isBusy && busyActionLabel === 'duplicate' ? '...' : 'Duplicar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Exportar JSON de ${plan.title}`}
                            onClick={() => void handleExportJson(plan)}
                            disabled={isBusy}
                          >
                            {isBusy && busyActionLabel === 'export' ? '...' : 'JSON'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            aria-label={`Eliminar ${plan.title}`}
                            onClick={() => setPlanToDelete(plan)}
                            disabled={isBusy}
                          >
                            {isBusy && busyActionLabel === 'delete' ? '...' : 'Eliminar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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
