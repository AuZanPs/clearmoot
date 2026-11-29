import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  formatIdr,
  type PublicEvent,
  type RegisterInput,
  type RegisterResult,
} from '@clearmoot/shared';
import {
  CalendarIcon,
  ClockIcon,
  LocationIcon,
  ReportIcon,
  ShareIcon,
  UsersIcon,
} from '../../components/icons';
import { Badge, Button, buttonClass, Notice, TextArea, TextField } from '../../components/ui';
import { api, fieldErrors } from '../../lib/api';
import { formatDate, formatTime, formatWhen } from '../../lib/format';
import {
  copyMessage,
  downloadIcs,
  isNotFound,
  LoadError,
  PageState,
  publicError,
  useCopyLink,
  useMetaDescription,
  usePageTitle,
} from './parts';
import './event.css';

const PHONE = /^(\+?62|0)8[0-9]{7,12}$/;

function sameDay(a: number, b: number): boolean {
  return formatDate(a) === formatDate(b);
}

function whenText(ev: PublicEvent): { date: string; time: string } {
  if (!ev.endsAt) return { date: formatDate(ev.startsAt), time: formatTime(ev.startsAt) };
  if (sameDay(ev.startsAt, ev.endsAt))
    return {
      date: formatDate(ev.startsAt),
      time: `${formatTime(ev.startsAt).replace(' WIB', '')}–${formatTime(ev.endsAt)}`,
    };
  return {
    date: `${formatDate(ev.startsAt)} – ${formatDate(ev.endsAt)}`,
    time: `Starts ${formatTime(ev.startsAt)}`,
  };
}

function priceText(ev: PublicEvent): string {
  return ev.priceIdr > 0 ? formatIdr(ev.priceIdr) : 'Free';
}

function describe(ev: PublicEvent): string {
  const bits = [
    `${formatDate(ev.startsAt)}, ${formatTime(ev.startsAt)}`,
    ev.venue,
    ev.priceIdr > 0 ? formatIdr(ev.priceIdr) : 'Free',
    ev.availability === 'full'
      ? 'Full, waitlist open'
      : ev.availability === 'closed'
        ? 'Sign-ups closed'
        : '',
  ].filter(Boolean);
  const lead = ev.description.trim().split('\n')[0]?.slice(0, 140) ?? '';
  return `${ev.title} by ${ev.community.name}. ${bits.join(' · ')}.${lead ? ` ${lead}` : ''}`;
}

export function EventPage() {
  const { slug = '' } = useParams();
  const query = useQuery({
    queryKey: ['public-event', slug],
    queryFn: () => api.get<PublicEvent>(`/public/events/${encodeURIComponent(slug)}`),
    enabled: Boolean(slug),
    retry: (count, err) => !isNotFound(err) && count < 2,
  });
  usePageTitle(
    query.data
      ? `${query.data.title} · ${query.data.community.name}`
      : query.isError
        ? isNotFound(query.error)
          ? 'Event not found'
          : 'Event'
        : 'Event',
  );
  useMetaDescription(query.data ? describe(query.data) : undefined);

  if (query.isPending) return <EventSkeleton />;
  if (query.isError) {
    if (isNotFound(query.error))
      return (
        <PageState eyebrow="404" title="We could not find this event.">
          The link may have a typo, or the event is not open yet. Ask the organizers for the link
          again.
        </PageState>
      );
    return (
      <LoadError error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />
    );
  }
  return <EventView ev={query.data} />;
}

function EventSkeleton() {
  return (
    <div className="wrap event" role="status" aria-label="Loading the event">
      <div className="event__grid">
        <div className="event__intro">
          <span className="sk sk-line" style={{ width: 140 }} />
          <span className="sk" style={{ height: 40, width: '85%', marginTop: 16 }} />
          <span className="sk" style={{ height: 40, width: '55%', marginTop: 10 }} />
          <div style={{ display: 'grid', gap: 12, marginTop: 28 }}>
            <span className="sk sk-line" style={{ width: '60%' }} />
            <span className="sk sk-line" style={{ width: '40%' }} />
            <span className="sk sk-line" style={{ width: '50%' }} />
          </div>
        </div>
        <div className="event__aside">
          <div className="event__panel">
            <span className="sk sk-line" style={{ width: 60 }} />
            <span className="sk" style={{ height: 32, width: 160, marginTop: 10 }} />
            <span className="sk" style={{ height: 6, marginTop: 24 }} />
            <span className="sk" style={{ height: 44, marginTop: 28 }} />
            <span className="sk" style={{ height: 44, marginTop: 16 }} />
            <span className="sk" style={{ height: 52, marginTop: 24, borderRadius: 999 }} />
          </div>
        </div>
      </div>
      <span className="sr-only">Loading the event…</span>
    </div>
  );
}

