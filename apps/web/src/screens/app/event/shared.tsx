/**
 * Labels, small hooks and controls shared by the organizer screens.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type {
  CommunitySummary,
  EventStatus,
  Me,
  IncomeRow,
  PaymentRow,
  PaymentStatus,
  RegistrationRow,
  RegistrationStatus,
} from '@clearmoot/shared';
import { ApiRequestError } from '../../../lib/api';
import { useMe } from '../../../lib/me';
import { Badge, Button, Dialog, Notice } from '../../../components/ui';

type Tone = 'neutral' | 'positive' | 'error' | 'lamp' | 'ink';

export const EVENT_STATUS: Record<EventStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Open', tone: 'positive' },
  closed: { label: 'Closed', tone: 'neutral' },
  done: { label: 'Done', tone: 'ink' },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const s = EVENT_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const REGISTRATION_STATUS: Record<RegistrationStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Awaiting payment', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'positive' },
  waitlist: { label: 'Waitlist', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'error' },
};

export function needsReview(reg: RegistrationRow): boolean {
  return reg.status !== 'cancelled' && reg.payments.some((p) => p.status === 'review');
}

export function RegistrationBadge({ reg }: { reg: RegistrationRow }) {
  if (needsReview(reg)) return <Badge tone="ink">Proof under review</Badge>;
  const s = REGISTRATION_STATUS[reg.status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Unpaid', tone: 'neutral' },
  review: { label: 'Proof under review', tone: 'ink' },
  paid: { label: 'Paid', tone: 'positive' },
  rejected: { label: 'Rejected', tone: 'error' },
  expired: { label: 'Expired', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'error' },
};

export const PAYMENT_METHOD: Record<PaymentRow['method'], string> = {
  midtrans: 'Online payment',
  manual: 'Recorded by organizers',
  proof: 'Bank transfer with proof',
};

export const PAYMENT_KIND: Record<PaymentRow['kind'], string> = {
  full: 'Full payment',
  deposit: 'Deposit',
  balance: 'Balance payment',
};

export const INCOME_SOURCES = [
  'sponsor',
  'donation',
  'treasury',
  'other',
] as const satisfies readonly IncomeRow['source'][];

export const INCOME_LABELS: Record<IncomeRow['source'], string> = {
  sponsor: 'Sponsor',
  donation: 'Donation',
  treasury: 'Community treasury',
  other: 'Other',
};

/** An absolute link on this site, for sharing. */
export function siteUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/** The host without the scheme, for showing an address in copy. */
export function siteHost(): string {
  return window.location.host;
}

/** Copy text to the clipboard; `copied` stays true for two seconds. */
export function useCopy(): [boolean, (text: string) => Promise<boolean>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string) => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = fallbackCopy(text);
    if (ok) {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    }
    return ok;
  }, []);
  return [copied, copy];
}

function fallbackCopy(text: string): boolean {
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(el);
  return ok;
}

export function isPlanLimit(err: unknown): boolean {
  return err instanceof ApiRequestError && err.code === 'plan_limit';
}

export function isRateLimited(err: unknown): boolean {
  return err instanceof ApiRequestError && (err.code === 'rate_limited' || err.status === 429);
}

/** What went wrong, in a sentence an organizer at a venue can act on. */
export function describeError(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (isRateLimited(err))
      return err.message || 'Too many attempts. Wait a moment, then try again.';
    if (err.status >= 500) return 'Something went wrong on our side. Try again in a moment.';
    if (err.status === 401) return 'Your session has ended. Sign in again to continue.';
    return err.message || 'That did not work. Try again.';
  }
  // fetch() rejects with a TypeError when there is no connection at all.
  if (err instanceof TypeError) return 'No connection. Check your internet, then try again.';
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Try again.';
}

/** An error notice; a plan limit gets a way to upgrade. */
export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <Notice tone="error">
      {describeError(error)}
      {isPlanLimit(error) ? (
        <>
          {' '}
          <Link to="/app/billing" className="org-link" style={{ color: 'inherit' }}>
            See plans
          </Link>
        </>
      ) : null}
    </Notice>
  );
}

/** Ask before something that cannot be undone, or that others will see. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'danger',
  pending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  pending?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={onConfirm} pending={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className="muted">{children}</div>
        {error ? <ErrorNotice error={error} /> : null}
      </div>
    </Dialog>
  );
}

/** Today in Jakarta as YYYY-MM-DD. */
export function todayJakarta(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD (Jakarta) → epoch ms at noon, so the date never slips a day. */
export function fromDateInput(value: string): number | null {
  if (!value) return null;
  const ms = Date.parse(`${value}T12:00:00+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

/** Epoch ms → YYYY-MM-DD in Jakarta. */
export function toDateInput(ms: number): string {
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

/**
 * The next Saturday at 09:00 in Jakarta, as a datetime-local value: the
 * usual slot for a community meetup. Never today, so there is time to share.
 */
export function nextSaturdayMorning(now = Date.now()): string {
  const jakarta = new Date(now + 7 * 3600_000);
  const days = (6 - jakarta.getUTCDay() + 7) % 7 || 7;
  jakarta.setUTCDate(jakarta.getUTCDate() + days);
  return `${jakarta.toISOString().slice(0, 10)}T09:00`;
}

/** Phone digits only, for wa.me. */
export function phoneDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

/**
 * The signed-in organizer and community. Only for screens inside AppLayout,
 * which renders nothing until both exist.
 */
export function useSession(): { me: Me; community: CommunitySummary } {
  const { data } = useMe();
  if (!data?.community) throw new Error('useSession must be used inside AppLayout.');
  return { me: data, community: data.community };
}

/**
 * A one-of-few choice drawn as a segmented strip, built on real radio
 * inputs, so arrow keys move the choice and the group has one tab stop.
 */
export function Segmented<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean; badge?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="tabs">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <label
            key={o.value}
            className={`tab has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-[color:var(--fg)]${active ? ' active' : ''}`}
            style={{
              flex: '1 0 auto',
              justifyContent: 'center',
              height: 44,
              color: o.disabled ? 'var(--fg-faint)' : undefined,
              cursor: o.disabled ? 'not-allowed' : 'pointer',
            }}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={o.value}
              checked={active}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            {o.label}
            {o.badge ? (
              <span className="small faint" style={{ fontWeight: 500 }}>
                {o.badge}
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}
