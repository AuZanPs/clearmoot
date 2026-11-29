import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  PLANS,
  type EventDetail,
  type EventInput,
  type ExpenseCategory,
  type PaymentMode,
} from '@clearmoot/shared';
import { api, ApiRequestError, fieldErrors } from '../../lib/api';
import { formatIdr, fromLocalInput, slugify, toLocalInput } from '../../lib/format';
import { AddIcon, DeleteIcon, InfoIcon } from '../../components/icons';
import {
  Button,
  Field,
  MoneyField,
  Notice,
  SelectField,
  TextArea,
  TextField,
  useDocumentTitle,
} from '../../components/ui';
import {
  ConfirmDialog,
  ErrorNotice,
  nextSaturdayMorning,
  Segmented,
  siteHost,
  useSession,
} from './event/shared';
import {
  BackLink,
  FormBar,
  PageHead,
  RetryState,
  Skeleton,
  useToast,
  useUnsavedChanges,
} from './kit';

type BudgetRow = {
  key: string;
  id?: string;
  label: string;
  category: ExpenseCategory;
  plannedIdr: number;
};

const SUGGESTIONS: { label: string; category: ExpenseCategory }[] = [
  { label: 'Venue rental', category: 'venue' },
  { label: 'Food and drinks', category: 'food' },
  { label: 'Photo and video', category: 'documentation' },
  { label: 'Equipment', category: 'equipment' },
];

let keySeq = 0;
const newKey = () => `b${++keySeq}`;

export function EventEditor() {
  const { id } = useParams();
  const event = useQuery({
    queryKey: ['event', id],
    queryFn: () => api.get<EventDetail>(`/events/${id}`),
    enabled: Boolean(id),
  });
  useDocumentTitle(id ? (event.data ? `Edit ${event.data.title}` : 'Edit event') : 'New event');

  if (id && event.isPending)
    return (
      <div className="wrap wrap--reading" role="status" aria-label="Loading event">
        <BackLink to={`/app/events/${id}`}>Back to event</BackLink>
        <Skeleton width={200} height={30} style={{ marginBottom: 32 }} />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={{ marginBottom: 24 }}>
            <Skeleton width={120} height={14} style={{ marginBottom: 8 }} />
            <Skeleton height={44} radius={8} />
          </div>
        ))}
      </div>
    );
  if (id && event.isError)
    return (
      <div className="wrap wrap--reading">
        <BackLink to="/app">All events</BackLink>
        <h1 className="org-head__title" style={{ marginBottom: 16 }}>
          This event did not load
        </h1>
        <RetryState onRetry={() => event.refetch()} retrying={event.isFetching}>
          <ErrorNotice error={event.error} />
        </RetryState>
      </div>
    );
  return <EditorForm key={id ?? 'new'} initial={id ? event.data : undefined} />;
}

