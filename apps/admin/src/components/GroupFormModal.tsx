import { useEffect, useState, type FormEvent } from 'react';
import type { GroupWithMeta } from '@reading-devo/shared';
import {
  createGroup,
  fetchPublishedPlans,
  updateGroup,
  type AdminPlanOption,
} from '../services/pastoralService';

interface GroupFormModalProps {
  open: boolean;
  leaderId: string;
  initialGroup: GroupWithMeta | null;
  onClose: () => void;
  onSaved: (groupId: string) => void;
}

export function GroupFormModal({
  open,
  leaderId,
  initialGroup,
  onClose,
  onSaved,
}: GroupFormModalProps) {
  const isEditing = Boolean(initialGroup);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [activePlanId, setActivePlanId] = useState<string>('');
  const [plans, setPlans] = useState<AdminPlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setName(initialGroup?.name ?? '');
    setDescription(initialGroup?.description ?? '');
    setActivePlanId(initialGroup?.activePlanId ?? '');
    setError(null);

    let cancelled = false;
    setLoadingPlans(true);
    fetchPublishedPlans()
      .then((res) => {
        if (!cancelled) setPlans(res.data);
      })
      .finally(() => {
        if (!cancelled) setLoadingPlans(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialGroup, open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 3) {
      setError('El nombre del grupo debe tener al menos 3 caracteres.');
      return;
    }

    setError(null);
    setSubmitting(true);

    const planValue = activePlanId.trim() === '' ? null : activePlanId;
    const result = initialGroup
      ? await updateGroup(initialGroup.id, {
          name,
          description,
          activePlanId: planValue,
        })
      : await createGroup({
          leaderId,
          name,
          description,
          activePlanId: planValue,
        });

    setSubmitting(false);

    if (result.error || !result.data) {
      setError(result.error ?? 'No se pudo guardar el grupo.');
      return;
    }

    onSaved(result.data.id);
    onClose();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{isEditing ? 'Editar grupo' : 'Nuevo grupo de discipulado'}</h2>
            <p className="muted">
              {isEditing
                ? 'Actualiza el nombre, descripción o plan sugerido del grupo.'
                : 'Se generará automáticamente un código único de invitación para tus miembros.'}
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label htmlFor="group-name">Nombre del grupo *</label>
            <input
              id="group-name"
              type="text"
              placeholder="Ej. Jóvenes Zona Norte"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              maxLength={80}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="group-description">Descripción (opcional)</label>
            <textarea
              id="group-description"
              rows={3}
              placeholder="Ej. Célula semanal de discipulado y seguimiento de lectura bíblica"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={240}
              disabled={submitting}
            />
          </div>

          <div className="field">
            <label htmlFor="group-plan">Plan de lectura sugerido (opcional)</label>
            <select
              id="group-plan"
              value={activePlanId}
              onChange={(e) => setActivePlanId(e.target.value)}
              disabled={submitting || loadingPlans}
            >
              <option value="">Sin plan fijo (ritmo libre o plan individual)</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title} ({plan.total_days} días)
                </option>
              ))}
            </select>
          </div>

          {error ? <div className="alert-error">{error}</div> : null}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? 'Guardando...'
                : isEditing
                  ? 'Guardar cambios'
                  : 'Crear grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
