import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  PLANS,
  planPrice,
  type BillingOrder,
  type BillingPeriod,
  type BillingState,
  type PlanId,
} from '@clearmoot/shared';
import { api } from '../../lib/api';
import { formatDate, formatDateShort, formatIdr } from '../../lib/format';
import { InvoiceIcon, TickIcon } from '../../components/icons';
import { Badge, Button, Notice, useDocumentTitle } from '../../components/ui';
import { ErrorNotice, Segmented, useSession } from './event/shared';
import {
  daysUntil,
  EmptyState,
  PageHead,
  plural,
  RetryState,
  Skeleton,
  SkeletonMetrics,
} from './kit';

const ORDER_STATUS: Record<
  BillingOrder['status'],
  { label: string; tone: 'neutral' | 'positive' | 'error' }
> = {
  pending: { label: 'Awaiting payment', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'positive' },
  failed: { label: 'Failed', tone: 'error' },
  expired: { label: 'Expired', tone: 'neutral' },
};

const PERIOD_LABEL: Record<BillingPeriod, string> = { monthly: 'Monthly', yearly: 'Yearly' };
const PAID_PLANS = ['community', 'pro'] as const satisfies readonly PlanId[];

export function Billing() {
  useDocumentTitle('Billing');
  const billing = useQuery({
    queryKey: ['billing'],
    queryFn: () => api.get<BillingState>('/billing'),
  });

  return (
    <div className="wrap">
      <PageHead
        title="Billing"
        sub="Clearmoot never takes a cut of ticket sales. You pay for the plan; Midtrans charges its usual fee per payment method."
      />
      {billing.isPending ? (
        <div className="flex flex-col" style={{ gap: 40 }} role="status" aria-label="Loading billing">
          <SkeletonMetrics count={2} />
          <div className="org-plans">
            <Skeleton height={320} radius={12} />
            <Skeleton height={320} radius={12} />
          </div>
        </div>
      ) : billing.isError ? (
        <RetryState onRetry={() => billing.refetch()} retrying={billing.isFetching}>
          <ErrorNotice error={billing.error} />
        </RetryState>
      ) : (
        <BillingView state={billing.data} />
      )}
    </div>
  );
}

