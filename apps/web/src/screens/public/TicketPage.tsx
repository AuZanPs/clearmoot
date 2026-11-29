import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatIdr, type Ticket } from '@clearmoot/shared';
import { Brand } from '../../components/Brand';
import { QrCode } from '../../components/QrCode';
import {
  ArrowRightIcon,
  CalendarIcon,
  CardIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  ImageIcon,
  UploadIcon,
} from '../../components/icons';
import { Button, buttonClass, MoneyField, Notice } from '../../components/ui';
import { api, fieldErrors } from '../../lib/api';
import { formatDate, formatTime, formatWhen } from '../../lib/format';
import {
  copyMessage,
  downloadIcs,
  groupCode,
  isNotFound,
  LoadError,
  PageState,
  publicError,
  useCopyLink,
  useNoIndex,
  usePageTitle,
} from './parts';
import './ticket.css';

type Tone = 'neutral' | 'positive' | 'error' | 'lamp';
type View = { key: string; label: string; title: string; body: string; tone: Tone };

/** One reading of the ticket, from the most settled state down. */
function viewOf(t: Ticket): View {
  const price = t.event.priceIdr;
  if (t.status === 'cancelled')
    return {
      key: 'cancelled',
      label: 'Cancelled',
      title: 'This ticket was cancelled',
      body: `For questions about payments or refunds, contact the organizers at ${t.community.name}.`,
      tone: 'error',
    };
  if (t.checkedInAt)
    return {
      key: 'checked-in',
      label: 'Checked in',
      title: 'You’re checked in',
      body: `Checked in ${formatWhen(t.checkedInAt)}. Enjoy the event.`,
      tone: 'positive',
    };
  if (t.status === 'waitlist')
    return {
      key: 'waitlist',
      label: 'Waitlist',
      title: 'You’re on the waitlist',
      body: 'If a spot opens, the organizers can move you in. This page updates when they do.',
      tone: 'lamp',
    };
  if (t.status === 'confirmed' && t.dueIdr > 0)
    return {
      key: 'deposit',
      label: 'Deposit paid',
      title: 'Deposit paid, your spot is held',
      body: t.event.balanceDueAt
        ? `Pay the balance of ${formatIdr(t.dueIdr)} by ${formatWhen(t.event.balanceDueAt)}.`
        : `Pay the balance of ${formatIdr(t.dueIdr)} before the event.`,
      tone: 'lamp',
    };
  if (t.status === 'confirmed')
    return {
      key: 'confirmed',
      label: price > 0 ? 'Paid in full' : 'Confirmed',
      title: price > 0 ? 'Paid in full. You’re in.' : 'You’re in',
      body: 'Show the QR code or the ticket code at the door.',
      tone: 'positive',
    };
  if (t.proofPending)
    return {
      key: 'proof',
      label: 'Proof under review',
      title: 'Your proof is being checked',
      body: 'The organizers will confirm your payment. This page updates when they do.',
      tone: 'neutral',
    };
  return {
    key: 'pending',
    label: 'Awaiting payment',
    title: 'Awaiting payment',
    body:
      t.event.depositIdr && t.paidIdr === 0
        ? `Pay the ${formatIdr(t.event.depositIdr)} deposit to hold your spot.`
        : `Pay ${formatIdr(t.dueIdr)} to confirm your spot.`,
    tone: 'neutral',
  };
}

export function TicketPage() {
  const { code = '' } = useParams();
  useNoIndex();
  const query = useQuery({
    queryKey: ['ticket', code],
    queryFn: () => api.get<Ticket>(`/public/tickets/${encodeURIComponent(code)}`),
    enabled: Boolean(code),
    retry: (count, err) => !isNotFound(err) && count < 2,
    // After an online payment the webhook may land a few seconds later.
    refetchInterval: (q) =>
      q.state.data?.status === 'pending' && q.state.data.canPayOnline ? 10_000 : false,
  });
  usePageTitle(query.data ? `Ticket · ${query.data.event.title}` : 'Ticket');

  return (
    <div className="paper-page">
      <div className="paper-page__inner">
        <div className="paper-page__top">
          <Brand />
          {query.data ? (
            <Link
              to={`/e/${query.data.event.slug}`}
              className={buttonClass('ghost', 'sm', 'button--pill')}
            >
              Event page
              <ArrowRightIcon />
            </Link>
          ) : null}
        </div>
        {query.isPending ? (
          <TicketSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <PageState title="We could not find this ticket.">
              Check the ticket link again. If it still does not open, contact the event’s
              organizers.
            </PageState>
          ) : (
            <LoadError
              bare
              error={query.error}
              onRetry={() => query.refetch()}
              retrying={query.isFetching}
            />
          )
        ) : (
          <TicketView ticket={query.data} />
        )}
      </div>
    </div>
  );
}

