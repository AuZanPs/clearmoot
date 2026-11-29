import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { formatIdr, type PublicCommunity, type PublicEvent } from '@clearmoot/shared';
import { ArrowRightIcon, CalendarIcon, ShareIcon } from '../../components/icons';
import { Badge, Button, Empty } from '../../components/ui';
import { api } from '../../lib/api';
import { formatWhen } from '../../lib/format';
import {
  copyMessage,
  isNotFound,
  LoadError,
  PageState,
  useCopyLink,
  useMetaDescription,
  usePageTitle,
} from './parts';
import './community.css';

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'Asia/Jakarta' });
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'Asia/Jakarta' });

export function CommunityPage() {
  const { slug = '' } = useParams();
  const query = useQuery({
    queryKey: ['public-community', slug],
    queryFn: () => api.get<PublicCommunity>(`/public/communities/${encodeURIComponent(slug)}`),
    enabled: Boolean(slug),
    retry: (count, err) => !isNotFound(err) && count < 2,
  });
  const c = query.data?.community;
  usePageTitle(
    c?.name ?? (query.isError && isNotFound(query.error) ? 'Community not found' : 'Community'),
  );
  useMetaDescription(
    c
      ? `${c.name}${c.city ? `, ${c.city}` : ''}. ${c.bio || 'Upcoming events and public reports.'}`
      : undefined,
  );

  if (query.isPending) return <CommunitySkeleton />;
  if (query.isError) {
    if (isNotFound(query.error))
      return (
        <PageState eyebrow="404" title="We could not find this community.">
          The link may have a typo, or the community changed its name.
        </PageState>
      );
    return (
      <LoadError error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />
    );
  }
  return <CommunityView data={query.data} />;
}

function CommunitySkeleton() {
  return (
    <div className="wrap wrap--reading community" role="status" aria-label="Loading the community">
      <span className="sk sk-line" style={{ width: 120 }} />
      <span className="sk" style={{ height: 36, width: '60%', marginTop: 14 }} />
      <span className="sk sk-line" style={{ width: '80%', marginTop: 16 }} />
      <div className="panel-list community__list" style={{ marginTop: 48 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="list-row">
            <span className="sk" style={{ width: 44, height: 44 }} />
            <span style={{ flex: 1, display: 'grid', gap: 8 }}>
              <span className="sk sk-line" style={{ width: '70%' }} />
              <span className="sk sk-line" style={{ width: '45%', height: 12 }} />
            </span>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function CommunityView({ data }: { data: PublicCommunity }) {
  const { community, events } = data;
  const { state, share } = useCopyLink();
  const url = typeof window === 'undefined' ? '' : window.location.href;
  const now = Date.now();
  const isPast = (e: PublicEvent) => (e.endsAt ?? e.startsAt) < now;
  const upcoming = events.filter((e) => !isPast(e)).sort((a, b) => a.startsAt - b.startsAt);
  const past = events.filter(isPast).sort((a, b) => b.startsAt - a.startsAt);

  return (
    <div className="wrap wrap--reading community">
      <header className="community__head">
        <p className="pub-kicker">Community{community.city ? ` · ${community.city}` : ''}</p>
        <h1 className="community__name">{community.name}</h1>
        {community.bio ? <p className="community__bio">{community.bio}</p> : null}
        <div className="community__tools">
          <Button
            variant="secondary"
            size="sm"
            className="button--pill"
            onClick={() => share({ title: community.name, url })}
          >
            <ShareIcon />
            Share
          </Button>
          <p className="copy-status" role="status" aria-live="polite">
            {copyMessage(state, url)}
          </p>
        </div>
      </header>

      <section aria-labelledby="upcoming-title" className="community__section">
        <h2 className="section-title" id="upcoming-title">
          Upcoming events
        </h2>
        {upcoming.length > 0 ? (
          <EventList events={upcoming} />
        ) : (
          <Empty icon={<CalendarIcon />} title="No open events right now">
            When {community.name} opens a new event, it shows up here.
          </Empty>
        )}
      </section>

      {past.length > 0 ? (
        <section aria-labelledby="past-title" className="community__section">
          <h2 className="section-title" id="past-title">
            Past events
          </h2>
          <EventList events={past} past />
        </section>
      ) : null}
    </div>
  );
}

function EventList({ events, past = false }: { events: PublicEvent[]; past?: boolean }) {
  return (
    <ul className="panel-list community__list">
      {events.map((e) => (
        <li key={e.slug}>
          <Link
            to={past && e.reportPublished ? `/e/${e.slug}/report` : `/e/${e.slug}`}
            className="list-row community__row"
          >
            <span className="community__date" aria-hidden="true">
              <span className="community__day">{DAY.format(e.startsAt)}</span>
              <span className="community__month">{MONTH.format(e.startsAt)}</span>
            </span>
            <span className="list-row__main">
              <span className="list-row__title">{e.title}</span>
              <span className="list-row__meta">
                {formatWhen(e.startsAt)}
                {e.venue ? ` · ${e.venue}` : ''}
              </span>
            </span>
            <span className="community__side">
              {past ? (
                e.reportPublished ? (
                  <Badge plain>Report</Badge>
                ) : null
              ) : e.availability === 'open' ? (
                <span className="small tabular community__price">
                  {e.priceIdr > 0 ? formatIdr(e.priceIdr) : 'Free'}
                </span>
              ) : (
                <Badge tone={e.availability === 'full' ? 'lamp' : 'neutral'}>
                  {e.availability === 'full' ? 'Waitlist' : 'Closed'}
                </Badge>
              )}
              <ArrowRightIcon className="community__arrow" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
