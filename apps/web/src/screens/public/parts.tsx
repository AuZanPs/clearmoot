/** Small pieces the public screens share. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ApiRequestError, errorMessage } from '../../lib/api';
import { buttonClass, Notice } from '../../components/ui';
import './public.css';

/* ─── Errors ──────────────────────────────────────────────────── */

export function isNotFound(err: unknown): boolean {
  return err instanceof ApiRequestError && err.status === 404;
}

export function isRateLimited(err: unknown): boolean {
  return err instanceof ApiRequestError && (err.status === 429 || err.code === 'rate_limited');
}

/** A message for an error, with a plain fallback when the server sent none. */
export function publicError(err: unknown): string {
  if (isRateLimited(err)) {
    const msg = err instanceof ApiRequestError ? err.message : '';
    return msg || 'Too many attempts. Wait a moment, then try again.';
  }
  if (err instanceof TypeError)
    return 'Could not reach Clearmoot. Check your connection and try again.';
  return errorMessage(err);
}

/** A full-width message for a page that could not be shown. */
export function PageState({
  eyebrow,
  title,
  children,
  action,
  headingLevel = 1,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="wrap wrap--reading page-state">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <Heading className="page-title page-state__title">{title}</Heading>
      {children ? <div className="lede page-state__body">{children}</div> : null}
      <div className="row row--wrap page-state__actions">
        {action ?? (
          <Link to="/" className={buttonClass('secondary', 'md', 'button--pill')}>
            Go to the homepage
          </Link>
        )}
      </div>
    </div>
  );
}

/** The error a query ended with, with a retry. */
export function LoadError({
  error,
  onRetry,
  retrying = false,
  bare = false,
}: {
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
  bare?: boolean;
}) {
  return (
    <div className={bare ? 'page-state page-state--bare' : 'wrap wrap--reading page-state'}>
      <h1 className="page-title page-state__title">
        {isRateLimited(error) ? 'Slow down a little' : 'This page did not load'}
      </h1>
      <div className="page-state__body">
        <Notice tone="error">{publicError(error)}</Notice>
      </div>
      <div className="row page-state__actions">
        <button
          type="button"
          className={buttonClass('secondary', 'md', 'button--pill')}
          onClick={onRetry}
          disabled={retrying}
          data-pending={retrying || undefined}
        >
          {retrying ? 'Trying again…' : 'Try again'}
        </button>
      </div>
    </div>
  );
}

/** A relative path we can safely send someone to after signing in. */
export function safeNext(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\'))
    return fallback;
  return value;
}

/* ─── Copy and share ──────────────────────────────────────────── */

type CopyState = 'idle' | 'copied' | 'shared' | 'failed';

/** Copies a link; reports what happened for a live region. */
export function useCopyLink() {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const settle = useCallback((next: CopyState) => {
    setState(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 4000);
  }, []);

  const copy = useCallback(
    async (url = window.location.href) => {
      try {
        await navigator.clipboard.writeText(url);
        settle('copied');
      } catch {
        settle('failed');
      }
    },
    [settle],
  );

  /** The system share sheet where there is one, otherwise copy. */
  const share = useCallback(
    async (data: { title: string; text?: string; url?: string }) => {
      const url = data.url ?? window.location.href;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: data.title, text: data.text, url });
          settle('shared');
          return;
        } catch (err) {
          // Closing the share sheet is not a failure worth a fallback.
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      await copy(url);
    },
    [copy, settle],
  );

  return { state, copy, share };
}

/** The sentence a live region reads after copy or share. */
export function copyMessage(state: CopyState, url: string): string {
  if (state === 'copied') return 'Link copied.';
  if (state === 'failed') return `Could not copy automatically. Copy this link: ${url}`;
  return '';
}

/* ─── Calendar file ───────────────────────────────────────────── */

function icsDate(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

/** RFC 5545 lines are folded at 75 octets; we fold at 73 characters to stay safe. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    out.push(rest.slice(0, 73));
    rest = ` ${rest.slice(73)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

/** Builds an .ics file in the browser and downloads it. */
export function downloadIcs(ev: {
  uid: string;
  title: string;
  startsAt: number;
  endsAt?: number | null;
  venue?: string;
  url: string;
  description?: string;
}) {
  const end = ev.endsAt && ev.endsAt > ev.startsAt ? ev.endsAt : ev.startsAt + 2 * 3600_000;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clearmoot//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.uid}@clearmoot`,
    `DTSTAMP:${icsDate(Date.now())}`,
    `DTSTART:${icsDate(ev.startsAt)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(ev.title)}`,
    ev.venue ? `LOCATION:${icsText(ev.venue)}` : '',
    `DESCRIPTION:${icsText([ev.description, ev.url].filter(Boolean).join('\n\n'))}`,
    `URL:${ev.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  const blob = new Blob([lines.map(fold).join('\r\n') + '\r\n'], {
    type: 'text/calendar;charset=utf-8',
  });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `${
    ev.title
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'event'
  }.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/* ─── Document head ───────────────────────────────────────────── */

function setMeta(attr: 'name' | 'property', key: string, value: string | null): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  const created = !el;
  const previous = el?.getAttribute('content') ?? null;
  if (value === null) return () => {};
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
  const node = el;
  return () => {
    if (created) node.remove();
    else if (previous !== null) node.setAttribute('content', previous);
  };
}

/**
 * Sets the page's description (and its Open Graph twin) while the screen is
 * shown, and puts the shell's own back afterwards.
 */
export function useMetaDescription(text: string | undefined) {
  useEffect(() => {
    if (!text) return;
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    const undo = [
      setMeta('name', 'description', clean),
      setMeta('property', 'og:description', clean),
    ];
    return () => undo.forEach((u) => u());
  }, [text]);
}

/** Keeps a page out of search results (tickets are private by link). */
export function useNoIndex() {
  useEffect(() => setMeta('name', 'robots', 'noindex, nofollow'), []);
}

/** A ticket code read in two groups of four, the way people say it out loud. */
export function groupCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

/** "Pricing · Clearmoot"; the bare name on the homepage. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (title === undefined) return;
    document.title = title ? `${title} · Clearmoot` : 'Clearmoot';
  }, [title]);
}