function EditorForm({ initial }: { initial?: EventDetail }) {
  const { community } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params] = useSearchParams();
  const fromCopy = params.get('copy') === '1';
  const plan = PLANS[community.effectivePlan];
  const limits = plan.limits;
  const isNew = !initial;

  const [title, setTitle] = useState(initial?.title ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [venue, setVenue] = useState(initial?.venue ?? '');
  const [startsAt, setStartsAt] = useState(() =>
    initial ? toLocalInput(initial.startsAt) : nextSaturdayMorning(),
  );
  const [endsAt, setEndsAt] = useState(toLocalInput(initial?.endsAt));
  const [closesAt, setClosesAt] = useState(toLocalInput(initial?.registrationClosesAt));
  const [mode, setMode] = useState<PaymentMode>(initial?.paymentMode ?? 'manual');
  const [price, setPrice] = useState(initial?.priceIdr ?? 0);
  const [quota, setQuota] = useState(initial?.quota ? String(initial.quota) : '');
  const [depositOn, setDepositOn] = useState(initial?.depositIdr != null);
  const [deposit, setDeposit] = useState(initial?.depositIdr ?? 0);
  const [balanceDueAt, setBalanceDueAt] = useState(toLocalInput(initial?.balanceDueAt));
  const [budget, setBudget] = useState<BudgetRow[]>(() =>
    (initial?.budget ?? []).map((b) => ({ key: newKey(), ...b })),
  );
  const [local, setLocal] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const snapshot = JSON.stringify([
    title,
    slug,
    description,
    venue,
    startsAt,
    endsAt,
    closesAt,
    mode,
    price,
    quota,
    depositOn,
    deposit,
    balanceDueAt,
    budget.map(({ id, label, category, plannedIdr }) => [id, label, category, plannedIdr]),
  ]);
  const [baseline, setBaseline] = useState(snapshot);
  const dirty = snapshot !== baseline;
  const { blocker, allow } = useUnsavedChanges(dirty);

  const midtransBlocked = !limits.autoPayments
    ? 'plan'
    : !community.midtransConnected
      ? 'keys'
      : null;
  const depositBlocked = !limits.deposits;

  const save = useMutation({
    mutationFn: (body: EventInput) =>
      initial
        ? api.put<EventDetail>(`/events/${initial.id}`, body)
        : api.post<EventDetail>('/events', body),
    onSuccess: (saved) => {
      qc.setQueryData(['event', saved.id], saved);
      qc.invalidateQueries({ queryKey: ['events'] });
      qc.invalidateQueries({ queryKey: ['report', saved.id] });
      setBaseline(snapshot);
      allow();
      toast(isNew ? 'Draft saved. Open sign-ups when you are ready.' : 'Changes saved.');
      navigate(`/app/events/${saved.id}`);
    },
  });

  const remove = useMutation({
    mutationFn: () => api.del<{ ok: boolean }>(`/events/${initial!.id}`),
    onSuccess: () => {
      allow();
      qc.removeQueries({ queryKey: ['event', initial!.id] });
      qc.invalidateQueries({ queryKey: ['events'] });
      toast('Event deleted.');
      navigate('/app', { replace: true });
    },
  });

  const server = useMemo(() => {
    const out = fieldErrors(save.error);
    if (save.error instanceof ApiRequestError && save.error.code === 'slug_taken')
      out.slug = save.error.message || 'That address is taken. Try another one.';
    return out;
  }, [save.error]);
  const err = (key: string) => local[key] ?? server[key];
  const plannedTotal = budget.reduce((a, b) => a + b.plannedIdr, 0);
  const quotaNum = quota ? Number(quota) : null;
  const paid = mode !== 'free';
  const planCap = limits.participantsPerEvent;
  const errorCount = Object.keys({ ...server, ...local }).length;

  function updateRow(key: string, patch: Partial<BudgetRow>) {
    setBudget((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    const starts = fromLocalInput(startsAt);
    const ends = fromLocalInput(endsAt);
    const closes = fromLocalInput(closesAt);
    if (title.trim().length < 3) next.title = 'Use at least 3 characters.';
    if (slug.length < 3) next.slug = 'Use at least 3 characters.';
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      next.slug = 'Use lowercase letters, numbers, and hyphens only.';
    if (!starts) next.startsAt = 'Pick a start date and time.';
    if (starts && ends && ends < starts) next.endsAt = 'The end is before the start.';
    if (starts && closes && closes > starts)
      next.registrationClosesAt = 'Close sign-ups before the event starts.';
    if (paid && price < 1_000) next.priceIdr = 'The lowest ticket price is Rp1,000.';
    if (quota && (!Number.isInteger(Number(quota)) || Number(quota) < 1))
      next.quota = 'Enter a whole number, at least 1.';
    if (paid && depositOn && !depositBlocked && (deposit <= 0 || deposit >= price))
      next.depositIdr = 'The deposit must be more than Rp0 and less than the ticket price.';
    budget.forEach((b, i) => {
      if (!b.label.trim()) next[`budget.${i}.label`] = 'Name this budget line.';
    });
    setLocal(next);
    if (Object.keys(next).length > 0) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }

    const withDeposit = paid && depositOn && !depositBlocked;
    save.mutate(
      {
        title: title.trim(),
        slug,
        description: description.trim(),
        venue: venue.trim(),
        startsAt: starts!,
        endsAt: ends,
        registrationClosesAt: closes,
        priceIdr: paid ? price : 0,
        quota: quotaNum,
        paymentMode: mode,
        depositIdr: withDeposit ? deposit : null,
        balanceDueAt: withDeposit ? fromLocalInput(balanceDueAt) : null,
        // The id lets the server keep expenses tied to an existing budget line.
        budget: budget.map((b) => ({
          ...(b.id ? { id: b.id } : {}),
          label: b.label.trim(),
          category: b.category,
          plannedIdr: b.plannedIdr,
        })),
      },
      {
        onError: () =>
          requestAnimationFrame(() =>
            document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
          ),
      },
    );
  }

  const backTo = initial ? `/app/events/${initial.id}` : '/app';
  const hasFieldErrors = Object.keys(server).length > 0;
  const startsMs = fromLocalInput(startsAt);
  const startsInPast = startsMs !== null && startsMs < Date.now();

  return (
    <div className="wrap wrap--reading">
      <PageHead
        back={{ to: backTo, label: initial ? initial.title : 'All events' }}
        title={isNew ? 'New event' : 'Edit event'}
        sub={
          isNew
            ? 'Saved as a draft first. Participants can sign up once you open sign-ups.'
            : undefined
        }
      />

      {fromCopy && initial ? (
        <div style={{ marginBottom: 24 }}>
          <Notice tone="lamp">
            This is a copy with the same details and budget, saved as a draft. Set the new date
            {initial.slug ? ' and check the link address' : ''} before you open sign-ups.
          </Notice>
        </div>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="org-form">
        <FormSection id="basics" title="Basics">
          <TextField
            label="Event title"
            placeholder="Saturday morning fun run"
            value={title}
            maxLength={100}
            required
            error={err('title')}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
          <TextField
            label="Link address"
            value={slug}
            maxLength={48}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            error={err('slug')}
            hint={
              <>
                <span className="org-num" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                  {siteHost()}/e/{slug || 'event-title'}
                </span>
                {!isNew ? '. If you change it, links you already shared stop working.' : null}
              </>
            }
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
          />
          <TextArea
            label="Description"
            placeholder="What it is, who it is for, what to bring, and a short schedule."
            value={description}
            maxLength={4000}
            rows={5}
            error={err('description')}
            hint={description.length > 3500 ? `${description.length}/4,000` : undefined}
            onChange={(e) => setDescription(e.target.value)}
          />
          <TextField
            label="Venue"
            placeholder="Rawamangun Sports Hall, East Jakarta"
            value={venue}
            maxLength={160}
            error={err('venue')}
            onChange={(e) => setVenue(e.target.value)}
          />
        </FormSection>

        <FormSection id="time" title="Date and time" note="All times are Jakarta time (WIB).">
          <div className="grid-2">
            <TextField
              label="Starts"
              type="datetime-local"
              value={startsAt}
              error={err('startsAt')}
              hint={startsInPast ? 'This date has already passed.' : undefined}
              onChange={(e) => setStartsAt(e.target.value)}
            />
            <TextField
              label="Ends (optional)"
              type="datetime-local"
              value={endsAt}
              min={startsAt || undefined}
              error={err('endsAt')}
              onChange={(e) => setEndsAt(e.target.value)}
            />
          </div>
          <TextField
            label="Sign-ups close (optional)"
            type="datetime-local"
            value={closesAt}
            max={startsAt || undefined}
            error={err('registrationClosesAt')}
            hint="Leave empty to close sign-ups yourself."
            onChange={(e) => setClosesAt(e.target.value)}
          />
        </FormSection>

        <FormSection id="tickets" title="Tickets">
          <Field label="How participants pay">
            <Segmented<PaymentMode>
              name="paymentMode"
              label="How participants pay"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'free', label: 'Free' },
                { value: 'manual', label: 'Bank transfer' },
                {
                  value: 'midtrans',
                  label: 'Online',
                  disabled: midtransBlocked !== null && mode !== 'midtrans',
                },
              ]}
            />
          </Field>
          <p className="org-consequence">
            {mode === 'free'
              ? 'Participants just sign up. Their ticket is confirmed right away.'
              : mode === 'manual'
                ? 'Participants transfer to your bank account or QRIS, then upload a proof. You review and approve each one.'
                : 'Participants pay with QRIS, e-wallets, or virtual accounts. The money goes to your own Midtrans account and tickets confirm themselves.'}
          </p>
          {midtransBlocked === 'plan' ? (
            <p className="small faint" style={{ margin: 0 }}>
              Online payment comes with the {PLANS.community.name} and {PLANS.pro.name} plans.{' '}
              <Link to="/app/billing" className="org-link">
                See plans
              </Link>
            </p>
          ) : midtransBlocked === 'keys' ? (
            <p className="small faint" style={{ margin: 0 }}>
              To take online payments, connect your Midtrans account first.{' '}
              <Link to="/app/settings#midtrans" className="org-link">
                Open settings
              </Link>
            </p>
          ) : null}
          {mode === 'midtrans' && midtransBlocked ? (
            <Notice tone="error">
              {midtransBlocked === 'plan'
                ? 'Your current plan does not include online payment. Pick another way to pay or renew your plan.'
                : 'Midtrans is not connected. Pick another way to pay, or connect it in settings.'}
            </Notice>
          ) : null}
          {mode === 'manual' && !community.manualPaymentInfo ? (
            <Notice>
              Participants will not see where to transfer yet.{' '}
              <Link to="/app/settings#transfer" className="org-link">
                Add your bank details
              </Link>
            </Notice>
          ) : null}

          <div className="grid-2">
            {paid ? (
              <MoneyField
                label="Ticket price"
                value={price}
                onValue={setPrice}
                error={err('priceIdr')}
              />
            ) : null}
            <TextField
              label="Seats (optional)"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={quota}
              error={err('quota')}
              hint={
                planCap !== null && quotaNum !== null && quotaNum > planCap
                  ? `The ${plan.name} plan confirms up to ${planCap} participants. Everyone after that joins the waitlist.`
                  : planCap !== null
                    ? `The ${plan.name} plan confirms up to ${planCap} participants. Past the limit, people join the waitlist.`
                    : 'Past the limit, people join the waitlist.'
              }
              onChange={(e) => setQuota(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
            />
          </div>

          {paid ? (
            <div className="flex flex-col gap-4">
              <label className="checkbox" style={{ color: depositBlocked ? 'var(--fg-faint)' : undefined }}>
                <input
                  type="checkbox"
                  checked={depositOn && !depositBlocked}
                  disabled={depositBlocked}
                  onChange={(e) => setDepositOn(e.target.checked)}
                />
                <span>
                  <span style={{ fontWeight: 600 }}>Take a deposit</span>
                  <span className="small muted" style={{ display: 'block' }}>
                    Participants pay part now and the balance payment later.
                  </span>
                </span>
              </label>
              {depositBlocked ? (
                <p className="small faint" style={{ margin: '-8px 0 0' }}>
                  Deposits come with the {PLANS.community.name} and {PLANS.pro.name} plans.{' '}
                  <Link to="/app/billing" className="org-link">
                    See plans
                  </Link>
                </p>
              ) : null}
              {depositOn && !depositBlocked ? (
                <div className="grid-2">
                  <MoneyField
                    label="Deposit"
                    value={deposit}
                    onValue={setDeposit}
                    error={err('depositIdr')}
                    hint={
                      price > deposit && deposit > 0
                        ? `Balance payment ${formatIdr(price - deposit)}`
                        : undefined
                    }
                  />
                  <TextField
                    label="Balance payment due"
                    type="datetime-local"
                    value={balanceDueAt}
                    max={startsAt || undefined}
                    error={err('balanceDueAt')}
                    onChange={(e) => setBalanceDueAt(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </FormSection>

        <FormSection
          id="budget"
          title="Budget"
          note="The costs you plan for. Each expense can be matched to a line here, and the report shows planned against actual."
        >
          {budget.length > 0 ? (
            <div className="org-list">
              {budget.map((b, i) => (
                <div key={b.key} className="org-budget-line">
                  <div className="org-budget-line__fields">
                    <TextField
                      label={`Line ${i + 1}`}
                      placeholder="Field rental"
                      value={b.label}
                      maxLength={80}
                      error={err(`budget.${i}.label`)}
                      onChange={(e) => updateRow(b.key, { label: e.target.value })}
                    />
                    <div className="org-budget-line__pair">
                      <SelectField
                        label="Category"
                        value={b.category}
                        onChange={(e) =>
                          updateRow(b.key, { category: e.target.value as ExpenseCategory })
                        }
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </SelectField>
                      <MoneyField
                        label="Planned"
                        value={b.plannedIdr}
                        error={err(`budget.${i}.plannedIdr`)}
                        onValue={(n) => updateRow(b.key, { plannedIdr: n })}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="org-icon-btn org-icon-btn--danger"
                    aria-label={`Remove budget line ${b.label || i + 1}`}
                    onClick={() => {
                      setBudget((rows) => rows.filter((r) => r.key !== b.key));
                      toast(`Removed ${b.label || `line ${i + 1}`}. Save to keep the change.`);
                    }}
                  >
                    <DeleteIcon />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <p className="small muted" style={{ margin: '0 0 10px' }}>
                Start with a common line:
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <Button
                    key={s.label}
                    variant="secondary"
                    className="button--pill"
                    onClick={() =>
                      setBudget((rows) => [
                        ...rows,
                        { key: newKey(), label: s.label, category: s.category, plannedIdr: 0 },
                      ])
                    }
                  >
                    <AddIcon />
                    {s.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="row row--between row--wrap">
            <Button
              variant="secondary"
              disabled={budget.length >= 50}
              onClick={() =>
                setBudget((rows) => [
                  ...rows,
                  { key: newKey(), label: '', category: 'other', plannedIdr: 0 },
                ])
              }
            >
              <AddIcon />
              Add line
            </Button>
            <div style={{ textAlign: 'right' }}>
              <div className="small muted">Planned total</div>
              <div className="org-num" style={{ fontWeight: 600, fontSize: 18 }}>
                {formatIdr(plannedTotal)}
              </div>
            </div>
          </div>
          {paid && price > 0 && quotaNum ? (
            <p className="small muted" style={{ margin: 0 }}>
              <InfoIcon size={16} className="faint" /> If all {quotaNum} seats fill and pay in
              full, tickets bring in <span className="org-num">{formatIdr(price * quotaNum)}</span>
              {plannedTotal > 0 ? (
                <>
                  {', '}
                  {price * quotaNum >= plannedTotal ? (
                    <span className="org-tone-positive">enough to cover the budget.</span>
                  ) : (
                    <span className="org-tone-error">
                      {formatIdr(plannedTotal - price * quotaNum)} short of the budget.
                    </span>
                  )}
                </>
              ) : (
                '.'
              )}
            </p>
          ) : null}
        </FormSection>

        {save.error && !hasFieldErrors ? <ErrorNotice error={save.error} /> : null}

        <FormBar
          status={
            errorCount > 0 ? (
              <span role="alert" style={{ color: 'var(--error)' }}>
                {errorCount === 1 ? 'One field needs fixing.' : `${errorCount} fields need fixing.`}
              </span>
            ) : dirty ? (
              'Unsaved changes'
            ) : isNew ? (
              ''
            ) : (
              'No changes yet'
            )
          }
        >
          <Link to={backTo} className="button button--ghost">
            Cancel
          </Link>
          <Button type="submit" pending={save.isPending} disabled={!isNew && !dirty}>
            {isNew ? 'Save draft' : 'Save changes'}
          </Button>
        </FormBar>
      </form>

      {initial ? (
        <section className="org-form-section" style={{ marginTop: 56 }} aria-labelledby="del-head">
          <div className="org-form-section__head">
            <h2 id="del-head" className="section-title">
              Delete event
            </h2>
            <p className="small muted">
              Only possible while nobody has paid. Participants, expenses, and the report are
              deleted with it.
            </p>
          </div>
          <div>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <DeleteIcon />
              Delete this event
            </Button>
          </div>
          <ConfirmDialog
            open={confirmDelete}
            title="Delete this event?"
            confirmLabel="Delete event"
            pending={remove.isPending}
            error={remove.error}
            onConfirm={() => remove.mutate()}
            onClose={() => {
              setConfirmDelete(false);
              remove.reset();
            }}
          >
            “{initial.title}” and everything in it will be deleted for good. This cannot be
            undone.
          </ConfirmDialog>
        </section>
      ) : null}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={() => blocker.proceed?.()}
        onClose={() => blocker.reset?.()}
      >
        Your changes to this event have not been saved.
      </ConfirmDialog>
    </div>
  );
}

function FormSection({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`sec-${id}`} className="org-form-section">
      <div className="org-form-section__head">
        <h2 id={`sec-${id}`} className="section-title">
          {title}
        </h2>
        {note ? <p className="small muted">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}
