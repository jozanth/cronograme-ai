import { useEffect, useId, useRef, type ReactNode } from 'react';
import { XMarkIcon } from './icons';
import { Button, cn } from './ui';

interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  /** Usa o conteúdo do corpo como descrição acessível do diálogo. */
  describedByContent?: boolean;
  /** Retorno de foco alternativo quando o acionador original não existe mais. */
  returnFocusTo?: () => HTMLElement | null;
  size?: 'sm' | 'md';
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Diálogo modal baseado em `<dialog>` nativo com fallback para jsdom,
 * foco inicial seguro, foco preso no diálogo, Esc/backdrop para fechar e
 * devolução de foco ao acionador (ou ponto seguro alternativo).
 */
export function Dialog({
  open,
  title,
  description,
  children,
  footer,
  onClose,
  role = 'dialog',
  describedByContent = false,
  returnFocusTo,
  size = 'md',
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnFocusRef = useRef(returnFocusTo);
  returnFocusRef.current = returnFocusTo;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (typeof dialog.showModal === 'function') {
      try {
        if (!dialog.open) dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
    } else {
      dialog.setAttribute('open', '');
    }

    const focusTarget =
      dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog;
    focusTarget.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(
        (element) =>
          !element.hasAttribute('hidden') &&
          element.getAttribute('aria-hidden') !== 'true',
      );
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active !== null && dialog.contains(active);
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };

    dialog.addEventListener('keydown', handleKeyDown);
    dialog.addEventListener('cancel', handleCancel);

    return () => {
      dialog.removeEventListener('keydown', handleKeyDown);
      dialog.removeEventListener('cancel', handleCancel);
      if (dialog.open) {
        try {
          dialog.close();
        } catch {
          dialog.removeAttribute('open');
        }
      }
      const fallback = returnFocusRef.current?.() ?? null;
      const target =
        previous && previous.isConnected ? previous : (fallback ?? previous);
      if (target && target.isConnected) {
        target.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  const describedBy = description
    ? descriptionId
    : describedByContent
      ? descriptionId
      : undefined;

  return (
    <dialog
      ref={dialogRef}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        'fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-gray-900/50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100',
        size === 'sm' ? 'max-w-sm' : 'max-w-md',
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-gray-700">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
        >
          <XMarkIcon className="size-5" />
        </button>
      </div>
      <div
        id={descriptionId}
        className="px-5 py-4 text-sm text-gray-600 dark:text-gray-300"
      >
        {description ? <p>{description}</p> : children}
      </div>
      {footer ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-gray-700">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  returnFocusTo?: () => HTMLElement | null;
  confirmLabel?: string;
  cancelLabel?: string;
}

/** Modal de confirmação de remoção: foco inicial em Cancelar, ação Remover. */
export function ConfirmDialog({
  open,
  title,
  children,
  onConfirm,
  onCancel,
  returnFocusTo,
  confirmLabel = 'Remover',
  cancelLabel = 'Cancelar',
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      returnFocusTo={returnFocusTo}
      describedByContent
      footer={
        <>
          <Button variant="secondary" data-autofocus onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

export interface SuccessDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  returnFocusTo?: () => HTMLElement | null;
  closeLabel?: string;
}

/** Modal de sucesso contextual após remoção, com foco inicial em Entendi. */
export function SuccessDialog({
  open,
  title,
  children,
  onClose,
  returnFocusTo,
  closeLabel = 'Entendi',
}: SuccessDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      describedByContent
      footer={
        <Button data-autofocus onClick={onClose}>
          {closeLabel}
        </Button>
      }
    >
      {children}
    </Dialog>
  );
}
