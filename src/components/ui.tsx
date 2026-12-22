import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { XMarkIcon } from './icons';

/** Classes utilitárias compartilhadas. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'warning';
}

/** Botão do design system: primário (marca), secundário, atenção e perigo. */
export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
  const variants = {
    primary:
      'bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700 shadow-sm',
    secondary:
      'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 dark:bg-white/5 dark:text-gray-300 dark:border-white/10 dark:hover:bg-white/10',
    warning:
      'border border-warning-300 bg-warning-50 text-warning-800 hover:bg-warning-100 active:bg-warning-200 shadow-sm dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-300 dark:hover:bg-warning-500/25',
    danger:
      'bg-error-500 text-white hover:bg-error-600 active:bg-error-700 shadow-sm',
  } as const;

  return (
    <button
      type="button"
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

/** Card de superfície: branco com borda no claro, tom escuro com borda sutil no escuro. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-gray-200 bg-white shadow-sm-sm',
        'dark:border-gray-800 dark:bg-gray-800/60',
        className,
      )}
      {...props}
    />
  );
}

/** Cabeçalho padrão de card com título e área de ações. */
export function CardHeader({
  title,
  actions,
}: {
  title: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-gray-800">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">
        {title}
      </h2>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Badge de status (sucesso, atenção, erro, informação, neutro). */
export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  children: ReactNode;
}) {
  const tones = {
    success:
      'bg-success-50 text-success-700 ring-success-600/20 dark:bg-success-500/10 dark:text-success-400 dark:ring-success-500/20',
    warning:
      'bg-warning-50 text-warning-700 ring-warning-600/20 dark:bg-warning-500/10 dark:text-warning-400 dark:ring-warning-500/20',
    error:
      'bg-error-50 text-error-700 ring-error-600/20 dark:bg-error-500/10 dark:text-error-400 dark:ring-error-500/20',
    info: 'bg-info-50 text-info-700 ring-info-600/20 dark:bg-info-500/10 dark:text-info-400 dark:ring-info-500/20',
    neutral:
      'bg-gray-100 text-gray-600 ring-gray-500/20 dark:bg-white/5 dark:text-gray-300 dark:ring-white/10',
  } as const;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Barra de progresso com rótulo acessível. */
export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'brand',
}: {
  /** Valor atual (0..max). */
  value: number;
  max?: number;
  label: string;
  tone?: 'brand' | 'success';
}) {
  const pct = Math.min(100, Math.max(0, (value / Math.max(max, 1)) * 100));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(Math.min(value, max))}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width]',
          tone === 'brand' ? 'bg-brand-500' : 'bg-success-500',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const inputBase =
  'min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-500';

interface FieldBaseProps {
  label: string;
  error?: string | null;
  hint?: string;
  containerClassName?: string;
}

export interface TextInputProps
  extends InputHTMLAttributes<HTMLInputElement>,
    FieldBaseProps {}

/** Campo de texto com rótulo, erro acessível em pt-BR e estados de foco. */
export function TextInput({
  label,
  error,
  hint,
  id,
  className,
  containerClassName,
  ...props
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          inputBase,
          error && 'border-error-500 focus:border-error-500 focus:ring-error-500/20',
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-error-600 dark:text-error-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-xs text-gray-500 dark:text-gray-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectInputProps
  extends SelectHTMLAttributes<HTMLSelectElement>,
    FieldBaseProps {
  options: SelectOption[];
}

/** Campo de seleção com rótulo, erro acessível e opções em pt-BR. */
export function SelectInput({
  label,
  error,
  hint,
  id,
  className,
  containerClassName,
  options,
  ...props
}: SelectInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        {label}
      </label>
      <select
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          inputBase,
          'appearance-none bg-[length:1rem] bg-[right_0.75rem_center] bg-no-repeat pr-9',
          error && 'border-error-500 focus:border-error-500 focus:ring-error-500/20',
          className,
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%239ca3af' stroke-width='2'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-error-600 dark:text-error-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-xs text-gray-500 dark:text-gray-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Caixa de seleção com rótulo clicável (ex.: habilitar subtópicos). */
export function CheckboxInput({
  label,
  className,
  containerClassName,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  containerClassName?: string;
}) {
  return (
    <label
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300',
        className,
        containerClassName,
      )}
    >
      <input
        type="checkbox"
        className="size-5 rounded border-gray-300 accent-brand-500 dark:border-gray-600"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

const alertTones = {
  info: 'border-info-200 bg-info-50 text-info-700 dark:border-info-500/30 dark:bg-info-500/10 dark:text-info-300',
  success:
    'border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300',
  warning:
    'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300',
  error:
    'border-error-200 bg-error-50 text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300',
} as const;

/** Alerta inline com papel acessível e tom semântico. */
export function Alert({
  tone = 'info',
  title,
  children,
  onDismiss,
  className,
  live = true,
}: {
  tone?: keyof typeof alertTones;
  title?: ReactNode;
  children?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  live?: boolean;
}) {
  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      aria-live={live ? 'polite' : undefined}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        alertTones[tone],
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? 'mt-0.5' : undefined}>{children}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar aviso"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
        >
          <XMarkIcon className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

export interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
}

/** Modal de confirmação baseado em `<dialog>` nativo, com fallback para jsdom. */
export function Modal({ open, title, children, onClose, footer }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        try {
          dialog.close();
        } catch {
          dialog.removeAttribute('open');
        }
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-gray-900/50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
    >
      <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-gray-700">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="inline-flex size-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
        >
          <XMarkIcon className="size-5" />
        </button>
      </div>
      <div className="px-5 py-4 text-sm text-gray-600 dark:text-gray-300">{children}</div>
      {footer ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-gray-700">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}

export interface TabItem {
  id: string;
  label: string;
}

/** Abas em estilo pílula do TailAdmin. */
export function Tabs({
  tabs,
  active,
  onChange,
  ariaLabel,
}: {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              'min-h-10 rounded-md px-4 py-2 text-sm font-medium transition-colors',
              selected
                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white'
                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** Estado vazio com ilustração/ícone e chamada para ação. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50/50 px-6 py-10 text-center dark:border-gray-700 dark:bg-white/[0.02]">
      {icon ? (
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/10 dark:text-brand-400">
          {icon}
        </div>
      ) : null}
      <p className="text-base font-semibold text-gray-900 dark:text-white">{title}</p>
      <p className="mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
