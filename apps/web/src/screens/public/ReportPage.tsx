import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CATEGORY_LABELS, formatIdr, type EventReport } from '@clearmoot/shared';
import { Brand } from '../../components/Brand';
import { ReportPaper } from '../../components/ReportPaper';
import { ArrowLeftIcon, DownloadIcon, ShareIcon } from '../../components/icons';
import { Button, buttonClass } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import {
  copyMessage,
  isNotFound,
  LoadError,
  PageState,
  useCopyLink,
  useMetaDescription,
  usePageTitle,
} from './parts';
import './report-page.css';

function describe(r: EventReport): string {
  const s = r.summary;
  const outcome =
    s.outcome === 'surplus'
      ? `a surplus of ${formatIdr(s.balanceIdr)}`
      : s.outcome === 'deficit'
        ? `a shortfall of ${formatIdr(Math.abs(s.balanceIdr))}`
        : 'an even balance';
  return `Public money report for ${r.event.title} by ${r.community.name}, ${formatDate(r.event.startsAt)}: ${formatIdr(s.totalIncomeIdr)} in, ${formatIdr(s.totalExpenseIdr + s.gatewayFeesIdr)} out, ${outcome}.`;
}

export function ReportPage() {
  const { slug = '' } = useParams();
  const query = useQuery({
    queryKey: ['public-report', slug],
    queryFn: () => api.get<EventReport>(`/public/events/${encodeURIComponent(slug)}/report`),
    enabled: Boolean(slug),
    retry: (count, err) => !isNotFound(err) && count < 2,
  });
  usePageTitle(query.data ? `Report · ${query.data.event.title}` : 'Public report');
  useMetaDescription(query.data ? describe(query.data) : undefined);

  return (
    <div className="paper-page report-page">
      <div className="paper-page__inner">
        <div className="paper-page__top report-page__chrome">
          <Brand />
          {slug ? (
            <Link to={`/e/${slug}`} className={buttonClass('ghost', 'sm', 'button--pill')}>
              <ArrowLeftIcon />
              Event page
            </Link>
          ) : null}
        </div>

        {query.isPending ? (
          <ReportSkeleton />
        ) : query.isError ? (
          <div className="report-page__chrome">
            {isNotFound(query.error) ? (
              <PageState
                title="This report is not published yet."
                action={
                  <Link
                    to={`/e/${slug}`}
                    className={buttonClass('secondary', 'md', 'button--pill')}
                  >
                    Go to the event page
                  </Link>
                }
              >
                The organizers have not published the money report for this event. Check back later.
              </PageState>
            ) : (
              <LoadError
                bare
                error={query.error}
                onRetry={() => query.refetch()}
                retrying={query.isFetching}
              />
            )}
          </div>
        ) : (
          <ReportView report={query.data} />
        )}
      </div>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div role="status" aria-label="Loading the report">
      <div className="report-page__bar">
        <span className="sk" style={{ height: 44, width: 120, borderRadius: 999 }} />
        <span className="sk" style={{ height: 44, width: 150, borderRadius: 999 }} />
      </div>
      <div className="sk sk--paper report-page__sk">
        {[50, 70, 40, 0, 90, 80, 85, 0, 90, 75, 80, 60].map((w, i) =>
          w ? (
            <span
              key={i}
              className="sk sk-line"
              style={{ width: `${w}%`, margin: i < 3 ? '0 auto' : 0 }}
            />
          ) : (
            <hr key={i} className="paper__rule" />
          ),
        )}
      </div>
      <span className="sr-only">Loading the report…</span>
    </div>
  );
}

function ReportView({ report }: { report: EventReport }) {
  const { state, share } = useCopyLink();
  const url = typeof window === 'undefined' ? '' : window.location.href;
  const receipts = report.expenses.filter((e) => e.receiptUrl);

  return (
    <>
      <h1 className="sr-only">
        Money report for {report.event.title}, {report.community.name}
      </h1>
      <div className="report-page__bar report-page__chrome">
        <Button
          variant="secondary"
          className="button--pill"
          onClick={() =>
            share({
              title: `Report · ${report.event.title}`,
              text: `The money report for ${report.event.title}`,
              url,
            })
          }
        >
          <ShareIcon />
          {state === 'copied' ? 'Link copied' : 'Share'}
        </Button>
        <Button variant="ghost" className="button--pill" onClick={() => window.print()}>
          <DownloadIcon />
          Print or save as PDF
        </Button>
      </div>
      <p className="copy-status report-page__chrome" role="status" aria-live="polite">
        {copyMessage(state, url)}
      </p>
      <div className="report-page__paper">
        <ReportPaper report={report} />
      </div>

      {receipts.length > 0 ? (
        <section className="report-receipts report-page__chrome" aria-labelledby="receipts-title">
          <h2 className="section-title" id="receipts-title">
            Receipts
          </h2>
          <p className="small muted">
            Photos the organizers attached to{' '}
            {receipts.length === 1 ? 'one expense' : `${receipts.length} expenses`}. Tap one to open
            it full size.
          </p>
          <ul className="report-receipts__grid">
            {receipts.map((e) => (
              <li key={e.id}>
                <a
                  href={e.receiptUrl ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="report-receipts__item"
                >
                  <img
                    src={e.receiptUrl ?? undefined}
                    alt={`Receipt for ${e.label}`}
                    loading="lazy"
                    decoding="async"
                    width={240}
                    height={240}
                  />
                  <span className="report-receipts__label">{e.label}</span>
                  <span className="report-receipts__meta">
                    {CATEGORY_LABELS[e.category]} · {formatIdr(e.amountIdr)}
                  </span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="small faint report-page__fine report-page__chrome">
        The figures in this report come from what the organizers at {report.community.name}{' '}
        recorded. Questions about them can go straight to the organizers.
      </p>
    </>
  );
}
