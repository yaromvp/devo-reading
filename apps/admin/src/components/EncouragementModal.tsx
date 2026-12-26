import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  buildEncouragementMessage,
  ENCOURAGEMENT_MAX_LENGTH,
  formatLastReadingLabel,
  getPeerEncouragementPresets,
  type MemberPastoralSummary,
} from '@reading-devo/shared';
import { sendGroupEncouragement } from '../services/pastoralService';
import { CopyButton } from './ui/CopyButton';
import { ModalDialog } from './ui/ModalDialog';

interface EncouragementModalProps {
  member: MemberPastoralSummary | null;
  groupId?: string | null;
  groupName: string;
  onClose: () => void;
}

export function EncouragementModal({
  member,
  groupId,
  groupName,
  onClose,
}: EncouragementModalProps) {
  const titleId = useId();
  const textId = useId();
  const hintId = useId();
  const errorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [message, setMessage] = useState('');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [sendingInApp, setSendingInApp] = useState(false);
  const [sentInApp, setSentInApp] = useState(false);
  const [inAppError, setInAppError] = useState<string | null>(null);
  const sendRequestIdRef = useRef(0);

  useEffect(() => {
    sendRequestIdRef.current += 1;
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
    setHasInteracted(false);
    setSendingInApp(false);
    setSentInApp(false);
    setInAppError(null);
  }, [groupId, groupName, member]);

  const presets = useMemo(() => {
    if (!member) return [];
    return getPeerEncouragementPresets({
      friendName: member.fullName,
      hasReadToday: member.hasReadToday,
      currentStreak: member.currentStreak,
    });
  }, [member]);

  const trimmedLength = message.trim().length;
  const validationError = useMemo(() => {
    if (!hasInteracted) return null;
    if (trimmedLength === 0) {
      return 'Escribe un breve mensaje de ánimo antes de enviar.';
    }
    if (trimmedLength > ENCOURAGEMENT_MAX_LENGTH) {
      return `Para enviar dentro de la app, mantén el mensaje en máximo ${ENCOURAGEMENT_MAX_LENGTH} caracteres.`;
    }
    return null;
  }, [hasInteracted, trimmedLength]);

  const displayedError = inAppError ?? validationError;
  const describedBy = displayedError ? `${hintId} ${errorId}` : hintId;

  const whatsappUrl = useMemo(() => {
    const url = new URL('https://wa.me/');
    url.searchParams.set('text', message);
    return url.toString();
  }, [message]);

  const mailtoUrl = useMemo(() => {
    if (!member?.email) return null;
    const mailSubject = `Un saludo de ánimo desde ${groupName}`;
    return `mailto:${encodeURIComponent(member.email)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(message)}`;
  }, [groupName, member?.email, message]);

  async function handleSendInApp() {
    if (!member || !groupId || sendingInApp || sentInApp) return;
    setHasInteracted(true);
    setInAppError(null);

    if (trimmedLength === 0 || trimmedLength > ENCOURAGEMENT_MAX_LENGTH) {
      textareaRef.current?.focus();
      return;
    }

    const reqId = ++sendRequestIdRef.current;
    setSendingInApp(true);
    try {
      const res = await sendGroupEncouragement({
        groupId,
        recipientId: member.userId,
        message,
      });
      if (sendRequestIdRef.current !== reqId) return;
      if (res.error) {
        setInAppError(res.error);
        return;
      }
      setSentInApp(true);
    } finally {
      if (sendRequestIdRef.current === reqId) {
        setSendingInApp(false);
      }
    }
  }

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
            {member.hasReadToday ? (
              <span className="badge badge-success">
                <span aria-hidden="true">✓</span> Leyó hoy
              </span>
            ) : null}
            {member.currentStreak >= 1 ? (
              <span className="badge badge-streak">
                <span aria-hidden="true">🔥</span> {member.currentStreak}{' '}
                {member.currentStreak === 1 ? 'día' : 'días'}
              </span>
            ) : null}
            <span className="muted">
              {member.activePlanTitle ? `Plan: ${member.activePlanTitle}` : 'Lectura libre'}
            </span>
          </div>

          {presets.length > 0 ? (
            <div className="encourage-presets" role="group" aria-label="Frases rápidas de ánimo">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`pill-btn ${message.trim() === preset.text.trim() ? 'active' : ''}`}
                  aria-pressed={message.trim() === preset.text.trim()}
                  onClick={() => {
                    setMessage(preset.text);
                    setInAppError(null);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="field mt-sm">
            <div className="field-label-row">
              <label htmlFor={textId}>Mensaje personalizado (editable)</label>
              <span className="muted tabular-nums" aria-live="off">
                {trimmedLength}/{ENCOURAGEMENT_MAX_LENGTH}
              </span>
            </div>
            <span id={hintId} className="field-hint">
              Tono pastoral de gracia: anima sin presionar ni generar culpa.
            </span>
            <textarea
              ref={textareaRef}
              id={textId}
              name="encouragementMessage"
              rows={5}
              value={message}
              aria-describedby={describedBy}
              aria-invalid={displayedError ? 'true' : 'false'}
              autoFocus
              onBlur={() => setHasInteracted(true)}
              onChange={(e) => {
                setMessage(e.target.value);
                if (inAppError) setInAppError(null);
              }}
            />
            {displayedError ? (
              <p id={errorId} className="field-error-text" role="alert">
                {displayedError}
              </p>
            ) : null}
          </div>

          <div role="status" aria-live="polite" className="encourage-status-slot">
            {sentInApp ? (
              <p className="encourage-sent-banner">
                <span aria-hidden="true">✓</span> Ánimo enviado en la app. {member.fullName} lo verá al abrir su pestaña Hoy.
              </p>
            ) : null}
          </div>

          <div className="modal-actions">
            {groupId ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSendInApp()}
                disabled={sendingInApp || sentInApp}
              >
                {sendingInApp
                  ? 'Enviando...'
                  : sentInApp
                    ? '✓ Enviado en la app'
                    : 'Enviar en la app'}
              </button>
            ) : null}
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
              <a className="btn btn-secondary" href={mailtoUrl}>
                Enviar por correo
              </a>
            ) : (
              <button type="button" className="btn btn-secondary" disabled>
                Sin correo registrado
              </button>
            )}
          </div>
        </>
      ) : null}
    </ModalDialog>
  );
}
