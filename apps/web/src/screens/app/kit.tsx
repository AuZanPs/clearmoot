/**
 * The organizer workspace's own building blocks: the page head, toasts, the
 * row menu, tabs, loading skeletons, empty and error states, and the guard
 * that stops an editor from losing unsaved work. Styles live in app.css.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, useBlocker, type BlockerFunction } from 'react-router';
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseIcon,
  MoreIcon,
} from '../../components/icons';
import { Button } from '../../components/ui';
import './app.css';

/* ─── Page head ────────────────────────────────────────────────── */

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="org-back">
      <ArrowLeftIcon />
      <span>{children}</span>
    </Link>
  );
}

/** The page's one h1, a quiet line under it, and its actions at the end. */
export function PageHead({
  title,
  sub,
  meta,
  back,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  meta?: ReactNode;
  back?: { to: string; label: string };
  children?: ReactNode;
}) {
  return (
    <>
      {back ? <BackLink to={back.to}>{back.label}</BackLink> : null}
      <header className="org-head">
        <div className="org-head__text">
          {meta ? <div className="org-head__meta">{meta}</div> : null}
          <h1 className="org-head__title">{title}</h1>
          {sub ? <p className="org-head__sub">{sub}</p> : null}
        </div>
        {children ? <div className="org-head__actions">{children}</div> : null}
      </header>
    </>
  );
}

/* ─── Toasts ───────────────────────────────────────────────────── */

type ToastTone = 'neutral' | 'error';
type ToastInput = {
  message: string;
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
  /** Milliseconds on screen; errors and toasts with an action stay longer. */
  duration?: number;
};
type ToastItem = ToastInput & { id: number };

const ToastContext = createContext<((t: ToastInput | string) => void) | null>(null);

/** Show a short confirmation. Outside the provider it does nothing. */
export function useToast() {
  const push = useContext(ToastContext);
  return useCallback((t: ToastInput | string) => push?.(t), [push]);
}

/**
 * Toasts for the workspace: a polite live region that is always in the page
 * (so screen readers announce what lands in it), above the dock on a phone
 * and at the bottom right on a wide screen. A toast pauses while hovered or
 * focused, and Escape dismisses it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((all) => all.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((input: ToastInput | string) => {
    const t = typeof input === 'string' ? { message: input } : input;
    seq.current += 1;
    const id = seq.current;
    // Three at most: the newest replaces the oldest.
    setItems((all) => [...all.slice(-2), { ...t, id }]);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="org-toasts" role="status" aria-live="polite" aria-relevant="additions">
        {items.map((t) => (
          <Toast key={t.id} item={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const duration = item.duration ?? (item.action || item.tone === 'error' ? 7000 : 4000);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(onDismiss, duration);
    return () => clearTimeout(t);
  }, [paused, duration, onDismiss]);

  return (
    <div
      className="org-toast"
      data-tone={item.tone ?? 'neutral'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDismiss();
      }}
    >
      {item.tone === 'error' ? <AlertIcon /> : <CheckCircleIcon />}
      <span className="org-toast__text">{item.message}</span>
      {item.action ? (
        <button
          type="button"
          className="org-toast__action"
          onClick={() => {
            item.action?.onClick();
            onDismiss();
          }}
        >
          {item.action.label}
        </button>
      ) : null}
      <button type="button" className="org-toast__close" aria-label="Dismiss" onClick={onDismiss}>
        <CloseIcon size={18} />
      </button>
    </div>
  );
}

/* ─── Menu ─────────────────────────────────────────────────────── */

export type MenuItem =
  | {
      label: string;
      icon?: ReactNode;
      tone?: 'danger';
      disabled?: boolean;
      /** An in-app route, a new-tab link, or an action. */
      to?: string;
      href?: string;
      onSelect?: () => void;
    }
  | 'separator';

/**
 * A button that opens a short list of actions. Arrow keys move through the
 * list, Escape closes it and returns focus, a click outside closes it. The
 * list flips upward when there is no room below.
 */