function TicketSkeleton() {
  return (
    <div className="ticket" role="status" aria-label="Loading your ticket">
      <span className="sk" style={{ height: 28, width: '70%' }} />
      <span className="sk sk-line" style={{ width: '90%' }} />
      <div className="sk sk--paper ticket__paper-sk">
        <span className="sk sk-line" style={{ width: '50%', margin: '0 auto' }} />
        <span className="sk" style={{ height: 18, width: '70%', margin: '10px auto 0' }} />
        <span className="sk" style={{ width: 208, height: 208, margin: '28px auto 0' }} />
        <span className="sk" style={{ height: 28, width: 180, margin: '16px auto 0' }} />
      </div>
      <span className="sr-only">Loading your ticket…</span>
    </div>
  );
}

function TicketView({ ticket }: { ticket: Ticket }) {
  const view = viewOf(ticket);
  const { event } = ticket;
  const { state, copy } = useCopyLink();
  const owes = ticket.dueIdr > 0 && ticket.status !== 'cancelled' && ticket.status !== 'waitlist';
  const cancelled = ticket.status === 'cancelled';
  const url = typeof window === 'undefined' ? '' : window.location.href;
  const Icon = view.tone === 'positive' ? CheckCircleIcon : ClockIcon;

  return (
    <div className="ticket">
      <header className={`ticket__state ticket__state--${view.tone}`}>
        <div aria-live="polite" aria-atomic="true">
          <p className="ticket__label">
            <Icon size={16} />
            {view.label}
          </p>
          <h1 className="ticket__title">{view.title}</h1>
          <p className="ticket__body">{view.body}</p>
        </div>
      </header>

      <article
        className={`paper ticket__paper${cancelled ? ' ticket__paper--void' : ''}`}
        aria-label={`Ticket for ${event.title}, in the name of ${ticket.name}`}
      >
        <p className="paper__sub">{ticket.community.name}</p>
        <p className="paper__title ticket__event">{event.title}</p>
        <p className="paper__sub">
          {formatDate(event.startsAt)} · {formatTime(event.startsAt)}
          {event.venue ? (
            <>
              <br />
              {event.venue}
            </>
          ) : null}
        </p>
        <hr className="paper__rule" />
        <div className="ticket__qr">
          <div className="ticket__qr-box">
            <QrCode value={ticket.code} size={208} label={`QR code for ticket ${ticket.code}`} />
            {cancelled ? (
              <span className="ticket__void" aria-hidden="true">
                <span>Cancelled</span>
              </span>
            ) : null}
          </div>
          <p className="ticket__code" aria-label={`Ticket code ${ticket.code.split('').join(' ')}`}>
            {groupCode(ticket.code)}
          </p>
          <p className="ticket__name">{ticket.name}</p>
        </div>
        <hr className="paper__rule" />
        <dl className="ticket__rows">
          <div className="paper__row">
            <dt>Status</dt>
            <dd
              className={
                view.tone === 'positive'
                  ? 'paper__positive'
                  : view.tone === 'error'
                    ? 'paper__error'
                    : ''
              }
            >
              {view.label.toUpperCase()}
            </dd>
          </div>
          <div className="paper__row">
            <dt>Price</dt>
            <dd>{event.priceIdr > 0 ? formatIdr(event.priceIdr) : 'Free'}</dd>
          </div>
          {event.priceIdr > 0 ? (
            <>
              <div className="paper__row">
                <dt>Paid</dt>
                <dd>{formatIdr(ticket.paidIdr)}</dd>
              </div>
              <div className={`paper__row paper__row--strong ${owes ? 'paper__error' : ''}`}>
                <dt>Balance due</dt>
                <dd>{formatIdr(ticket.dueIdr)}</dd>
              </div>
              {owes && ticket.paidIdr > 0 && event.balanceDueAt ? (
                <div className="paper__row">
                  <dt>Due by</dt>
                  <dd>{formatWhen(event.balanceDueAt)}</dd>
                </div>
              ) : null}
            </>
          ) : null}
          {ticket.checkedInAt ? (
            <div className="paper__row">
              <dt>Checked in</dt>
              <dd className="paper__positive">{formatWhen(ticket.checkedInAt)}</dd>
            </div>
          ) : null}
        </dl>
        <p className="paper__foot">
          {cancelled
            ? 'This ticket is no longer valid.'
            : 'Show this QR code or the ticket code at check-in.'}
        </p>
      </article>

      <div className="paper-page__actions ticket__tools">
        <Button variant="secondary" className="button--pill" onClick={() => copy(url)}>
          <CopyIcon />
          {state === 'copied' ? 'Link copied' : 'Copy ticket link'}
        </Button>
        {!cancelled ? (
          <Button
            variant="secondary"
            className="button--pill"
            onClick={() =>
              downloadIcs({
                uid: `ticket-${ticket.code}`,
                title: event.title,
                startsAt: event.startsAt,
                venue: event.venue,
                url,
                description: `Ticket ${groupCode(ticket.code)} · ${ticket.community.name}`,
              })
            }
          >
            <CalendarIcon />
            Add to calendar
          </Button>
        ) : null}
      </div>
      <p className="copy-status" role="status" aria-live="polite">
        {copyMessage(state, url)}
      </p>

      <div className="ticket__after">
        {owes ? <PaySection ticket={ticket} /> : null}

        <section className="ticket__save" aria-labelledby="save-title">
          <h2 className="section-title" id="save-title">
            Keep this page
          </h2>
          <p className="small muted">
            This page is your ticket. Bookmark it or keep the link in your chat so it is easy to
            open at the door. Anyone with the link can see this ticket, so share it only with people
            you trust.
          </p>
        </section>
      </div>
    </div>
  );
}

