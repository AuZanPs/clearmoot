import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EventDetail, EventReport } from '@clearmoot/shared';
import { api, fieldErrors } from '../../../lib/api';
import { formatIdr, waLink } from '../../../lib/format';
import { ReportPaper } from '../../../components/ReportPaper';
import { CopyIcon, ExternalIcon, TickIcon, WhatsappIconC } from '../../../components/icons';
import { Button, buttonClass, Notice, TextArea } from '../../../components/ui';
import { RetryState, Skeleton, useToast } from '../kit';
import { useReport } from './queries';
import { ConfirmDialog, ErrorNotice, siteUrl, useCopy } from './shared';

export function ReportTab({ event }: { event: EventDetail }) {
  const report = useReport(event.id);
  if (report.isPending)
    return (
      <div
        className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]"
        role="status"
        aria-label="Building the report"
      >
        <div className="flex flex-col gap-4 lg:order-2">
          <Skeleton width={220} height={20} />
          <Skeleton height={64} radius={12} />
          <Skeleton height={112} radius={8} />
          <Skeleton width={140} height={44} radius={8} />
        </div>
        <Skeleton height={520} radius={4} style={{ maxWidth: 480, justifySelf: 'center' }} />
      </div>
    );
  if (report.isError)
    return (
      <RetryState onRetry={() => report.refetch()} retrying={report.isFetching}>
        <ErrorNotice error={report.error} />
      </RetryState>
    );
  return <ReportView event={event} report={report.data} />;
}

function ReportView({ event, report }: { event: EventDetail; report: EventReport }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [published, setPublished] = useState(report.published);
  const [note, setNote] = useState(report.note);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [copied, copy] = useCopy();
  const url = siteUrl(`/e/${event.slug}/report`);
  const dirty = published !== report.published || note.trim() !== report.note;
  const s = report.summary;
  const publishing = published && !report.published;
  const unpublishing = !published && report.published;

  const save = useMutation({
    mutationFn: () =>
      api.post<EventReport>(`/events/${event.id}/report`, { published, note: note.trim() }),
    onSuccess: (next) => {
      qc.setQueryData(['report', event.id], next);
      qc.invalidateQueries({ queryKey: ['event', event.id] });
      qc.invalidateQueries({ queryKey: ['events'] });
      setPublished(next.published);
      setNote(next.note);
      setConfirmPublish(false);
      toast(
        next.published && !report.published
          ? 'Report published. Share the link with participants.'
          : !next.published && report.published
            ? 'Report unpublished. The link no longer works.'
            : 'Report saved.',
      );
    },
  });
  const errors = fieldErrors(save.error);

  const shareText = `Money report for ${event.title}: income ${formatIdr(s.totalIncomeIdr)}, spent ${formatIdr(
    s.totalExpenseIdr,
  )}, balance ${formatIdr(s.balanceIdr)}. See every line here: ${url}`;

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="flex flex-col gap-6 lg:order-2">
        <section aria-labelledby="report-publish" className="flex flex-col gap-4">
          <div>
            <h2 id="report-publish" className="section-title">
              Event report
            </h2>
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              Built for you from ticket money, other income, and every expense you logged. If
              something looks off, fix it in the Money tab.
            </p>
          </div>

          <Notice>
            Once published, anyone with the link can see total income by source, every expense
            with its receipt photo, the budget comparison, the final balance, and the participant
            count. Participant names, phone numbers, and emails are never shown.
          </Notice>

          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (publishing) setConfirmPublish(true);
              else save.mutate();
            }}
          >
            <label className="checkbox">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
              />
              <span>
                <span style={{ fontWeight: 600 }}>Publish for participants</span>
                <span className="small muted" style={{ display: 'block' }}>
                  You can unpublish it any time.
                </span>
              </span>
            </label>
            <TextArea
              label="Note from the organizers (optional)"
              placeholder="The remaining Rp120,000 goes to the community treasury for the next meetup. Thanks for coming!"
              value={note}
              rows={4}
              maxLength={1200}
              error={errors.note}
              hint="Shown under the report. Say where any surplus goes, or how a shortfall was covered."
              onChange={(e) => setNote(e.target.value)}
            />
            {save.error && !Object.keys(errors).length && !confirmPublish ? (
              <ErrorNotice error={save.error} />
            ) : null}
            <div className="row row--wrap">
              <Button
                type="submit"
                variant={unpublishing ? 'danger' : 'primary'}
                pending={save.isPending && !confirmPublish}
                disabled={!dirty}
              >
                {publishing ? 'Publish report' : unpublishing ? 'Unpublish report' : 'Save'}
              </Button>
              <span className="small muted" aria-live="polite">
                {dirty ? 'Unsaved changes' : report.published ? 'Published' : 'Not published'}
              </span>
            </div>
          </form>
        </section>

        {report.published ? (
          <section aria-labelledby="report-link" className="flex flex-col gap-3">
            <h2 id="report-link" className="section-title">
              Report link
            </h2>
            <div className="org-share" style={{ marginBottom: 0 }}>
              <div className="org-share__text">
                <a
                  href={`/e/${event.slug}/report`}
                  target="_blank"
                  rel="noreferrer"
                  className="org-share__url"
                >
                  <span className="org-num" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                    {url.replace(/^https?:\/\//, '')}
                  </span>
                  <ExternalIcon size={14} className="faint" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
              <div className="org-share__actions">
                <Button
                  variant="ghost"
                  onClick={async () => {
                    const ok = await copy(url);
                    toast(
                      ok
                        ? 'Link copied.'
                        : { message: 'Could not copy. Select the link instead.', tone: 'error' },
                    );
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
          </section>
        ) : null}
      </div>

      <div
        className="lg:order-1"
        style={{ maxWidth: 480, width: '100%', justifySelf: 'center', paddingBottom: 12 }}
      >
        <p className="org-eyebrow" style={{ margin: '0 0 12px' }}>
          {report.published ? 'What participants see' : 'Preview'}
        </p>
        <ReportPaper report={{ ...report, note: note.trim() }} />
      </div>

      <ConfirmDialog
        open={confirmPublish}
        title="Publish this report?"
        confirmLabel="Publish report"
        cancelLabel="Not yet"
        tone="primary"
        pending={save.isPending}
        error={save.error}
        onConfirm={() => save.mutate()}
        onClose={() => {
          setConfirmPublish(false);
          save.reset();
        }}
      >
        Anyone with the link will see income of {formatIdr(s.totalIncomeIdr)}, expenses of{' '}
        {formatIdr(s.totalExpenseIdr)} with receipt photos, and a balance of{' '}
        {formatIdr(s.balanceIdr)}. Check the receipts are ones you are happy to show.
      </ConfirmDialog>
    </div>
  );
}
