import { useMemo, useState } from 'react';
import {
  expandPlanPortionChapters,
  getPlanCategoryLabel,
  type PlanDayDraft,
  type PlanMetadataDraft,
  type PlanPortion,
} from '@reading-devo/shared';

interface PlanMobilePreviewModalProps {
  open: boolean;
  metadata: PlanMetadataDraft;
  days: PlanDayDraft[];
  onClose: () => void;
}

export function PlanMobilePreviewModal({
  open,
  metadata,
  days,
  onClose,
}: PlanMobilePreviewModalProps) {
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  const safeIndex = Math.min(selectedDayIndex, Math.max(0, days.length - 1));
  const selectedDay = days[safeIndex] ?? null;

  const chapterItems = useMemo(() => {
    if (!selectedDay) return [];
    const mappedPortions: PlanPortion[] = selectedDay.portions.map((p, idx) => ({
      id: p.id ?? `preview-${idx}`,
      plan_day_id: selectedDay.id ?? 'preview-day',
      book_code: p.book_code,
      start_chapter: p.start_chapter,
      end_chapter: p.end_chapter,
      start_verse: p.start_verse,
      end_verse: p.end_verse,
    }));
    return expandPlanPortionChapters(mappedPortions);
  }, [selectedDay]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Vista previa en la app móvil</h2>
            <p className="muted">
              Así verán los usuarios este plan en la pestaña <strong>Planes</strong> y en su lectura
              diaria de <strong>Hoy</strong>.
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="member-detail-scroll">
          <div className="cms-mobile-preview-grid">
            {/* Tarjeta del Catálogo */}
            <div className="cms-phone-frame">
              <div className="cms-phone-label">Catálogo → Pestaña Planes</div>
              <div className="cms-phone-card">
                <div className="cms-phone-meta-row">
                  <span className="cms-phone-cat">{getPlanCategoryLabel(metadata.category)}</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {days.length} {days.length === 1 ? 'día' : 'días'}
                  </span>
                  {metadata.is_official ? (
                    <span className="cms-phone-official">★ Oficial</span>
                  ) : null}
                </div>

                <div className="cms-phone-title">
                  {metadata.title.trim() || 'Título del plan sin definir'}
                </div>

                {metadata.description.trim() ? (
                  <p className="cms-phone-desc">{metadata.description.trim()}</p>
                ) : (
                  <p className="cms-phone-desc" style={{ fontStyle: 'italic' }}>
                    Sin descripción configurada.
                  </p>
                )}

                <div className="cms-phone-actions">
                  <span className="cms-phone-cta">+ Inscribirme</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    Ver detalle ›
                  </span>
                </div>
              </div>
            </div>

            {/* Tarjeta de Lectura Diaria (Hoy) */}
            <div className="cms-phone-frame">
              <div className="cms-phone-header-row">
                <span className="cms-phone-label">Hoy → Mi Plan Diario</span>
                {days.length > 1 ? (
                  <select
                    className="cms-phone-day-select"
                    value={safeIndex}
                    onChange={(e) => setSelectedDayIndex(Number.parseInt(e.target.value, 10) || 0)}
                  >
                    {days.map((d, idx) => (
                      <option key={d.tempId} value={idx}>
                        Día {d.day_number}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>

              {selectedDay ? (
                <div className="cms-phone-card">
                  <div className="cms-phone-title">
                    {metadata.title.trim() || 'Plan sin título'}
                  </div>
                  <div className="cms-phone-day-counter">
                    Día {selectedDay.day_number} de {days.length}
                  </div>

                  {selectedDay.devotional_title ||
                  selectedDay.devotional_text ||
                  selectedDay.memory_verse ? (
                    <div className="cms-phone-devo-box">
                      {selectedDay.devotional_title ? (
                        <strong>{selectedDay.devotional_title}</strong>
                      ) : null}
                      {selectedDay.devotional_text ? (
                        <p>{selectedDay.devotional_text}</p>
                      ) : null}
                      {selectedDay.memory_verse ? (
                        <em>“{selectedDay.memory_verse}”</em>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="cms-phone-checklist">
                    <div className="cms-phone-checklist-head">
                      <span>Lecturas de hoy</span>
                      <span>
                        0/{chapterItems.length}{' '}
                        {chapterItems.length === 1 ? 'capítulo' : 'capítulos'}
                      </span>
                    </div>

                    {chapterItems.length === 0 ? (
                      <p className="muted" style={{ fontSize: 12 }}>
                        Este día no tiene capítulos configurados.
                      </p>
                    ) : (
                      chapterItems.map((item) => (
                        <div key={item.key} className="cms-phone-check-item">
                          <span className="cms-phone-checkbox" aria-hidden="true" />
                          <div>
                            <strong>{item.label}</strong>
                            <div className="table-sub">Toca para marcar como leído</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="empty-state">Agrega al menos un día para previsualizar.</div>
              )}
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Cerrar vista previa
          </button>
        </div>
      </div>
    </div>
  );
}
