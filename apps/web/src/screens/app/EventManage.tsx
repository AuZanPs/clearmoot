import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EventDetail, EventStatus } from '@clearmoot/shared';
import { api } from '../../lib/api';
import { formatDate, formatIdr, formatTime, waLink } from '../../lib/format';
import {
  CheckCircleIcon,
  CopyIcon,
  EditIcon,
  ExternalIcon,
  LocationIcon,
  ReportIcon,
  TickIcon,
  WhatsappIconC,
} from '../../components/icons';
import { Button, buttonClass, useDocumentTitle } from '../../components/ui';
import { Checkin } from './event/Checkin';
import { Finance } from './event/Finance';
import { Participants } from './event/Participants';
import {
  useDuplicateEvent,
  useEvent,
  useRegistrations,
  useReport,
} from './event/queries';
import { ReportTab } from './event/ReportTab';
import {
  ConfirmDialog,
  ErrorNotice,
  EventStatusBadge,
  needsReview,
  siteUrl,
  useCopy,
} from './event/shared';
import {
  BackLink,
  Menu,
  PageHead,
  RetryState,
  Skeleton,
  SkeletonList,
  SkeletonMetrics,
  tabPanelProps,
  Tabs,
  useToast,
} from './kit';

const TABS = ['participants', 'checkin', 'money', 'report'] as const;
type TabId = (typeof TABS)[number];
const TAB_LABEL: Record<TabId, string> = {
  participants: 'Participants',
  checkin: 'Check-in',
  money: 'Money',
  report: 'Report',
};

export function EventManage() {
  const { id = '' } = useParams();
  const event = useEvent(id);
  useDocumentTitle(event.data?.title ?? 'Event');

  if (event.isPending)
    return (
      <div className="wrap" role="status" aria-label="Loading event">
        <BackLink to="/app">All events</BackLink>
        <Skeleton width={160} height={14} style={{ marginBottom: 12 }} />
        <Skeleton width="min(520px, 80%)" height={30} />
        <Skeleton width={200} height={14} style={{ marginTop: 10, marginBottom: 28 }} />
        <Skeleton height={60} radius={12} style={{ marginBottom: 16 }} />
        <SkeletonMetrics />
        <Skeleton height={52} radius={12} style={{ marginBlock: 32 }} />
        <SkeletonList rows={4} />
      </div>
    );
  if (event.isError)
    return (
      <div className="wrap">
        <BackLink to="/app">All events</BackLink>
        <h1 className="org-head__title" style={{ marginBottom: 16 }}>
          This event did not load
        </h1>
        <RetryState onRetry={() => event.refetch()} retrying={event.isFetching}>
          <ErrorNotice error={event.error} />
        </RetryState>
      </div>
    );
  return <Manage event={event.data} />;
}

function Manage({ event }: { event: EventDetail }) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: TabId = (TABS as readonly string[]).includes(raw ?? '') ? (raw as TabId) : 'participants';
  // Loaded here so the tab can show how many proofs wait for review; the
  // Participants and Check-in tabs read the same cache.
  const regs = useRegistrations(event.id);
  const reviewCount = (regs.data ?? []).filter(needsReview).length;

  function selectTab(next: TabId) {
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('tab', next);
        return n;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  return (
    <div className="wrap">
      <Header event={event} />
      <Metrics event={event} />

      <div className="org-tabs">
        <Tabs
          label="Event sections"
          idPrefix="event"
          value={tab}
          onChange={selectTab}
          tabs={TABS.map((id) => ({
            id,
            label: TAB_LABEL[id],
            ...(id === 'participants' && reviewCount > 0
              ? { count: reviewCount, countLabel: 'proofs to review' }
              : {}),
          }))}
        />
      </div>

      <div {...tabPanelProps('event', tab)}>
        {tab === 'participants' ? <Participants event={event} /> : null}
        {tab === 'checkin' ? <Checkin event={event} /> : null}
        {tab === 'money' ? <Finance event={event} /> : null}
        {tab === 'report' ? <ReportTab event={event} /> : null}
      </div>
    </div>
  );
}

const STATUS_TOAST: Record<EventStatus, string> = {
  open: 'Sign-ups are open. Share the link.',
  closed: 'Sign-ups are closed.',
  done: 'Event marked as done.',
  draft: 'Moved back to draft.',
};

