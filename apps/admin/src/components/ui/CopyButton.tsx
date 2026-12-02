import { useEffect, useRef, useState, type ReactNode } from 'react';

let lastLiveAnnouncement = '';

interface CopyButtonProps {
  text: string;
  className?: string;
  ariaLabel?: string;
  copiedMessage?: string;
  failedMessage?: string;
  children?: ReactNode;
  copiedChildren?: ReactNode;
  failedChildren?: ReactNode;
  /** Si es `true`, muestra también el mensaje corto junto al botón (además de la región `role="status"`). */
  showVisibleTip?: boolean;
}

/**
 * Botón accesible para copiar texto al portapapeles siguiendo Modern Web Guidance:
 * - Comunica tanto el éxito como el fallo (nunca falla silenciosamente).
 * - Nunca deshabilita el botón durante el feedback (preserva foco y reintento).
 * - Usa una región `role="status"` fuera del `<button>` con desambiguación para VoiceOver.
 */
export function CopyButton({
  text,
  className = 'btn btn-secondary btn-sm',
  ariaLabel,
  copiedMessage = 'Copiado',
  failedMessage = 'No se pudo copiar',
  children = 'Copiar',
  copiedChildren = '✓ Copiado',
  failedChildren = 'Error al copiar',
  showVisibleTip = false,
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [announcement, setAnnouncement] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    if (!text) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }

    const nextStatus = ok ? 'copied' : 'failed';
    let message = ok ? copiedMessage : failedMessage;
    // Evita que VoiceOver omita anuncios consecutivos idénticos
    if (message === lastLiveAnnouncement) {
      message += '\u00A0';
    }
    lastLiveAnnouncement = message;

    setStatus(nextStatus);
    setAnnouncement('');
    requestAnimationFrame(() => {
      setAnnouncement(message);
    });

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setAnnouncement('');
      timerRef.current = null;
    }, 2200);
  }

  return (
    <span className="copy-control">
      <button
        type="button"
        className={className}
        aria-label={ariaLabel}
        data-copied={status === 'copied' ? '' : undefined}
        data-failed={status === 'failed' ? '' : undefined}
        onClick={() => void handleCopy()}
      >
        {status === 'copied'
          ? copiedChildren
          : status === 'failed'
            ? failedChildren
            : children}
      </button>
      <span
        role="status"
        className={
          showVisibleTip
            ? `copy-tip ${status !== 'idle' ? 'is-visible' : ''} ${status === 'failed' ? 'is-failed' : ''}`
            : 'visually-hidden'
        }
      >
        {announcement}
      </span>
    </span>
  );
}
