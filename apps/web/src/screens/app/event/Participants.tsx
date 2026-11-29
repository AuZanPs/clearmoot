import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { PLANS, type EventDetail, type RegistrationRow } from '@clearmoot/shared';
import { api, fieldErrors } from '../../../lib/api';
import { formatDateShort, formatIdr, formatTime, formatWhen, waLink } from '../../../lib/format';
import {
  CheckCircleIcon,
  DownloadIcon,
  LockIconC,
  SearchIcon,
  UserAddIcon,
  UsersIcon,
  WhatsappIconC,
} from '../../../components/icons';
import {
  Badge,
  Button,
  buttonClass,
  Dialog,
  MoneyField,
  TextField,
} from '../../../components/ui';
import { EmptyState, plural, RetryState, SkeletonList, useToast } from '../kit';
import { useRegistrationChanged, useRegistrations } from './queries';
import {
  ConfirmDialog,
  ErrorNotice,
  needsReview,
  PAYMENT_KIND,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  phoneDigits,
  RegistrationBadge,
  siteUrl,
  useSession,
} from './shared';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'Proof under review' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'pending', label: 'Awaiting payment' },
  { id: 'waitlist', label: 'Waitlist' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;
type FilterId = (typeof FILTERS)[number]['id'];

function matchesFilter(r: RegistrationRow, f: FilterId): boolean {
  switch (f) {
    case 'all':
      return true;
    case 'review':
      return needsReview(r);
    default:
      return r.status === f;
  }
}

function matchesSearch(r: RegistrationRow, q: string): boolean {
  if (!q) return true;
  const text = q.toLowerCase();
  if (r.name.toLowerCase().includes(text) || r.code.toLowerCase().includes(text)) return true;
  if (r.email && r.email.toLowerCase().includes(text)) return true;
  let digits = phoneDigits(q);
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits.length >= 3 && phoneDigits(r.phone).includes(digits);
}

export function Participants({ event }: { event: EventDetail }) {
  const { community } = useSession();
  const regs = useRegistrations(event.id);
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const canExport = PLANS[community.effectivePlan].limits.csvExport;

  const counts = useMemo(() => {
    const out = {} as Record<FilterId, number>;
    for (const f of FILTERS)
      out[f.id] = (regs.data ?? []).filter((r) => matchesFilter(r, f.id)).length;
    return out;
  }, [regs.data]);

  const rows = useMemo(
    () =>
      (regs.data ?? [])
        .filter((r) => matchesFilter(r, filter) && matchesSearch(r, query.trim()))
        // Proofs waiting for review first, then newest.
        .sort(
          (a, b) => Number(needsReview(b)) - Number(needsReview(a)) || b.createdAt - a.createdAt,
        ),
    [regs.data, filter, query],
  );
  const selected = regs.data?.find((r) => r.id === selectedId) ?? null;
  // Hide empty status chips, except the one in use.
  const chips = FILTERS.filter((f) => f.id === 'all' || f.id === filter || counts[f.id] > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="org-toolbar">
        <div className="org-search">
          <SearchIcon size={18} />
          <input
            type="search"
            className="input"
            placeholder="Search name, phone, email, or code"
            aria-label="Search participants"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <UserAddIcon />
          Add participant
        </Button>
        {canExport ? (
          <a href={`/api/events/${event.id}/export.csv`} download className={buttonClass('ghost')}>
            <DownloadIcon />
            Export CSV
          </a>
        ) : (
          <Link
            to="/app/billing"
            className={buttonClass('ghost')}
            title={`Available on the ${PLANS.community.name} and ${PLANS.pro.name} plans`}
          >
            <LockIconC />
            Export CSV
            <span className="sr-only">
              , available on the {PLANS.community.name} and {PLANS.pro.name} plans
            </span>
          </Link>
        )}
      </div>

      {counts.review > 0 && filter !== 'review' ? (
        <div className="org-callout" role="status">
          <span>
            <strong>{plural(counts.review, 'transfer proof')}</strong>{' '}
            {counts.review === 1 ? 'is' : 'are'} waiting for you to review.
          </span>
          <Button size="sm" variant="secondary" onClick={() => setFilter('review')}>
            Review now
          </Button>
        </div>
      ) : null}

      {(regs.data?.length ?? 0) > 0 ? (
        <div className="org-chips" role="group" aria-label="Filter participants">
          {chips.map((f) => (
            <button
              key={f.id}
              type="button"
              className="org-chip"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="org-chip__count">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      ) : null}

      {regs.isPending ? (
        <SkeletonList rows={5} label="Loading participants" />
      ) : regs.isError ? (
        <RetryState onRetry={() => regs.refetch()} retrying={regs.isFetching}>
          <ErrorNotice error={regs.error} />
        </RetryState>
      ) : regs.data.length === 0 ? (
        <EmptyState
          level={2}
          icon={<UsersIcon />}
          title="No participants yet"
          action={
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <UserAddIcon />
              Add someone yourself
            </Button>
          }
        >
          <p>
            {event.status === 'draft'
              ? 'Open sign-ups, then share the link in your community group. New sign-ups show up here.'
              : 'Share the sign-up link in your community group. New sign-ups show up here, or add people who signed up over chat.'}
          </p>
        </EmptyState>
      ) : rows.length === 0 ? (
        <div className="org-list">
          <p className="org-list__empty" style={{ margin: 0 }}>
            No participants match.{' '}
            <button
              type="button"
              className="org-link"
              style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }}
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          </p>
        </div>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {plural(rows.length, 'participant')} shown
          </p>
          <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="org-row-btn"
                  aria-haspopup="dialog"
                  onClick={() => setSelectedId(r.id)}
                >
                  <span className="org-row__main">
                    <span className="org-row__title">{r.name}</span>
                    <span className="org-row__meta org-num" style={{ whiteSpace: 'normal' }}>
                      {r.code} · {r.phone}
                      {r.checkedInAt ? ' · checked in' : ''}
                    </span>
                  </span>
                  <span className="org-row__end">
                    <RegistrationBadge reg={r} />
                    {event.paymentMode !== 'free' && r.status !== 'waitlist' ? (
                      <span className="small org-num">
                        {formatIdr(r.paidIdr)}
                        {r.dueIdr > 0 && r.status !== 'cancelled' ? (
                          <span className="muted"> · {formatIdr(r.dueIdr)} due</span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {selected ? (
        <RegistrationDialog event={event} reg={selected} onClose={() => setSelectedId(null)} />
      ) : null}
      {adding ? (
        <AddParticipantDialog
          event={event}
          onClose={() => setAdding(false)}
          onAdded={(r) => {
            setAdding(false);
            setFilter('all');
            setQuery('');
            setSelectedId(r.id);
          }}
        />
      ) : null}
    </div>
  );
}

function RegistrationDialog({
  event,
  reg,
  onClose,
}: {
  event: EventDetail;
  reg: RegistrationRow;
  onClose: () => void;
}) {
  const changed = useRegistrationChanged(event.id);
  const toast = useToast();
  const [cashOpen, setCashOpen] = useState(false);
  const [cash, setCash] = useState(reg.dueIdr);
  const [cashNote, setCashNote] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  // Feedback inside the dialog, which sits above the page's toasts.
  const [status, setStatus] = useState('');

  const approve = useMutation({
    mutationFn: (paymentId: string) => api.post<RegistrationRow>(`/payments/${paymentId}/approve`),
    onSuccess: (r) => {
      changed(r);
      setStatus(`Payment approved. ${r.status === 'confirmed' ? `${r.name} is confirmed.` : ''}`);
    },
  });
  const reject = useMutation({
    mutationFn: (paymentId: string) => api.post<RegistrationRow>(`/payments/${paymentId}/reject`),
    onSuccess: (r) => {
      changed(r);
      setRejectId(null);
      setStatus('Proof rejected. Let them know on WhatsApp what to fix.');
    },
  });
  const recordCash = useMutation({
    mutationFn: () =>
      api.post<RegistrationRow>(`/registrations/${reg.id}/payments`, {
        amountIdr: cash,
        note: cashNote.trim(),
      }),
    onSuccess: (r) => {
      changed(r);
      setCashOpen(false);
      setCashNote('');
      setCash(r.dueIdr);
      setStatus(`${formatIdr(cash)} recorded.`);
    },
  });
  const cancel = useMutation({
    mutationFn: () => api.post<RegistrationRow>(`/registrations/${reg.id}/cancel`),
    onSuccess: (r) => {
      changed(r);
      setConfirmCancel(false);
      onClose();
      toast(`${r.name}'s sign-up was cancelled.`);
    },
  });
  const promote = useMutation({
    mutationFn: () => api.post<RegistrationRow>(`/registrations/${reg.id}/promote`),
    onSuccess: (r) => {
      changed(r);
      setStatus(`${r.name} moved off the waitlist.`);
    },
  });

  const ticketUrl = siteUrl(`/t/${reg.code}`);
  const message = [
    `Hi ${reg.name}, here is your ticket for ${event.title} (${formatWhen(event.startsAt)}):`,
    ticketUrl,
    reg.dueIdr > 0 && reg.status !== 'waitlist' ? `\nAmount still due: ${formatIdr(reg.dueIdr)}.` : '',
    'Show the QR code on your ticket when you arrive.',
  ]
    .filter(Boolean)
    .join('\n');
  const canPay = (reg.status === 'pending' || reg.status === 'confirmed') && reg.dueIdr > 0;
  const cashErrors = fieldErrors(recordCash.error);
  const actionError = approve.error ?? promote.error;

  return (
    <>
      <Dialog open onClose={onClose} title={reg.name}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="row row--wrap" style={{ gap: 8 }}>
              <RegistrationBadge reg={reg} />
              {reg.checkedInAt ? (
                <Badge tone="positive">Checked in {formatTime(reg.checkedInAt)}</Badge>
              ) : null}
            </div>
            <dl className="org-dl">
              <dt>Ticket code</dt>
              <dd className="org-num" style={{ fontWeight: 600, letterSpacing: '0.04em' }}>
                {reg.code}
              </dd>
              <dt>WhatsApp</dt>
              <dd className="org-num">{reg.phone}</dd>
              {reg.email ? (
                <>
                  <dt>Email</dt>
                  <dd>{reg.email}</dd>
                </>
              ) : null}
              <dt>Signed up</dt>
              <dd>
                {formatDateShort(reg.createdAt)}, {formatTime(reg.createdAt)}
              </dd>
              {reg.note ? (
                <>
                  <dt>Note</dt>
                  <dd style={{ whiteSpace: 'pre-wrap' }}>{reg.note}</dd>
                </>
              ) : null}
            </dl>
            <a
              href={waLink(phoneDigits(reg.phone), message)}
              target="_blank"
              rel="noreferrer"
              className={buttonClass('secondary')}
              style={{ alignSelf: 'flex-start' }}
            >
              <WhatsappIconC />
              Send ticket on WhatsApp
            </a>
          </div>

          <p className="org-inline-ok" role="status" aria-live="polite" style={{ margin: 0 }}>
            {status ? (
              <>
                <CheckCircleIcon size={16} />
                {status}
              </>
            ) : null}
          </p>

          {event.paymentMode !== 'free' ? (
            <section className="flex flex-col gap-3" aria-label="Payments">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="small muted">Paid</div>
                  <div
                    className="org-num"
                    style={{
                      fontWeight: 600,
                      fontSize: 18,
                      color: reg.paidIdr > 0 ? 'var(--positive)' : undefined,
                    }}
                  >
                    {formatIdr(reg.paidIdr)}
                  </div>
                </div>
                <div>
                  <div className="small muted">Still due</div>
                  <div className="org-num" style={{ fontWeight: 600, fontSize: 18 }}>
                    {formatIdr(reg.status === 'cancelled' ? 0 : reg.dueIdr)}
                  </div>
                </div>
              </div>

              {reg.payments.length > 0 ? (
                <div className="panel-list">
                  {[...reg.payments]
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col gap-3"
                        style={{ padding: '12px var(--md)' }}
                      >
                        <div className="row row--between" style={{ alignItems: 'flex-start' }}>
                          <div className="min-w-0">
                            <div style={{ fontWeight: 600, fontSize: 15 }} className="org-num">
                              {formatIdr(p.amountIdr)}
                            </div>
                            <div className="small muted">
                              {PAYMENT_KIND[p.kind]} · {PAYMENT_METHOD[p.method]}
                              {p.paymentType ? ` (${p.paymentType.replace(/_/g, ' ')})` : ''}
                              {' · '}
                              {formatDateShort(p.paidAt ?? p.createdAt)}
                            </div>
                            {p.note ? <div className="small faint">{p.note}</div> : null}
                          </div>
                          <Badge tone={PAYMENT_STATUS[p.status].tone}>
                            {PAYMENT_STATUS[p.status].label}
                          </Badge>
                        </div>
                        {p.status === 'review' ? (
                          <>
                            {p.hasProof ? (
                              <a
                                href={`/api/files/proof/${p.id}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label="Open the transfer proof full size"
                              >
                                <img
                                  className="org-proof"
                                  src={`/api/files/proof/${p.id}`}
                                  alt={`Transfer proof from ${reg.name}`}
                                  loading="lazy"
                                />
                              </a>
                            ) : (
                              <p className="small muted" style={{ margin: 0 }}>
                                No photo of the proof was uploaded.
                              </p>
                            )}
                            <p className="small muted" style={{ margin: 0 }}>
                              Match the name and amount with your bank statement before you
                              approve.
                            </p>
                            <div className="row row--wrap">
                              <Button
                                pending={approve.isPending && approve.variables === p.id}
                                disabled={approve.isPending}
                                onClick={() => approve.mutate(p.id)}
                              >
                                <CheckCircleIcon />
                                Approve {formatIdr(p.amountIdr)}
                              </Button>
                              <Button
                                variant="danger"
                                disabled={approve.isPending}
                                onClick={() => setRejectId(p.id)}
                              >
                                Reject
                              </Button>
                            </div>
                          </>
                        ) : null}
                      </div>
                    ))}
                </div>
              ) : (
                <p className="small muted" style={{ margin: 0 }}>
                  No payments yet.
                </p>
              )}

              {canPay ? (
                cashOpen ? (
                  <form
                    className="flex flex-col gap-3 card card--flat card--tight"
                    noValidate
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      recordCash.mutate();
                    }}
                  >
                    <MoneyField
                      label="Amount received"
                      value={cash}
                      onValue={setCash}
                      autoFocus
                      error={cashErrors.amountIdr}
                      hint={cash > reg.dueIdr ? `More than the ${formatIdr(reg.dueIdr)} due.` : undefined}
                    />
                    <TextField
                      label="Note (optional)"
                      placeholder="Cash at the front desk"
                      value={cashNote}
                      maxLength={200}
                      error={cashErrors.note}
                      onChange={(e) => setCashNote(e.target.value)}
                    />
                    {recordCash.error && !Object.keys(cashErrors).length ? (
                      <ErrorNotice error={recordCash.error} />
                    ) : null}
                    <div className="row row--wrap">
                      <Button type="submit" pending={recordCash.isPending} disabled={cash <= 0}>
                        Save payment
                      </Button>
                      <Button variant="ghost" onClick={() => setCashOpen(false)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    variant="secondary"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => setCashOpen(true)}
                  >
                    Record a cash payment
                  </Button>
                )
              ) : null}
            </section>
          ) : null}

          {actionError ? <ErrorNotice error={actionError} /> : null}

          {reg.status !== 'cancelled' ? (
            <div
              className="row row--wrap"
              style={{
                paddingTop: 'var(--md)',
                borderTop: '1px solid var(--line)',
                justifyContent: 'space-between',
              }}
            >
              {reg.status === 'waitlist' ? (
                <Button pending={promote.isPending} onClick={() => promote.mutate()}>
                  Move off the waitlist
                </Button>
              ) : (
                <span />
              )}
              <Button variant="danger" onClick={() => setConfirmCancel(true)}>
                Cancel sign-up
              </Button>
            </div>
          ) : null}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmCancel}
        title={`Cancel ${reg.name}'s sign-up?`}
        confirmLabel="Cancel sign-up"
        cancelLabel="Keep it"
        pending={cancel.isPending}
        error={cancel.error}
        onConfirm={() => cancel.mutate()}
        onClose={() => {
          setConfirmCancel(false);
          cancel.reset();
        }}
      >
        Their seat is released and the ticket stops working.
        {reg.paidIdr > 0 ? ' If they need a refund, sort it out with them directly.' : ''}
      </ConfirmDialog>
      <ConfirmDialog
        open={rejectId !== null}
        title="Reject this proof?"
        confirmLabel="Reject proof"
        pending={reject.isPending}
        error={reject.error}
        onConfirm={() => rejectId && reject.mutate(rejectId)}
        onClose={() => {
          setRejectId(null);
          reject.reset();
        }}
      >
        They will need to upload a new proof. Tell them on WhatsApp why, for example the amount is
        short or the photo is unreadable.
      </ConfirmDialog>
    </>
  );
}

function AddParticipantDialog({
  event,
  onClose,
  onAdded,
}: {
  event: EventDetail;
  onClose: () => void;
  onAdded: (r: RegistrationRow) => void;
}) {
  const changed = useRegistrationChanged(event.id);
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const add = useMutation({
    mutationFn: () =>
      api.post<RegistrationRow>(`/events/${event.id}/registrations`, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        note: note.trim(),
      }),
    onSuccess: (r) => {
      changed(r);
      toast(r.status === 'waitlist' ? `${r.name} joined the waitlist.` : `${r.name} was added.`);
      onAdded(r);
    },
  });
  const errors = fieldErrors(add.error);
  const formId = 'add-participant';

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add participant"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={add.isPending}>
            Add participant
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <p className="small muted" style={{ margin: 0 }}>
          For walk-ins and people who signed up over chat.
          {event.paymentMode !== 'free' ? ' If they paid in cash, record it after this.' : ''}
        </p>
        <TextField
          label="Name"
          value={name}
          autoFocus
          maxLength={80}
          autoComplete="off"
          error={errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="WhatsApp number"
          type="tel"
          inputMode="tel"
          placeholder="0812…"
          value={phone}
          autoComplete="off"
          error={errors.phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <TextField
          label="Email (optional)"
          type="email"
          value={email}
          autoComplete="off"
          error={errors.email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Note (optional)"
          value={note}
          maxLength={280}
          error={errors.note}
          onChange={(e) => setNote(e.target.value)}
        />
        {add.error && !Object.keys(errors).length ? <ErrorNotice error={add.error} /> : null}
      </form>
    </Dialog>
  );
}