function Header({ event }: { event: EventDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [copied, copy] = useCopy();
  const [confirmDone, setConfirmDone] = useState(false);
  const duplicate = useDuplicateEvent();
  const url = siteUrl(`/e/${event.slug}`);

  const setStatus = useMutation({
    mutationFn: (status: EventStatus) =>
      api.post<EventDetail>(`/events/${event.id}/status`, { status }),
    onSuccess: (saved) => {
      qc.setQueryData(['event', event.id], saved);
      qc.invalidateQueries({ queryKey: ['events'] });
      qc.invalidateQueries({ queryKey: ['report', event.id] });
      setConfirmDone(false);
      toast(STATUS_TOAST[saved.status]);
    },
  });

  const shareText = `${event.title}\n${formatDate(event.startsAt)}, ${formatTime(event.startsAt)}${
    event.venue ? `\n${event.venue}` : ''
  }\n\nSign up here: ${url}`;

  return (
    <>
      <PageHead
        back={{ to: '/app', label: 'All events' }}
        meta={
          <>
            <EventStatusBadge status={event.status} />
            <span>
              {formatDate(event.startsAt)}, {formatTime(event.startsAt)}
            </span>
          </>
        }
        title={event.title}
        sub={
          event.venue ? (
            <span className="row" style={{ gap: 6, alignItems: 'flex-start' }}>
              <LocationIcon size={16} />
              {event.venue}
            </span>
          ) : undefined
        }
      >
        <StatusAction
          status={event.status}
          pending={setStatus.isPending}
          onChange={(s) => setStatus.mutate(s)}
          onDone={() => setConfirmDone(true)}
        />
        <Link
          to={`/app/events/${event.id}/edit`}
          className={buttonClass('secondary', 'md', 'org-grow')}
        >
          <EditIcon />
          Edit
        </Link>
        <Menu
          label="More event actions"
          items={[
            ...(event.status === 'closed'
              ? [
                  {
                    label: 'Reopen sign-ups',
                    icon: <TickIcon />,
                    onSelect: () => setStatus.mutate('open'),
                  },
                ]
              : []),
            ...(event.status === 'open'
              ? [
                  {
                    label: 'Mark as done',
                    icon: <CheckCircleIcon />,
                    onSelect: () => setConfirmDone(true),
                  },
                ]
              : []),
            {
              label: duplicate.isPending ? 'Duplicating…' : 'Duplicate event',
              icon: <CopyIcon />,
              disabled: duplicate.isPending,
              onSelect: () => duplicate.mutate(event.id),
            },
            'separator',
            { label: 'Open event page', icon: <ExternalIcon />, href: `/e/${event.slug}` },
            ...(event.reportPublished
              ? [{ label: 'Open report', icon: <ReportIcon />, href: `/e/${event.slug}/report` }]
              : []),
          ]}
        />
      </PageHead>

      {setStatus.error && !confirmDone ? (
        <div style={{ marginBottom: 16 }}>
          <ErrorNotice error={setStatus.error} />
        </div>
      ) : null}

      <div className="org-share">
        <div className="org-share__text">
          <div className="small faint">Sign-up link</div>
          <a href={`/e/${event.slug}`} target="_blank" rel="noreferrer" className="org-share__url">
            <span className="org-num" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
              {url.replace(/^https?:\/\//, '')}
            </span>
            <ExternalIcon size={14} className="faint" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          {event.status === 'draft' ? (
            <div className="small faint">Participants can sign up once you open sign-ups.</div>
          ) : null}
        </div>
        <div className="org-share__actions">
          <Button
            variant="ghost"
            onClick={async () => {
              const ok = await copy(url);
              toast(ok ? 'Link copied.' : { message: 'Could not copy. Select the link instead.', tone: 'error' });
            }}
          >
            {copied ? <TickIcon /> : <CopyIcon />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <a
            href={waLink('', shareText)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('ghost')}
          >
            <WhatsappIconC />
            WhatsApp
            <span className="sr-only"> (opens WhatsApp)</span>
          </a>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDone}
        title="Mark this event as done?"
        confirmLabel="Mark as done"
        tone="primary"
        pending={setStatus.isPending}
        error={setStatus.error}
        onConfirm={() => setStatus.mutate('done')}
        onClose={() => {
          setConfirmDone(false);
          setStatus.reset();
        }}
      >
        Sign-ups stay closed and the event moves to Done. You can still log expenses and publish
        the report.
      </ConfirmDialog>
    </>
  );
}

function StatusAction({
  status,
  pending,
  onChange,
  onDone,
}: {
  status: EventStatus;
  pending: boolean;
  onChange: (s: EventStatus) => void;
  onDone: () => void;
}) {
  switch (status) {
    case 'draft':
      return (
        <Button className="org-grow" pending={pending} onClick={() => onChange('open')}>
          Open sign-ups
        </Button>
      );
    case 'open':
      return (
        <Button
          className="org-grow"
          variant="secondary"
          pending={pending}
          onClick={() => onChange('closed')}
        >
          Close sign-ups
        </Button>
      );
    case 'closed':
      return (
        <Button className="org-grow" onClick={onDone}>
          Mark as done
        </Button>
      );
    case 'done':
      return (
        <Button
          className="org-grow"
          variant="ghost"
          pending={pending}
          onClick={() => onChange('closed')}
        >
          Undo done
        </Button>
      );
  }
}

function Metrics({ event }: { event: EventDetail }) {
  const report = useReport(event.id);
  const s = report.data?.summary;
  const pending = report.isPending;
  const value = (n: number | undefined) =>
    pending ? <Skeleton width="70%" height={22} /> : n === undefined ? '–' : formatIdr(n);
  return (
    <section className="metrics" aria-label="At a glance" aria-busy={pending || undefined}>
      <div className="metric">
        <div className="metric__label">Confirmed participants</div>
        <div className="metric__value">
          {event.confirmedCount}
          {event.quota ? (
            <span className="faint" style={{ fontWeight: 500 }}>
              {' '}
              / {event.quota}
            </span>
          ) : null}
        </div>
      </div>
      <div className="metric">
        <div className="metric__label">Collected</div>
        <div className={`metric__value${event.collectedIdr > 0 ? ' metric__value--positive' : ''}`}>
          {formatIdr(event.collectedIdr)}
        </div>
      </div>
      <div className="metric">
        <div className="metric__label">Spent</div>
        <div className="metric__value">{value(s?.totalExpenseIdr)}</div>
      </div>
      <div className="metric">
        <div className="metric__label">Balance</div>
        <div
          className={`metric__value${
            s
              ? s.balanceIdr > 0
                ? ' metric__value--positive'
                : s.balanceIdr < 0
                  ? ' metric__value--error'
                  : ''
              : ''
          }`}
        >
          {value(s?.balanceIdr)}
        </div>
      </div>
    </section>
  );
}