function PaySection({ ticket }: { ticket: Ticket }) {
  const { event } = ticket;
  const firstDeposit = event.depositIdr !== null && ticket.paidIdr === 0;
  const amountNow = firstDeposit && event.depositIdr ? event.depositIdr : ticket.dueIdr;

  const pay = useMutation({
    mutationFn: () =>
      api.post<{ redirectUrl: string }>(`/public/tickets/${encodeURIComponent(ticket.code)}/pay`),
    onSuccess: (res) => window.location.assign(res.redirectUrl),
  });

  return (
    <section className="ticket__pay" aria-labelledby="pay-title">
      <h2 className="section-title" id="pay-title">
        {ticket.paidIdr > 0 ? 'Balance payment' : firstDeposit ? 'Pay the deposit' : 'Payment'}
      </h2>
      <dl className="ticket__due">
        <div>
          <dt>{firstDeposit ? 'Deposit now' : 'Due now'}</dt>
          <dd className="tabular">{formatIdr(amountNow)}</dd>
        </div>
        {firstDeposit && event.depositIdr ? (
          <div>
            <dt>Balance later</dt>
            <dd className="tabular">{formatIdr(ticket.dueIdr - event.depositIdr)}</dd>
          </div>
        ) : null}
        {event.balanceDueAt && (firstDeposit || ticket.paidIdr > 0) ? (
          <div>
            <dt>Balance due by</dt>
            <dd>{formatWhen(event.balanceDueAt)}</dd>
          </div>
        ) : null}
      </dl>

      {ticket.canPayOnline ? (
        <>
          <div aria-live="polite">
            {pay.isError ? <Notice tone="error">{publicError(pay.error)}</Notice> : null}
          </div>
          <Button
            size="lg"
            block
            className="button--pill"
            pending={pay.isPending || pay.isSuccess}
            onClick={() => pay.mutate()}
          >
            <CardIcon />
            {pay.isSuccess ? 'Opening payment…' : `Pay ${formatIdr(amountNow)}`}
          </Button>
          <p className="small faint">QRIS, e-wallet, or virtual account, processed by Midtrans.</p>
        </>
      ) : null}

      {event.paymentMode === 'manual' ? (
        <ManualPayment ticket={ticket} />
      ) : !ticket.canPayOnline ? (
        <Notice>
          Online payment is not available right now. Contact the organizers at{' '}
          {ticket.community.name} to ask how to pay.
        </Notice>
      ) : null}
    </section>
  );
}