function BillingView({ state }: { state: BillingState }) {
  const { community } = useSession();
  const isOwner = community.role === 'owner';
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const current = PLANS[state.effectivePlan];
  const lapsed = state.plan !== 'free' && state.effectivePlan === 'free';
  const paid = state.effectivePlan !== 'free' && state.planUntil !== null;
  const days = state.planUntil ? daysUntil(state.planUntil) : 0;

  const checkout = useMutation({
    mutationFn: (plan: (typeof PAID_PLANS)[number]) =>
      api.post<{ redirectUrl: string }>('/billing/checkout', { plan, period }),
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
  });

  const orders = [...state.orders].sort((a, b) => b.createdAt - a.createdAt);
  const yearlySaving = PLANS.community.monthlyIdr * 12 - PLANS.community.yearlyIdr;

  return (
    <div className="flex flex-col" style={{ gap: 48 }}>
      <section aria-labelledby="bill-current">
        <h2 id="bill-current" className="sr-only">
          Current plan
        </h2>
        <div
          className="metrics"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' }}
        >
          <div className="metric">
            <div className="metric__label">Current plan</div>
            <div className="metric__value">{current.name}</div>
          </div>
          <div className="metric">
            <div className="metric__label">{paid ? 'Active until' : 'Valid'}</div>
            <div className="metric__value" style={{ fontSize: 18 }}>
              {paid && state.planUntil ? formatDate(state.planUntil) : 'No end date'}
            </div>
            {paid ? (
              <div
                className="small"
                style={{ marginTop: 4, color: days <= 7 ? 'var(--error)' : 'var(--fg-muted)' }}
              >
                {days === 0 ? 'Ends today' : `${plural(days, 'day')} left`}
              </div>
            ) : null}
          </div>
        </div>
        {lapsed && state.planUntil ? (
          <div style={{ marginTop: 16 }}>
            <Notice tone="error">
              Your {PLANS[state.plan].name} plan ended on {formatDate(state.planUntil)}. Free plan
              limits apply until you renew. Nothing was deleted.
            </Notice>
          </div>
        ) : paid && days <= 7 ? (
          <div style={{ marginTop: 16 }}>
            <Notice tone="lamp">
              Your plan ends soon. Renew now so open events keep online payment and their
              participant limit.
            </Notice>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="bill-plans" className="flex flex-col gap-5">
        <div className="org-section-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 id="bill-plans" className="section-title">
              Choose a plan
            </h2>
            <p className="small muted">
              Pay per period with QRIS, e-wallets, or virtual accounts. Renewing adds time to
              your current end date.
            </p>
          </div>
          <div style={{ minWidth: 'min(100%, 280px)' }}>
            <Segmented<BillingPeriod>
              name="period"
              label="Billing period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'monthly', label: 'Monthly' },
                {
                  value: 'yearly',
                  label: 'Yearly',
                  badge: yearlySaving > 0 ? '2 months free' : undefined,
                },
              ]}
            />
          </div>
        </div>

        {!state.checkoutAvailable ? (
          <Notice>Plan payments are not switched on for this server yet.</Notice>
        ) : !isOwner ? (
          <Notice>Only the community owner can change or renew the plan.</Notice>
        ) : null}
        {checkout.error ? <ErrorNotice error={checkout.error} /> : null}

        <div className="org-plans">
          {PAID_PLANS.map((id) => {
            const p = PLANS[id];
            const price = planPrice(id, period);
            const isCurrent = state.effectivePlan === id;
            const busy = checkout.isPending && checkout.variables === id;
            return (
              <article
                key={id}
                className="org-card org-plan-card"
                data-current={isCurrent || undefined}
                aria-labelledby={`plan-${id}`}
              >
                <div className="row row--between row--wrap">
                  <h3 id={`plan-${id}`} className="section-title">
                    {p.name}
                  </h3>
                  {isCurrent ? <Badge tone="ink">Your plan</Badge> : null}
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  {p.tagline}
                </p>
                <div>
                  <span className="org-plan-card__price">{formatIdr(price)}</span>
                  <span className="muted"> / {period === 'yearly' ? 'year' : 'month'}</span>
                  {period === 'yearly' ? (
                    <div className="small faint org-num">
                      {formatIdr(Math.round(price / 12))} a month
                    </div>
                  ) : null}
                </div>
                <ul className="org-ticks">
                  {p.highlights.map((h) => (
                    <li key={h}>
                      <TickIcon size={16} />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
                <div style={{ marginTop: 'auto' }}>
                  <Button
                    block
                    variant={id === 'community' ? 'primary' : 'secondary'}
                    disabled={!state.checkoutAvailable || !isOwner || (checkout.isPending && !busy)}
                    pending={busy}
                    onClick={() => checkout.mutate(id)}
                  >
                    {busy
                      ? 'Opening checkout…'
                      : isCurrent
                        ? `Renew ${p.name}`
                        : `Get ${p.name}, ${formatIdr(price)}`}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
        <p className="small faint" style={{ margin: 0 }}>
          Without a paid plan you stay on {PLANS.free.name}:{' '}
          {plural(PLANS.free.limits.openEvents ?? 1, 'open event')} at a time, up to{' '}
          {PLANS.free.limits.participantsPerEvent} participants, and bank transfer payments.
        </p>
      </section>

      <section aria-labelledby="bill-orders" className="flex flex-col gap-3">
        <h2 id="bill-orders" className="section-title">
          Payment history
        </h2>
        {orders.length === 0 ? (
          <EmptyState icon={<InvoiceIcon />} title="No plan payments yet">
            <p>Receipts for your plan payments will be listed here.</p>
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table org-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Plan</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.orderId}>
                    <td data-label="Date" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateShort(o.paidAt ?? o.createdAt)}
                    </td>
                    <td data-label="Plan">
                      {PLANS[o.plan].name}, {PERIOD_LABEL[o.period].toLowerCase()}
                    </td>
                    <td data-label="Amount" className="num">
                      {formatIdr(o.amountIdr)}
                    </td>
                    <td data-label="Status">
                      <Badge tone={ORDER_STATUS[o.status].tone}>
                        {ORDER_STATUS[o.status].label}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