export function Menu({
  label,
  items,
  head,
  trigger,
  triggerClassName = 'org-icon-btn',
  align = 'end',
}: {
  label: string;
  items: MenuItem[];
  head?: ReactNode;
  trigger?: ReactNode;
  triggerClassName?: string;
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<'bottom' | 'top'>('bottom');
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  const entries = () =>
    Array.from(
      list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ??
        [],
    );

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !list.current || !button.current) return;
    const below = window.innerHeight - button.current.getBoundingClientRect().bottom;
    setSide(below < list.current.offsetHeight + 16 ? 'top' : 'bottom');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    entries()[0]?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open, close]);

  function onListKey(e: KeyboardEvent) {
    const all = entries();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    };
    if (e.key === 'ArrowDown') move(i + 1);
    else if (e.key === 'ArrowUp') move(i - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(all.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') close(false);
  }

  return (
    <div className="org-menu" ref={root}>
      <button
        ref={button}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {trigger ?? <MoreIcon />}
      </button>
      {open ? (
        <div
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          className="org-menu__list"
          data-side={side}
          data-align={align}
          onKeyDown={onListKey}
        >
          {head ? <div className="org-menu__head">{head}</div> : null}
          {items.map((item, i) => {
            if (item === 'separator') return <div key={`s${i}`} className="org-menu__sep" />;
            const common = {
              role: 'menuitem',
              tabIndex: -1,
              className: 'org-menu__item',
              'data-tone': item.tone,
              'aria-disabled': item.disabled || undefined,
            } as const;
            const body = (
              <>
                {item.icon}
                <span>{item.label}</span>
              </>
            );
            if (item.to && !item.disabled)
              return (
                <Link key={item.label} to={item.to} {...common} onClick={() => close(false)}>
                  {body}
                </Link>
              );
            if (item.href && !item.disabled)
              return (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  {...common}
                  onClick={() => close(false)}
                >
                  {body}
                </a>
              );
            return (
              <button
                key={item.label}
                type="button"
                {...common}
                onClick={() => {
                  if (item.disabled) return;
                  close();
                  item.onSelect?.();
                }}
              >
                {body}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/* ─── Tabs ─────────────────────────────────────────────────────── */

/**
 * A tab list with roving focus: arrows move and select, Home and End jump.
 * The panel is rendered by the caller with `tabPanelProps`.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  idPrefix,
}: {
  label: string;
  tabs: readonly { id: T; label: string; count?: number; countLabel?: string }[];
  value: T;
  onChange: (id: T) => void;
  idPrefix: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(e: KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tabs.length - 1
          : step
            ? (index + step + tabs.length) % tabs.length
            : null;
    if (to === null) return;
    e.preventDefault();
    onChange(tabs[to]!.id);
    refs.current[to]?.focus();
    refs.current[to]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  return (
    <div role="tablist" aria-label={label} className="tabs">
      {tabs.map((t, i) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${idPrefix}-tab-${t.id}`}
            type="button"
            role="tab"
            className="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${t.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
            {t.count ? (
              <span className="org-tab__count">
                {t.count}
                {t.countLabel ? <span className="sr-only"> {t.countLabel}</span> : null}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function tabPanelProps(idPrefix: string, id: string) {
  return {
    role: 'tabpanel' as const,
    id: `${idPrefix}-panel-${id}`,
    'aria-labelledby': `${idPrefix}-tab-${id}`,
    tabIndex: 0,
    className: 'org-panel',
  };
}

/* ─── States ───────────────────────────────────────────────────── */

export function Skeleton({
  width = '100%',
  height = 14,
  radius,
  style,
}: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: CSSProperties;
}) {
  return (
    <span
      className="skeleton"
      aria-hidden="true"
      style={{ display: 'block', width, height, borderRadius: radius, ...style }}
    />
  );
}

/** Placeholder rows in the shape of the list they stand for. */
export function SkeletonList({
  rows = 4,
  lead,
  label = 'Loading',
}: {
  rows?: number;
  /** A square at the start of each row (a date block, a receipt). */
  lead?: boolean;
  label?: string;
}) {
  return (
    <div className="org-list" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="org-skel-row">
          {lead ? <Skeleton width={44} height={44} radius={8} /> : null}
          <div className="org-skel-stack">
            <Skeleton width={`${[62, 48, 70, 55, 66][i % 5]}%`} height={15} />
            <Skeleton width={`${[38, 44, 30, 40, 34][i % 5]}%`} height={12} />
          </div>
          <Skeleton width={72} height={15} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonMetrics({ count = 4 }: { count?: number }) {
  return (
    <div className="metrics" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="metric">
          <Skeleton width="55%" height={12} />
          <Skeleton width="70%" height={22} style={{ marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}

/** One sentence and one next step. */
export function EmptyState({
  icon,
  title,
  children,
  action,
  level = 3,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** The heading level that fits the outline around it. */
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="org-empty">
      {icon}
      <Heading className="org-empty__title">{title}</Heading>
      {children ? <div>{children}</div> : null}
      {action ? <div className="org-empty__action">{action}</div> : null}
    </div>
  );
}

/** A load that failed: what happened, and a way to try again. */
export function RetryState({
  children,
  onRetry,
  retrying,
}: {
  children: ReactNode;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="org-state">
      {children}
      <Button variant="secondary" pending={retrying} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/* ─── Forms ────────────────────────────────────────────────────── */

/** The sticky action bar under a long form. */
export function FormBar({ status, children }: { status?: ReactNode; children: ReactNode }) {
  return (
    <div className="org-formbar">
      <div className="org-formbar__status" aria-live="polite">
        {status}
      </div>
      {children}
    </div>
  );
}

/**
 * Keep unsaved work: the browser asks before a reload or a closed tab, and
 * an in-app navigation is held until the organizer chooses. Call `allow()`
 * right before navigating away on purpose (after a save).
 */
export function useUnsavedChanges(dirty: boolean) {
  const allowed = useRef(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (allowed.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current &&
      !allowed.current &&
      currentLocation.pathname !== nextLocation.pathname,
    [],
  );
  const blocker = useBlocker(shouldBlock);
  const allow = useCallback(() => {
    allowed.current = true;
  }, []);
  return useMemo(() => ({ blocker, allow }), [blocker, allow]);
}

/* ─── Small helpers ────────────────────────────────────────────── */

/** "AR" from "Arza Rahman"; one letter for one name. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]![0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Whole days from now until `ms`, rounded up; 0 when it is today or past. */
export function daysUntil(ms: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((ms - now) / 86_400_000));
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}
