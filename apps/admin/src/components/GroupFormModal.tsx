import { useEffect, useId, useState, type FormEvent } from 'react';
import type { GroupWithMeta } from '@reading-devo/shared';
import {
  createGroup,
  fetchPublishedPlans,
  updateGroup,
  type AdminPlanOption,
} from '../services/pastoralService';
import { ModalDialog } from './ui/ModalDialog';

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
  const titleId = useId();
  const nameId = useId();
  const nameErrorId = useId();
  const descId = useId();
  const planId = useId();

  const isEditing = Boolean(initialGroup);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [activePlanId, setActivePlanId] = useState<string>('');
  const [plans, setPlans] = useState<AdminPlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameInvalid, setNameInvalid] = useState(false);

  useEffect(() => {
    if (!open) return;

    setName(initialGroup?.name ?? '');
    setDescription(initialGroup?.description ?? '');
    setActivePlanId(initialGroup?.activePlanId ?? '');
    setError(null);
    setPlansError(null);
    setNameInvalid(false);

    let cancelled = false;
    setLoadingPlans(true);
    fetchPublishedPlans()
      .then((res) => {
        if (cancelled) return;
        setPlans(res.data);
        if (res.error) {
          setPlansError(res.error);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPlansError(
            err instanceof Error ? err.message : 'No se pudo cargar el catálogo de planes.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPlans(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialGroup, open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 3) {
      setNameInvalid(true);
      setError('El nombre del grupo debe tener al menos 3 caracteres.');
      return;
    }

    setNameInvalid(false);
    setError(null);
    setSubmitting(true);

    try {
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

      if (result.error || !result.data) {
        setError(result.error ?? 'No se pudo guardar el grupo.');
        return;
      }

      onSaved(result.data.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el grupo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      titleId={titleId}
      onClose={onClose}
      closedBy={submitting ? 'none' : 'any'}
    >
      <div className="modal-header">
        <div>
          <h2 id={titleId}>{isEditing ? 'Editar grupo' : 'Nuevo grupo de discipulado'}</h2>
          <p className="muted">
            {isEditing
              ? 'Actualiza el nombre, descripción o plan sugerido del grupo.'
              : 'Se generará automáticamente un código único de invitación para tus miembros.'}
          </p>
        </div>
        <button
          type="button"
          className="icon-close"
          onClick={onClose}
          disabled={submitting}
          aria-label="Cerrar diálogo"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="field">
          <label htmlFor={nameId}>
            Nombre del grupo <span aria-hidden="true">*</span>
          </label>
          <input
            id={nameId}
            name="groupName"
            type="text"
            placeholder="Ej. Jóvenes Zona Norte"
            value={name}
            minLength={3}
            maxLength={80}
            enterKeyHint="next"
            autoFocus
            aria-invalid={nameInvalid ? 'true' : undefined}
            aria-describedby={nameInvalid ? nameErrorId : undefined}
            onBlur={() => {
              if (name.trim().length > 0 && name.trim().length < 3) {
                setNameInvalid(true);
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setName(nextVal);
              if (nameInvalid && nextVal.trim().length >= 3) {
                setNameInvalid(false);
              }
              if (error) setError(null);
            }}
            disabled={submitting}
            required
          />
          <span id={nameErrorId} className="field-error-msg">
            Ingresa al menos 3 caracteres para el nombre del grupo.
          </span>
        </div>

        <div className="field">
          <label htmlFor={descId}>Descripción (opcional)</label>
          <textarea
            id={descId}
            name="groupDescription"
            rows={3}
            placeholder="Ej. Célula semanal de discipulado y seguimiento de lectura bíblica"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={240}
            disabled={submitting}
          />
        </div>

        <div className="field">
          <label htmlFor={planId}>Plan de lectura sugerido (opcional)</label>
          <select
            id={planId}
            name="activePlanId"
            value={activePlanId}
            onChange={(e) => setActivePlanId(e.target.value)}
            disabled={submitting || loadingPlans}
          >
            <option value="">Sin plan fijo (ritmo libre o plan individual)</option>
            {initialGroup?.activePlanId &&
            !plans.some((plan) => plan.id === initialGroup.activePlanId) ? (
              <option value={initialGroup.activePlanId}>
                {initialGroup.activePlanTitle || 'Plan actual'} (no publicado)
              </option>
            ) : null}
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title} ({plan.total_days} días)
              </option>
            ))}
          </select>
          {plansError ? (
            <span className="text-danger text-xs mt-2xs" role="alert">
              No se pudieron cargar los planes publicados: {plansError}
            </span>
          ) : null}
        </div>

        {error ? (
          <div className="alert-error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={submitting}
          >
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
    </ModalDialog>
  );
}
