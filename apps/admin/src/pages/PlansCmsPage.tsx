import { useCallback, useEffect, useMemo, useState } from 'react';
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
  URL.revokeObjectURL(url);
}

export function PlansCmsPage() {
  const { profile } = useAdminAuth();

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

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchAdminPlans();
    setLoading(false);

    if (res.error) {
      setLoadError(res.error);
      setPlans([]);
      return;
    }

    setPlans(res.data);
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

    const res = await togglePlanPublished(plan.id, nextPublished);
    setBusyPlanId(null);
    setBusyActionLabel(null);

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
  }

  async function handleDuplicate(plan: PlanCmsSummary) {
    if (!profile) return;
    setBusyPlanId(plan.id);
    setBusyActionLabel('duplicate');
    setFeedback(null);

    const res = await duplicatePlan(plan.id, profile.id);
    setBusyPlanId(null);
    setBusyActionLabel(null);

    if (res.error || !res.planId) {
      setFeedback({ type: 'error', text: res.error ?? 'No se pudo duplicar el plan.' });
      return;
    }

    await loadPlans();
    setFeedback({
      type: 'success',
      text: `Se creó el borrador "${plan.title} (Copia)". Puedes editarlo antes de publicarlo.`,
    });
  }

  async function handleExportJson(plan: PlanCmsSummary) {
    setBusyPlanId(plan.id);
    setBusyActionLabel('export');
    const res = await fetchAdminPlanDetail(plan.id);
    setBusyPlanId(null);
    setBusyActionLabel(null);

    if (res.error || !res.data) {
      setFeedback({ type: 'error', text: res.error ?? 'No se pudo exportar el plan.' });
      return;
    }

    const slug =
      plan.title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'plan';

    downloadJsonFile(
      `${slug}.json`,
      serializePlanToJson(res.data.metadata, res.data.days)
    );
  }

  async function handleDelete(plan: PlanCmsSummary) {
    const enrollWarning =
      plan.enrolled_users_count > 0
        ? `\n\nATENCIÓN: Este plan tiene ${plan.enrolled_users_count} ${
            plan.enrolled_users_count === 1 ? 'usuario inscrito' : 'usuarios inscritos'
          }. Sus inscripciones se eliminarán (aunque su historial de capítulos leídos y Biblia 66 se mantienen intactos). Si solo quieres ocultarlo del catálogo, te recomendamos cambiarlo a Borrador.`
        : '';

    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar permanentemente el plan "${plan.title}"?${enrollWarning}`
    );
    if (!confirmed) return;

    setBusyPlanId(plan.id);
    setBusyActionLabel('delete');
    setFeedback(null);

    const res = await deletePlan(plan.id);
    setBusyPlanId(null);
    setBusyActionLabel(null);

    if (res.error) {
      setFeedback({ type: 'error', text: res.error });
      return;
    }

    setPlans((prev) => prev.filter((item) => item.id !== plan.id));
    setFeedback({
      type: 'success',
      text: `El plan "${plan.title}" fue eliminado del catálogo.`,
    });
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
      <div className="page-header">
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
      </div>

      {loadError ? (
        <div className="alert-error" style={{ marginTop: 16 }}>
          {loadError}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={
            feedback.type === 'error'
              ? 'alert-error'
              : 'empty-state empty-state-success'
          }
          style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', gap: 12 }}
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
          <div className="stat-value">{loading && plans.length === 0 ? '—' : kpis.total}</div>
          <div className="kpi-sub">Total registrados en Supabase</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Publicados (Móvil)</div>
          <div className="stat-value stat-success">
            {loading && plans.length === 0 ? '—' : kpis.published}
          </div>
          <div className="kpi-sub">Visibles en pestaña Planes</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Borradores</div>
          <div className="stat-value">{loading && plans.length === 0 ? '—' : kpis.drafts}</div>
          <div className="kpi-sub">En preparación (solo admin)</div>
        </div>

        <div className="card kpi-card">
          <div className="muted">Inscripciones Totales</div>
          <div className="stat-value">
            {loading && plans.length === 0 ? '—' : kpis.enrollments}
          </div>
          <div className="kpi-sub">Lectores inscritos en planes</div>
        </div>
      </div>

      {/* Tabla principal del CMS */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Planes de Lectura</h3>
            <p className="muted">
              Activa el interruptor <strong>Publicado</strong> para mostrar un plan al instante en
              la app móvil.
            </p>
          </div>
        </div>

        <div className="toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Buscar plan por título o descripción..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <div className="cms-catalog-filters">
            <div className="filter-pills">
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
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              className="cms-category-select"
              aria-label="Filtrar por categoría"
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
        </div>

        {loading && plans.length === 0 ? (
          <p className="muted" style={{ marginTop: 16 }}>
            Cargando planes del catálogo...
          </p>
        ) : plans.length === 0 ? (
          <div className="empty-hero">
            <h3>Aún no hay planes registrados</h3>
            <p className="muted" style={{ maxWidth: 460 }}>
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
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Categoría</th>
                  <th>Duración</th>
                  <th>Inscritos</th>
                  <th>Estado (Móvil)</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlans.map((plan) => {
                  const isBusy = busyPlanId === plan.id;
                  const daysMismatch = plan.configured_days_count !== plan.total_days;

                  return (
                    <tr key={plan.id}>
                      <td>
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
                      </td>

                      <td>
                        <span className="badge">{getPlanCategoryLabel(plan.category)}</span>
                      </td>

                      <td>
                        <strong>
                          {plan.total_days} {plan.total_days === 1 ? 'día' : 'días'}
                        </strong>
                        {daysMismatch ? (
                          <div className="table-sub" style={{ color: 'var(--danger)' }}>
                            {plan.configured_days_count} días configurados
                          </div>
                        ) : (
                          <div className="table-sub">
                            {plan.configured_days_count} configurados
                          </div>
                        )}
                      </td>

                      <td>
                        <strong>{plan.enrolled_users_count}</strong>{' '}
                        <span className="muted">
                          {plan.enrolled_users_count === 1 ? 'usuario' : 'usuarios'}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={plan.is_published}
                          className="cms-publish-toggle"
                          disabled={isBusy}
                          onClick={() => void handleTogglePublished(plan)}
                        >
                          <span
                            className={`cms-switch-track ${plan.is_published ? 'checked' : ''}`}
                            aria-hidden="true"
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
                        </button>
                      </td>

                      <td>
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
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handleDuplicate(plan)}
                            disabled={isBusy}
                          >
                            {isBusy && busyActionLabel === 'duplicate' ? '...' : 'Duplicar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => void handleExportJson(plan)}
                            disabled={isBusy}
                          >
                            {isBusy && busyActionLabel === 'export' ? '...' : 'JSON'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            onClick={() => void handleDelete(plan)}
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
      </div>
    </div>
  );
}
