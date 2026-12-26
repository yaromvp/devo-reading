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
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [announcement, setAnnouncement] = useState('');
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    if (!text) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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

    if (!mountedRef.current) return;

    const nextStatus = ok ? 'copied' : 'failed';
    let message = ok ? copiedMessage : failedMessage;
    // Evita que VoiceOver omita anuncios consecutivos idénticos
    if (message === lastLiveAnnouncement) {
      message += '\u00A0';
    }
    lastLiveAnnouncement = message;

    setStatus(nextStatus);
    setAnnouncement('');
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (mountedRef.current) {
        setAnnouncement(message);
      }
    });

    timerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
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
      <span role="status" className="visually-hidden">
        {announcement}
      </span>
    </span>
  );
}
