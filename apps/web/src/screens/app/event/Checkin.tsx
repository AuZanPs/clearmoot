import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EventDetail, RegistrationRow } from '@clearmoot/shared';
import { api } from '../../../lib/api';
import { formatIdr, formatTime } from '../../../lib/format';
import {
  AlertIcon,
  CheckCircleIcon,
  ChecklistIcon,
  CloseIcon,
  SearchIcon,
  TickIcon,
} from '../../../components/icons';
import { Button, Progress } from '../../../components/ui';
import { EmptyState, plural, RetryState, SkeletonList, useToast } from '../kit';
import { useRegistrationChanged, useRegistrations } from './queries';
import { describeError, ErrorNotice } from './shared';

type Result =
  | { id: number; kind: 'ok' | 'again'; reg: RegistrationRow }
  | { id: number; kind: 'error'; code: string; message: string };

const FILTERS = [
  { id: 'absent', label: 'Not checked in' },
  { id: 'present', label: 'Checked in' },
  { id: 'all', label: 'All' },
] as const;
type FilterId = (typeof FILTERS)[number]['id'];

/**
 * A ticket code from whatever the scanner typed: a bare code, or the ticket
 * page's full address (`…/t/ABCD2345`), in any case, with stray spaces.
 */
export function normalizeCode(raw: string): string {
  const fromUrl = raw.match(/\/t\/([A-Za-z0-9]+)/);
  return (fromUrl ? fromUrl[1]! : raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function Checkin({ event }: { event: EventDetail }) {
  const regs = useRegistrations(event.id);
  const changed = useRegistrationChanged(event.id);
  const qc = useQueryClient();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const [code, setCode] = useState('');
  const [log, setLog] = useState<Result[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('absent');

  const refocus = () => requestAnimationFrame(() => inputRef.current?.focus());

  const scan = useMutation({
    mutationFn: (c: string) =>
      api.post<RegistrationRow>(`/events/${event.id}/checkin`, { code: c }),
    onSuccess: (reg, c) => {
      const before = qc
        .getQueryData<RegistrationRow[]>(['registrations', event.id])
        ?.find((r) => r.code === c);
      const again =
        Boolean(before?.checkedInAt) ||
        (reg.checkedInAt !== null && Date.now() - reg.checkedInAt > 60_000);
      changed(reg);
      seq.current += 1;
      const entry: Result = { id: seq.current, kind: again ? 'again' : 'ok', reg };
      setLog((l) => [entry, ...l].slice(0, 6));
    },
    onError: (err, c) => {
      seq.current += 1;
      setLog((l) =>
        [{ id: seq.current, kind: 'error' as const, code: c, message: describeError(err) }, ...l].slice(0, 6),
      );
    },
    onSettled: refocus,
  });

  type Ctx = { previous?: RegistrationRow[] };
  const toggle = useMutation<RegistrationRow, unknown, { reg: RegistrationRow; undo: boolean }, Ctx>({
    mutationFn: ({ reg, undo }) =>
      api.post<RegistrationRow>(`/registrations/${reg.id}/checkin`, undo ? { undo: true } : {}),
    // Tick at once; put it back if the server says no.
    onMutate: async ({ reg, undo }) => {
      await qc.cancelQueries({ queryKey: ['registrations', event.id] });
      const previous = qc.getQueryData<RegistrationRow[]>(['registrations', event.id]);
      qc.setQueryData<RegistrationRow[]>(['registrations', event.id], (rows) =>
        rows?.map((r) => (r.id === reg.id ? { ...r, checkedInAt: undo ? null : Date.now() } : r)),
      );
      return { previous };
    },
    onError: (err, { reg }, ctx) => {
      if (ctx?.previous) qc.setQueryData(['registrations', event.id], ctx.previous);
      toast({ message: `${reg.name}: ${describeError(err)}`, tone: 'error' });
    },
    onSuccess: (row, { undo }) => {
      changed(row);
      toast({
        message: undo ? `${row.name} is no longer checked in.` : `${row.name} checked in.`,
        action: {
          label: 'Undo',
          onClick: () => toggle.mutate({ reg: row, undo: !undo }),
        },
      });
    },
  });

  const confirmed = useMemo(
    () =>
      (regs.data ?? [])
        .filter((r) => r.status === 'confirmed')
        .sort((a, b) => a.name.localeCompare(b.name, 'en')),
    [regs.data],
  );
  const present = confirmed.filter((r) => r.checkedInAt !== null).length;
  const absent = confirmed.length - present;
  const q = query.trim().toLowerCase();
  const visible = confirmed.filter((r) => {
    if (filter === 'absent' && r.checkedInAt !== null) return false;
    if (filter === 'present' && r.checkedInAt === null) return false;
    return !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q);
  });
  const counts: Record<FilterId, number> = { absent, present, all: confirmed.length };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const c = normalizeCode(code);
    setCode('');
    if (c.length < 4) {
      seq.current += 1;
      setLog((l) =>
        [
          {
            id: seq.current,
            kind: 'error' as const,
            code: c || '—',
            message: 'That is not a ticket code. Codes have 8 letters and numbers.',
          },
          ...l,
        ].slice(0, 6),
      );
      refocus();
      return;
    }
    scan.mutate(c);
  }

  const latest = log[0];
  const earlier = log.slice(1);

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="checkin-scan" className="org-scan">
        <div>
          <h2 id="checkin-scan" className="section-title">
            Scan or type a ticket code
          </h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            A QR scanner that types into the field works too: each scan checks in on Enter, and
            the field is ready for the next one.
          </p>
        </div>
        <form onSubmit={onSubmit} className="org-scan__form">
          <label htmlFor="checkin-code" className="sr-only">
            Ticket code
          </label>
          <input
            id="checkin-code"
            ref={inputRef}
            className="input org-scan__input"
            value={code}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="TICKET CODE"
            aria-describedby="checkin-result"
            onChange={(e) => setCode(e.target.value.replace(/\s+/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCode('');
            }}
          />
          <Button
            type="submit"
            size="lg"
            className="org-scan__submit"
            pending={scan.isPending}
            disabled={!code.trim()}
          >
            Check in
          </Button>
        </form>

        <div id="checkin-result" aria-live="assertive" aria-atomic="true">
          {latest ? <ScanResult key={latest.id} result={latest} /> : null}
        </div>

        {earlier.length > 0 ? (
          <div>
            <h3 className="small faint" style={{ margin: '4px 0 6px', fontWeight: 600 }}>
              Earlier scans
            </h3>
            <ul className="org-scan-log">
              {earlier.map((r) => (
                <li key={r.id}>
                  {r.kind === 'error' ? (
                    <AlertIcon className="org-tone-error" />
                  ) : (
                    <CheckCircleIcon className={r.kind === 'ok' ? 'org-tone-positive' : ''} />
                  )}
                  <span className="org-scan-log__name">
                    {r.kind === 'error' ? r.message : r.reg.name}
                  </span>
                  <span className="org-num faint">{r.kind === 'error' ? r.code : r.reg.code}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="checkin-list" className="flex flex-col gap-3">
        <div className="row row--between row--wrap">
          <h2 id="checkin-list" className="section-title">
            Attendance
          </h2>
          <span className="org-count" aria-live="polite">
            {present} of {confirmed.length} checked in
          </span>
        </div>
        <Progress value={present} max={confirmed.length} />

        {regs.isPending ? (
          <SkeletonList rows={6} label="Loading attendance" />
        ) : regs.isError ? (
          <RetryState onRetry={() => regs.refetch()} retrying={regs.isFetching}>
            <ErrorNotice error={regs.error} />
          </RetryState>
        ) : confirmed.length === 0 ? (
          <EmptyState icon={<ChecklistIcon />} title="No confirmed participants yet">
            <p>
              People show up here once their ticket is confirmed, so you can tick them off at the
              door.
            </p>
          </EmptyState>
        ) : (
          <>
            <div className="org-toolbar">
              <div className="org-search">
                <SearchIcon size={18} />
                <input
                  type="search"
                  className="input"
                  placeholder="Search name or code"
                  aria-label="Search attendance"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="org-chips" role="group" aria-label="Show">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="org-chip"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  <span className="org-chip__count">{counts[f.id]}</span>
                </button>
              ))}
            </div>
            <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {visible.map((r) => {
                const done = r.checkedInAt !== null;
                const busy = toggle.isPending && toggle.variables?.reg.id === r.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="org-row-btn"
                      aria-pressed={done}
                      disabled={busy}
                      onClick={() => toggle.mutate({ reg: r, undo: done })}
                    >
                      <span className="org-tick" data-on={done || undefined} aria-hidden="true">
                        {done ? <TickIcon size={18} strokeWidth={2.4} /> : null}
                      </span>
                      <span className="org-row__main">
                        <span className="org-row__title">{r.name}</span>
                        <span className="org-row__meta org-num">
                          {r.code}
                          {done && r.checkedInAt ? ` · in at ${formatTime(r.checkedInAt)}` : ''}
                          {r.dueIdr > 0 ? ` · ${formatIdr(r.dueIdr)} due` : ''}
                        </span>
                      </span>
                      <span className="small muted" style={{ flex: 'none' }}>
                        {done ? 'Undo' : 'Check in'}
                      </span>
                    </button>
                  </li>
                );
              })}
              {visible.length === 0 ? (
                <li className="org-list__empty">
                  {filter === 'absent' && !q
                    ? `Everyone is here. ${plural(present, 'participant')} checked in.`
                    : 'Nobody matches.'}
                </li>
              ) : null}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function ScanResult({ result }: { result: Result }) {
  if (result.kind === 'error')
    return (
      <div className="org-scan-result" data-kind="error">
        <CloseIcon />
        <div className="min-w-0">
          <div className="org-scan-result__title">Not checked in</div>
          <div className="org-scan-result__detail">
            {result.message} <span className="org-num">· {result.code}</span>
          </div>
        </div>
      </div>
    );
  const { reg } = result;
  return (
    <div className="org-scan-result" data-kind={result.kind}>
      {result.kind === 'ok' ? <CheckCircleIcon /> : <AlertIcon />}
      <div className="min-w-0">
        <div className="org-scan-result__title">{reg.name}</div>
        <div className="org-scan-result__detail">
          {result.kind === 'again' && reg.checkedInAt
            ? `Already checked in at ${formatTime(reg.checkedInAt)}. Check it is the same person.`
            : 'Checked in. Welcome them in.'}{' '}
          <span className="org-num">· {reg.code}</span>
        </div>
        {reg.dueIdr > 0 ? (
          <div className="org-scan-result__due">Still owes {formatIdr(reg.dueIdr)}.</div>
        ) : null}
      </div>
    </div>
  );
}
