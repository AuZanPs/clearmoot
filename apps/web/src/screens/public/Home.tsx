import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { estimateGatewayFee, formatIdr, PLANS, PLAN_IDS } from '@clearmoot/shared';
import { QrCode } from '../../components/QrCode';
import { ReportPaper } from '../../components/ReportPaper';
import { ArrowRightIcon } from '../../components/icons';
import { buttonClass, MoneyField, TextField } from '../../components/ui';
import { formatDate, formatTime } from '../../lib/format';
import { DEMO_REPORT, DEMO_TICKET } from './demo-report';
import { groupCode, usePageTitle } from './parts';
import { Reveal } from './reveal';
import './home.css';

const STEPS = [
  {
    title: 'Share one link',
    body: 'Create an event with a price and a quota, then drop the link in your WhatsApp group. The sign-up page is ready right away.',
  },
  {
    title: 'Participants sign up and pay',
    body: 'A name and a WhatsApp number is all they need. They pay by QRIS, e-wallet, or virtual account through your own Midtrans account. On Free, they send a bank transfer and upload the proof.',
  },
  {
    title: 'Check in with the ticket code',
    body: 'Every participant gets a ticket with a QR code. At the door, organizers type the code or use a barcode scanner, and the attendance list fills itself.',
  },
  {
    title: 'The report writes itself',
    body: 'Log the budget, each expense with a photo of the receipt, and other income like sponsors or the group treasury. Clearmoot works out the balance, the budget variance, and each participant’s share.',
  },
];

const PARTICIPANT = [
  {
    title: 'No app, no account',
    body: 'Participants open the link, fill in two fields, and keep the ticket page. Only organizers sign in.',
  },
  {
    title: 'Deposit now, balance later',
    body: 'On paid plans, set a deposit and a due date for the balance. Both payments land on the same ticket.',
  },
  {
    title: 'A waitlist when it fills up',
    body: 'Once the quota is reached, new sign-ups join a waitlist. Organizers move people in when a spot opens.',
  },
];

const WHY = [
  {
    title: 'Answers “where did the money go?” before anyone asks',
    body: 'Most organizers are volunteers handling their friends’ money. One report link in the group beats explaining it person by person.',
  },
  {
    title: 'Every number can be traced',
    body: 'Each total is the sum of the rows you logged. Expenses can carry a photo of the receipt, and payment gateway fees are recorded too.',
  },
  {
    title: 'Surplus or shortfall, per person',
    body: 'If money is left over, the report shows how much each participant can get back. If it falls short, it shows how much more each needs to chip in.',
  },
  {
    title: 'Budget against actual, for next time',
    body: 'Plan and reality sit side by side, so the next team knows which lines usually run over.',
  },
];

const FAQ = [
  {
    q: 'Where does participants’ money go?',
    a: 'On Community and Pro, participants pay through your community’s own Midtrans account, so Midtrans settles the money to the bank account you registered there. Clearmoot never holds participants’ money and takes nothing per ticket. On Free, participants transfer straight to the bank account you list, then upload a proof for the organizers to check.',
  },
  {
    q: 'Do we need a registered company to use Midtrans?',
    a: 'Not always. Midtrans also accepts individual merchants, but the documents they ask for and the payment methods you can offer may differ. Check the latest requirements on the Midtrans website before you apply.',
  },
  {
    q: 'What is participants’ data used for?',
    a: 'Clearmoot only asks for a name, a WhatsApp number, an email address (optional), and an optional note. It is used for the ticket, payment confirmation, and check-in, and only the event’s organizers can see it. The public report never shows participants’ names or numbers.',
  },
  {
    q: 'Can we use it without online payments?',
    a: 'Yes. Run a free event, or use bank transfer: participants transfer to your account and upload a proof, and organizers confirm it. Cash paid at the door can be recorded by organizers too, so it still shows in the report.',
  },
  {
    q: 'Do participants need an account?',
    a: 'No. Participants open the event link, fill in the form, and keep the ticket page. Only organizers have accounts.',
  },
];