function EventView({ ev }: { ev: PublicEvent }) {
  const when = whenText(ev);
  const taken = ev.quota !== null && ev.seatsLeft !== null ? ev.quota - ev.seatsLeft : 0;
  const { state, share } = useCopyLink();
  const asideRef = useRef<HTMLElement>(null);
  const [panelInView, setPanelInView] = useState(true);
  const open = ev.availability !== 'closed';
  const url = typeof window === 'undefined' ? '' : window.location.href;

  // On phones, a bar at the bottom brings the form back once it scrolls away.
  useEffect(() => {
    const el = asideRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => setPanelInView(Boolean(entry?.isIntersecting)),
      {
        threshold: 0,
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function jumpToForm() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    asideRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(
      () =>
        asideRef.current
          ?.querySelector<HTMLInputElement>('input[name="name"]')
          ?.focus({ preventScroll: true }),
      reduce ? 0 : 400,
    );
  }

  return (
    <div className="wrap event">
      <div className="event__grid">
        <header className="event__intro">
          <Link to={`/c/${ev.community.slug}`} className="event__community">
            {ev.community.name}
            {ev.community.city ? <span className="faint"> · {ev.community.city}</span> : null}
          </Link>
          <h1 className="event__title">{ev.title}</h1>

          <dl className="event__facts">
            <div>
              <dt>
                <CalendarIcon />
                <span className="sr-only">Date</span>
              </dt>
              <dd>{when.date}</dd>
            </div>
            <div>
              <dt>
                <ClockIcon />
                <span className="sr-only">Time</span>
              </dt>
              <dd>{when.time}</dd>
            </div>
            {ev.venue ? (
              <div>
                <dt>
                  <LocationIcon />
                  <span className="sr-only">Venue</span>
                </dt>
                <dd>{ev.venue}</dd>
              </div>
            ) : null}
            {ev.quota !== null ? (
              <div>
                <dt>
                  <UsersIcon />
                  <span className="sr-only">Spots</span>
                </dt>
                <dd>
                  {ev.quota} spots
                  {ev.seatsLeft !== null && open ? (
                    <span className="muted">
                      {' '}
                      · {ev.seatsLeft > 0 ? `${ev.seatsLeft} left` : 'full'}
                    </span>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="event__tools">
            <Button
              variant="secondary"
              className="button--pill"
              onClick={() =>
                share({ title: ev.title, text: `${ev.title} · ${ev.community.name}`, url })
              }
            >
              <ShareIcon />
              Share
            </Button>
            <Button
              variant="secondary"
              className="button--pill"
              onClick={() =>
                downloadIcs({
                  uid: `event-${ev.slug}`,
                  title: ev.title,
                  startsAt: ev.startsAt,
                  endsAt: ev.endsAt,
                  venue: ev.venue,
                  url,
                  description: `${ev.community.name}`,
                })
              }
            >
              <CalendarIcon />
              Add to calendar
            </Button>
            {ev.reportPublished ? (
              <Link
                to={`/e/${ev.slug}/report`}
                className={buttonClass('ghost', 'md', 'button--pill')}
              >
                <ReportIcon />
                Public report
              </Link>
            ) : null}
          </div>
          <p className="copy-status" role="status" aria-live="polite">
            {copyMessage(state, url)}
          </p>
        </header>

        <aside className="event__aside" ref={asideRef} aria-labelledby="event-reg-title">
          <div className="event__panel">
            <div className="event__price-row">
              <div>
                <p className="small muted">{ev.depositIdr ? 'Ticket price' : 'Price'}</p>
                <p className="event__price tabular">{priceText(ev)}</p>
              </div>
              <Availability ev={ev} />
            </div>

            {open && ev.depositIdr && ev.priceIdr > ev.depositIdr ? (
              <dl className="event__dp">
                <div>
                  <dt>Deposit now</dt>
                  <dd className="tabular">{formatIdr(ev.depositIdr)}</dd>
                </div>
                <div>
                  <dt>Balance</dt>
                  <dd className="tabular">{formatIdr(ev.priceIdr - ev.depositIdr)}</dd>
                </div>
                <div>
                  <dt>Balance due</dt>
                  <dd>{ev.balanceDueAt ? formatWhen(ev.balanceDueAt) : 'Before the event'}</dd>
                </div>
              </dl>
            ) : null}

            {ev.quota !== null && ev.seatsLeft !== null && open ? (
              <div className="event__seats">
                <div className="row row--between small">
                  <span>
                    {ev.seatsLeft > 0
                      ? `${ev.seatsLeft} of ${ev.quota} spots left`
                      : 'All spots taken'}
                  </span>
                </div>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label="Spots taken"
                  aria-valuenow={taken}
                  aria-valuemin={0}
                  aria-valuemax={ev.quota}
                >
                  <div
                    className="progress__fill"
                    style={{
                      width: `${Math.min(100, Math.round((taken / Math.max(1, ev.quota)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            {ev.registrationClosesAt && open ? (
              <p className="small muted event__closes">
                Sign-ups close {formatWhen(ev.registrationClosesAt)}.
              </p>
            ) : null}

            <hr className="event__rule" />

            <h2 className="section-title" id="event-reg-title">
              {ev.availability === 'full'
                ? 'Join the waitlist'
                : open
                  ? 'Sign up'
                  : 'Sign-ups closed'}
            </h2>
            {open ? (
              <RegisterForm ev={ev} />
            ) : (
              <div className="event__closed">
                <p className="small muted">
                  The organizers are no longer taking sign-ups for this event. Ask them directly if
                  you still want to come.
                </p>
                {ev.reportPublished ? (
                  <Link
                    to={`/e/${ev.slug}/report`}
                    className={buttonClass('primary', 'lg', 'button--block button--pill')}
                  >
                    See the public report
                  </Link>
                ) : null}
              </div>
            )}
          </div>
        </aside>

        <div className="event__details">
          {ev.description.trim() ? (
            <section className="event__desc" aria-labelledby="event-desc-title">
              <h2 className="section-title" id="event-desc-title">
                About this event
              </h2>
              <p>{ev.description}</p>
            </section>
          ) : null}
          {open ? <NextSteps ev={ev} /> : null}
        </div>
      </div>

      {open ? (
        <div
          className="event__bar"
          data-hidden={panelInView || undefined}
          aria-hidden={panelInView}
        >
          <div className="event__bar-inner">
            <div>
              <p className="event__bar-price tabular">{priceText(ev)}</p>
              <p className="event__bar-meta">
                {ev.availability === 'full'
                  ? 'Full · waitlist open'
                  : ev.seatsLeft !== null
                    ? `${ev.seatsLeft} spots left`
                    : formatWhen(ev.startsAt)}
              </p>
            </div>
            <Button className="button--pill" tabIndex={panelInView ? -1 : 0} onClick={jumpToForm}>
              {ev.availability === 'full' ? 'Join waitlist' : 'Sign up'}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Availability({ ev }: { ev: PublicEvent }) {
  if (ev.availability === 'closed') return <Badge>Closed</Badge>;
  if (ev.availability === 'full') return <Badge tone="lamp">Waitlist</Badge>;
  return <Badge tone="positive">Open</Badge>;
}

function NextSteps({ ev }: { ev: PublicEvent }) {
  const paid = ev.priceIdr > 0 && ev.paymentMode !== 'free';
  const steps: string[] = ['Fill in your name and WhatsApp number. No account needed.'];
  if (ev.availability === 'full') {
    steps.push(
      'You join the waitlist and get a ticket page right away.',
      'If a spot opens, the organizers move you in and your ticket page updates.',
    );
  } else if (!paid) {
    steps.push('Your ticket with a QR code opens straight away.');
  } else if (ev.paymentMode === 'midtrans') {
    steps.push(
      ev.depositIdr
        ? `You go to the payment page for the ${formatIdr(ev.depositIdr)} deposit (QRIS, e-wallet, or virtual account).`
        : 'You go to the payment page (QRIS, e-wallet, or virtual account).',
      'Your ticket is confirmed as soon as the payment clears.',
    );
  } else {
    steps.push(
      'Your ticket page shows the organizers’ bank details. Transfer, then upload a photo of the proof.',
      'The organizers check the proof and confirm your spot. The ticket page updates.',
    );
  }
  if (ev.depositIdr && ev.availability !== 'full' && paid)
    steps.push(
      `Pay the balance from the same ticket page${ev.balanceDueAt ? ` by ${formatWhen(ev.balanceDueAt)}` : ''}.`,
    );
  steps.push('On the day, show the QR code or the ticket code at the door.');

  return (
    <section className="event__next" aria-labelledby="event-next-title">
      <h2 className="section-title" id="event-next-title">
        What happens after you sign up
      </h2>
      <ol className="event__steps">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}

function paymentHint(ev: PublicEvent): string {
  if (ev.availability === 'full')
    return 'The event is full. You will join the waitlist, and the organizers can move you in if a spot opens.';
  if (ev.paymentMode === 'free' || ev.priceIdr === 0)
    return 'This event is free. Your ticket is ready as soon as you sign up.';
  if (ev.paymentMode === 'midtrans')
    return 'After you sign up, you go to the payment page (QRIS, e-wallet, or virtual account).';
  return 'After you sign up, your ticket page shows the bank details and a place to upload your proof of payment.';
}

function RegisterForm({ ev }: { ev: PublicEvent }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '' });
  const [local, setLocal] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (local[key]) setLocal((l) => ({ ...l, [key]: '' }));
  };

  const register = useMutation({
    mutationFn: (body: RegisterInput) =>
      api.post<RegisterResult>(`/public/events/${encodeURIComponent(ev.slug)}/register`, body),
    onSuccess: (res) => {
      if (res.redirectUrl) {
        window.location.assign(res.redirectUrl);
        return;
      }
      navigate(`/t/${encodeURIComponent(res.code)}`);
    },
  });

  const server = register.isError ? fieldErrors(register.error) : {};
  const errors = { ...server, ...Object.fromEntries(Object.entries(local).filter(([, v]) => v)) };
  const hasFieldErrors = Object.keys(server).length > 0;
  const redirecting = register.isSuccess && Boolean(register.data?.redirectUrl);
  const paid = ev.priceIdr > 0 && ev.paymentMode !== 'free';

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (register.isPending || redirecting) return;
    const phone = form.phone.trim().replace(/[\s-]/g, '');
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = 'Enter your name.';
    if (!PHONE.test(phone)) next.phone = 'Enter a WhatsApp number like 0812 3456 7890.';
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim()))
      next.email = 'Check the email address, or leave it empty.';
    setLocal(next);
    if (Object.keys(next).length) {
      const first = Object.keys(next)[0];
      (e.currentTarget.querySelector(`[name="${first}"]`) as HTMLElement | null)?.focus();
      return;
    }
    register.mutate({
      name: form.name.trim(),
      phone,
      email: form.email.trim(),
      note: form.note.trim(),
    });
  }

  return (
    <form className="event__form" onSubmit={onSubmit} noValidate>
      <p className="small muted">{paymentHint(ev)}</p>
      <div aria-live="polite">
        {register.isError && !hasFieldErrors ? (
          <Notice tone="error">{publicError(register.error)}</Notice>
        ) : null}
      </div>
      <TextField
        label="Full name"
        name="name"
        autoComplete="name"
        required
        maxLength={80}
        value={form.name}
        onChange={set('name')}
        error={errors.name}
      />
      <TextField
        label="WhatsApp number"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0812 3456 7890"
        required
        value={form.phone}
        onChange={set('phone')}
        error={errors.phone}
        hint="The organizers use it to confirm your spot."
      />
      <TextField
        label="Email (optional)"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={form.email}
        onChange={set('email')}
        error={errors.email}
      />
      <TextArea
        label="Note for the organizers (optional)"
        name="note"
        rows={3}
        maxLength={280}
        value={form.note}
        onChange={set('note')}
        error={errors.note}
        hint="For example, food allergies or a T-shirt size."
      />
      <Button
        type="submit"
        size="lg"
        block
        className="button--pill"
        pending={register.isPending || redirecting}
      >
        {redirecting
          ? 'Opening payment…'
          : register.isPending
            ? 'Signing you up…'
            : ev.availability === 'full'
              ? 'Join the waitlist'
              : paid && ev.paymentMode === 'midtrans'
                ? ev.depositIdr
                  ? `Sign up and pay ${formatIdr(ev.depositIdr)}`
                  : `Sign up and pay ${formatIdr(ev.priceIdr)}`
                : 'Sign up'}
      </Button>
      <p className="small faint">
        Only this event’s organizers can see your details. Read the{' '}
        <Link to="/privacy">privacy policy</Link>.
      </p>
    </form>
  );
}
