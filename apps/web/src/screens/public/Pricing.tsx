import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  formatIdr,
  PLANS,
  PLAN_IDS,
  type BillingPeriod,
  type PlanId,
  type PlanLimits,
} from '@clearmoot/shared';
import { TickIcon } from '../../components/icons';
import { buttonClass } from '../../components/ui';
import { useMe } from '../../lib/me';
import { usePageTitle } from './parts';
import './pricing.css';

const PERIODS: { id: BillingPeriod; label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

function monthsSaved(plan: PlanId): number {
  const p = PLANS[plan];
  if (!p.monthlyIdr) return 0;
  return Math.round((p.monthlyIdr * 12 - p.yearlyIdr) / p.monthlyIdr);
}

const YES = (
  <>
    <TickIcon size={18} />
    <span className="sr-only">Yes</span>
  </>
);
const NO = (
  <>
    <span aria-hidden="true">—</span>
    <span className="sr-only">No</span>
  </>
);

const ROWS: { label: string; cell: (l: PlanLimits, id: PlanId) => ReactNode }[] = [
  { label: 'Cut per ticket', cell: () => '0%' },
  {
    label: 'Events open at once',
    cell: (l) => (l.openEvents === null ? 'Unlimited' : l.openEvents),
  },
  {
    label: 'Participants per event',
    cell: (l) => (l.participantsPerEvent === null ? 'Unlimited' : l.participantsPerEvent),
  },
  { label: 'Bank transfer with proof upload', cell: () => YES },
  { label: 'Automatic QRIS, e-wallet, and VA', cell: (l) => (l.autoPayments ? YES : NO) },
  { label: 'Deposit and balance payment', cell: (l) => (l.deposits ? YES : NO) },
  { label: 'QR tickets and check-in', cell: () => YES },
  { label: 'Budget, expenses, receipts, public report', cell: () => YES },
  { label: 'CSV export', cell: (l) => (l.csvExport ? YES : NO) },
  { label: 'Extra admins', cell: (l) => (l.extraAdmins ? l.extraAdmins : NO) },
  {
    label: '“Made with Clearmoot” on the report',
    cell: (l) => (l.showBranding ? 'Shown' : 'Hidden'),
  },
];

export function Pricing() {
  usePageTitle('Pricing');
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { data: me } = useMe();

  function ctaFor(id: PlanId): { to: string; label: string } {
    if (me) {
      if (!me.community) return { to: '/start', label: 'Set up your community' };
      if (id === 'free') return { to: '/app', label: 'Open dashboard' };
      return { to: '/app/billing', label: `Choose ${PLANS[id].name}` };
    }
    return {
      to: '/signup',
      label: id === 'free' ? 'Start free' : `Start with ${PLANS[id].name}`,
    };
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + PERIODS.length) % PERIODS.length;
    const target = PERIODS[next];
    if (!target) return;
    setPeriod(target.id);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="pricing">
      <header className="wrap pricing__head">
        <p className="pub-kicker pricing__kicker">Pricing</p>
        <h1 className="pub-display pricing__title">One flat price. Zero rupiah per ticket.</h1>
        <p className="pricing__lede">
          Clearmoot takes nothing from participants’ tickets. The only other cost is the Midtrans
          payment fee, paid to Midtrans for the method each participant picks, and recorded in the
          report.
        </p>
        <div className="pricing__toggle">
          <div className="tabs" role="tablist" aria-label="Billing period">
            {PERIODS.map((p, i) => (
              <button
                key={p.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`period-${p.id}`}
                aria-selected={period === p.id}
                aria-controls="pricing-plans"
                tabIndex={period === p.id ? 0 : -1}
                className="tab"
                onClick={() => setPeriod(p.id)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="small muted">Yearly saves {monthsSaved('community')} months</span>
        </div>
      </header>

      <div className="wrap">
        <div
          className="pricing__plans"
          id="pricing-plans"
          role="tabpanel"
          aria-labelledby={`period-${period}`}
        >
          {PLAN_IDS.map((id) => {
            const plan = PLANS[id];
            const featured = id === 'community';
            const price = period === 'yearly' ? plan.yearlyIdr : plan.monthlyIdr;
            const cta = ctaFor(id);
            return (
              <section
                key={id}
                className={featured ? 'pricing-plan pricing-plan--featured' : 'pricing-plan'}
                aria-labelledby={`plan-${id}`}
              >
                <div className="pricing-plan__top">
                  <h2 className="pricing-plan__name" id={`plan-${id}`}>
                    {plan.name}
                  </h2>
                  {featured ? (
                    <span className="badge badge--ink badge--plain">Recommended</span>
                  ) : null}
                </div>
                <p className="small muted pricing-plan__tagline">{plan.tagline}</p>
                <p className="pricing-plan__price tabular">
                  {formatIdr(price)}
                  <span className="pricing-plan__per">
                    {plan.monthlyIdr === 0
                      ? ' forever'
                      : period === 'yearly'
                        ? ' / year'
                        : ' / month'}
                  </span>
                </p>
                <p className="small faint pricing-plan__equiv">
                  {plan.monthlyIdr === 0
                    ? 'No credit card needed.'
                    : period === 'yearly'
                      ? `Works out to ${formatIdr(Math.round(plan.yearlyIdr / 12))} a month. ${monthsSaved(id)} months free.`
                      : `Or ${formatIdr(plan.yearlyIdr)} a year.`}
                </p>
                <Link
                  to={cta.to}
                  className={buttonClass(
                    featured ? 'primary' : 'secondary',
                    'lg',
                    'button--block button--pill',
                  )}
                >
                  {cta.label}
                </Link>
                <ul className="pricing-plan__list">
                  {plan.highlights.map((h) => (
                    <li key={h}>
                      <TickIcon size={18} />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <section className="pricing-zero" aria-labelledby="zero-title">
          <h2 className="section-title" id="zero-title">
            0% per ticket, on every plan
          </h2>
          <p className="muted">
            On Community and Pro, participants pay through your community’s own Midtrans account, so
            the money goes straight to you. For example, an event with 100 participants at
            Rp150,000: a 3.5% cut per ticket means {formatIdr(525_000)} gone from the kitty. On
            Clearmoot Community the cost stays at {formatIdr(PLANS.community.monthlyIdr)} a month,
            plus the Midtrans fee for each payment method.
          </p>
        </section>

        <section className="pricing-compare" aria-labelledby="compare-title">
          <h2 className="section-title" id="compare-title">
            Compare plans
          </h2>
          <div
            className="table-wrap pricing-compare__table"
            tabIndex={0}
            aria-labelledby="compare-title"
          >
            <table className="table">
              <caption className="sr-only">Limits and features of each plan</caption>
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  {PLAN_IDS.map((id) => (
                    <th scope="col" key={id} className="num">
                      {PLANS[id].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {PLAN_IDS.map((id) => (
                      <td key={id} className="num">
                        <span className="pricing-compare__cell">
                          {row.cell(PLANS[id].limits, id)}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Price</th>
                  {PLAN_IDS.map((id) => (
                    <td key={id} className="num">
                      {PLANS[id].monthlyIdr === 0
                        ? formatIdr(0)
                        : period === 'yearly'
                          ? `${formatIdr(PLANS[id].yearlyIdr)}/yr`
                          : `${formatIdr(PLANS[id].monthlyIdr)}/mo`}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="pricing-notes" aria-labelledby="notes-title">
          <h2 className="section-title" id="notes-title">
            Good to know
          </h2>
          <dl>
            <div>
              <dt>How do we pay for a plan?</dt>
              <dd>On the Midtrans payment page: QRIS, e-wallet, or virtual account.</dd>
            </div>
            <div>
              <dt>What happens when a plan runs out?</dt>
              <dd>
                Your community goes back to the Free limits until you renew. Nothing is deleted.
              </dd>
            </div>
            <div>
              <dt>Do we need our own Midtrans account?</dt>
              <dd>
                For automatic payments, yes. Midtrans also accepts individual merchants; check its
                current requirements on the Midtrans website. Without Midtrans, bank transfer works
                on every plan.
              </dd>
            </div>
          </dl>
        </section>

        <div className="pricing-final">
          <p className="pricing-final__title">Start with your next event.</p>
          <Link
            to={ctaFor('free').to}
            className={buttonClass('primary', 'md', 'button--pill button--xl')}
          >
            {ctaFor('free').label}
          </Link>
        </div>
      </div>
    </div>
  );
}
