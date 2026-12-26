import { useEffect, useId, useRef, useState } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Diálogo nativo de confirmación basado en `<dialog>` + `<form method="dialog">`.
 * Reemplaza `window.confirm()` sin bloquear el hilo principal y sitúa `autoFocus`
 * en el botón seguro (Cancelar) en acciones destructivas.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  detail,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onConfirmRef = useRef(onConfirm);
  const onCancelRef = useRef(onCancel);
  const closingProgrammaticallyRef = useRef(false);
  onConfirmRef.current = onConfirm;
  onCancelRef.current = onCancel;

  const [renderContent, setRenderContent] = useState(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setRenderContent(true);
      closingProgrammaticallyRef.current = false;
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      closingProgrammaticallyRef.current = true;
      dialog.close('');
    }

    const timer = window.setTimeout(() => {
      if (!dialog.open) {
        setRenderContent(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const choice = dialog.returnValue;
      dialog.returnValue = '';
      if (closingProgrammaticallyRef.current) {
        closingProgrammaticallyRef.current = false;
        return;
      }
      if (choice === 'confirm') {
        onConfirmRef.current();
      } else {
        onCancelRef.current();
      }
    };

    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  const shouldRender = open || renderContent;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-dialog-confirm"
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: 'closerequest' } as Record<string, string>)}
    >
      {shouldRender ? (
        <form method="dialog" className="modal-surface">
          <div className="modal-header">
            <h2 id={titleId}>{title}</h2>
            <button
              type="submit"
              value="cancel"
              className="icon-close"
              aria-label="Cerrar confirmación"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          <div id={descId} className="confirm-body">
            <p>{message}</p>
            {detail ? <p className="confirm-detail">{detail}</p> : null}
          </div>

          <div className="modal-actions">
            <button
              type="submit"
              value="cancel"
              className="btn btn-secondary"
              autoFocus={destructive}
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              value="confirm"
              className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`}
              autoFocus={!destructive}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
