import { useEffect, useRef, useState, type ReactNode } from 'react';

interface ModalDialogProps {
  open: boolean;
  titleId: string;
  onClose: () => void;
  size?: 'default' | 'wide';
  /** `any` permite light-dismiss (clic fuera + Esc); `closerequest` solo Esc; `none` solo cierre programático. */
  closedBy?: 'any' | 'closerequest' | 'none';
  children: ReactNode;
}

function isPointerOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Diálogo modal nativo basado en `<dialog>` + `.showModal()`.
 * Provee top-layer, foco atrapado, fondo `inert`, cierre con `Esc` y retorno automático del foco
 * al elemento disparador sin reimplementar trampas de foco manuales.
 */
export function ModalDialog({
  open,
  titleId,
  onClose,
  size = 'default',
  closedBy = 'any',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closingProgrammaticallyRef = useRef(false);
  onCloseRef.current = onClose;

  // Mantiene montado el contenido durante la transición CSS de salida (`allow-discrete`)
  // para evitar un destello rectangular vacío al cerrar.
  const [renderContent, setRenderContent] = useState(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setRenderContent(true);
      closingProgrammaticallyRef.current = false;
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      closingProgrammaticallyRef.current = true;
      dialog.close();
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

    const handleCancel = (event: Event) => {
      if (closedBy === 'none') {
        event.preventDefault();
      }
    };

    const handleClose = () => {
      dialog.returnValue = '';
      if (closingProgrammaticallyRef.current) {
        closingProgrammaticallyRef.current = false;
        return;
      }
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Fallback de light-dismiss cuando el navegador aún no soporta `closedby` nativo (ej. Safari).
    const needsLightDismissFallback =
      closedBy === 'any' &&
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);

    let pressedOutside = false;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.target !== dialog) {
        pressedOutside = false;
        return;
      }
      pressedOutside = isPointerOutsideDialog(event, dialog);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isPointerOutsideDialog(event, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    if (needsLightDismissFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (needsLightDismissFallback) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, [closedBy]);

  const dialogClass = size === 'wide' ? 'modal-dialog modal-card-wide' : 'modal-dialog';
  const shouldRender = open || renderContent;

  return (
    <dialog
      ref={dialogRef}
      className={dialogClass}
      aria-labelledby={titleId}
      {...({ closedby: closedBy } as Record<string, string>)}
    >
      {shouldRender ? <div className="modal-surface">{children}</div> : null}
    </dialog>
  );
}