function ManualPayment({ ticket }: { ticket: Ticket }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [amount, setAmount] = useState(ticket.dueIdr);
  const [showForm, setShowForm] = useState(!ticket.proofPending);
  const [fileError, setFileError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowForm(!ticket.proofPending);
  }, [ticket.proofPending]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const href = URL.createObjectURL(file);
    setPreview(href);
    return () => URL.revokeObjectURL(href);
  }, [file]);

  const upload = useMutation({
    mutationFn: () => {
      const form = new FormData();
      if (file) form.append('file', file);
      form.append('amountIdr', String(amount));
      return api.upload<Ticket>(`/public/tickets/${encodeURIComponent(ticket.code)}/proof`, form);
    },
    onSuccess: (next) => {
      qc.setQueryData(['ticket', ticket.code], next);
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    },
  });
  const errors = upload.isError ? fieldErrors(upload.error) : {};

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (upload.isPending) return;
    if (!file) {
      setFileError('Choose a photo or screenshot of the transfer.');
      fileRef.current?.focus();
      return;
    }
    if (amount <= 0) return;
    upload.mutate();
  }

  return (
    <div className="ticket__manual">
      {ticket.manualPaymentInfo.trim() ? (
        <div className="ticket__bank">
          <p className="ticket__bank-label">Bank details from the organizers</p>
          <p className="ticket__bank-text">{ticket.manualPaymentInfo}</p>
        </div>
      ) : (
        <Notice>
          The organizers have not added bank details yet. Contact {ticket.community.name} for the
          account number.
        </Notice>
      )}

      {ticket.proofPending ? (
        <Notice tone="positive">
          Your proof is with the organizers. This page updates once they confirm it.
        </Notice>
      ) : null}

      {ticket.proofPending && !showForm ? (
        <Button variant="ghost" className="button--pill" onClick={() => setShowForm(true)}>
          Send another proof
        </Button>
      ) : null}

      {showForm ? (
        <form className="ticket__upload" onSubmit={onSubmit} noValidate>
          <h3 className="ticket__upload-title">Upload your proof of transfer</h3>
          <div aria-live="polite">
            {upload.isError && !errors.amountIdr && !errors.file ? (
              <Notice tone="error">{publicError(upload.error)}</Notice>
            ) : null}
          </div>
          <MoneyField
            label="Amount transferred"
            value={amount}
            onValue={setAmount}
            error={errors.amountIdr}
          />
          <div className="field">
            <label className="field__label" htmlFor="proof-file">
              Photo of the transfer
            </label>
            <input
              ref={fileRef}
              id="proof-file"
              className="ticket__file-input"
              type="file"
              accept="image/*"
              aria-invalid={fileError || errors.file ? true : undefined}
              aria-describedby="proof-file-hint"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setFileError('');
              }}
            />
            <label className="ticket__file" htmlFor="proof-file">
              {preview ? (
                <img src={preview} alt="" width={56} height={56} className="ticket__thumb" />
              ) : (
                <ImageIcon />
              )}
              <span>{file ? file.name : 'Choose a photo or screenshot'}</span>
            </label>
            {fileError || errors.file ? (
              <div className="field__error" role="alert">
                {fileError || errors.file}
              </div>
            ) : (
              <div className="field__hint" id="proof-file-hint">
                A screenshot from your banking app works.
              </div>
            )}
          </div>
          <Button
            type="submit"
            variant="primary"
            block
            className="button--pill"
            pending={upload.isPending}
            disabled={amount <= 0}
          >
            <UploadIcon />
            {upload.isPending ? 'Sending…' : 'Send proof'}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
