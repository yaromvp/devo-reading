import { useEffect, useId, useMemo, useState } from 'react';
import {
  buildEncouragementMessage,
  formatLastReadingLabel,
  type MemberPastoralSummary,
} from '@reading-devo/shared';
import { CopyButton } from './ui/CopyButton';
import { ModalDialog } from './ui/ModalDialog';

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
  const titleId = useId();
  const textId = useId();
  const hintId = useId();

  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!member) return;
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

  const whatsappUrl = useMemo(() => {
    const url = new URL('https://wa.me/');
    url.searchParams.set('text', message);
    return url.toString();
  }, [message]);

  const mailtoUrl = useMemo(() => {
    if (!member?.email) return null;
    const mailSubject = `Un saludo de ánimo desde ${groupName}`;
    const params = new URLSearchParams({
      subject: mailSubject,
      body: message,
    });
    return `mailto:${encodeURIComponent(member.email)}?${params.toString()}`;
  }, [groupName, member?.email, message]);

  return (
    <ModalDialog open={Boolean(member)} titleId={titleId} onClose={onClose}>
      {member ? (
        <>
          <div className="modal-header">
            <div>
              <h2 id={titleId}>Enviar mensaje de ánimo</h2>
              <p className="muted">
                Para <strong>{member.fullName}</strong> · Grupo {groupName}
              </p>
            </div>
            <button
              type="button"
              className="icon-close"
              onClick={onClose}
              aria-label="Cerrar diálogo"
            >
              <span aria-hidden="true">✕</span>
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

          <div className="field mt-md">
            <label htmlFor={textId}>Mensaje personalizado (editable)</label>
            <span id={hintId} className="field-hint">
              Tono pastoral de gracia: anima sin presionar ni generar culpa.
            </span>
            <textarea
              id={textId}
              name="encouragementMessage"
              rows={5}
              value={message}
              aria-describedby={hintId}
              autoFocus
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <CopyButton
              text={message}
              className="btn btn-secondary"
              copiedMessage="Mensaje copiado al portapapeles"
              failedMessage="No se pudo copiar el mensaje"
              copiedChildren="✓ Mensaje copiado"
              failedChildren="No se pudo copiar"
            >
              Copiar mensaje
            </CopyButton>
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
              <button type="button" className="btn btn-primary" disabled>
                Sin correo registrado
              </button>
            )}
          </div>
        </>
      ) : null}
    </ModalDialog>
  );
}
