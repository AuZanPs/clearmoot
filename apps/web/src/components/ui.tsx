/**
 * Small shared controls. Styling lives in styles/base.css; these only wire
 * labels, errors, and states so every form reads the same.
 */
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { formatIdr } from '@clearmoot/shared';
import { AlertIcon, CheckCircleIcon, CloseIcon, InfoIcon } from './icons';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
): string {
  return ['button', `button--${variant}`, size === 'md' ? '' : `button--${size}`, extra]
    .filter(Boolean)
    .join(' ');
}

export function Button({
  variant = 'primary',
  size = 'md',
  pending = false,
  block = false,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pending?: boolean;
  block?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || pending}
      data-pending={pending || undefined}
      className={buttonClass(variant, size, `${block ? 'button--block' : ''} ${className}`)}
    >
      {pending ? (
        <span className="spinner" aria-hidden="true" style={{ width: 16, height: 16 }} />
      ) : null}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <div className="field__error" role="alert">
          {error}
        </div>
      ) : hint ? (
        <div className="field__hint">{hint}</div>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={rest.id ?? id}>
      <input
        id={rest.id ?? id}
        className="input"
        aria-invalid={error ? true : undefined}
        {...rest}
      />
    </Field>
  );
}

/** A rupiah input: shows "150,000", reports an integer. */
export function MoneyField({
  label,
  hint,
  error,
  value,
  onValue,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  label: string;
  hint?: ReactNode;
  error?: string;
  value: number;
  onValue: (n: number) => void;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="input-affix">
        <span className="input-affix__prefix">Rp</span>
        <input
          id={id}
          className="input tabular"
          inputMode="numeric"
          aria-invalid={error ? true : undefined}
          value={value ? value.toLocaleString('en-US') : ''}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^0-9]/g, '');
            onValue(digits ? Math.min(Number(digits), 1_000_000_000) : 0);
          }}
          {...rest}
        />
      </div>
    </Field>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: ReactNode;
  error?: string;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <textarea id={id} className="textarea" aria-invalid={error ? true : undefined} {...rest} />
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  error,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode; error?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <select id={id} className="select" aria-invalid={error ? true : undefined} {...rest}>
        {children}
      </select>
    </Field>
  );
}

export function Money({ value, className = '' }: { value: number; className?: string }) {
  return <span className={`tabular ${className}`}>{formatIdr(value)}</span>;
}

type Tone = 'neutral' | 'positive' | 'error' | 'lamp' | 'ink';
export function Badge({
  tone = 'neutral',
  plain = false,
  children,
}: {
  tone?: Tone;
  plain?: boolean;
  children: ReactNode;
}) {
  const cls = ['badge', tone === 'neutral' ? '' : `badge--${tone}`, plain ? 'badge--plain' : '']
    .filter(Boolean)
    .join(' ');
  return <span className={cls}>{children}</span>;
}

export function Notice({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'error' | 'positive' | 'lamp';
  children: ReactNode;
}) {
  const Icon = tone === 'error' ? AlertIcon : tone === 'positive' ? CheckCircleIcon : InfoIcon;
  return (
    <div
      className={`notice${tone === 'neutral' ? '' : ` notice--${tone}`}`}
      role={tone === 'error' ? 'alert' : undefined}
    >
      <Icon />
      <div>{children}</div>
    </div>
  );
}

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon}
      <div className="empty__title">{title}</div>
      {children ? <div className="small">{children}</div> : null}
      {action}
    </div>
  );
}

export function PageLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="page-loading" role="status">
      <div className="row">
        <span className="spinner" aria-hidden="true" />
        <span className="small">{label}</span>
      </div>
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <div className="progress__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A native <dialog>, opened and closed by `open`. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onCancel={onClose} aria-label={title}>
      <div className="dialog__head">
        <h2 className="section-title">{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="dialog__body">{children}</div>
      {footer ? <div className="dialog__foot">{footer}</div> : null}
    </dialog>
  );
}

export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} · Clearmoot`;
  }, [title]);
}
