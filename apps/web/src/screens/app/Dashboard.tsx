import { Link } from 'react-router';
import { PLANS, type CommunitySummary, type EventSummary } from '@clearmoot/shared';
import { formatDate, formatTime, formatIdr } from '../../lib/format';
import {
  AddIcon,
  CalendarIcon,
  CopyIcon,
  EditIcon,
  ExternalIcon,
  ReportIcon,
  SettingsIcon,
} from '../../components/icons';
import { buttonClass, Money, Progress, useDocumentTitle } from '../../components/ui';
import { ErrorNotice, EventStatusBadge, useSession } from './event/shared';
import { useDuplicateEvent, useEvents } from './event/queries';
import {
  daysUntil,
  EmptyState,
  Menu,
  PageHead,
  plural,
  RetryState,
  Skeleton,
  SkeletonList,
  SkeletonMetrics,
} from './kit';

const TZ = 'Asia/Jakarta';
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: TZ });
const whenFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: TZ,
});

export function Dashboard() {
  const { community } = useSession();
  useDocumentTitle('Events');
  const events = useEvents();
  const duplicate = useDuplicateEvent();

  const all = events.data ?? [];
  const running = all.filter((e) => e.status !== 'done').sort((a, b) => a.startsAt - b.startsAt);
  const finished = all.filter((e) => e.status === 'done').sort((a, b) => b.startsAt - a.startsAt);
  const copying = duplicate.isPending ? duplicate.variables : undefined;

  return (
    <div className="wrap">
      <PageHead
        title="Events"
        sub={
          <>
            {community.name}
            {community.city ? ` · ${community.city}` : ''} ·{' '}
            <a
              href={`/c/${community.slug}`}
              target="_blank"
              rel="noreferrer"
              className="org-link"
              style={{ fontWeight: 500 }}
            >
              Community page
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </>
        }
      >
        <Link to="/app/events/new" className={buttonClass('primary', 'md', 'org-grow')}>
          <AddIcon />
          New event
        </Link>
      </PageHead>

      {events.isPending ? (
        <>
          <div className="org-glance" aria-hidden="true">
            <div className="org-card">
              <Skeleton width={110} height={12} />
              <Skeleton width="60%" height={22} style={{ marginTop: 12 }} />
              <Skeleton width="45%" height={14} style={{ marginTop: 10 }} />
            </div>
            <div className="org-card">
              <Skeleton width={70} height={12} />
              <Skeleton width="50%" height={22} style={{ marginTop: 12 }} />
              <Skeleton width="70%" height={14} style={{ marginTop: 10 }} />
            </div>
          </div>
          <div className="org-metrics">
            <SkeletonMetrics />
          </div>
          <SkeletonList rows={3} lead label="Loading events" />
        </>
      ) : events.isError ? (
        <RetryState onRetry={() => events.refetch()} retrying={events.isFetching}>
          <ErrorNotice error={events.error} />
        </RetryState>
      ) : all.length === 0 ? (
        <>
          <PlanCard community={community} events={all} />
          <div style={{ marginTop: 24 }}>
            <EmptyState
              icon={<CalendarIcon />}
              level={2}
              title="Create your first event"
              action={
                <Link to="/app/events/new" className={buttonClass('primary')}>
                  <AddIcon />
                  New event
                </Link>
              }
            >
              <ol className="org-steps">
                <li>
                  <span>
                    <strong>Set it up</strong>
                    Title, date, ticket price and a budget. It stays a draft until you open
                    sign-ups.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Share one link</strong>
                    Post it in your WhatsApp group. Participants sign up and pay on their own.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Check people in, publish the report</strong>
                    Scan tickets at the door, log expenses, and show where every rupiah went.
                  </span>
                </li>
              </ol>
            </EmptyState>
          </div>
        </>
      ) : (
        <>
          <div className="org-glance">
            <NextEventCard events={running} />
            <PlanCard community={community} events={all} />
          </div>
          <Totals events={running} />
          <div className="flex flex-col gap-10">
            <EventSection
              id="current"
              title="Current"
              events={running}
              emptyText="Nothing running right now. Create a new event, or duplicate a finished one below."
              onDuplicate={(id) => duplicate.mutate(id)}
              copying={copying}
            />
            {finished.length > 0 ? (
              <EventSection
                id="done"
                title="Done"
                events={finished}
                onDuplicate={(id) => duplicate.mutate(id)}
                copying={copying}
              />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function NextEventCard({ events }: { events: EventSummary[] }) {
  const now = Date.now();
  // An event that started in the last six hours is still "next": it is on.
  const next = events.find((e) => e.startsAt >= now - 6 * 3600_000);
  if (!next)
    return (
      <section className="org-card" aria-labelledby="glance-next">
        <h2 id="glance-next" className="org-eyebrow" style={{ margin: 0 }}>
          Next event
        </h2>
        <p className="org-next__when">Nothing scheduled</p>
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          Your next meetup is one form away.{' '}
          <Link to="/app/events/new" className="org-link">
            Create it
          </Link>
        </p>
      </section>
    );
  const days = daysUntil(next.startsAt, now);
  const when =
    next.startsAt < now
      ? 'Happening now'
      : days <= 1 && dayFmt.format(next.startsAt) === dayFmt.format(now)
        ? 'Today'
        : days === 1
          ? 'Tomorrow'
          : `In ${days} days`;
  return (
    <section className="org-card" aria-labelledby="glance-next">
      <div className="row row--between row--wrap">
        <h2 id="glance-next" className="org-eyebrow" style={{ margin: 0 }}>
          Next event · {when}
        </h2>
        <EventStatusBadge status={next.status} />
      </div>
      <p className="org-next__when" style={{ marginBottom: 0 }}>
        {whenFmt.format(next.startsAt)} · {formatTime(next.startsAt)}
      </p>
      <Link to={`/app/events/${next.id}`} className="org-next__title">
        {next.title}
      </Link>
      {next.venue ? (
        <p className="small muted" style={{ margin: '2px 0 0' }}>
          {next.venue}
        </p>
      ) : null}
      <div style={{ marginTop: 14 }}>
        <div className="row row--between small" style={{ marginBottom: 6 }}>
          <span className="muted">
            {next.status === 'draft' ? 'Sign-ups not open yet' : 'Confirmed participants'}
          </span>
          <span className="org-num" style={{ fontWeight: 600 }}>
            {next.confirmedCount}
            {next.quota ? ` / ${next.quota}` : ''}
          </span>
        </div>
        {next.quota ? <Progress value={next.confirmedCount} max={next.quota} /> : null}
      </div>
    </section>
  );
}

function PlanCard({ community, events }: { community: CommunitySummary; events: EventSummary[] }) {
  const plan = PLANS[community.effectivePlan];
  const lapsed = community.plan !== 'free' && community.effectivePlan === 'free';
  const paid = community.effectivePlan !== 'free' && community.planUntil !== null;
  const days = community.planUntil ? daysUntil(community.planUntil) : 0;
  const openCount = events.filter((e) => e.status === 'open').length;
  const cap = plan.limits.openEvents;
  const perEvent = plan.limits.participantsPerEvent;
  const tone = lapsed ? 'error' : paid && days <= 7 ? 'attention' : undefined;

  return (
    <section className="org-card org-plan" data-tone={tone} aria-labelledby="glance-plan">
      <h2 id="glance-plan" className="org-eyebrow" style={{ margin: 0 }}>
        Plan
      </h2>
      <div className="org-plan__name">{plan.name}</div>
      <p className="small muted" style={{ margin: '4px 0 0' }}>
        {lapsed && community.planUntil ? (
          <>
            Your {PLANS[community.plan].name} plan ended on {formatDate(community.planUntil)}. Free
            plan limits apply until you renew. Nothing was deleted.
          </>
        ) : paid && community.planUntil ? (
          <>
            Active until {formatDate(community.planUntil)},{' '}
            <strong className="org-num" style={{ color: 'var(--fg)' }}>
              {days === 0 ? 'ends today' : `${plural(days, 'day')} left`}
            </strong>
            .
          </>
        ) : (
          <>
            {cap !== null ? `${openCount} of ${cap} open event${cap === 1 ? '' : 's'}` : 'Unlimited events'}
            {perEvent !== null ? `, up to ${perEvent} participants each.` : '.'}
          </>
        )}
      </p>
      <Link
        to="/app/billing"
        className={buttonClass(tone ? 'primary' : 'secondary', 'sm')}
        style={{ marginTop: 14 }}
      >
        {lapsed ? 'Renew plan' : paid ? (days <= 7 ? 'Renew now' : 'Manage plan') : 'See plans'}
      </Link>
    </section>
  );
}

function Totals({ events }: { events: EventSummary[] }) {
  const open = events.filter((e) => e.status === 'open').length;
  const confirmed = events.reduce((a, e) => a + e.confirmedCount, 0);
  const pending = events.reduce((a, e) => a + e.pendingCount, 0);
  const collected = events.reduce((a, e) => a + e.collectedIdr, 0);
  return (
    <section aria-label="Across current events" className="org-metrics">
      <div className="metrics">
        <div className="metric">
          <div className="metric__label">Open for sign-ups</div>
          <div className="metric__value">{open}</div>
        </div>
        <div className="metric">
          <div className="metric__label">Confirmed participants</div>
          <div className="metric__value">{confirmed.toLocaleString('en-US')}</div>
        </div>
        <div className="metric">
          <div className="metric__label">Awaiting payment</div>
          <div className="metric__value">{pending.toLocaleString('en-US')}</div>
        </div>
        <div className="metric">
          <div className="metric__label">Collected</div>
          <div className={`metric__value${collected > 0 ? ' metric__value--positive' : ''}`}>
            {formatIdr(collected)}
          </div>
        </div>
      </div>
    </section>
  );
}

function EventSection({
  id,
  title,
  events,
  emptyText,
  onDuplicate,
  copying,
}: {
  id: string;
  title: string;
  events: EventSummary[];
  emptyText?: string;
  onDuplicate: (id: string) => void;
  copying?: string;
}) {
  return (
    <section aria-labelledby={`sec-${id}`}>
      <div className="org-section-head">
        <div>
          <h2 id={`sec-${id}`} className="section-title">
            {title}
          </h2>
        </div>
        <span className="small faint org-num">{plural(events.length, 'event')}</span>
      </div>
      {events.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          {emptyText}
        </p>
      ) : (
        <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {events.map((e) => (
            <EventRow
              key={e.id}
              event={e}
              onDuplicate={() => onDuplicate(e.id)}
              copying={copying === e.id}
              busy={copying !== undefined}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function EventRow({
  event: e,
  onDuplicate,
  copying,
  busy,
}: {
  event: EventSummary;
  onDuplicate: () => void;
  copying: boolean;
  busy: boolean;
}) {
  return (
    <li className="org-event-row" aria-busy={copying || undefined}>
      <div className="org-event-row__date" aria-hidden="true">
        <div className="org-event-row__month">{monthFmt.format(e.startsAt)}</div>
        <div className="org-event-row__day">{dayFmt.format(e.startsAt)}</div>
      </div>
      <div className="org-event-row__main">
        <Link to={`/app/events/${e.id}`} className="org-event-row__link org-row__title">
          {e.title}
        </Link>
        <span className="org-row__meta">
          {whenFmt.format(e.startsAt)} · {formatTime(e.startsAt)}
          {e.venue ? ` · ${e.venue}` : ''}
        </span>
        <div className="org-event-row__chips">
          <EventStatusBadge status={e.status} />
          <span className="org-num">
            {e.confirmedCount}
            {e.quota ? `/${e.quota}` : ''} confirmed
          </span>
          {e.pendingCount > 0 ? (
            <span className="org-num">{e.pendingCount} awaiting payment</span>
          ) : null}
          {e.waitlistCount > 0 ? (
            <span className="org-num">{e.waitlistCount} on waitlist</span>
          ) : null}
          {e.reportPublished ? <span>Report published</span> : null}
        </div>
      </div>
      <div className="org-event-row__money">
        {e.paymentMode === 'free' ? (
          <span className="small muted">Free entry</span>
        ) : (
          <>
            <Money
              value={e.collectedIdr}
              className={e.collectedIdr > 0 ? 'metric__value--positive' : ''}
            />
            <span className="small faint" style={{ display: 'block' }}>
              collected
            </span>
          </>
        )}
      </div>
      <div className="org-event-row__menu">
        <Menu
          label={`More for ${e.title}`}
          items={[
            { label: 'Manage', icon: <SettingsIcon />, to: `/app/events/${e.id}` },
            { label: 'Edit', icon: <EditIcon />, to: `/app/events/${e.id}/edit` },
            {
              label: copying ? 'Duplicating…' : 'Duplicate event',
              icon: <CopyIcon />,
              disabled: busy,
              onSelect: onDuplicate,
            },
            'separator',
            { label: 'Open event page', icon: <ExternalIcon />, href: `/e/${e.slug}` },
            ...(e.reportPublished
              ? [{ label: 'Open report', icon: <ReportIcon />, href: `/e/${e.slug}/report` }]
              : []),
          ]}
        />
      </div>
    </li>
  );
}
