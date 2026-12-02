import { useEffect, useRef, type ReactNode } from 'react';

interface ModalDialogProps {
  open: boolean;
  titleId: string;
  onClose: () => void;
  size?: 'default' | 'wide';
  /** `any` permite light-dismiss (clic fuera + Esc); `closerequest` solo Esc; `none` solo cierre programático. */
  closedBy?: 'any' | 'closerequest' | 'none';
  className?: string;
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
  className = '',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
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
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Fallback de light-dismiss cuando el navegador aún no soporta `closedby` nativo (ej. Safari).
    // Comprueba tanto `pointerdown` como `pointerup` fuera del diálogo para evitar cierres
    // accidentales al arrastrar una selección de texto hacia el backdrop.
    const needsLightDismissFallback =
      closedBy === 'any' &&
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);

    let pressedOutside = false;

    const handlePointerDown = (event: PointerEvent) => {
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

  const sizeClass = size === 'wide' ? 'modal-card-wide' : '';
  const dialogClass = ['modal-dialog', sizeClass, className].filter(Boolean).join(' ');

  return (
    <dialog
      ref={dialogRef}
      className={dialogClass}
      aria-labelledby={titleId}
      {...({ closedby: closedBy } as Record<string, string>)}
    >
      {open ? <div className="modal-surface">{children}</div> : null}
    </dialog>
  );
}
