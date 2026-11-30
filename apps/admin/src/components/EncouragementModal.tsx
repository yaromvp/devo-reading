import { useEffect, useState } from 'react';
import {
  buildEncouragementMessage,
  formatLastReadingLabel,
  type MemberPastoralSummary,
} from '@reading-devo/shared';

interface EncouragementModalProps {
  member: MemberPastoralSummary | null;
  groupName: string;
  onClose: () => void;
}

export function EncouragementModal({
  member,
  groupName,
  onClose,
}: EncouragementModalProps) {
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!member) return;
    setCopied(false);
    setMessage(
      buildEncouragementMessage({
        memberName: member.fullName,
        groupName,
        daysSinceLastReading: member.daysSinceLastReading,
        activePlanTitle: member.activePlanTitle,
        needsFollowUp: member.needsFollowUp,
      })
    );
  }, [groupName, member]);

  if (!member) return null;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  const mailSubject = `Un saludo de ánimo desde ${groupName}`;
  const mailtoUrl = member.email
    ? `mailto:${encodeURIComponent(member.email)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(message)}`
    : null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback silencioso si el navegador restringe el portapapeles
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Enviar mensaje de ánimo</h2>
            <p className="muted">
              Para <strong>{member.fullName}</strong> · Grupo {groupName}
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="modal-meta-row">
          <span className={`badge ${member.needsFollowUp ? 'badge-danger' : 'badge-success'}`}>
            {formatLastReadingLabel(member.lastReadingDate, member.daysSinceLastReading)}
          </span>
          <span className="muted">
            {member.activePlanTitle ? `Plan: ${member.activePlanTitle}` : 'Lectura libre'}
          </span>
          {member.email ? <span className="muted">{member.email}</span> : null}
        </div>

        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="encouragement-text">Mensaje personalizado (editable)</label>
          <textarea
            id="encouragement-text"
            rows={5}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (copied) setCopied(false);
            }}
          />
          <span className="field-hint">
            Tono pastoral de gracia: anima sin presionar ni generar culpa.
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={() => void handleCopy()}>
            {copied ? '✓ Mensaje copiado' : 'Copiar mensaje'}
          </button>
          <a
            className="btn btn-whatsapp"
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir en WhatsApp
          </a>
          {mailtoUrl ? (
            <a className="btn btn-primary" href={mailtoUrl}>
              Enviar por correo
            </a>
          ) : (
            <button type="button" className="btn btn-primary" disabled title="Sin correo registrado">
              Sin correo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
