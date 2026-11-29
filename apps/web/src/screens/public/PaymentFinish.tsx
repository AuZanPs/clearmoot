import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { Ticket } from '@clearmoot/shared';
import { Brand } from '../../components/Brand';
import { ArrowRightIcon } from '../../components/icons';
import { buttonClass, Notice } from '../../components/ui';
import { api } from '../../lib/api';
import { groupCode, useNoIndex, usePageTitle } from './parts';
import './payment-finish.css';

/** Midtrans statuses that mean the payer left without paying. */
const UNFINISHED = new Set(['deny', 'cancel', 'expire', 'failure']);

type Parsed = { kind: 'ticket'; code: string } | { kind: 'billing' } | { kind: 'unknown' };

/** "TR-{ticketCode}-{n}" → ticket code; "TB-…" → organizer billing. */
function parseOrderId(orderId: string | null): Parsed {
  if (!orderId) return { kind: 'unknown' };
  if (orderId.startsWith('TB-')) return { kind: 'billing' };
  if (orderId.startsWith('TR-')) {
    const first = orderId.indexOf('-');
    const last = orderId.lastIndexOf('-');
    const code = last > first ? orderId.slice(first + 1, last) : '';
    if (code) return { kind: 'ticket', code };
  }
  return { kind: 'unknown' };
}

export function PaymentFinish() {
  usePageTitle('Payment');
  useNoIndex();
  const [params] = useSearchParams();
  const order = parseOrderId(params.get('order_id'));
  const unfinished = UNFINISHED.has(params.get('transaction_status') ?? '');

  return (
    <div className="paper-page">
      <div className="paper-page__inner">
        <div className="paper-page__top">
          <Brand />
        </div>
        <div className="finish">
          {order.kind === 'ticket' ? (
            <TicketFinish code={order.code} unfinished={unfinished} />
          ) : order.kind === 'billing' ? (
            <>
              <p className="pub-kicker">Subscription</p>
              <h1 className="finish__title">
                {unfinished ? 'The payment was not finished' : 'Your payment is processing'}
              </h1>
              <p className="finish__lede">
                {unfinished
                  ? 'It looks like the subscription payment was not completed. You can try again from the billing page.'
                  : 'Your plan turns on once Midtrans confirms the payment. The billing page shows the latest status.'}
              </p>
              <div className="finish__actions">
                <Link to="/app/billing" className={buttonClass('primary', 'lg', 'button--pill')}>
                  Open billing
                  <ArrowRightIcon />
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="finish__title">We don’t recognise this payment</h1>
              <p className="finish__lede">
                The link back from the payment page is incomplete. Open your ticket again from the
                link you saved, or contact the event’s organizers.
              </p>
              <div className="finish__actions">
                <Link to="/" className={buttonClass('secondary', 'md', 'button--pill')}>
                  Go to the homepage
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TicketFinish({ code, unfinished }: { code: string; unfinished: boolean }) {
  // The server's word on the ticket, not the query string's.
  const ticket = useQuery({
    queryKey: ['ticket', code],
    queryFn: () => api.get<Ticket>(`/public/tickets/${encodeURIComponent(code)}`),
    refetchInterval: (q) => {
      const t = q.state.data;
      if (unfinished || (t && t.status !== 'pending')) return false;
      return q.state.dataUpdateCount < 12 ? 5_000 : false;
    },
  });
  const t = ticket.data;
  const paidUp = t?.status === 'confirmed' && t.dueIdr === 0;
  const depositIn = t?.status === 'confirmed' && t.dueIdr > 0;
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setWaitedLong(true), 60_000);
    return () => window.clearTimeout(id);
  }, []);
  const gaveUp = !unfinished && (!t || t.status === 'pending') && waitedLong;

  const title = paidUp
    ? 'Payment received'
    : depositIn
      ? 'Deposit received'
      : unfinished
        ? 'The payment was not finished'
        : 'Your payment is processing';
  const lede = paidUp
    ? 'Midtrans confirmed your payment. Your ticket and its QR code are on the ticket page.'
    : depositIn
      ? 'Your spot is held. Pay the balance from the ticket page before it is due.'
      : unfinished
        ? 'It looks like the payment was not completed. You can try again from your ticket page.'
        : gaveUp
          ? 'This is taking longer than usual. Your ticket page will show the new status as soon as Midtrans confirms it.'
          : 'This usually takes a few seconds. Your ticket page shows “Confirmed” once Midtrans confirms the payment.';

  return (
    <>
      <p className="pub-kicker">{t ? t.event.title : 'Ticket'}</p>
      <div aria-live="polite" aria-atomic="true" className="finish__live">
        <h1 className="finish__title">{title}</h1>
        <p className="finish__lede">{lede}</p>
      </div>
      {!paidUp && !depositIn && !unfinished && !gaveUp ? (
        <div className="finish__status" role="status">
          <span className="spinner" aria-hidden="true" />
          <span className="small muted">Waiting for confirmation…</span>
        </div>
      ) : null}
      {ticket.isError ? (
        <Notice>The ticket status could not load here. Open the ticket page to see it.</Notice>
      ) : null}
      <div className="finish__actions">
        <Link
          to={`/t/${encodeURIComponent(code)}`}
          className={buttonClass('primary', 'lg', 'button--pill')}
        >
          Open my ticket
          <ArrowRightIcon />
        </Link>
      </div>
      <p className="small faint">
        Ticket code: <span className="mono">{groupCode(code)}</span>
      </p>
    </>
  );
}