function useHashScroll() {
  const location = useLocation();
  useEffect(() => {
    if (!location.hash) return;
    const id = decodeURIComponent(location.hash.slice(1));
    // Wait a frame so the section exists after a lazy route renders.
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [location.hash, location.key]);
}

export function Home() {
  usePageTitle('Sign-ups, payments, and public reports for community events');
  useHashScroll();

  return (
    <div className="home">
      <Hero />
      <HowItWorks />
      <ReportSection />
      <FeeComparison />
      <PricingPreview />
      <Faq />
      <FinalCta />
    </div>
  );
}

function Hero() {
  const s = DEMO_REPORT.summary;
  return (
    <section className="home-hero" aria-labelledby="hero-title">
      <div className="wrap home-hero__copy">
        <div>
          <p className="pub-kicker home-hero__kicker">
            For communities, hobby clubs, and small event organizers
          </p>
          <h1 className="pub-display home-hero__title" id="hero-title">
            Community events, with the money <span className="home-hero__lamp">in the clear</span>.
          </h1>
          <p className="home-hero__lede">
            One link to sign up and pay, a QR ticket for check-in, and a public report that builds
            itself from every rupiah in and out. No cut per ticket.
          </p>
          <div className="home-hero__ctas">
            <Link to="/signup" className={buttonClass('primary', 'md', 'button--pill button--xl')}>
              Start free
            </Link>
            <Link
              to="/#report"
              className={buttonClass('secondary', 'md', 'button--pill button--xl')}
            >
              See a sample report
            </Link>
          </div>
          <p className="home-hero__fine">Free for 1 event and 30 participants. No credit card.</p>
        </div>
      </div>

      <div className="home-stage">
        <div className="wrap home-stage__inner">
          <Reveal className="home-stage__item home-stage__item--ticket" delay={0.08}>
            <figure className="home-stage__figure">
              <div className="paper home-ticket" aria-hidden="true">
                <p className="paper__sub">{DEMO_TICKET.community}</p>
                <p className="paper__title home-ticket__title">{DEMO_TICKET.title}</p>
                <p className="paper__sub">
                  {formatDate(DEMO_TICKET.startsAt)} · {formatTime(DEMO_TICKET.startsAt)}
                </p>
                <hr className="paper__rule" />
                <div className="home-ticket__qr">
                  <QrCode value={DEMO_TICKET.code} size={132} label="" />
                  <p className="home-ticket__code">{groupCode(DEMO_TICKET.code)}</p>
                  <p className="home-ticket__name">{DEMO_TICKET.name}</p>
                </div>
                <hr className="paper__rule" />
                <p className="paper__row">
                  <span>Status</span>
                  <span className="paper__positive">CONFIRMED</span>
                </p>
                <p className="paper__row">
                  <span>Paid</span>
                  <span>{formatIdr(DEMO_TICKET.priceIdr)}</span>
                </p>
              </div>
              <figcaption className="home-stage__caption">The ticket participants keep</figcaption>
            </figure>
          </Reveal>

          <Reveal className="home-stage__item home-stage__item--sum" delay={0.16}>
            <figure className="home-stage__figure">
              <div className="paper home-sum" aria-hidden="true">
                <p className="paper__sub">{DEMO_REPORT.community.name}</p>
                <p className="paper__title">Event financial report</p>
                <p className="paper__sub">{DEMO_REPORT.event.title}</p>
                <hr className="paper__rule" />
                <p className="paper__row">
                  <span>Income</span>
                  <span>{formatIdr(s.totalIncomeIdr)}</span>
                </p>
                <p className="paper__row">
                  <span>Gateway fees</span>
                  <span>−{formatIdr(s.gatewayFeesIdr)}</span>
                </p>
                <p className="paper__row">
                  <span>Expenses</span>
                  <span>−{formatIdr(s.totalExpenseIdr)}</span>
                </p>
                <hr className="paper__rule report-paper__rule--double" />
                <p className="paper__row paper__row--strong paper__positive">
                  <span>Balance</span>
                  <span>+{formatIdr(s.balanceIdr)}</span>
                </p>
                <p className="paper__row paper__positive">
                  <span>Refund per participant</span>
                  <span>{formatIdr(s.perParticipantIdr)}</span>
                </p>
              </div>
              <figcaption className="home-stage__caption">The report everyone can read</figcaption>
            </figure>
          </Reveal>
          <p className="sr-only">
            A sample ticket with a QR code, and a sample report: income{' '}
            {formatIdr(s.totalIncomeIdr)}, expenses and fees{' '}
            {formatIdr(s.totalExpenseIdr + s.gatewayFeesIdr)}, balance {formatIdr(s.balanceIdr)}.
            Made-up data.
          </p>
        </div>
      </div>
    </section>
  );
}

function SectionHead({
  id,
  kicker,
  title,
  lede,
  center = false,
}: {
  id: string;
  kicker: string;
  title: string;
  lede?: string;
  center?: boolean;
}) {
  return (
    <Reveal className={center ? 'home-head home-head--center' : 'home-head'}>
      <p className="pub-kicker">{kicker}</p>
      <h2 className="pub-heading home-head__title" id={id}>
        {title}
      </h2>
      {lede ? <p className="home-head__lede">{lede}</p> : null}
    </Reveal>
  );
}

function HowItWorks() {
  return (
    <section className="home-section" id="how-it-works" tabIndex={-1} aria-labelledby="how-title">
      <div className="wrap">
        <SectionHead
          id="how-title"
          kicker="How it works"
          title="From the sign-up link to the final report, in one place."
        />
        <ol className="home-steps">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.title} className="home-step" delay={i * 0.06}>
              <span className="home-step__num mono" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="home-step__title">{step.title}</h3>
              <p className="home-step__body">{step.body}</p>
            </Reveal>
          ))}
        </ol>

        <div className="home-people">
          <h3 className="home-people__title">What participants get</h3>
          <ul className="home-people__list">
            {PARTICIPANT.map((p) => (
              <li key={p.title}>
                <h4 className="home-people__item">{p.title}</h4>
                <p>{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function ReportSection() {
  return (
    <section className="home-band" id="report" tabIndex={-1} aria-labelledby="report-title">
      <div className="wrap home-report">
        <div className="home-report__copy">
          <SectionHead
            id="report-title"
            kicker="The public report"
            title="A money report everyone can read, not just the treasurer."
            lede="Every payment, sponsor, and receipt you log goes straight into the report. When the event is over, publish it and share the link, or print it and save it as a PDF."
          />
          <ul className="home-why">
            {WHY.map((w) => (
              <li key={w.title}>
                <h3 className="home-why__title">{w.title}</h3>
                <p className="home-why__body">{w.body}</p>
              </li>
            ))}
          </ul>
        </div>
        <Reveal as="figure" className="home-report__paper" delay={0.1}>
          <figcaption className="home-report__caption">
            <span className="badge badge--ink badge--plain">Sample</span>
            <span className="small muted">
              Made-up data, worked out the same way as a real report.
            </span>
          </figcaption>
          <ReportPaper report={DEMO_REPORT} />
        </Reveal>
      </div>
    </section>
  );
}

function FeeComparison() {
  const [count, setCount] = useState(100);
  const [price, setPrice] = useState(150_000);
  const summaryId = useId();
  const gross = count * price;
  const rows = [
    {
      label: 'Ticket platform, 3.5% per ticket',
      amount: Math.round(gross * 0.035),
      note: 'per event',
    },
    {
      label: 'Ticket platform, 5% per ticket',
      amount: Math.round(gross * 0.05),
      note: 'per event',
    },
    {
      label: 'Clearmoot Community, flat fee',
      amount: PLANS.community.monthlyIdr,
      note: 'per month, unlimited events',
      ours: true,
    },
  ];
  const max = Math.max(...rows.map((r) => r.amount), 1);
  const qrisFee = count * estimateGatewayFee('qris', price);
  const saved = Math.max(0, Math.round(gross * 0.035) - PLANS.community.monthlyIdr);

  return (
    <section className="home-section" id="fees" aria-labelledby="fees-title">
      <div className="wrap">
        <SectionHead
          id="fees-title"
          kicker="Fees"
          title="0% per ticket. A flat subscription, not a percentage."
          lede="Ticket platforms take a cut of every ticket and leave the report to you. On Clearmoot, the price stays the same however many people come."
        />

        <div className="home-fees">
          <div className="home-fees__inputs" role="group" aria-label="Try your own numbers">
            <TextField
              label="Participants"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              value={count || ''}
              aria-describedby={summaryId}
              onChange={(e) =>
                setCount(Math.max(0, Math.min(10_000, Math.trunc(Number(e.target.value) || 0))))
              }
            />
            <MoneyField
              label="Ticket price"
              value={price}
              onValue={setPrice}
              aria-describedby={summaryId}
            />
            <p className="small muted">
              Ticket sales: <strong className="tabular">{formatIdr(gross)}</strong>
            </p>
          </div>

          <ul className="home-fees__rows">
            {rows.map((r) => (
              <li key={r.label} className={r.ours ? 'home-fee home-fee--ours' : 'home-fee'}>
                <div className="home-fee__line">
                  <span className="home-fee__label">{r.label}</span>
                  <span className="home-fee__amount tabular">{formatIdr(r.amount)}</span>
                </div>
                <div className="home-fee__bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(1.5, (r.amount / max) * 100)}%` }} />
                </div>
                <span className="home-fee__note">{r.note}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="sr-only" id={summaryId} aria-live="polite">
          With {count} participants at {formatIdr(price)}, a 3.5% cut is{' '}
          {formatIdr(Math.round(gross * 0.035))} per event, against{' '}
          {formatIdr(PLANS.community.monthlyIdr)} a month on Clearmoot Community
          {saved > 0 ? `, ${formatIdr(saved)} less` : ''}.
        </p>

        <p className="home-fees__fine">
          These figures are the platform’s cut only. Midtrans payment fees still apply on Clearmoot,
          paid to Midtrans for the method each participant picks (in this example, QRIS at 0.7% is
          about <span className="tabular">{formatIdr(qrisFee)}</span>), and they are recorded in the
          report. The 3.5% and 5% rows reflect what some Indonesian ticket platforms list publicly;
          check each platform for its current rates.
        </p>
      </div>
    </section>
  );
}

function PricingPreview() {
  return (
    <section className="home-section" aria-labelledby="pricing-title">
      <div className="wrap">
        <div className="home-head-row">
          <SectionHead
            id="pricing-title"
            kicker="Pricing"
            title="Start free. Upgrade when events become a habit."
          />
          <Link to="/pricing" className={buttonClass('secondary', 'md', 'button--pill')}>
            Compare plans
            <ArrowRightIcon />
          </Link>
        </div>
        <ul className="home-plans">
          {PLAN_IDS.map((id) => {
            const p = PLANS[id];
            return (
              <li key={id} className="home-plan">
                <h3 className="home-plan__name">{p.name}</h3>
                <p className="home-plan__price tabular">
                  {formatIdr(p.monthlyIdr)}
                  <span className="home-plan__per">{p.monthlyIdr ? ' / month' : ''}</span>
                </p>
                <p className="small muted">{p.tagline}</p>
                <p className="small home-plan__first">{p.highlights[0]}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="home-section" id="faq" aria-labelledby="faq-title">
      <div className="wrap home-faq">
        <SectionHead id="faq-title" kicker="Questions" title="What organizers usually ask." />
        <div className="home-faq__list">
          {FAQ.map((item) => (
            <details key={item.q} className="home-faq__item">
              <summary>
                <span>{item.q}</span>
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="home-close" aria-labelledby="close-title">
      <Reveal className="wrap home-close__inner">
        <h2 className="pub-heading home-close__title" id="close-title">
          Your next event starts with one link.
        </h2>
        <p className="home-close__lede">
          Set up your first event in a few minutes. Free up to 30 participants.
        </p>
        <div className="home-hero__ctas">
          <Link to="/signup" className={buttonClass('primary', 'md', 'button--pill button--xl')}>
            Start free
          </Link>
          <Link to="/pricing" className={buttonClass('ghost', 'md', 'button--pill button--xl')}>
            See pricing
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
